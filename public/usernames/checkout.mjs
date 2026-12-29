// Keep these fields and their order in sync with CheckoutProof in the relay.
// No server-supplied domain, types, remote endpoint or signable payload.
const site = 'https://uplinkmessenger.com';
const chainId = 143;
const states = new Set(['available', 'taken', 'busy', 'protected', 'priority']);

export class CheckoutError extends Error {}

export function canonicalName(value) {
  const name = typeof value === 'string' ? value.trim().toLowerCase().replace(/^@+/, '') : '';
  // A tagged handle identifies a person. It cannot serve as a collectible target.
  if (/#[0-9]{4}$/.test(name)) throw new CheckoutError('tagged');
  if (!/^[a-z0-9][a-z0-9._]{2,19}$/.test(name) || name.includes('..')) throw new CheckoutError('invalid');
  return name;
}

export function appLink(name) {
  return site + '/app/#reserve=' + canonicalName(name);
}

async function post(route, payload) {
  const response = await fetch('/usernames/' + route, {
    method: 'POST', credentials: 'omit', cache: 'no-store', redirect: 'error', mode: 'same-origin',
    headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(payload),
    signal: AbortSignal.timeout(12000),
  });
  const answer = await response.json();
  if (!response.ok || answer?.ok !== true) throw new CheckoutError(answer?.err ?? 'down');
  return answer;
}

export async function lookup(typed) {
  const name = canonicalName(typed);
  const reply = await post('lookup', { name });
  if (reply.name !== name || !states.has(reply.status)) throw new CheckoutError('down');
  return { name, status: reply.status };
}

function accountOf(accounts) {
  if (!Array.isArray(accounts) || typeof accounts[0] !== 'string' || !/^0x[0-9a-f]{40}$/i.test(accounts[0])) {
    throw new CheckoutError('account');
  }
  return accounts[0].toLowerCase();
}

function checkDeadline(deadline) {
  const now = Math.floor(Date.now() / 1000);
  if (!Number.isSafeInteger(deadline) || deadline <= now || deadline > now + 95) throw new CheckoutError('expired');
}

async function checkWallet(provider, wallet) {
  const chain = await provider.request({ method: 'eth_chainId' });
  if (typeof chain !== 'string' || chain.toLowerCase() !== '0x' + chainId.toString(16)) throw new CheckoutError('chain');
  if (accountOf(await provider.request({ method: 'eth_accounts' })) !== wallet) throw new CheckoutError('account');
}

function reservation(name, wallet, action, nonce, deadline) {
  return {
    types: {
      EIP712Domain: [
        { name: 'name', type: 'string' },
        { name: 'version', type: 'string' },
        { name: 'chainId', type: 'uint256' },
      ],
      Reservation: [
        { name: 'site', type: 'string' },
        { name: 'action', type: 'string' },
        { name: 'username', type: 'string' },
        { name: 'wallet', type: 'address' },
        { name: 'nonce', type: 'bytes32' },
        { name: 'deadline', type: 'uint64' },
      ],
    },
    primaryType: 'Reservation',
    domain: { name: 'Uplink username checkout', version: '1', chainId },
    message: { site, action, username: '@' + name, wallet, nonce, deadline },
  };
}

// Invoked by an explicit button press only. A signature proves control of the
// wallet for one short hold operation. No wallet transaction or approval.
export async function walletAction({ name: typed, action, owner, provider = window.ethereum }) {
  if (location.origin !== site) throw new CheckoutError('origin');
  const name = canonicalName(typed);
  if (action !== 'reserve' && action !== 'cancel') throw new CheckoutError('invalid');
  if (typeof provider?.request !== 'function') throw new CheckoutError('wallet');
  const wallet = accountOf(await provider.request({ method: 'eth_requestAccounts' }));
  if (owner && owner !== wallet) throw new CheckoutError('account');
  await checkWallet(provider, wallet);
  const { nonce, deadline, chainId: network } = await post('challenge', { name, wallet, action });
  // Refuse a stale testnet relay before showing a mainnet signing prompt.
  if (network !== chainId) throw new CheckoutError('disabled');
  if (typeof nonce !== 'string' || !/^0x[0-9a-f]{64}$/i.test(nonce)) throw new CheckoutError('signature');
  await checkWallet(provider, wallet);
  checkDeadline(deadline);
  const proof = reservation(name, wallet, action, nonce, deadline);
  const signature = await provider.request({ method: 'eth_signTypedData_v4', params: [wallet, JSON.stringify(proof)] });
  if (typeof signature !== 'string' || !/^0x[0-9a-f]{130}$/i.test(signature)) throw new CheckoutError('signature');
  await checkWallet(provider, wallet);
  checkDeadline(deadline);
  const answer = await post('confirm', { nonce, signature });
  if (answer.name !== name || answer.dir !== 'collectible' || answer.op !== action) throw new CheckoutError('uncertain');
  if (action === 'cancel') {
    if (answer.status !== 'available' && answer.status !== 'taken') throw new CheckoutError('uncertain');
    return { name, status: answer.status };
  }
  const { expires } = answer;
  if (answer.status !== 'held' || !Number.isSafeInteger(expires) || expires <= Date.now() || expires > Date.now() + 605000) {
    throw new CheckoutError('uncertain');
  }
  return { name, status: 'held', owner: wallet, expires };
}
