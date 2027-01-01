import {
  adminConfigProblems,
  clearedCookie,
  isCorrectPassword,
  json,
  sessionCookie,
} from '../../lib/admin-auth.js';

/** Slows down password guessing. */
const FAILED_LOGIN_DELAY_MS = 1_000;

/** POST /api/admin/session: sign in with `{ password }`. */
export async function POST(request) {
  const problems = adminConfigProblems();
  if (problems.length > 0) {
    console.error(`admin: not configured (needs ${problems.join(', ')})`);
    return json(503, { error: 'The admin page is not set up yet. See the README.' });
  }

  const body = await request.json().catch(() => null);
  if (!isCorrectPassword(body?.password)) {
    await new Promise((resolve) => setTimeout(resolve, FAILED_LOGIN_DELAY_MS));
    return json(401, { error: 'That password is not right.' });
  }
  return json(200, { ok: true }, { 'Set-Cookie': sessionCookie() });
}

/** DELETE /api/admin/session: sign out. */
export function DELETE() {
  return json(200, { ok: true }, { 'Set-Cookie': clearedCookie() });
}
