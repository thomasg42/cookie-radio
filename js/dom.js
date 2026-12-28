export const $ = (id) => document.getElementById(id);

// Text always goes in as plain text, so nothing a customer types can run as code.
export function el(tag, props = {}, ...kids) {
  const node = document.createElement(tag);
  for (const [k, v] of Object.entries(props)) {
    if (k.startsWith('on')) node.addEventListener(k.slice(2), v);
    else if (k === 'text') node.textContent = v;
    else if (v !== false && v != null) node.setAttribute(k, v === true ? '' : v);
  }
  node.append(...kids);
  return node;
}

export const lineItem = (l) => el('li', {}, el('strong', { text: l.amount }), ` ${l.cookie}`, l.amount === String(l.count) ? '' : el('small', { text: `${l.count} cookies` }));

export const store = {
  get: (k) => { try { return localStorage.getItem(`cookie-radio:${k}`); } catch { return null; } },
  set: (k, v) => { try { v == null ? localStorage.removeItem(`cookie-radio:${k}`) : localStorage.setItem(`cookie-radio:${k}`, v); } catch { /* private mode */ } },
};

export async function call(url, { method = 'GET', body, token } = {}) {
  let res;
  try {
    res = await fetch(url, {
      method,
      signal: AbortSignal.timeout(15_000),
      headers: { ...(body && { 'Content-Type': 'application/json' }), ...(token && { Authorization: `Bearer ${token}` }) },
      body: body && JSON.stringify(body),
    });
  } catch { throw Object.assign(new Error('No connection. Check your signal and try again.'), { status: 0 }); }
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw Object.assign(new Error(data.error || 'Something went wrong. Try again.'), { status: res.status });
  return data;
}
