'use client';

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type { ReactNode } from 'react';

import { Button } from '@/components/ui/button';
import { Field, FieldDescription, FieldError, FieldLabel } from '@/components/ui/field';
import { Input } from '@/components/ui/input';
import { Spinner } from '@/components/ui/spinner';

import { formatDecimal } from '../lib/format.js';
import { t } from '../lib/i18n/index.js';
import type { Locale } from '../lib/i18n/index.js';
import { CLUB_MEMBERS } from '../lib/members.ts';
import type { ClubMember } from '../lib/members.ts';
import { connectWallet, freighterStatus, insideTellopPreview } from '../lib/stellar/freighter.ts';
import type { ConnectResult } from '../lib/stellar/freighter.ts';
import { explorerContractUrl, explorerTxUrl, isAccountAddress } from '../lib/stellar/network.ts';
import type { StellarProblem } from '../lib/stellar/network.ts';
import { POINTS_MAX_AWARD, awardPoints, pointsTotals } from '../lib/stellar/points.ts';

import { callRefusalWords, problemWords } from './stellar-problems.ts';
import { walletAtLoad } from './wallet-at-load.ts';
import { waitView, watchChanges } from './wallet-wait.ts';
import type { ChangeWait } from './wallet-wait.ts';

/** What the page hands the form about the published contract. */
export type ContractInfo = {
  /** Published contract address, or `null` until Tellop publishes it. */
  readonly contractId: string | null;
  /** The coordinator's public testnet address, or `null` when it has not been set. */
  readonly coordinator: string | null;
};

type Wallet =
  | { readonly kind: 'checking' }
  | { readonly kind: 'preview' }
  | { readonly kind: 'missing' }
  | { readonly kind: 'ready'; readonly problem: StellarProblem | null }
  | { readonly kind: 'connecting' }
  | { readonly kind: 'wrong-network'; readonly address: string; readonly busy: boolean }
  | { readonly kind: 'connected'; readonly address: string };

type Totals =
  | { readonly kind: 'unpublished' }
  | { readonly kind: 'reading' }
  | { readonly kind: 'ready'; readonly byMember: ReadonlyMap<string, number>; readonly extra: readonly { readonly member: string; readonly points: number }[] }
  | { readonly kind: 'not-found'; readonly extra: readonly { readonly member: string; readonly points: number }[] }
  | { readonly kind: 'problem'; readonly reason: StellarProblem; readonly extra: readonly { readonly member: string; readonly points: number }[] };

type Outcome =
  | { readonly ok: true; readonly hash: string | null; readonly words: string }
  | { readonly ok: false; readonly words: string; readonly hash: string | null };

const MAX_NOTE = 120;

function shortAddress(address: string): string {
  return address.length <= 12 ? address : `${address.slice(0, 4)}…${address.slice(-4)}`;
}

function afterConnect(answer: ConnectResult): Wallet {
  if (answer.ok) return { kind: 'connected', address: answer.address };
  if (answer.reason === 'wrong-network') return { kind: 'wrong-network', address: answer.address, busy: false };
  if (answer.reason === 'wallet-missing') return { kind: 'missing' };
  if (answer.reason === 'open-in-browser') return { kind: 'preview' };
  return { kind: 'ready', problem: answer.reason };
}

function pointsUnit(points: number, locale: Locale): string {
  const key = points === 1 ? 'points.unitOne' : 'points.unit';
  return t(key, locale);
}

function useWait() {
  const [wait, setWait] = useState<ChangeWait | null>(null);
  const [watch] = useState(() => watchChanges(setWait));
  useEffect(() => {
    watch.start();
    return watch.stop;
  }, [watch]);
  return { wait, run: watch.run };
}

function WaitButton(props: {
  readonly wait: ChangeWait | null;
  readonly locale: Locale;
  readonly busy: boolean;
  readonly variant?: 'outline' | 'ghost';
  readonly onClick?: () => void;
  readonly type?: 'submit' | 'button';
  readonly className?: string;
  readonly children: ReactNode;
}) {
  const view = waitView(props.wait, props.locale);
  return (
    <div className="flex flex-col items-start">
      <Button
        className={props.className}
        disabled={props.busy}
        onClick={props.onClick}
        type={props.type ?? 'button'}
        variant={props.variant}
      >
        {view.working ? (
          <Spinner
            aria-hidden="true"
            aria-label={undefined}
            className="motion-reduce:animate-none"
            data-icon="inline-start"
            role={undefined}
          />
        ) : null}
        {view.step ?? props.children}
      </Button>
      <div aria-atomic="false" role="status">
        {view.lines.map((line) => (
          <p className="m-0 mt-2 text-sm text-muted-foreground" key={line}>
            {line}
          </p>
        ))}
      </div>
    </div>
  );
}

