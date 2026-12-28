// The menu and the order rules. The order page, the baker page and the backend all read this one file.

export const COOKIES = [
  { id: 'chip', name: 'Chocolate chip' },
  { id: 'sugar', name: 'Sugar' },
  { id: 'snickerdoodle', name: 'Snickerdoodle' },
  { id: 'oatmeal', name: 'Oatmeal raisin' },
  { id: 'peanut', name: 'Peanut butter' },
  { id: 'double', name: 'Double chocolate' },
];

export const AMOUNTS = [
  { id: '1', label: '1', count: 1 },
  { id: '2', label: '2', count: 2 },
  { id: '3', label: '3', count: 3 },
  { id: 'half', label: 'Half batch', count: 6 },
  { id: 'full', label: 'Full batch', count: 12 },
];

const cookie = (id) => COOKIES.find((c) => c.id === id);
const amount = (id) => AMOUNTS.find((a) => a.id === id);
const tidy = (v, max) => String(v ?? '').replace(/[\s\u0000-\u001f\u007f]+/g, ' ').trim().slice(0, max);

// Returns { order } or { error }. Names and counts are saved with the order, so a later menu change never rewrites it.
export function cleanOrder(raw) {
  const id = String(raw?.id ?? '');
  if (!/^[A-Za-z0-9-]{16,64}$/.test(id)) return { error: 'Something went wrong. Reload the page and try again.' };
  const picked = new Map();
  for (const line of Array.isArray(raw?.lines) ? raw.lines.slice(0, 50) : []) {
    const c = cookie(line?.cookie);
    const a = amount(line?.amount);
    if (c && a) picked.set(c.id, { cookie: c.name, amount: a.label, count: a.count });
  }
  if (!picked.size) return { error: 'Pick at least one cookie.' };
  const name = tidy(raw.name, 60);
  if (!name) return { error: 'Add your name so the baker knows who it is for.' };
  return { order: { id, name, note: tidy(raw.note, 200), lines: [...picked.values()] } };
}

export const total = (lines) => lines.reduce((n, l) => n + l.count, 0);
export const cookiesWord = (n) => `${n} ${n === 1 ? 'cookie' : 'cookies'}`;
export const summary = (lines) => lines.map((l) => `${l.amount} ${l.cookie}`).join(', ');
