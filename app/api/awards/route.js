import { addAwardFor, DataError, memberTotalsFor } from '../../../lib/data/index.js';
import { currentPerson } from '../../../lib/data/person.js';
import { memberByKey } from '../../../lib/members.ts';

/**
 * Club awards, read and saved.
 *
 * Only the coordinator (the app's owner) may save an award. Everybody may read
 * the saved totals so they stay visible when the test network resets.
 *
 * No response carries `Access-Control-Allow-Origin` (AGENTS.md rule 3). A
 * change is read only from a body sent as `application/json`; anything else is
 * refused with 415 before it is read.
 */
export const dynamic = 'force-dynamic';

const MEMBER_KEYS = new Set(['mina', 'ali', 'sam']);

/** @param {unknown} body @param {number} status */
function json(body, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store' },
  });
}

/** @param {unknown} error */
function refusal(error) {
  if (error instanceof DataError) return json({ problem: error.messageKey }, error.messageKey === 'error.saveUnconfirmed' ? 503 : 400);
  return json({ problem: 'error.saveFailed' }, 500);
}

/** @param {Request} request */
function sentAsJson(request) {
  return request.headers.get('content-type')?.split(';', 1)[0].trim().toLowerCase() === 'application/json';
}

export async function GET() {
  try {
    const person = await currentPerson();
    return json({ totals: await memberTotalsFor(person.id) });
  } catch (error) {
    return refusal(error);
  }
}

/** @param {Request} request */
export async function POST(request) {
  if (!sentAsJson(request)) return json({ problem: 'error.saveRefused' }, 415);
  /** @type {unknown} */
  let payload;
  try {
    payload = await request.json();
  } catch {
    return json({ problem: 'error.textMissing' }, 400);
  }
  const body = /** @type {{ member?: unknown, points?: unknown, service?: unknown }} */ (payload ?? {});
  try {
    const person = await currentPerson();
    if (person.role !== 'owner') return json({ problem: 'error.pointsNotCoordinator' }, 403);
    const memberKey = typeof body.member === 'string' ? body.member.trim().toLowerCase() : '';
    const member = MEMBER_KEYS.has(memberKey) ? memberByKey(memberKey) : undefined;
    if (member === undefined) throw new DataError('error.pointsMemberMissing');
    const award = await addAwardFor(
      person.id,
      { member: member.name, points: body.points, service: body.service },
      { name: person.name },
    );
    return json({ award: award ?? null }, award === undefined ? 200 : 201);
  } catch (error) {
    return refusal(error);
  }
}

export function OPTIONS() {
  return new Response(null, { status: 405, headers: { allow: 'GET, POST' } });
}
