//! Club Points Live: service hours for the volunteer club.
//!
//! The coordinator awards points to a member, one point is one hour, and anyone
//! can read a member's total without a wallet. Nothing moves in test XLM and no
//! money changes hands.
#![no_std]

use soroban_sdk::{contract, contracterror, contractimpl, contracttype, panic_with_error, Symbol, Vec};
use stellar_access::ownable;
use stellar_macros::only_owner;

#[cfg(test)]
mod test;

/// One day of ledgers: one closes about every five seconds.
const DAY: u32 = 17_280;
/// The life the constructor gives the contract, which the publish pays once.
const PUBLISH_KEEP: u32 = 14 * DAY;
/// A call tops the contract up only when this much or less is left...
const CONTRACT_TOP_UP_BELOW: u32 = 6 * DAY;
/// ...and then to this, so no call pays for more than a week of its life.
const CONTRACT_KEEP: u32 = 7 * DAY;
/// The same for a record a call writes: at 29 days left or less, back to 30.
const RECORD_TOP_UP_BELOW: u32 = 29 * DAY;
const RECORD_KEEP: u32 = 30 * DAY;

/// The most points one award can give.
pub const MAX_AWARD: u32 = 1_000_000;
/// The most points one member can hold.
pub const MAX_TOTAL: u32 = 100_000_000;

/// Every refusal this contract makes, numbered from 900 so that none reads as
/// the test money's or OpenZeppelin's.
#[contracterror]
#[derive(Copy, Clone, Debug, Eq, PartialEq, PartialOrd, Ord)]
#[repr(u32)]
pub enum Error {
    /// The award asked for zero points.
    PointsNotPositive = 900,
    /// The award asked for more than the most one award can give.
    TooManyPoints = 901,
    /// The member's total would go past the most one member can hold.
    TotalTooLarge = 902,
    /// The member's name is empty or longer than 32 characters.
    BadName = 903,
}

// Each key carries the app's own word, so none is one of OpenZeppelin's.
#[contracttype]
#[derive(Clone)]
enum DataKey {
    Members,
    Points(Symbol),
}

#[contract]
pub struct Points;

#[contractimpl]
impl Points {
    /// Runs once, when the contract is published: stores the coordinator and keeps it alive two weeks.
    pub fn __constructor(e: &Env, coordinator: soroban_sdk::Address) {
        ownable::set_owner(e, &coordinator);
        e.storage()
            .instance()
            .set(&DataKey::Members, &Vec::<Symbol>::new(e));
        e.storage().instance().extend_ttl(PUBLISH_KEEP, PUBLISH_KEEP);
    }

    /// Coordinator only: adds points to one member's total.
    #[only_owner]
    pub fn award(e: &Env, member: Symbol, points: u32) -> Result<u32, Error> {
        let length = member.len();
        if length == 0 || length > 32 {
            return Err(Error::BadName);
        }
        if points == 0 {
            return Err(Error::PointsNotPositive);
        }
        if points > MAX_AWARD {
            return Err(Error::TooManyPoints);
        }
        if e.storage().instance().has(&DataKey::Members) {
            let mut members: Vec<Symbol> = e.storage().instance().get(&DataKey::Members).unwrap();
            if !members.contains(&member) {
                members.push_back(member.clone());
                e.storage().instance().set(&DataKey::Members, &members);
            }
        }
        let key = DataKey::Points(member);
        let current: u32 = e.storage().persistent().get(&key).unwrap_or(0);
        let total = current.checked_add(points).ok_or(Error::TotalTooLarge)?;
        if total > MAX_TOTAL {
            return Err(Error::TotalTooLarge);
        }
        e.storage().persistent().set(&key, &total);
        e.storage()
            .persistent()
            .extend_ttl(&key, RECORD_TOP_UP_BELOW, RECORD_KEEP);
        e.storage()
            .instance()
            .extend_ttl(CONTRACT_TOP_UP_BELOW, CONTRACT_KEEP);
        Ok(total)
    }

    /// Anyone: a member's total, and 0 for a name that was never awarded.
    pub fn total(e: &Env, member: Symbol) -> u32 {
        e.storage()
            .persistent()
            .get(&DataKey::Points(member))
            .unwrap_or(0)
    }

    /// Anyone: every member's total, as (name, points) pairs in the order they were first awarded.
    pub fn totals(e: &Env) -> Vec<(Symbol, u32)> {
        let members: Vec<Symbol> = e
            .storage()
            .instance()
            .get(&DataKey::Members)
            .unwrap_or_else(|| Vec::new(e));
        let mut out = Vec::new(e);
        for member in members.iter() {
            let points = Self::total(e, member.clone());
            out.push_back((member, points));
        }
        out
    }
}
