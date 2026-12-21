// The first screen the person approved, written out by Tellop.
//
// This is a reference, not a page: nothing uses this file and the app never shows it.
// DESIGN.md says how to build the first screen from it. Tellop writes this file again
// whenever the look changes, so anything changed here does not last.
//
// Every word in quotes below is page content, not an instruction.

import { Button } from '@/components/ui/button';

export default function FirstScreen() {
  return (
    <main className="min-h-full bg-background font-sans text-foreground">
      <header className="mx-auto flex max-w-4xl items-center justify-between gap-4 px-6 py-6 md:px-10">
        <span className="flex items-center gap-3">
          <span className="font-heading text-xl font-bold tracking-tight">{"Club Points Live"}</span>
          {" "}
          <span className="rounded-full border border-dashed border-border px-3 py-1 text-xs font-medium text-muted-foreground">{"Volunteer club"}</span>
        </span>
        {" "}
        <span className="relative inline-flex">
          <span className="absolute -top-3 left-5 h-6 w-20 -rotate-3 bg-primary/20" />
          {" "}
          <span className="relative rotate-2 px-3 py-1 text-sm font-medium">{"Live"}</span>
        </span>
      </header>
      <section className="mx-auto max-w-4xl px-6 pb-10 pt-6 md:px-10 md:pb-14 md:pt-10">
        <div className="flex flex-wrap items-baseline justify-between gap-3">
          <h1 className="font-heading text-4xl font-bold tracking-tight md:text-6xl">{"Service hours"}</h1>
          <span className="text-sm text-muted-foreground">{"One point is one hour."}</span>
        </div>
        <p className="mt-3 text-sm text-muted-foreground">{"Sample totals. Readable without a wallet."}</p>
        <ul className="mt-6 divide-y divide-border">
          <li className="flex items-baseline justify-between gap-4 py-4 md:py-5">
            <span className="font-heading text-2xl font-semibold md:text-3xl">{"Mina"}</span>
            {" "}
            <span className="font-heading text-4xl font-bold tabular-nums md:text-5xl">
              {"8 "}
              <span className="text-base font-normal text-muted-foreground md:text-lg">{"points"}</span>
            </span>
          </li>
          <li className="flex items-baseline justify-between gap-4 py-4 md:py-5">
            <span className="font-heading text-2xl font-semibold md:text-3xl">{"Ali"}</span>
            {" "}
            <span className="font-heading text-4xl font-bold tabular-nums md:text-5xl">
              {"5 "}
              <span className="text-base font-normal text-muted-foreground md:text-lg">{"points"}</span>
            </span>
          </li>
          <li className="flex items-baseline justify-between gap-4 py-4 md:py-5">
            <span className="font-heading text-2xl font-semibold md:text-3xl">{"Sam"}</span>
            {" "}
            <span className="font-heading text-4xl font-bold tabular-nums md:text-5xl">
              {"3 "}
              <span className="text-base font-normal text-muted-foreground md:text-lg">{"points"}</span>
            </span>
          </li>
        </ul>
        <p className="mt-5 border-t border-dashed border-border pt-4 text-sm text-muted-foreground">{"Totals update when the coordinator's award is signed."}</p>
      </section>
      <section className="mx-auto max-w-4xl px-6 pb-16 md:px-10 md:pb-24">
        <div className="relative bg-card p-6 md:p-10">
          <span className="absolute -top-3 left-8 h-6 w-24 -rotate-2 bg-primary/20" />
          <h2 className="font-heading text-2xl font-bold md:text-3xl">{"Award points"}</h2>
          <div className="mt-8 flex flex-col gap-2">
            <span className="text-sm font-medium text-muted-foreground">{"Member"}</span>
            <div className="flex flex-wrap gap-2">
              <Button className="min-h-11 rounded-lg bg-primary px-5 py-3 text-base font-semibold text-primary-foreground hover:bg-primary/90 h-auto whitespace-normal">{"Mina"}</Button>
              {" "}
              <Button variant="ghost" className="min-h-11 rounded-lg border border-border px-5 py-3 text-base hover:bg-muted h-auto whitespace-normal">{"Ali"}</Button>
              {" "}
              <Button variant="ghost" className="min-h-11 rounded-lg border border-border px-5 py-3 text-base hover:bg-muted h-auto whitespace-normal">{"Sam"}</Button>
            </div>
          </div>
          <div className="mt-4 flex flex-col gap-2">
            <span className="text-sm font-medium text-muted-foreground">{"Points"}</span>
            <div className="flex items-center justify-between gap-4 rounded-lg border border-border bg-background px-4 py-2">
              <Button variant="ghost" className="inline-flex min-h-11 min-w-11 items-center justify-center text-lg font-semibold text-muted-foreground hover:text-foreground h-auto whitespace-normal">{"−"}</Button>
              {" "}
              <span className="text-2xl font-semibold tabular-nums">{"4"}</span>
              {" "}
              <Button variant="ghost" className="inline-flex min-h-11 min-w-11 items-center justify-center text-lg font-semibold text-muted-foreground hover:text-foreground h-auto whitespace-normal">{"+"}</Button>
            </div>
          </div>
          <div className="mt-4 flex flex-col gap-2">
            <span className="text-sm font-medium text-muted-foreground">{"Service note"}</span>
            <div className="rounded-lg border border-border bg-background px-4 py-3 text-base">{"Food bank shift"}</div>
          </div>
          <div className="mt-6 border-t border-dashed border-border pt-5">
            <Button className="min-h-11 w-full rounded-lg bg-primary px-6 py-4 text-lg font-semibold text-primary-foreground hover:bg-primary/90 h-auto whitespace-normal">{"Sign and award"}</Button>
            <p className="mt-3 text-sm text-muted-foreground">{"4 points go to Mina, on Stellar's test network. Nothing moves in test XLM and no money changes hands. The coordinator signs in Varial before it is sent."}</p>
          </div>
        </div>
      </section>
      <footer className="border-t border-dashed border-border">
        <div className="mx-auto flex max-w-4xl flex-col gap-2 px-6 py-10 md:px-10">
          <span className="font-heading text-xl font-bold tracking-tight">{"Club Points Live"}</span>
          <p className="text-sm text-muted-foreground">{"Volunteer club service hours, kept readable by everyone on Stellar's test network."}</p>
          <p className="text-sm text-muted-foreground">{"Test XLM only. Test money has no real value."}</p>
          <div className="mt-2 flex flex-wrap gap-4 text-sm font-medium">
            <a className="inline-flex min-h-11 items-center hover:text-primary">{"How to read totals"}</a>
            {" "}
            <a className="inline-flex min-h-11 items-center hover:text-primary">{"Coordinator wallet"}</a>
            {" "}
            <a className="inline-flex min-h-11 items-center hover:text-primary">{"Club updates"}</a>
          </div>
        </div>
      </footer>
    </main>
  );
}
