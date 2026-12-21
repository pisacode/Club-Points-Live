/**
 * The club's three members: their display names and the contract's symbol for
 * each. Plain exported values, shared by the page, the form's choices and the
 * Stellar calls, so a name never has to be retyped or guessed.
 */

export type ClubMember = { readonly name: string; readonly symbol: string; readonly key: string };

/** Mina, Ali and Sam, in the order the first screen shows them. */
export const CLUB_MEMBERS: readonly ClubMember[] = Object.freeze([
  Object.freeze({ name: 'Mina', symbol: 'Mina', key: 'mina' }),
  Object.freeze({ name: 'Ali', symbol: 'Ali', key: 'ali' }),
  Object.freeze({ name: 'Sam', symbol: 'Sam', key: 'sam' }),
]);

/** The member whose contract symbol is `symbol`, or `undefined` for any other name. */
export function memberBySymbol(symbol: unknown): ClubMember | undefined {
  return CLUB_MEMBERS.find((member) => member.symbol === symbol);
}

/** The member whose key is `key`, or `undefined`. */
export function memberByKey(key: unknown): ClubMember | undefined {
  return CLUB_MEMBERS.find((member) => member.key === key);
}
