import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';

import { walletAtLoad } from '../app/wallet-at-load.ts';

const KIT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const read = (file) => readFileSync(path.join(KIT, file), 'utf8');
const ME = 'GDQERENWDDSQZS7R7WKHZI3BSOYMV3FSWR7TFUYFTKQ447PIX6NREOJM';

test('inside Tellop\u2019s preview the load answer is the preview, before anything the wallet says', () => {
  const source = read('app/wallet-at-load.ts');
  const body = source.slice(source.indexOf('export function walletAtLoad('));
  assert.ok(body.includes("if (insideTellopPreview()) return { kind: 'preview' };"), 'walletAtLoad does not answer the preview');
  assert.ok(body.indexOf('insideTellopPreview()') < body.indexOf('status.available'), 'walletAtLoad reads the wallet before it asks whether it is in the preview');
});

test('a wallet the person connected before shows as connected as the page loads, on the test network or not', () => {
  assert.deepEqual(walletAtLoad({ available: false }), { kind: 'missing' });
  assert.deepEqual(walletAtLoad({ available: true, connected: false }), { kind: 'ready', problem: null });
  assert.deepEqual(walletAtLoad({ available: true, connected: true, address: ME, network: 'testnet' }), { kind: 'connected', address: ME });
  assert.deepEqual(walletAtLoad({ available: true, connected: true, address: ME, network: 'other' }), {
    kind: 'wrong-network',
    address: ME,
    busy: false,
  });
});

function loadAnswer(file) {
  const source = read(file);
  const start = source.indexOf('void freighterStatus().then((status) => {');
  assert.ok(start >= 0, `${file} does not ask freighterStatus() as it loads`);
  const end = source.indexOf('\n    });', start);
  assert.ok(end > start, `${file}'s load answer was not read`);
  return source.slice(start, end);
}

for (const [file, reads] of [
  ['app/wallet-card.tsx', ['readBalance(next.address, false);']],
  ['app/wallet-panel.tsx', ['readBalance(next.address, false);', 'readGiven(next.address, false);']],
]) {
  test(`${file} keeps a wallet connected before connected as the page loads, and reads what it holds`, () => {
    const answer = loadAnswer(file);
    assert.ok(answer.includes('const next = walletAtLoad(status);'), `${file} does not read the load answer with walletAtLoad()`);
    assert.doesNotMatch(answer, /status\.available\s*\?/, `${file} still uses only whether Varial is here`);
    for (const call of reads) assert.ok(answer.includes(call), `${file} does not ${call} for a wallet connected before`);
    assert.equal(answer.includes('connectWallet('), false, `${file} asks Varial to connect before the person presses Connect`);
  });
}

test('the rulebook keeps a wallet connected before, and a page of the person’s own things asks for the wallet', () => {
  const rulebook = read('AGENTS.md').replace(/\s+/g, ' ');
  for (const phrase of [
    'As a page loads, its one wallet call is `freighterStatus()`',
    '`walletAtLoad()`: a wallet connected before stays connected, and nothing else is asked of Varial before Connect.',
    "Until one is connected, a page of the person's own things asks for it, never says they have none.",
  ]) {
    assert.ok(rulebook.includes(phrase), `AGENTS.md no longer says: ${phrase}`);
  }
  assert.equal(rulebook.includes('uses only its `available`'), false, 'AGENTS.md still tells the page to forget a connected wallet');
});
