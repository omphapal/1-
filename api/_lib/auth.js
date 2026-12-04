import { createHash } from 'node:crypto';
import bcrypt from 'bcryptjs';
import { SignJWT, jwtVerify } from 'jose';

const cookieName = 'onepercent_session';
const sessionLifetimeSeconds = 8 * 60 * 60;

function authConfig() {
  const email = process.env.ADMIN_EMAIL?.trim().toLowerCase();
  const passwordHash = process.env.ADMIN_PASSWORD_HASH;
  const sessionSecret = process.env.SESSION_SECRET;
  if (!email || !passwordHash || !sessionSecret || sessionSecret.length < 32) {
    throw new Error('ADMIN_EMAIL, ADMIN_PASSWORD_HASH, and a 32-character SESSION_SECRET are required.');
  }
  return { email, passwordHash, key: new TextEncoder().encode(sessionSecret) };
}

function getCookie(request) {
  const header = request.headers.cookie;
  if (typeof header !== 'string') return null;
  const cookie = header.split(';').map((part) => part.trim()).find((part) => part.startsWith(`${cookieName}=`));
  return cookie ? decodeURIComponent(cookie.slice(cookieName.length + 1)) : null;
}

export async function createSession(response, email) {
  const { key } = authConfig();
  const token = await new SignJWT({ email })
    .setProtectedHeader({ alg: 'HS256' })
    .setIssuer('onepercent-os')
    .setAudience('onepercent-os')
    .setSubject(email)
    .setIssuedAt()
    .setExpirationTime(`${sessionLifetimeSeconds}s`)
    .sign(key);
  const secure = process.env.NODE_ENV === 'production' || Boolean(process.env.VERCEL);
  response.setHeader('set-cookie', `${cookieName}=${encodeURIComponent(token)}; Path=/; HttpOnly; SameSite=Strict; Max-Age=${sessionLifetimeSeconds}${secure ? '; Secure' : ''}`);
}

export async function readSession(request) {
  const { email, key } = authConfig();
  const token = getCookie(request);
  if (!token) return null;
  try {
    const { payload } = await jwtVerify(token, key, {
      algorithms: ['HS256'],
      issuer: 'onepercent-os',
      audience: 'onepercent-os',
    });
    return payload.sub === email && payload.email === email ? { email } : null;
  } catch {
    return null;
  }
}

export function clearSession(response) {
  const secure = process.env.NODE_ENV === 'production' || Boolean(process.env.VERCEL);
  response.setHeader('set-cookie', `${cookieName}=; Path=/; HttpOnly; SameSite=Strict; Max-Age=0${secure ? '; Secure' : ''}`);
}

export async function verifyPassword(emailInput, passwordInput) {
  const { email, passwordHash } = authConfig();
  if (typeof emailInput !== 'string' || typeof passwordInput !== 'string') return null;
  if (Buffer.byteLength(passwordInput) > 72) return null;
  const matches = await bcrypt.compare(passwordInput, passwordHash);
  return emailInput.trim().toLowerCase() === email && matches ? email : null;
}

export function clientIpHash(request) {
  const forwarded = request.headers['x-forwarded-for'];
  const ip = (Array.isArray(forwarded) ? forwarded[0] : forwarded)?.split(',')[0]?.trim()
    || request.socket?.remoteAddress
    || 'unknown';
  return createHash('sha256').update(ip).digest('hex');
}