function OutcomeLine({ outcome, locale }: { readonly outcome: Outcome | null; readonly locale: Locale }) {
  if (outcome === null) return null;
  const link = outcome.hash !== null && !insideTellopPreview() ? explorerTxUrl(outcome.hash) : null;
  return (
    <div className="flex flex-col items-start gap-1">
      {outcome.ok ? (
        <p className="m-0 text-sm" role="status">
          {outcome.words}
        </p>
      ) : (
        <p className="m-0 text-sm text-destructive" role="alert">
          {outcome.words}
        </p>
      )}
      {link === null ? null : (
        <a className="text-sm underline underline-offset-4" href={link} rel="noopener noreferrer" target="_blank">
          {t('wallet.seeOnExplorer', locale)}
        </a>
      )}
    </div>
  );
}

function Header({ locale }: { readonly locale: Locale }) {
  return (
    <header className="mx-auto flex max-w-4xl flex-wrap items-center justify-between gap-x-4 gap-y-2 px-6 py-6 md:px-10" id="top">
      <span className="flex flex-wrap items-center gap-3">
        <span className="font-heading text-xl font-bold tracking-tight">{t('app.title', locale)}</span>
        <span className="rounded-full border border-dashed border-border px-3 py-1 text-xs font-medium text-muted-foreground">
          {t('points.badge', locale)}
        </span>
      </span>
      <span className="relative inline-flex">
        <span className="absolute inset-x-0 top-0 h-6 -rotate-3 bg-primary/20" />
        <span className="relative rotate-2 px-3 py-1 text-sm font-medium">{t('points.live', locale)}</span>
      </span>
    </header>
  );
}

function SavedExtra({
  extra,
  locale,
}: {
  readonly extra: readonly { readonly member: string; readonly points: number }[];
  readonly locale: Locale;
}) {
  if (extra.length === 0) return null;
  return (
    <div className="mt-5 rounded-lg border border-dashed border-border px-4 py-4">
      <p className="m-0 mb-2 text-sm text-muted-foreground">{t('points.storageExtra', locale)}</p>
      <ul className="m-0 flex list-none flex-col gap-1 p-0">
        {extra.map((row) => (
          <li className="flex items-baseline justify-between gap-4" key={row.member}>
            <span className="font-medium">{row.member}</span>
            <span className="tabular-nums">
              {formatDecimal(String(row.points), locale)} {pointsUnit(row.points, locale)}
            </span>
          </li>
        ))}
      </ul>
    </div>
  );
}

