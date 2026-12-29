import { test, beforeEach, afterEach } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { appLink, canonicalName, lookup, walletAction } from '../public/usernames/checkout.mjs';

const origin = 'https://uplinkmessenger.com';
const address = '0x' + 'ab'.repeat(20);
const nonce = '0x' + 'a3'.repeat(32);
const signature = '0x' + 'f2'.repeat(65);
const now = 1900000000000;
const deadline = now / 1000 + 90;
const expires = now + 600000;
const query = { name: ' @Alice.17 ', action: 'reserve' };
const challenge = { ok: true, nonce, deadline, chainId: 143 };
const confirmed = { dir: 'collectible', op: 'reserve', ok: true, name: 'alice.17', status: 'held', expires };
const available = { ok: true, name: 'alice.17', status: 'available' };
const original = globalThis.location;

beforeEach(t => {
  globalThis.location = { origin };
  t.mock.method(Date, 'now', () => now);
});
afterEach(() => {
  if (original === undefined) delete globalThis.location;
  else globalThis.location = original;
});

function portal(t, answers, options = {}) {
  const sent = [], requests = [];
  t.mock.method(globalThis, 'fetch', async (url, init) => {
    sent.push([url, JSON.parse(init.body)]);
    assert.equal(init.method, 'POST');
    assert.equal(init.credentials, 'omit');
    assert.equal(init.cache, 'no-store');
    assert.equal(init.redirect, 'error');
    assert.equal(init.mode, 'same-origin');
    assert.equal(init.headers['Content-Type'], 'application/json');
    assert.ok(!url.includes('?') && !url.includes('alice'));
    const next = answers.shift();
    assert.ok(next, 'unexpected network call ' + url);
    return { ok: next.ok, json: async () => next };
  });
  let signed = false;
  const provider = {
    request: async ({ method, params }) => {
      requests.push([method, params]);
      switch (method) {
        case 'eth_requestAccounts': return [address.toUpperCase().replace('0X', '0x')];
        case 'eth_chainId': return signed && options.switchChain ? '0x1' : options.chain || '0x8f';
        case 'eth_accounts': return signed && options.switchAccount ? ['0x' + 'ef'.repeat(20)] : [address];
        case 'eth_signTypedData_v4':
          signed = true;
          if (options.decline) throw Object.assign(Error('declined'), { code: 4001 });
          if (options.slow) Date.now.mock.mockImplementation(() => deadline * 1000);
          return options.signature ?? signature;
        default: throw Error('unexpected wallet call ' + method);
      }
    },
  };
  return { sent, requests, provider, run: (overrides = {}) => walletAction({ ...query, ...overrides, provider }) };
}

test('a lookup uses a same-origin POST body and opens Uplink through a fragment', async t => {
  const { sent, requests } = portal(t, [available]);
  assert.equal(canonicalName(' @@Alice.17  '), 'alice.17');
  assert.deepEqual(await lookup(query.name), { name: 'alice.17', status: 'available' });
  assert.deepEqual(sent, [['/usernames/lookup', { name: 'alice.17' }]]);
  assert.deepEqual(requests, []);
  assert.equal(appLink(query.name), origin + '/app/#reserve=alice.17');
  for (const bad of ['a', '_invalid', 'a..b', 'name?me', 'a@b', 'x'.repeat(21), 'üb3r', null]) {
    await assert.rejects(lookup(bad), /invalid/);
  }
  assert.equal(sent.length, 1);
});

test('tagged free handles never reach a collector lookup, an app link or the wallet', async t => {
  const { sent, run, requests } = portal(t, []);
  for (const name of ['@maya#1023', '  Maya#0021  ', '@@maya#9999']) {
    assert.throws(() => appLink(name), /tagged/);
    await assert.rejects(lookup(name), /tagged/);
    await assert.rejects(run({ name }), /tagged/);
  }
  assert.deepEqual(sent, []);
  assert.deepEqual(requests, []);
});

test('only a matching public lookup may determine availability', async t => {
  portal(t, [
    { ...available, status: 'priority' }, { ...available, status: 'busy' }, { ...available, status: 'taken' }, { ...available, status: 'protected' },
    { ...available, name: 'different' }, { ...available, status: 'held' }, { ok: false, err: 'limit' },
  ]);
  for (const state of ['priority', 'busy', 'taken', 'protected']) assert.equal((await lookup(query.name)).status, state);
  await assert.rejects(lookup(query.name), /down/);
  await assert.rejects(lookup(query.name), /down/);
  await assert.rejects(lookup(query.name), /limit/);
});

test('wallet signs the exact CheckoutProof domain and Reservation fields for ten minutes of holding', async t => {
  const { sent, requests, run } = portal(t, [{ ...challenge, domain: {}, action: 'cancel', name: 'other' }, confirmed]);
  assert.deepEqual(await run(), { name: 'alice.17', owner: address, status: 'held', expires });
  assert.deepEqual(sent, [
    ['/usernames/challenge', { name: 'alice.17', wallet: address, action: 'reserve' }],
    ['/usernames/confirm', { nonce, signature }],
  ]);
  const signs = requests.filter(([method]) => method === 'eth_signTypedData_v4');
  assert.equal(signs.length, 1);
  const [account, payload] = signs[0][1];
  assert.equal(account, address);
  assert.deepEqual(JSON.parse(payload), {
    primaryType: 'Reservation',
    domain: { name: 'Uplink username checkout', version: '1', chainId: 143 },
    message: { site: origin, action: 'reserve', username: '@alice.17', wallet: address, nonce, deadline },
    types: {
      EIP712Domain: [{ name: 'name', type: 'string' }, { name: 'version', type: 'string' }, { name: 'chainId', type: 'uint256' }],
      Reservation: [
        { name: 'site', type: 'string' }, { name: 'action', type: 'string' }, { name: 'username', type: 'string' },
        { name: 'wallet', type: 'address' }, { name: 'nonce', type: 'bytes32' }, { name: 'deadline', type: 'uint64' },
      ],
    },
  });
});

