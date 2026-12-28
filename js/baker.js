import { API } from './config.js';
import { cookiesWord, total } from './cookies.js';
import { $, call, el, lineItem, store } from './dom.js';

let token = store.get('token');
let pushKey = '';
let drawn = '';

const api = (path, body) => call(`${API}${path}`, { token, body, method: body ? 'POST' : 'GET' });
const say = (id, message) => { $(id).textContent = message || ''; $(id).hidden = !message; };

/* ---------- Sign in: by the private link (…/baker/#code), or by typing the code once ---------- */

async function signIn(code) {
  ({ token } = await call(`${API}/sign-in`, { method: 'POST', body: { code } }));
  store.set('token', token);
}

function askForCode(message) {
  token = null;
  store.set('token', null);
  $('orders').hidden = true;
  $('code-form').hidden = false;
  say('code-error', message);
}

$('code-form').addEventListener('submit', async (e) => {
  e.preventDefault();
  try { await signIn($('code').value); await open(); } catch (err) { say('code-error', err.message); }
});

/* ---------- Orders ---------- */

function when(ms) {
  const mins = Math.floor((Date.now() - ms) / 60_000);
  if (mins < 1) return 'Just now';
  if (mins < 60) return `${mins} min ago`;
  const d = new Date(ms);
  const time = d.toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' });
  return d.toDateString() === new Date().toDateString() ? time : `${d.toLocaleDateString([], { month: 'short', day: 'numeric' })}, ${time}`;
}

const card = (o) => el('article', { class: 'ticket' },
  el('header', {}, el('h2', { text: o.name }), el('time', { 'data-at': o.at, text: when(o.at) })),
  el('ul', { class: 'lines' }, ...o.lines.map(lineItem)),
  o.note ? el('p', { class: 'note', text: o.note }) : '',
  el('footer', {}, el('span', { text: `${cookiesWord(total(o.lines))} total` }), el('button', {
    type: 'button', class: o.done_at ? 'quiet' : 'main', text: o.done_at ? 'Put back' : 'Done',
    'aria-label': o.done_at ? `Put ${o.name}'s order back` : `Mark ${o.name}'s order done`,
    onclick: async (e) => {
      e.currentTarget.disabled = true;
      try { await api('/done', { id: o.id, done: !o.done_at }); } catch (err) { drawn = ''; await refresh(); say('trouble', err.message); return; }
      await refresh();
    },
  })));

async function refresh() {
  if (!token) return;
  let data;
  try { data = await api('/orders'); } catch (err) {
    if (err.status === 401) askForCode('Type the baker code again.');
    else say('trouble', `Orders may be out of date. ${err.message}`);
    return;
  }
  say('trouble', '');
  pushKey = data.pushKey;
  const now = JSON.stringify([data.open, data.done]);
  if (now !== drawn) {
    drawn = now;
    $('heading').textContent = data.open.length ? `${data.open.length} to bake` : 'Cookie orders';
    $('open').replaceChildren(...(data.open.length ? data.open.map(card) : [el('p', { class: 'empty', text: 'No orders waiting. New ones show up here on their own.' })]));
    $('done').replaceChildren(...data.done.map(card));
    $('done-box').hidden = !data.done.length;
  } else for (const t of document.querySelectorAll('time')) t.textContent = when(Number(t.dataset.at));
}

/* ---------- Notifications ---------- */

const canPush = 'serviceWorker' in navigator && 'PushManager' in window && 'Notification' in window;
const isApple = /iPhone|iPad|iPod/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
const worker = canPush ? navigator.serviceWorker.register('../sw.js').then(() => navigator.serviceWorker.ready) : null;
worker?.catch(() => {});

const keyBytes = () => Uint8Array.from(atob(pushKey.replace(/-/g, '+').replace(/_/g, '/')), (c) => c.charCodeAt(0));

async function subscribe() {
  const { pushManager } = await worker;
  const options = { userVisibleOnly: true, applicationServerKey: keyBytes() };
  const sub = await pushManager.subscribe(options).catch(async (err) => {
    // An old subscription made with a different key has to go first.
    const old = await pushManager.getSubscription();
    if (!old) throw err;
    await old.unsubscribe();
    return pushManager.subscribe(options);
  });
  await api('/subscribe', sub.toJSON());
}

function paintBell(asking = false) {
  const on = canPush && Notification.permission === 'granted' && store.get('notify') === 'yes';
  $('ask').hidden = !asking;
  if (asking) {
    $('ask-text').textContent = canPush ? 'Your phone will tell you when a new cookie order comes in.'
      : isApple ? 'On iPhone and iPad, notifications work after you add this page to your Home Screen.'
      : 'This browser cannot show notifications. Open this page in Chrome or Safari on your phone.';
    $('ask-steps').hidden = canPush || !isApple;
    $('yes').hidden = !canPush;
    say('ask-error', '');
  }
  $('bell').textContent = on ? 'Notifications are on.' : 'Notifications are off.';
  $('bell-switch').textContent = on ? 'Turn off' : 'Turn on';
  $('bell-switch').hidden = asking;
}

$('yes').addEventListener('click', async () => {
  $('yes').disabled = true;
  try {
    // The phone's own question has to be asked straight from the tap.
    if (await Notification.requestPermission() !== 'granted') {
      say('ask-error', 'This phone is blocking notifications for this page. Allow them in the phone settings, then tap Yes again.');
      return;
    }
    if (!pushKey) await refresh();
    await subscribe();
    store.set('notify', 'yes');
    paintBell();
  } catch (err) {
    say('ask-error', err.status === undefined ? 'Notifications could not be turned on. Try again.' : err.message);
  } finally { $('yes').disabled = false; }
});

$('no').addEventListener('click', () => { store.set('notify', 'no'); paintBell(); });

$('bell-switch').addEventListener('click', async () => {
  if (store.get('notify') !== 'yes' || Notification.permission !== 'granted') { paintBell(true); scrollTo(0, 0); return; }
  try {
    const sub = await (await worker).pushManager.getSubscription();
    if (sub) { await api('/unsubscribe', { endpoint: sub.endpoint }); await sub.unsubscribe(); }
    store.set('notify', 'no');
    paintBell();
  } catch (err) { say('trouble', `Notifications are still on. ${err.message}`); }
});

/* ---------- Start ---------- */

async function open() {
  await refresh();
  if (!token) return;
  $('code-form').hidden = true;
  $('orders').hidden = false;
  const choice = store.get('notify');
  if (choice === 'yes' && canPush && Notification.permission === 'granted') {
    paintBell();
    subscribe().catch(() => say('trouble', 'Notifications may not be working. Tap Turn off, then turn them on again.'));
  } else paintBell(choice !== 'no');
}

// A phone signed in with an old code falls through to the code in the link it was just sent.
const linkCode = location.hash.slice(1);
if (token) await open();
if (!token && linkCode) await signIn(linkCode).then(open).catch((err) => askForCode(err.message));
else if (!token) askForCode('');
addEventListener('hashchange', () => location.reload());

setInterval(() => { if (!document.hidden) refresh(); }, 20_000);
document.addEventListener('visibilitychange', () => { if (!document.hidden) refresh(); });
navigator.serviceWorker?.addEventListener('message', refresh);
