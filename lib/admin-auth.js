import { createHash, createHmac, timingSafeEqual } from 'node:crypto';

const COOKIE = 'axion_admin';
const SESSION_SECONDS = 8 * 60 * 60;
const MIN_PASSWORD_LENGTH = 12;

/** Lists what is missing from the environment, for the function logs. */
export function adminConfigProblems() {
  const problems = ['ADMIN_PASSWORD', 'GITHUB_TOKEN'].filter((name) => !process.env[name]);
  const length = process.env.ADMIN_PASSWORD?.length ?? 0;
  if (length > 0 && length < MIN_PASSWORD_LENGTH) {
    problems.push(`ADMIN_PASSWORD of at least ${MIN_PASSWORD_LENGTH} characters`);
  }
  return problems;
}

export function isCorrectPassword(password) {
  const digest = (value) => createHash('sha256').update(value).digest();
  return (
    typeof password === 'string' &&
    timingSafeEqual(digest(password), digest(process.env.ADMIN_PASSWORD))
  );
}

export function sessionCookie() {
  const expires = String(Math.floor(Date.now() / 1000) + SESSION_SECONDS);
  return cookie(`${expires}.${sign(expires)}`, SESSION_SECONDS);
}

export function clearedCookie() {
  return cookie('', 0);
}

export function isSignedIn(request) {
  const value = (request.headers.get('cookie') ?? '')
    .split(/;\s*/)
    .find((part) => part.startsWith(`${COOKIE}=`))
    ?.slice(COOKIE.length + 1);
  const [expires, signature] = value?.split('.') ?? [];
  if (!expires || !signature) return false;

  const expected = Buffer.from(sign(expires));
  const actual = Buffer.from(signature);
  return (
    actual.length === expected.length &&
    timingSafeEqual(actual, expected) &&
    Number(expires) > Date.now() / 1000
  );
}

/** Keyed on both secrets, so changing either one signs everybody out. */
function sign(value) {
  const key = `${process.env.ADMIN_PASSWORD}\n${process.env.GITHUB_TOKEN}`;
  return createHmac('sha256', key).update(value).digest('hex');
}

/** SameSite=Strict keeps other sites from making requests with this session. */
function cookie(value, maxAge) {
  return `${COOKIE}=${value}; Path=/api/admin; Max-Age=${maxAge}; HttpOnly; Secure; SameSite=Strict`;
}

export function json(status, body, headers = {}) {
  return Response.json(body, { status, headers: { 'Cache-Control': 'no-store', ...headers } });
}