function TotalsSection({
  locale,
  totals,
  members,
}: {
  readonly locale: Locale;
  readonly totals: Totals;
  readonly members: readonly ClubMember[];
}) {
  return (
    <section className="mx-auto max-w-4xl px-6 pb-10 pt-6 md:px-10 md:pb-14 md:pt-10" id="totals">
      <div className="flex flex-wrap items-baseline justify-between gap-3">
        <h1 className="font-heading text-4xl font-bold tracking-tight md:text-6xl">{t('points.title', locale)}</h1>
        <span className="text-sm text-muted-foreground">{t('points.tagline', locale)}</span>
      </div>
      <p className="mt-3 text-sm text-muted-foreground">{t('points.sampleNote', locale)}</p>

      {totals.kind === 'unpublished' ? (
        <p className="mt-6 rounded-lg border border-dashed border-border px-4 py-4 text-sm text-muted-foreground">
          {t('points.notPublished', locale)}
        </p>
      ) : null}

      {totals.kind === 'reading' ? (
        <p className="mt-6 text-sm text-muted-foreground" role="status">
          {t('points.reading', locale)}
        </p>
      ) : null}

      {totals.kind === 'not-found' ? (
        <p className="mt-6 rounded-lg border border-dashed border-border px-4 py-4 text-sm text-muted-foreground" role="status">
          {t('points.contractGone', locale)}
        </p>
      ) : null}

      {totals.kind === 'problem' ? (
        <p className="mt-6 text-sm text-destructive" role="alert">
          {problemWords(totals.reason, locale)}
        </p>
      ) : null}

      <ul className="mt-6 divide-y divide-border">
        {members.map((member) => {
          const points = totals.kind === 'ready' ? (totals.byMember.get(member.symbol) ?? 0) : 0;
          return (
            <li className="flex items-baseline justify-between gap-4 py-4 md:py-5" key={member.key}>
              <span className="font-heading text-2xl font-semibold md:text-3xl">{member.name}</span>
              <span className="font-heading text-4xl font-bold tabular-nums md:text-5xl">
                {formatDecimal(String(points), locale)}{' '}
                <span className="text-base font-normal text-muted-foreground md:text-lg">{pointsUnit(points, locale)}</span>
              </span>
            </li>
          );
        })}
      </ul>

      {totals.kind === 'ready' ? <SavedExtra extra={totals.extra} locale={locale} /> : null}

      {totals.kind === 'problem' || totals.kind === 'not-found' ? <SavedExtra extra={totals.extra} locale={locale} /> : null}

      <p className="mt-5 border-t border-dashed border-border pt-4 text-sm text-muted-foreground">
        {t('points.updatedNote', locale)}
      </p>
    </section>
  );
}

function WalletPanel({
  locale,
  wallet,
  setWallet,
  connect,
  connectWait,
  busy,
}: {
  readonly locale: Locale;
  readonly wallet: Wallet;
  readonly setWallet: (wallet: Wallet) => void;
  readonly connect: () => Promise<void>;
  readonly connectWait: { readonly wait: ChangeWait | null };
  readonly busy: boolean;
}) {
  return (
    <div className="mt-6 rounded-lg border border-border bg-background px-4 py-4" data-stellar-wallet-panel="">
      {wallet.kind === 'checking' ? (
        <p className="m-0 text-sm text-muted-foreground" role="status">
          {t('wallet.checking', locale)}
        </p>
      ) : null}
      {wallet.kind === 'preview' ? <p className="m-0 text-sm">{problemWords('open-in-browser', locale)}</p> : null}
      {wallet.kind === 'missing' ? (
        <div className="flex flex-col items-start gap-2">
          <p className="m-0 text-sm">{problemWords('wallet-missing', locale)}</p>
          <div className="flex flex-wrap items-center gap-4">
            <Button disabled>{t('wallet.connect', locale)}</Button>
            <a className="text-sm underline underline-offset-4" href="https://varialwallet.com/" rel="noopener noreferrer" target="_blank">
              {t('wallet.getFreighter', locale)}
            </a>
          </div>
        </div>
      ) : null}
      {wallet.kind === 'ready' || wallet.kind === 'connecting' ? (
        <div className="flex flex-col items-start gap-2">
          {wallet.kind === 'ready' && wallet.problem !== null ? (
            <p className="m-0 text-sm text-destructive" role="alert">
              {problemWords(wallet.problem, locale)}
            </p>
          ) : null}
          <WaitButton busy={wallet.kind === 'connecting' || busy} locale={locale} onClick={() => void connect()} wait={connectWait.wait}>
            {t('wallet.connect', locale)}
          </WaitButton>
        </div>
      ) : null}
      {wallet.kind === 'wrong-network' ? (
        <div className="flex flex-col items-start gap-2">
          <p className="m-0 text-sm text-muted-foreground" title={wallet.address}>
            {t('wallet.address', locale)}: {shortAddress(wallet.address)}
          </p>
          <p className="m-0 text-sm" role="alert">
            {t('wallet.wrongNetwork', locale)}
          </p>
          <WaitButton busy={wallet.busy || busy} locale={locale} onClick={() => void connect()} variant="outline" wait={connectWait.wait}>
            {t('wallet.checkAgain', locale)}
          </WaitButton>
        </div>
      ) : null}
      {wallet.kind === 'connected' ? (
        <p className="m-0 text-sm text-muted-foreground" title={wallet.address}>
          {t('wallet.address', locale)}: {shortAddress(wallet.address)}
        </p>
      ) : null}
    </div>
  );
}

