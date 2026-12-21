extern crate std;

use super::*;
use soroban_sdk::{
    testutils::Address as _, testutils::Deployer as _, testutils::EnvTestConfig,
    testutils::Ledger as _, Address, Env, Symbol,
};

/// A test environment that writes no snapshot files.
fn new_env() -> Env {
    Env::new_with_config(EnvTestConfig {
        capture_snapshot_at_drop: false,
    })
}

/// A contract owned by a fresh coordinator, then every signature mocked.
fn with_coordinator() -> (Env, Address, PointsClient<'static>) {
    let e = new_env();
    let coordinator = Address::generate(&e);
    // Registered first: a constructor that asked for a signature fails here, as at publish.
    let id = e.register(Points, PointsArgs::__constructor(&coordinator));
    e.mock_all_auths();
    let client = PointsClient::new(&e, &id);
    (e, coordinator, client)
}

fn name(e: &Env, text: &str) -> Symbol {
    Symbol::new(e, text)
}

#[test]
fn totals_start_at_zero() {
    let (e, _coordinator, points) = with_coordinator();
    assert_eq!(points.total(&name(&e, "Mina")), 0);
    assert_eq!(points.total(&name(&e, "Ali")), 0);
    assert_eq!(points.total(&name(&e, "Sam")), 0);
    assert_eq!(points.totals().len(), 0);
}

#[test]
fn the_coordinator_awards_one_point() {
    let (e, _coordinator, points) = with_coordinator();
    let mina = name(&e, "Mina");
    assert_eq!(points.award(&mina, &1), 1);
    assert_eq!(points.total(&mina), 1);
    assert_eq!(points.award(&mina, &4), 5);
    assert_eq!(points.total(&mina), 5);
    assert_eq!(points.total(&name(&e, "Ali")), 0);
}

#[test]
fn the_biggest_award_and_the_first_one_over_it() {
    let (e, _coordinator, points) = with_coordinator();
    let mina = name(&e, "Mina");
    assert_eq!(points.award(&mina, &MAX_AWARD), MAX_AWARD);
    assert_eq!(
        points.try_award(&mina, &(MAX_AWARD + 1)),
        Err(Ok(Error::TooManyPoints))
    );
    assert_eq!(points.total(&mina), MAX_AWARD);
}

#[test]
fn the_biggest_total_and_the_one_past_it() {
    let (e, _coordinator, points) = with_coordinator();
    let ali = name(&e, "Ali");
    let largest_award = MAX_AWARD;
    let awards = MAX_TOTAL / largest_award;
    for _ in 0..awards {
        points.award(&ali, &largest_award);
    }
    let rest = MAX_TOTAL - awards * largest_award;
    assert!(rest < largest_award);
    let total = if rest == 0 {
        points.total(&ali)
    } else {
        points.award(&ali, &rest)
    };
    assert_eq!(total, MAX_TOTAL);
    assert_eq!(points.total(&ali), MAX_TOTAL);
    // Anything after the limit is refused, and the total stays where it was.
    assert_eq!(points.try_award(&ali, &1), Err(Ok(Error::TotalTooLarge)));
    assert_eq!(points.total(&ali), MAX_TOTAL);
    // A different member can still be awarded.
    assert_eq!(points.award(&name(&e, "Sam"), &1), 1);
}

#[test]
fn zero_points_is_refused_and_the_total_stays() {
    let (e, _coordinator, points) = with_coordinator();
    let mina = name(&e, "Mina");
    points.award(&mina, &3);
    assert_eq!(
        points.try_award(&mina, &0),
        Err(Ok(Error::PointsNotPositive))
    );
    assert_eq!(points.total(&mina), 3);
}

#[test]
fn an_empty_name_is_refused() {
    let (e, _coordinator, points) = with_coordinator();
    assert_eq!(points.try_award(&name(&e, ""), &1), Err(Ok(Error::BadName)));
    // A symbol can hold at most 32 characters, so a 32-character name is the longest one there is.
    let longest = "a".repeat(32);
    assert_eq!(points.award(&name(&e, &longest), &1), 1);
    assert_eq!(points.total(&name(&e, &longest)), 1);
}

#[test]
fn only_the_coordinator_awards() {
    let e = new_env();
    let coordinator = Address::generate(&e);
    let id = e.register(Points, PointsArgs::__constructor(&coordinator));
    let points = PointsClient::new(&e, &id);
    // No signature mocked: the coordinator did not sign, so the call is refused.
    assert!(points.try_award(&name(&e, "Mina"), &1).is_err());
    assert_eq!(points.total(&name(&e, "Mina")), 0);
}

#[test]
fn the_constructor_needs_no_signature() {
    // Registered without mocking signatures: a constructor that asked for one would fail here.
    let e = new_env();
    let coordinator = Address::generate(&e);
    let id = e.register(Points, PointsArgs::__constructor(&coordinator));
    let points = PointsClient::new(&e, &id);
    assert_eq!(points.total(&name(&e, "Mina")), 0);
}

#[test]
fn totals_lists_each_member_once_in_order_and_keeps_their_points() {
    let (e, _coordinator, points) = with_coordinator();
    let mina = name(&e, "Mina");
    let ali = name(&e, "Ali");
    let sam = name(&e, "Sam");
    points.award(&mina, &4);
    points.award(&ali, &2);
    points.award(&mina, &1);
    let totals = points.totals();
    assert_eq!(totals.len(), 2);
    assert_eq!(totals.get(0), Some((mina.clone(), 5)));
    assert_eq!(totals.get(1), Some((ali.clone(), 2)));
    // A member who was never awarded is not listed, and reads as 0.
    assert_eq!(points.total(&sam), 0);
    points.award(&sam, &7);
    let totals = points.totals();
    assert_eq!(totals.len(), 3);
    assert_eq!(totals.get(2), Some((sam, 7)));
}

#[test]
fn no_call_pays_for_weeks_of_the_contracts_life() {
    let (e, _coordinator, points) = with_coordinator();
    let life = || e.deployer().get_contract_instance_ttl(&points.address);
    // The publish gave it two weeks.
    assert_eq!(life(), PUBLISH_KEEP);
    // A call right after the publish adds no life, so it pays no rent for it.
    points.award(&name(&e, "Mina"), &1);
    assert_eq!(life(), PUBLISH_KEEP);
    // A ledger more than six days left: still nothing added.
    e.ledger().set_sequence_number(PUBLISH_KEEP - CONTRACT_TOP_UP_BELOW - 1);
    points.award(&name(&e, "Mina"), &1);
    assert_eq!(life(), CONTRACT_TOP_UP_BELOW + 1);
    // Six days left: back to seven, and no more.
    e.ledger().set_sequence_number(PUBLISH_KEEP - CONTRACT_TOP_UP_BELOW);
    points.award(&name(&e, "Mina"), &1);
    assert_eq!(life(), CONTRACT_KEEP);
}

#[test]
fn the_biggest_award_cannot_be_beaten_by_a_u32_wrap() {
    let (e, _coordinator, points) = with_coordinator();
    let mina = name(&e, "Mina");
    points.award(&mina, &MAX_AWARD);
    // A number the contract never accepts cannot reach its sum.
    assert_eq!(
        points.try_award(&mina, &(u32::MAX)),
        Err(Ok(Error::TooManyPoints))
    );
    assert_eq!(points.total(&mina), MAX_AWARD);
}
