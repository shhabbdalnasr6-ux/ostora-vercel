// ملف: api/send-otp.js (مسؤول عن توليد الرمز وإرساله وحفظه في الخلفية)
import { createClient } from '@supabase/supabase-js';

const supabase = createClient(process.env.SUPABASE_URL, process.env.SUPABASE_SERVICE_KEY);
const OWNER_EMAIL = 'shhabbdalnasr6@gmail.com';

export default async function handler(req, res) {
  if (req.method !== 'POST') return res.status(405).json({ error: 'Method not allowed' });

  const email = String(req.body?.email || '').trim().toLowerCase();
  if (!email || !email.includes('@')) {
    return res.status(400).json({ error: 'أدخل بريداً إلكترونياً صحيحاً.' });
  }

  // المالك معفي من التحقق
  if (email === OWNER_EMAIL) {
    return res.status(200).json({ ok: true, owner: true, message: 'حساب المالك مفعّل مباشرة.' });
  }

  // 1. توليد رمز عشوائي من 6 أرقام
  const otp = String(Math.floor(100000 + Math.random() * 900000));
  const expiresAt = new Date(Date.now() + 10 * 60 * 1000).toISOString(); // صالح 10 دقائق

  // 2. حفظ الرمز في الخلفية (جدول otp_codes في Supabase)
  const { error: dbErr } = await supabase
    .from('otp_codes')
    .upsert({ email, code: otp, expires_at: expiresAt, attempts: 0 }, { onConflict: 'email' });

  if (dbErr) {
    return res.status(500).json({ error: 'تعذر حفظ رمز التحقق في الخلفية.' });
  }

  // 3. إرسال الرمز لبريد العميل عبر Resend API
  const mailRes = await fetch('https://api.resend.com/emails', {
    method: 'POST',
    headers: {
      'Authorization': `Bearer ${process.env.RESEND_API_KEY}`,
      'Content-Type': 'application/json'
    },
    body: JSON.stringify({
      from: 'Medad <onboarding@resend.dev>',
      to: email,
      subject: 'رمز التحقق من منصة مداد',
      text: `رمز التحقق الخاص بك في منصة مداد هو: ${otp}\nصالح لمدة 10 دقائق.`
    })
  });

  if (!mailRes.ok) {
    return res.status(500).json({ error: 'تعذر إرسال الرمز إلى البريد الإلكتروني.' });
  }

  return res.status(200).json({ ok: true, message: 'تم إرسال رمز التحقق إلى بريدك الإلكتروني.' });
}