function AwardForm({
  locale,
  contract,
  wallet,
  onAwarded,
}: {
  readonly locale: Locale;
  readonly contract: ContractInfo;
  readonly wallet: Wallet;
  readonly onAwarded: (award: { readonly member: string; readonly points: number; readonly service: string }) => void;
}) {
  const [memberKey, setMemberKey] = useState<string>(CLUB_MEMBERS[0]?.key ?? 'mina');
  const [points, setPoints] = useState(4);
  const [service, setService] = useState('');
  const [noteProblem, setNoteProblem] = useState<string | null>(null);
  const [outcome, setOutcome] = useState<Outcome | null>(null);
  const [busy, setBusy] = useState(false);
  const { wait, run } = useWait();
  const selected = CLUB_MEMBERS.find((member) => member.key === memberKey) ?? CLUB_MEMBERS[0]!;
  const contractId = contract.contractId;
  const coordinator = contract.coordinator;
  const connected = wallet.kind === 'connected' ? wallet.address : null;

  const stepPoints = (delta: number) => {
    setOutcome(null);
    setPoints((current) => Math.min(POINTS_MAX_AWARD, Math.max(1, current + delta)));
  };

  const submit = async () => {
    if (busy) return;
    setOutcome(null);
    const cleanNote = service.trim();
    if (cleanNote.length > MAX_NOTE) {
      setNoteProblem(t('error.pointsServiceTooLong', locale));
      return;
    }
    setNoteProblem(null);
    if (contractId === null || coordinator === null) return;
    if (connected === null) {
      setOutcome({ ok: false, words: problemWords('wallet-missing', locale), hash: null });
      return;
    }
    if (connected !== coordinator) {
      setOutcome({ ok: false, words: t('points.notCoordinator', locale), hash: null });
      return;
    }
    const result = await run(async (onStage): Promise<Outcome> => {
      onStage('preparing');
      const answer = await awardPoints(contractId, connected, selected.symbol, points);
      if (answer.ok) {
        onStage('sending');
        return {
          ok: true,
          hash: answer.hash ?? null,
          words: t('points.awarded', locale, { points: formatDecimal(String(points), locale), member: selected.name }),
        };
      }
      if (answer.reason === 'call-refused') {
        return { ok: false, words: callRefusalWords((answer as { code?: number }).code, locale), hash: null };
      }
      return { ok: false, words: problemWords(answer.reason, locale), hash: null };
    }, setBusy);
    setOutcome(result);
    if (result.ok) {
      onAwarded({ member: selected.symbol, points, service: cleanNote });
      setService('');
    }
  };

  if (contractId === null) {
    return (
      <div className="mt-8 flex flex-col gap-2">
        <p className="m-0 text-sm text-muted-foreground" role="status">
          {t('points.notPublished', locale)}
        </p>
      </div>
    );
  }

  if (coordinator === null) {
    return (
      <div className="mt-8 flex flex-col gap-2">
        <p className="m-0 text-sm text-muted-foreground" role="status">
          {t('points.waitingCoordinator', locale)}
        </p>
      </div>
    );
  }

  if (connected !== null && connected !== coordinator) {
    return (
      <div className="mt-8 flex flex-col gap-2">
        <p className="m-0 text-sm text-muted-foreground" role="status">
          {t('points.notCoordinator', locale)}
        </p>
      </div>
    );
  }

  return (
    <div className="mt-8 flex flex-col gap-2">
      <span className="text-sm font-medium text-muted-foreground">{t('points.memberLabel', locale)}</span>
      <div className="flex flex-wrap gap-2">
        {CLUB_MEMBERS.map((member) => {
          const active = member.key === selected.key;
          return (
            <Button
              aria-pressed={active}
              className={cnClass(active)}
              key={member.key}
              onClick={() => {
                setMemberKey(member.key);
                setOutcome(null);
              }}
              type="button"
              variant={active ? 'default' : 'ghost'}
            >
              {member.name}
            </Button>
          );
        })}
      </div>

      <span className="mt-2 text-sm font-medium text-muted-foreground">{t('points.pointsLabel', locale)}</span>
      <div className="flex items-center justify-between gap-4 rounded-lg border border-border bg-background px-4 py-2">
        <Button
          aria-label={t('points.minus', locale)}
          className="min-h-11 min-w-11 text-lg font-semibold text-muted-foreground hover:text-foreground"
          disabled={busy || points <= 1}
          onClick={() => stepPoints(-1)}
          type="button"
          variant="ghost"
        >
          −
        </Button>
        <span className="text-2xl font-semibold tabular-nums" data-points-value="">
          {points}
        </span>
        <Button
          aria-label={t('points.plus', locale)}
          className="min-h-11 min-w-11 text-lg font-semibold text-muted-foreground hover:text-foreground"
          disabled={busy || points >= POINTS_MAX_AWARD}
          onClick={() => stepPoints(1)}
          type="button"
          variant="ghost"
        >
          +
        </Button>
      </div>

      <Field className="mt-2" data-invalid={noteProblem !== null}>
        <FieldLabel htmlFor="award-service-note">{t('points.serviceLabel', locale)}</FieldLabel>
        <Input
          aria-invalid={noteProblem !== null}
          disabled={busy}
          id="award-service-note"
          maxLength={MAX_NOTE}
          onChange={(event) => setService(event.target.value)}
          placeholder={t('points.servicePlaceholder', locale)}
          value={service}
        />
        {noteProblem === null ? null : <FieldError>{noteProblem}</FieldError>}
      </Field>

      <div className="mt-4 border-t border-dashed border-border pt-5">
        <p className="m-0 mb-3 text-sm text-muted-foreground">
          {t('points.terms', locale, {
            points: `${formatDecimal(String(points), locale)} ${pointsUnit(points, locale)}`,
            member: selected.name,
          })}
        </p>
        {connected === null ? (
          <p className="m-0 mb-3 text-sm text-muted-foreground">{t('points.walletHint', locale)}</p>
        ) : null}
        <WaitButton
          busy={busy || connected === null}
          className="min-h-11 w-full text-lg font-semibold"
          locale={locale}
          onClick={() => void submit()}
          type="button"
          wait={wait}
        >
          {t('points.awardAction', locale)}
        </WaitButton>
        <OutcomeLine locale={locale} outcome={outcome} />
      </div>
    </div>
  );
}

