import { createClient } from '@supabase/supabase-js';

const OWNER_EMAIL = 'shhabbdalnasr6@gmail.com';

export default async function handler(req, res) {
  if (req.method !== 'POST') {
    return res.status(405).json({ ok: false, error: 'الطريقة غير مسموحة (POST فقط).' });
  }

  const supabaseUrl = process.env.SUPABASE_URL;
  const supabaseKey = process.env.SUPABASE_SERVICE_KEY;
  const resendKey = process.env.RESEND_API_KEY;

  if (!supabaseUrl || !supabaseKey) {
    return res.status(500).json({
      ok: false,
      error: 'إعدادات قاعدة البيانات ناقصة على الخادم (SUPABASE_URL أو SUPABASE_SERVICE_KEY).'
    });
  }

  if (!resendKey) {
    return res.status(500).json({
      ok: false,
      error: 'مفتاح إرسال البريد غير مضاف على الخادم (RESEND_API_KEY).'
    });
  }

  const email = String(req.body && req.body.email ? req.body.email : '')
    .trim()
    .toLowerCase();

  if (!email || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
    return res.status(400).json({ ok: false, error: 'أدخل بريداً إلكترونياً صحيحاً.' });
  }

  if (email === OWNER_EMAIL) {
    return res.status(200).json({
      ok: true,
      owner: true,
      message: 'حساب المالك مفعّل مباشرة بدون رمز تحقق.'
    });
  }

  try {
    const supabase = createClient(supabaseUrl, supabaseKey);
    const otp = String(Math.floor(100000 + Math.random() * 900000));
    const expiresAt = new Date(Date.now() + 10 * 60 * 1000).toISOString();

    const { error: dbError } = await supabase
      .from('otp_codes')
      .upsert(
        {
          email: email,
          code: otp,
          expires_at: expiresAt,
          attempts: 0
        },
        { onConflict: 'email' }
      );

    if (dbError) {
      return res.status(500).json({
        ok: false,
        error: 'فشل حفظ الرمز في قاعدة البيانات: ' + dbError.message
      });
    }

    const mailResponse = await fetch('https://api.resend.com/emails', {
      method: 'POST',
      headers: {
        'Authorization': 'Bearer ' + resendKey,
        'Content-Type': 'application/json'
      },
      body: JSON.stringify({
        from: process.env.RESEND_FROM || 'Medad <onboarding@resend.dev>',
        to: [email],
        subject: 'رمز التحقق من منصة مداد',
        text: 'رمز التحقق الخاص بك في منصة مداد هو: ' + otp + '\nصالح لمدة 10 دقائق.'
      })
    });

    const mailData = await mailResponse.json().catch(function () {
      return {};
    });

    if (!mailResponse.ok) {
      return res.status(500).json({
        ok: false,
        error: 'فشل إرسال البريد: ' + (mailData.message || 'تحقق من إعدادات Resend.')
      });
    }

    return res.status(200).json({
      ok: true,
      message: 'تم إرسال رمز التحقق المكون من 6 أرقام إلى بريدك الإلكتروني.'
    });
  } catch (err) {
    return res.status(500).json({
      ok: false,
      error: 'حدث خطأ غير متوقع في الخلفية: ' + (err && err.message ? err.message : 'خطأ داخلي')
    });
  }
}
