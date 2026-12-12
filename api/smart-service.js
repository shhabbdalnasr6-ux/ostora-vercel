const OWNER_EMAIL = 'shhabbdalnasr6@gmail.com';
const FREE_LIMIT_PER_IP = 3;
const WINDOW_MS = 24 * 60 * 60 * 1000; // 24 ساعة

const ipStore = globalThis.__medadIpStore || new Map();
globalThis.__medadIpStore = ipStore;

function getClientIp(req) {
  const xff = req.headers && req.headers['x-forwarded-for'];
  if (typeof xff === 'string' && xff.trim().length > 0) {
    return xff.split(',')[0].trim();
  }
  const realIp = req.headers && req.headers['x-real-ip'];
  if (typeof realIp === 'string' && realIp.trim().length > 0) {
    return realIp.trim();
  }
  return (req.socket && req.socket.remoteAddress) || 'unknown';
}

function getIpUsage(ip) {
  const now = Date.now();
  const entry = ipStore.get(ip);
  if (!entry || now - entry.firstSeen > WINDOW_MS) {
    return { count: 0, firstSeen: now };
  }
  return entry;
}

export default async function handler(req, res) {
  if (req.method !== 'POST') {
    return res.status(405).json({ ok: false, error: 'الطريقة غير مسموحة.' });
  }

  const body = req.body || {};
  const email = String(body.email || '').trim().toLowerCase();

  if (email === OWNER_EMAIL) {
    return res.status(200).json({
      ok: true,
      owner: true,
      remaining: 999999,
      message: 'حساب المالك مفعّل.'
    });
  }

  const ip = getClientIp(req);
  const current = getIpUsage(ip);

  if (current.count >= FREE_LIMIT_PER_IP) {
    return res.status(429).json({
      ok: false,
      remaining: 0,
      error: 'تم استهلاك المحاولات المجانية المسموحة لهذه الشبكة. اختر باقة للمتابعة.'
    });
  }

  const nextEntry = {
    count: current.count + 1,
    firstSeen: current.firstSeen
  };
  ipStore.set(ip, nextEntry);

  return res.status(200).json({
    ok: true,
    ip: ip,
    used: nextEntry.count,
    remaining: FREE_LIMIT_PER_IP - nextEntry.count
  });
}
