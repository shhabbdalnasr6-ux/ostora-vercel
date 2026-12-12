import crypto from 'crypto';

const OWNER_EMAIL = 'shhabbdalnasr6@gmail.com';

function signOtp(email, otp, expiresAt, secret) {
  const payload = `${email}|${otp}|${expiresAt}`;
  return crypto.createHmac('sha256', secret).update(payload).digest('hex');
}

export default async function handler(req, res) {
  if (req.method !== 'POST') {
    return res.status(405).json({ ok: false, error: 'الطريقة غير مسموحة.' });
  }

  const secret = process.env.OTP_SECRET;
  const resendKey = process.env.RESEND_API_KEY;

  if (!secret || !resendKey) {
    return res.status(500).json({
      ok: false,
      error: 'تأكد من إضافة OTP_SECRET و RESEND_API_KEY في إعدادات البيئة على Vercel.'
    });
  }

  const email = String(req.body && req.body.email ? req.body.email : '').trim().toLowerCase();
  if (!email || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
    return res.status(400).json({ ok: false, error: 'أدخل بريداً إلكترونياً صحيحاً.' });
  }

  if (email === OWNER_EMAIL) {
    return res.status(200).json({ ok: true, owner: true, message: 'حساب المالك مفعّل مباشرة.' });
  }

  try {
    const otp = String(Math.floor(100000 + Math.random() * 900000));
    const expiresAt = Date.now() + 10 * 60 * 1000;
    const token = signOtp(email, otp, expiresAt, secret);

    const mailRes = await fetch('https://api.resend.com/emails', {
      method: 'POST',
      headers: {
        'Authorization': 'Bearer ' + resendKey,
        'Content-Type': 'application/json'
      },
      body: JSON.stringify({
        from: process.env.RESEND_FROM || 'Medad <onboarding@resend.dev>',
        to: [email],
        subject: 'رمز التحقق من منصة مداد',
        text: `رمز التحقق الخاص بك في منصة مداد هو: ${otp}\nصالح لمدة 10 دقائق.`
      })
    });

    const mailData = await mailRes.json().catch(() => ({}));
    if (!mailRes.ok) {
      return res.status(500).json({
        ok: false,
        error: 'فشل إرسال البريد: ' + (mailData.message || 'تحقق من إعدادات مزود البريد.')
      });
    }

    return res.status(200).json({
      ok: true,
      otpToken: token,
      expiresAt: expiresAt,
      message: 'تم إرسال رمز التحقق إلى بريدك الإلكتروني.'
    });
  } catch (err) {
    return res.status(500).json({
      ok: false,
      error: 'حدث خطأ في الخلفية: ' + (err && err.message ? err.message : 'خطأ داخلي')
    });
  }
}