function cnClass(active: boolean): string {
  return active
    ? 'min-h-11 rounded-lg bg-primary px-5 py-3 text-base font-semibold text-primary-foreground hover:bg-primary/90'
    : 'min-h-11 rounded-lg border border-border px-5 py-3 text-base hover:bg-muted';
}

function Footer({ locale, contract }: { readonly locale: Locale; readonly contract: ContractInfo }) {
  const contractLink =
    contract.contractId !== null && !insideTellopPreview() ? explorerContractUrl(contract.contractId) : null;
  return (
    <footer className="border-t border-dashed border-border">
      <div className="mx-auto flex max-w-4xl flex-col gap-2 px-6 py-10 md:px-10">
        <span className="font-heading text-xl font-bold tracking-tight">{t('app.title', locale)}</span>
        <p className="m-0 text-sm text-muted-foreground">{t('points.footerTagline', locale)}</p>
        <p className="m-0 text-sm text-muted-foreground">{t('points.footerTestMoney', locale)}</p>
        <div className="mt-2 flex flex-wrap gap-4 text-sm font-medium">
          <a className="inline-flex min-h-11 items-center hover:text-primary" href="#totals">
            {t('points.footerHowTo', locale)}
          </a>
          {contractLink === null ? (
            <span className="inline-flex min-h-11 items-center text-muted-foreground">{t('points.footerCoordinator', locale)}</span>
          ) : (
            <a className="inline-flex min-h-11 items-center hover:text-primary" href={contractLink} rel="noopener noreferrer" target="_blank">
              {t('points.footerCoordinator', locale)}
            </a>
          )}
          <span className="inline-flex min-h-11 items-center text-muted-foreground">{t('points.footerUpdates', locale)}</span>
        </div>
      </div>
    </footer>
  );
}

