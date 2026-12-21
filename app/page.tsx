import { memberTotalsFor } from '../lib/data/index.js';
import { currentPerson } from '../lib/data/person.js';
import { getLocale } from '../lib/i18n/index.js';
import { isAccountAddress } from '../lib/stellar/network.ts';
import { loadContractRecord, loadContractValues } from '../lib/stellar/server.ts';

import { PointsBoard } from './points-board.tsx';

export const dynamic = 'force-dynamic';

export default async function Page() {
  const locale = getLocale();
  const person = await currentPerson();
  const record = await loadContractRecord('points');
  const values = await loadContractValues('points');
  const coordinatorValue = values.ok ? values.values.coordinator : undefined;
  const coordinator = isAccountAddress(coordinatorValue) ? coordinatorValue : null;
  const savedTotals = record.published ? await memberTotalsFor(person.id) : [];

  return (
    <PointsBoard
      contract={{
        contractId: record.published ? record.contractId : null,
        coordinator,
      }}
      locale={locale}
      personRole={person.role}
      preview={person.preview}
      savedTotals={savedTotals}
    />
  );
}
