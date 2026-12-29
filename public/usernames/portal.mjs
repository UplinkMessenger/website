import { appLink, CheckoutError, lookup, walletAction } from './checkout.mjs';

const byId = id => document.getElementById(id);
const field = byId('username');
const button = byId('sign');
const result = byId('result');
const status = byId('status');
let current, expiry, busy = false;

function working(value) {
  busy = value;
  field.readOnly = value;
  button.disabled = byId('check').disabled = value;
  result.setAttribute('aria-busy', String(value));
}

function clear() {
  current = undefined;
  clearTimeout(expiry);
  result.hidden = byId('approval').hidden = byId('wallet').hidden = byId('notice').hidden = true;
  byId('open').removeAttribute('href');
  byId('scan').hidden = true;
  byId('code').removeAttribute('src');
  byId('show-code').setAttribute('aria-expanded', 'false');
  byId('show-code').querySelector('span').textContent = 'Show QR code';
}

function message(error) {
  if (error?.code === 4001) return 'You declined the wallet request.';
  if (!(error instanceof CheckoutError)) return 'Couldn’t complete the request. Check availability again.';
  switch (error.message) {
    case 'tagged': return 'That’s a free handle. To check a premium collectible, enter the name without its four-digit tag.';
    case 'invalid': return 'Use 3–20 letters, numbers, dots or underscores. Start with a letter or number and avoid consecutive dots.';
    case 'wallet': return 'Open this page in a browser with a wallet, or continue in Uplink.';
    case 'origin': return 'For wallet reservations, use uplinkmessenger.com/usernames/.';
    case 'account': return 'Select the same wallet account and try again.';
    case 'chain': return 'Switch your wallet to Monad mainnet (143) and try again.';
    case 'limit': return 'Too many attempts. Wait before trying again.';
    case 'expired': return 'The wallet request expired. Check the time on your device and try again.';
    case 'signature': return 'Couldn’t verify the signature. Request a new one.';
    case 'conflict': return 'This wallet already holds a different name. Cancel that hold or wait for it to expire.';
    case 'unavailable': return 'This wallet can’t change that hold. Check the name again.';
    case 'disabled': return 'Username reservations are unavailable on this directory.';
    case 'uncertain': return 'Couldn’t confirm the change. Check the name again before retrying.';
    default: return 'The username directory is unavailable. Try again later.';
  }
}

function render(record, cancelled = false) {
  clear();
  current = record;
  const { name, status: state, expires } = record;
  const handle = '@' + name;
  const label = {
    available: ' is available for a ten-minute hold',
    taken: ' is taken',
    busy: ' is on hold',
    protected: ' is protected',
    priority: ' requires a signed-in Uplink account for early registration',
  };
  result.hidden = false;
  if (state === 'held') {
    const time = new Date(expires).toLocaleTimeString();
    status.textContent = handle + ' is reserved until ' + time;
    expiry = setTimeout(() => {
      if (current !== record) return;
      clear();
      result.hidden = false;
      status.textContent = 'The hold expired. Check the name again.';
    }, expires - Date.now());
  } else {
    status.textContent = (cancelled ? 'Hold cancelled. ' : '') + handle + label[state] + '.';
  }
  if (state === 'protected') return;
  if (state !== 'held') {
    byId('approval').hidden = false;
    byId('open').href = appLink(name);
    if (state === 'priority') {
      byId('explain').textContent = 'Sign in to check availability and reserve this name for ten minutes. Minting costs 1 MON plus gas. Wallet-only registration opens March 29, 2027.';
      return;
    }
    byId('explain').textContent = state === 'available' ? 'Confirm the hold in Uplink. No wallet needed.'
      : state === 'taken' ? 'Already yours? Sign in with the account that uses this name.'
      : 'If you reserved this name in Uplink, open it to manage your hold.';
    if (state === 'taken') return;
  }
  byId('wallet').hidden = false;
  const reserve = state === 'available';
  button.querySelector('span').textContent = reserve ? 'Reserve with a wallet' : 'Cancel wallet hold';
  byId('wallet-info').textContent = reserve
    ? 'No Uplink account? Sign one message with your wallet on Monad (143) to hold the name. No payment or network fee.'
    : state === 'held' ? 'Held for ' + record.owner.slice(0, 6) + '…' + record.owner.slice(-4) + '. Use the same wallet to cancel.'
    : 'To cancel a wallet reservation, sign with the wallet that made it.';
}

field.addEventListener('input', clear);
byId('lookup').addEventListener('submit', async event => {
  event.preventDefault();
  if (busy) return;
  clear();
  working(true);
  result.hidden = false;
  status.textContent = 'Checking availability…';
  try {
    const record = await lookup(field.value);
    field.value = record.name;
    render(record);
  } catch (error) {
    status.textContent = message(error);
  } finally {
    working(false);
  }
});

byId('show-code').addEventListener('click', () => {
  if (!current || byId('approval').hidden) return;
  const show = byId('scan').hidden;
  const code = byId('code');
  if (show && !code.hasAttribute('src')) {
    try {
      const qr = window.qrcode(0, 'M');
      qr.addData(appLink(current.name));
      qr.make();
      code.src = qr.createDataURL(6, 24);
    } catch {
      byId('notice').hidden = false;
      byId('notice').textContent = 'Couldn’t draw the code. Use Continue in Uplink.';
      return;
    }
  }
  byId('scan').hidden = !show;
  byId('show-code').setAttribute('aria-expanded', String(show));
  byId('show-code').querySelector('span').textContent = show ? 'Hide QR code' : 'Show QR code';
});

button.addEventListener('click', async () => {
  if (busy || !current || byId('wallet').hidden) return;
  const previous = current;
  const action = previous.status === 'available' ? 'reserve' : 'cancel';
  working(true);
  byId('notice').hidden = false;
  byId('notice').textContent = 'Check the name and action in your wallet.';
  try {
    const next = await walletAction({ name: previous.name, action, owner: previous.owner });
    if (previous === current) render(next, action === 'cancel');
  } catch (error) {
    if (previous === current) byId('notice').textContent = message(error);
  } finally {
    working(false);
  }
});

working(false);