export function PointsBoard({
  locale,
  contract,
  personRole,
  preview,
  savedTotals,
}: {
  readonly locale: Locale;
  readonly contract: ContractInfo;
  readonly personRole: 'owner' | 'member' | 'viewer' | 'helper';
  readonly preview: boolean;
  readonly savedTotals: readonly { readonly member: string; readonly points: number }[];
}) {
  const [wallet, setWallet] = useState<Wallet>({ kind: 'checking' });
  const [totals, setTotals] = useState<Totals>(
    contract.contractId === null ? { kind: 'unpublished' } : { kind: 'reading' },
  );
  const [busy, setBusy] = useState(false);
  const [saved, setSaved] = useState<readonly { readonly member: string; readonly points: number }[]>(
    savedTotals.filter((row) => row.points > 0),
  );
  const connectWait = useWait();
  const turn = useRef(0);
  const canAward = personRole === 'owner';

  const readTotals = useCallback(
    (keep: boolean) => {
      if (contract.contractId === null) {
        setTotals({ kind: 'unpublished' });
        return;
      }
      const asked = contract.contractId;
      turn.current += 1;
      const mine = turn.current;
      if (!keep) setTotals({ kind: 'reading' });
      void pointsTotals(asked).then((answer) => {
        if (mine !== turn.current) return;
        if (!answer.ok) {
          if (answer.reason === 'contract-not-found') setTotals({ kind: 'not-found', extra: saved });
          else setTotals({ kind: 'problem', reason: answer.reason, extra: saved });
          return;
        }
        const byMember = new Map<string, number>();
        for (const row of answer.totals) byMember.set(row.member, row.points);
        const onChain = new Set(byMember.keys());
        const extra = saved.filter((row) => !onChain.has(row.member));
        setTotals({ kind: 'ready', byMember, extra });
      });
    },
    [contract.contractId, saved],
  );

  useEffect(() => {
    readTotals(false);
  }, [readTotals]);

  const recordAward = useCallback((award: { readonly member: string; readonly points: number; readonly service: string }) => {
    void fetch('/api/awards', {
      body: JSON.stringify(award),
      headers: { 'content-type': 'application/json' },
      method: 'POST',
    }).catch(() => undefined);
    setSaved((current) => {
      const found = current.find((row) => row.member === award.member);
      if (found === undefined) return [...current, { member: award.member, points: award.points }];
      return current.map((row) =>
        row.member === award.member ? { member: row.member, points: row.points + award.points } : row,
      );
    });
    readTotals(true);
  }, [readTotals]);

  useEffect(() => {
    if (insideTellopPreview()) {
      setWallet({ kind: 'preview' });
      return undefined;
    }
    let wanted = true;
    void freighterStatus().then((status) => {
      if (!wanted) return;
      const next = walletAtLoad(status);
      setWallet(next);
    });
    return () => {
      wanted = false;
    };
  }, []);

  const connect = async () => {
    setWallet(wallet.kind === 'wrong-network' ? { ...wallet, busy: true } : { kind: 'connecting' });
    const answer = await connectWait.run((onStage) => {
      onStage('connecting');
      return connectWallet();
    });
    setWallet(afterConnect(answer));
  };

  const members = useMemo(() => CLUB_MEMBERS, []);

  return (
    <main className="min-h-full overflow-x-clip bg-background font-sans text-foreground">
      {preview ? (
        <div className="mx-auto max-w-4xl px-6 pt-4 md:px-10">
          <a className="text-sm underline underline-offset-4" href="/.tellop/door/as">
            {t('points.previewBack', locale)}
          </a>
        </div>
      ) : null}
      <Header locale={locale} />
      <TotalsSection locale={locale} members={members} totals={totals} />
      {canAward ? (
        <section className="mx-auto max-w-4xl px-6 pb-16 md:px-10 md:pb-24">
          <div className="relative bg-card p-6 md:p-10">
            <span className="absolute -top-3 left-8 h-6 w-24 -rotate-2 bg-primary/20" />
            <h2 className="font-heading text-2xl font-bold md:text-3xl">{t('points.awardTitle', locale)}</h2>
            <WalletPanel
              busy={busy}
              connect={connect}
              connectWait={connectWait}
              locale={locale}
              setWallet={setWallet}
              wallet={wallet}
            />
            <AwardForm
              contract={contract}
              locale={locale}
              onAwarded={recordAward}
              wallet={wallet}
            />
          </div>
        </section>
      ) : null}
      <Footer contract={contract} locale={locale} />
    </main>
  );
}
