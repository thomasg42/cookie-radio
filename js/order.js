import { API } from './config.js';
import { AMOUNTS, COOKIES, cleanOrder, cookiesWord, total } from './cookies.js';
import { $, call, el, lineItem, store } from './dom.js';

const picks = new Map(); // cookie id -> amount id
const newId = () => [...crypto.getRandomValues(new Uint8Array(16))].map((b) => b.toString(16).padStart(2, '0')).join('');
let id = newId(); // stays the same until the order goes through, so a retry is never a second order

const draft = () => ({ id, name: $('name').value, note: $('note').value, lines: [...picks].map(([cookie, amount]) => ({ cookie, amount })) });

function showError(message) {
  $('error').textContent = message;
  $('error').hidden = !message;
}

function paint() {
  for (const b of document.querySelectorAll('.amounts button')) b.setAttribute('aria-pressed', String(picks.get(b.dataset.cookie) === b.dataset.amount));
  const n = [...picks.values()].reduce((sum, a) => sum + AMOUNTS.find((x) => x.id === a).count, 0);
  $('picked').textContent = n ? cookiesWord(n) : 'Nothing picked yet';
}

$('menu').append(...COOKIES.map((c) => el('div', { class: 'cookie', role: 'group', 'aria-label': c.name },
  el('h2', { text: c.name }),
  el('div', { class: 'amounts' }, ...AMOUNTS.map((a) => {
    const batch = a.label !== String(a.count);
    return el('button', {
      type: 'button', 'data-cookie': c.id, 'data-amount': a.id, 'aria-label': `${a.label}${batch ? `, ${a.count} cookies` : ''}`,
      // Tapping the picked amount again takes it off.
      onclick: () => { picks.get(c.id) === a.id ? picks.delete(c.id) : picks.set(c.id, a.id); showError(''); paint(); },
    }, el('span', { text: a.label.replace(' batch', '') }), ...(batch ? [el('small', { text: 'batch' })] : []));
  })))));

$('name').value = store.get('name') || '';
paint();

$('order').addEventListener('submit', async (e) => {
  e.preventDefault();
  if ($('submit').disabled) return;
  const { order, error } = cleanOrder(draft());
  showError(error || '');
  if (error) { if (picks.size) $('name').focus(); return; }
  $('submit').disabled = true;
  $('submit').textContent = 'Sending';
  try {
    await call(`${API}/order`, { method: 'POST', body: draft() });
    store.set('name', order.name);
    $('sent-name').textContent = `${cookiesWord(total(order.lines))} for ${order.name}. The baker has your order.`;
    $('sent-lines').replaceChildren(...order.lines.map(lineItem));
    $('order').hidden = true;
    $('sent').hidden = false;
    scrollTo(0, 0);
    $('sent').focus();
    id = newId();
    picks.clear();
    $('note').value = '';
    paint();
  } catch (err) {
    showError(`Your order was not sent. ${err.message}`);
  } finally {
    $('submit').disabled = false;
    $('submit').textContent = 'Send order';
  }
});

$('again').addEventListener('click', () => { $('sent').hidden = true; $('order').hidden = false; scrollTo(0, 0); });
