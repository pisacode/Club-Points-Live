/**
 * This app's `points` contract: one member's total, every member's totals, and
 * the coordinator's award.
 *
 *  - {@link pointsTotal} reads one member's total from the contract, nothing
 *    signed and nothing changed.
 *  - {@link pointsTotals} reads every member the contract knows as (name,
 *    points) pairs.
 *  - {@link awardPoints} prepares the coordinator's award for the connected
 *    wallet (which must be the coordinator the contract was published with),
 *    has the wallet sign it, and sends it.
 *
 * A contract's own refusal comes back as `call-refused` with its number in
 * `code`. The three numbers this contract uses are named in
 * `app/stellar-problems.ts` and in `lib/i18n/locales/`.
 */

import { prepareCall, readContract, sendCall } from './contract.ts';
import { signWithWallet } from './freighter.ts';

/** The most points one award can give, and the most one member can hold: the contract's own limits. */
export const POINTS_MAX_AWARD = 1_000_000;
export const POINTS_MAX_TOTAL = 100_000_000;

/** This contract's own refusal numbers. The test money's are 1-15 and OpenZeppelin's start at 100. */
export const POINTS_ERRORS = Object.freeze({
  pointsNotPositive: 900,
  tooManyPoints: 901,
  totalTooLarge: 902,
  badName: 903,
} as const);

export type PointsErrorName = keyof typeof POINTS_ERRORS;

export type PointsTotal = { readonly member: string; readonly points: number };

/** The contract's own refusal's name for a number, or `undefined` for any other number. */
export function pointsErrorName(code: unknown): PointsErrorName | undefined {
  for (const [name, number] of Object.entries(POINTS_ERRORS)) {
    if (number === code) return name as PointsErrorName;
  }
  return undefined;
}

/** One member's total, as whole points; a member the contract never saw is 0. */
export async function pointsTotal(contractId: string, member: string) {
  const reading = await readContract(contractId, 'total', [{ type: 'symbol', value: member }]);
  if (!reading.ok) return reading;
  if (typeof reading.value !== 'number' || !Number.isInteger(reading.value) || reading.value < 0) {
    return { ok: false, reason: 'unexpected-answer' } as const;
  }
  return { ok: true, points: reading.value } as const;
}

/** Every member the contract holds, as { member, points } pairs. */
export async function pointsTotals(contractId: string) {
  const reading = await readContract(contractId, 'totals', []);
  if (!reading.ok) return reading;
  if (!Array.isArray(reading.value)) return { ok: false, reason: 'unexpected-answer' } as const;
  const totals: PointsTotal[] = [];
  for (const row of reading.value) {
    if (!Array.isArray(row) || row.length !== 2) return { ok: false, reason: 'unexpected-answer' } as const;
    const [member, points] = row;
    if (
      typeof member !== 'string' ||
      member.length === 0 ||
      typeof points !== 'number' ||
      !Number.isInteger(points) ||
      points < 0
    ) {
      return { ok: false, reason: 'unexpected-answer' } as const;
    }
    totals.push({ member, points });
  }
  return { ok: true, totals } as const;
}

/** The coordinator awards `member` `points` hours: prepared, signed in the coordinator's wallet, sent. */
export async function awardPoints(contractId: string, coordinator: string, member: string, points: number) {
  const prepared = await prepareCall(
    contractId,
    'award',
    [
      { type: 'symbol', value: member },
      { type: 'u32', value: String(points) },
    ],
    coordinator,
  );
  if (!prepared.ok) return prepared;
  const signed = await signWithWallet(prepared.xdr, coordinator);
  if (!signed.ok) return signed;
  return sendCall(signed.signedXdr);
}
