import crypto from 'crypto';

const LOCKED_COOKIE = 'medad_locked_email';

function signValue(value, secret) {
  const sig = crypto.createHmac('sha256', secret).update(value).digest('hex');
  return `${Buffer.from(value).toString('base64url')}.${sig}`;
}

function readSignedValue(cookieVal, secret) {
  if (!cookieVal || !cookieVal.includes('.')) return null;
  const [b64, sig] = cookieVal.split('.');
  const value = Buffer.from(b64, 'base64url').toString('utf8');
  const expected = crypto.createHmac('sha256', secret).update(value).digest('hex');
  try {
    return crypto.timingSafeEqual(Buffer.from(sig), Buffer.from(expected)) ? value : null;
  } catch {
    return null;
  }
}

function getCookie(req, name) {
  const raw = req.headers?.cookie || '';
  const parts = raw.split(';').map((s) => s.trim());
  for (const p of parts) {
    if (p.startsWith(name + '=')) return decodeURIComponent(p.slice(name.length + 1));
  }
  return null;
}

// داخل handler في api/smart-service.js:
const secret = process.env.OTP_SECRET;
const email = String(req.body?.email || '').trim().toLowerCase();

if (secret && email && email !== 'shhabbdalnasr6@gmail.com') {
  const existingLocked = readSignedValue(getCookie(req, LOCKED_COOKIE), secret);
  if (existingLocked && existingLocked !== email) {
    return res.status(403).json({
      ok: false,
      error: `هذا المتصفح مرتبط بالبريد (${existingLocked}) ولا يمكن تغييره للحصول على محاولات مجانية جديدة.`
    });
  }
  if (!existingLocked) {
    res.setHeader(
      'Set-Cookie',
      `${LOCKED_COOKIE}=${encodeURIComponent(signValue(email, secret))}; Path=/; HttpOnly; SameSite=Lax; Max-Age=2592000`
    );
  }
}