test('cancellation requires an independent signature for the selected wallet and action', async t => {
  const { run, sent, requests } = portal(t, [challenge, { ...available, dir: 'collectible', op: 'cancel' }]);
  await assert.rejects(run({ action: 'cancel', owner: '0x' + '00'.repeat(20) }), /account/);
  assert.deepEqual(sent, []);
  assert.deepEqual(await run({ action: 'cancel', owner: address }), { name: 'alice.17', status: 'available' });
  const [, payload] = requests.find(([method]) => method === 'eth_signTypedData_v4')[1];
  assert.equal(JSON.parse(payload).message.action, 'cancel');
  assert.equal(sent[0][1].action, 'cancel');
});

test('an unsupported wallet, origin, method or chain cannot request a proof', async t => {
  const { sent, requests, run } = portal(t, [], { chain: '0x279f' });
  await assert.rejects(walletAction({ ...query, provider: {} }), /wallet/);
  await assert.rejects(run({ action: 'transfer' }), /invalid/);
  await assert.rejects(run(), /chain/);
  globalThis.location.origin = 'https://example.org';
  await assert.rejects(run(), /origin/);
  assert.deepEqual(sent, []);
  assert.ok(requests.every(([method]) => method !== 'eth_signTypedData_v4'));
});

for (const [label, option, expected] of [
  ['rejected wallet signature', { decline: true }, { code: 4001 }],
  ['account switch', { switchAccount: true }, /account/],
  ['network switch', { switchChain: true }, /chain/],
  ['consent after expiry', { slow: true }, /expired/],
  ['malformed signature', { signature: '0x00' }, /signature/],
]) {
  test(label + ' sends no confirmation', async t => {
    const { sent, run } = portal(t, [challenge], option);
    await assert.rejects(run(), expected);
    assert.equal(sent.length, 1);
  });
}

test('a stale testnet or unpinned challenge cannot prompt a wallet on mainnet', async t => {
  const { requests, run } = portal(t, [{ ...challenge, chainId: 10143 }, { ok: true, nonce, deadline }]);
  await assert.rejects(run(), /disabled/);
  await assert.rejects(run(), /disabled/);
  assert.ok(requests.every(([method]) => method !== 'eth_signTypedData_v4'));
});

test('a malformed, expired or long-lived challenge never reaches the wallet', async t => {
  const { requests, run } = portal(t, [
    { ...challenge, nonce: '0x1234' }, { ...challenge, deadline: now / 1000 },
    { ...challenge, deadline: deadline + 10000 }, { ...challenge, deadline: String(deadline) },
  ]);
  await assert.rejects(run(), /signature/);
  for (let i = 0; i < 3; i++) await assert.rejects(run(), /expired/);
  assert.ok(requests.every(([method]) => method !== 'eth_signTypedData_v4'));
});

test('a stale or mismatched confirmation does not display an active hold', async t => {
  const cases = [{ name: 'other' }, { dir: 'wrong' }, { op: 'cancel' }, { status: 'available' }, { expires: now }, { expires: expires + 60000 }];
  const { run } = portal(t, cases.flatMap(value => [challenge, { ...confirmed, ...value }]));
  for (const _ of cases) await assert.rejects(run(), /uncertain/);
});

test('the portal uses local QR code generation with no input in the form URL', () => {
  const read = name => readFileSync(new URL('../public/usernames/' + name, import.meta.url), 'utf8');
  const html = read('index.html');
  assert.match(html, /<script src="\/pair\/qrcode.js"/);
  assert.match(html, /<form [^>]+method="post"/);
  assert.doesNotMatch(html, /<input [^>]*\bname=/);
  assert.match(read('portal.mjs'), /qr\.addData\(appLink\(current\.name\)\)/);
  assert.doesNotMatch(read('portal.mjs') + read('checkout.mjs'), /localStorage|sessionStorage|sendTransaction|personal_sign|innerHTML/);
});

test('early lookup offers the Uplink link without enabling a wallet action or submitting a hold', async t => {
  const { sent, requests } = portal(t, [{ ...available, status: 'priority' }, { ...available, status: 'protected' }]);
  const nodes = new Map();
  function getElementById(id) {
    if (!nodes.has(id)) nodes.set(id, {
      addEventListener(event, fn) { this[event] = fn; },
      setAttribute() {}, removeAttribute(key) { delete this[key]; }, querySelector() { return this; },
    });
    return nodes.get(id);
  }
  const originalDocument = globalThis.document;
  globalThis.document = { getElementById };
  t.after(() => {
    if (originalDocument === undefined) delete globalThis.document;
    else globalThis.document = originalDocument;
  });
  await import('../public/usernames/portal.mjs');
  getElementById('username').value = query.name;
  const search = () => getElementById('lookup').submit({ preventDefault() {} });
  await search();
  assert.equal(getElementById('approval').hidden, false);
  assert.equal(getElementById('wallet').hidden, true);
  assert.equal(getElementById('open').href, appLink('alice.17'));
  assert.match(getElementById('explain').textContent, /1 MON plus gas/);
  await search();
  assert.equal(getElementById('approval').hidden, true);
  assert.equal(getElementById('open').href, undefined);
  assert.equal(sent.length, 2);
  assert.deepEqual(requests, []);
});
