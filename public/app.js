(() => {
const { config: C, menu } = Core;
const DEMO = !!window.DEMO;
const $ = (s, r = document) => r.querySelector(s);
const $$ = (s, r = document) => [...r.querySelectorAll(s)];
const esc = v => String(v).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const money = n => `${C.currency} ${n.toLocaleString('en-PK')}`;
const store = {
  get(k) { try { return JSON.parse(localStorage.getItem('tos:' + k)); } catch { return null; } },
  set(k, v) { try { localStorage.setItem('tos:' + k, JSON.stringify(v)); } catch {} }
};
function toast(msg) { const t = $('#toast'); t.textContent = msg; t.classList.add('on'); clearTimeout(toast.t); toast.t = setTimeout(() => t.classList.remove('on'), 3500); }

/* ---------- data: real server, or in-browser copy for the preview ---------- */
let pin = '';
try { pin = sessionStorage.getItem('tos:pin') || ''; } catch {}
async function http(path, method = 'GET', data) {
  let r;
  try { r = await fetch(path, { method, headers: { 'Content-Type': 'application/json', 'x-desk-pin': pin }, body: data && JSON.stringify(data) }); }
  catch { throw new Error('No connection. Check the Wi-Fi and try again.'); }
  const j = await r.json().catch(() => ({}));
  if (!r.ok) throw Object.assign(new Error(j.error || 'Something went wrong.'), { status: r.status });
  return j;
}
let mem = (DEMO && store.get('db')) || Core.empty();
const rid = () => Math.random().toString(36).slice(2, 14);
const keep = v => { store.set('db', mem); return structuredClone(v); };
const api = DEMO ? {
  checkTable: async () => {},
  order: async b => keep(Core.placeOrder(mem, b, rid())),
  deskOrder: async b => keep(Core.placeOrder(mem, b, rid(), 'desk')),
  getOrder: async id => { const o = mem.orders.find(x => x.id === id); if (!o) throw Object.assign(new Error('Order not found.'), { status: 404 }); return structuredClone(o); },
  availability: async (d, t) => ({ booked: Core.booked(mem, d, t) }),
  reserve: async b => keep(Core.reserve(mem, b, rid())),
  desk: async () => structuredClone(mem),
  status: async (k, id, s) => keep(Core.setStatus(mem, k, id, s)),
  qr: async () => ({ base: 'https://your-website.example', tables: C.tables.map(t => ({ table: t.id, url: `https://your-website.example/?t=${t.id}&k=sample` })) })
} : {
  checkTable: (t, k) => http(`/api/table?t=${encodeURIComponent(t)}&k=${encodeURIComponent(k)}`),
  order: b => http('/api/orders', 'POST', b),
  deskOrder: b => http('/api/desk/orders', 'POST', b),
  getOrder: id => http('/api/orders/' + id),
  availability: (d, t) => http(`/api/availability?date=${d}&time=${t}`),
  reserve: b => http('/api/reservations', 'POST', b),
  desk: () => http('/api/desk'),
  status: (k, id, s) => http(`/api/desk/${k}/${id}`, 'PATCH', { status: s }),
  qr: () => http('/api/qr')
};

const params = new URLSearchParams(location.search);
let table = !DEMO && params.get('t') ? { id: Number(params.get('t')), key: params.get('k') || '' } : null;
let cart = {}, timer = null, view = 0;
const app = $('#app');
const every = (ms, fn) => { clearInterval(timer); timer = setInterval(fn, ms); fn(); };

/* ---------- shared pieces ---------- */
const nav = () => `<header class="nav"><div class="wrap">
  <a class="logo" href="#home"><i></i>The Other Side</a>
  <nav><a href="#home" data-go="menu">Menu</a><a href="#home" data-go="visit">Visit</a><a class="btn small" href="#home" data-go="reserve">Reserve a table</a></nav>
</div></header>`;
const demoBar = () => DEMO ? `<div class="demo"><span>Preview. Orders and bookings stay in this browser.</span>
  <span><a href="#home">Website</a><a href="#order">Table ordering</a><a href="#desk">Front desk</a><a href="#qr">QR codes</a></span></div>` : '';

function menuBlock(ordering) {
  const cats = [...new Set(menu.map(x => x.cat))];
  return `<div class="tabs" role="tablist">${cats.map((c, i) => `<button role="tab" data-cat="${c}" aria-selected="${!i}">${c}</button>`).join('')}</div>
  <ul class="dishes">${menu.map(d => `<li data-c="${d.cat}" ${d.cat !== cats[0] ? 'hidden' : ''}>
    <div><h3>${esc(d.name)}</h3><p>${esc(d.desc)}</p><b>${money(d.price)}</b></div>
    ${ordering ? `<div class="step" data-id="${d.id}"></div>` : ''}</li>`).join('')}</ul>`;
}
function wireTabs() {
  $$('.tabs button').forEach(b => b.onclick = () => {
    $$('.tabs button').forEach(x => x.setAttribute('aria-selected', x === b));
    $$('.dishes li').forEach(li => li.hidden = li.dataset.c !== b.dataset.cat);
  });
}

/* ---------- website ---------- */
const art = `<svg class="art" viewBox="0 0 520 520" role="img" aria-label="A breakfast table seen from above: latte, fried egg and cinnamon roll">
<circle cx="270" cy="270" r="235" fill="#ffd34d"/>
<g class="float"><circle cx="215" cy="215" r="150" fill="#fff"/><circle cx="215" cy="215" r="118" fill="#e8ebf7"/>
<rect x="318" y="193" width="82" height="44" rx="22" fill="#fff" transform="rotate(38 215 215)"/>
<circle cx="215" cy="215" r="96" fill="#fff"/><circle cx="215" cy="215" r="80" fill="#9a552c"/>
<path d="M215 268C150 225 150 170 188 165c15-2 24 8 27 18 3-10 12-20 27-18 38 5 38 60-27 103z" fill="#f7dfbd"/>
<path d="M215 240c-32-24-32-48-14-50 8 0 12 5 14 10 2-5 6-10 14-10 18 2 18 26-14 50z" fill="#b97445"/></g>
<g class="float two"><circle cx="385" cy="365" r="105" fill="#ff8fa3"/><path d="M335 340c20-45 95-45 105 5 22 40-20 85-62 68-50 5-65-40-43-73z" fill="#fff"/><circle cx="385" cy="367" r="30" fill="#ffa51f"/><circle cx="375" cy="357" r="8" fill="#ffd88a"/></g>
<g class="float three"><circle cx="130" cy="408" r="75" fill="#fff"/><circle cx="130" cy="408" r="53" fill="#c9792f"/><path d="M130 408a10 10 0 0 1 20 0 20 20 0 0 1-40 0 30 30 0 0 1 60 0 40 40 0 0 1-80 0" fill="none" stroke="#7c3f16" stroke-width="7" stroke-linecap="round"/></g>
</svg>`;

function home() {
  const today = Core.now().date;
  app.innerHTML = `${demoBar()}${nav()}
  <section class="hero"><div class="wrap">
    <div><p class="kicker">${esc(C.tagline)}</p>
      <h1>Come over to<br><em>the other side.</em></h1>
      <p class="lead">Slow coffee, warm bakes and all the breakfast you want. Scan the code on your table and your order goes straight to our desk.</p>
      <div class="actions"><a class="btn" href="#home" data-go="reserve">Reserve a table</a><a class="btn ghost" href="#home" data-go="menu">See the menu</a></div>
    </div>${art}</div></section>
  <div class="ticker" aria-hidden="true"><div>${'<span>Fresh bakes</span><span>All-day breakfast</span><span>Spanish latte</span><span>Cinnamon rolls</span><span>Halwa puri</span>'.repeat(4)}</div></div>
  <section id="menu" class="block"><div class="wrap"><h2>On the menu</h2>${menuBlock(false)}</div></section>
  <section class="how"><div class="wrap"><h2>Order without waiting</h2><ol>
    <li><b>1</b><h3>Scan</h3><p>Point your phone camera at the QR code on your table.</p></li>
    <li><b>2</b><h3>Choose</h3><p>Pick your coffee and food, and add a note if you like.</p></li>
    <li><b>3</b><h3>Relax</h3><p>The desk gets your order at once. Watch it go from received to served.</p></li></ol></div></section>
  <section id="reserve" class="block"><div class="wrap"><h2>Reserve a table</h2><p class="sub">Ten tables, from a window seat for two to the long table for eight.</p>
    <form id="book" novalidate>
      <div class="fields">
        <label>Date<input type="date" id="date" min="${today}" max="${Core.addDays(today, C.maxDaysAhead)}" value="${Core.slots(today).length ? today : Core.addDays(today, 1)}"></label>
        <label>Time<select id="time"></select></label>
        <label>Guests<select id="guests">${[1,2,3,4,5,6,7,8].map(n => `<option ${n === 2 ? 'selected' : ''}>${n}</option>`).join('')}</select></label>
      </div>
      <fieldset><legend>Pick your table</legend><div class="floor" id="floor"></div></fieldset>
      <div class="fields">
        <label>Your name<input id="name" autocomplete="name" maxlength="60"></label>
        <label>Phone<input id="phone" type="tel" autocomplete="tel" maxlength="25"></label>
        <label>Note (optional)<input id="note" maxlength="200" placeholder="Birthday, high chair…"></label>
      </div>
      <p class="error" id="berr" role="alert"></p>
      <button class="btn">Request reservation</button>
    </form><div id="booked" class="done" hidden></div>
  </div></section>
  <footer id="visit"><div class="wrap"><div><h2>Visit us</h2><p>${esc(C.address)}</p><p>${esc(C.phone)}</p></div>
    <div><h3>Opening hours</h3><p>Every day from ${C.open}<br>Last table booking ${C.lastBooking}</p></div>
    <div><h3>Staff</h3><p><a href="#desk">Front desk</a><br><a href="#qr">Table QR codes</a></p></div></div></footer>`;
  wireTabs(); wireBooking();
}

function wireBooking() {
  let chosen = null, taken = [], ask = 0;
  const date = $('#date'), time = $('#time'), guests = $('#guests'), floor = $('#floor');
  function draw() {
    const n = Number(guests.value);
    if (chosen && (taken.includes(chosen) || C.tables[chosen - 1].seats < n)) chosen = null;
    floor.innerHTML = C.tables.map(t => {
      const busy = taken.includes(t.id), small = t.seats < n, off = busy || small || !time.value;
      return `<button type="button" data-t="${t.id}" aria-pressed="${chosen === t.id}" ${off ? 'disabled' : ''}><strong>${t.id}</strong><span>${t.spot}</span><small>${busy ? 'Booked' : t.seats + ' seats'}</small></button>`;
    }).join('');
    $$('button', floor).forEach(b => b.onclick = () => { chosen = Number(b.dataset.t); $('#berr').textContent = ''; draw(); });
  }
  async function check() {
    const mine = ++ask;
    if (!time.value) { taken = []; return draw(); }
    try { const r = await api.availability(date.value, time.value); if (mine === ask) { taken = r.booked; draw(); } }
    catch (e) { $('#berr').textContent = e.message; }
  }
  function times() {
    const s = date.value ? Core.slots(date.value) : [], old = time.value;
    time.innerHTML = s.length ? s.map(x => `<option ${x === old ? 'selected' : ''}>${x}</option>`).join('') : '<option value="">No times left</option>';
    check();
  }
  date.onchange = times; time.onchange = check; guests.onchange = draw;
  draw(); times();
  $('#book').onsubmit = async e => {
    e.preventDefault();
    const btn = $('#book .btn'); $('#berr').textContent = '';
    if (!chosen) return $('#berr').textContent = 'Pick a table first.';
    btn.disabled = true;
    try {
      const r = await api.reserve({ date: date.value, time: time.value, guests: guests.value, table: chosen, name: $('#name').value, phone: $('#phone').value, note: $('#note').value });
      $('#book').hidden = true;
      const d = $('#booked'); d.hidden = false;
      d.innerHTML = `<h3>Request sent to the desk</h3><p>Table ${r.table} for ${r.guests} on ${r.date} at ${r.time}. We will call ${esc(r.phone)} to confirm.</p><p>Your booking code is <b>${esc(r.code)}</b></p><button class="btn" id="again">Make another booking</button>`;
      $('#again').onclick = home2;
    } catch (x) { $('#berr').textContent = x.message; check(); }
    btn.disabled = false;
  };
}
const home2 = () => { home(); $('#reserve').scrollIntoView(); };

/* ---------- table ordering (opened by the QR code) ---------- */
async function ordering() {
  const mine = view;
  if (!table) table = { id: 1, key: 'sample' };
  try { await api.checkTable(table.id, table.key); }
  catch (e) { if (mine === view) app.innerHTML = `<main class="gate"><h1>Scan again</h1><p>${esc(e.message)}</p></main>`; return; }
  if (mine !== view) return;
  app.innerHTML = `${demoBar()}<header class="thead"><div class="wrap"><span class="logo"><i></i>The Other Side</span>
    ${DEMO ? `<label class="chip">Table <select id="tsel">${C.tables.map(t => `<option ${t.id === table.id ? 'selected' : ''}>${t.id}</option>`).join('')}</select></label>` : `<span class="chip">Table ${table.id}</span>`}</div></header>
    <main class="wrap order"><div id="mine"></div><h1>What would you like?</h1>${menuBlock(true)}</main>
    <button class="cart btn" id="cart" hidden></button><dialog id="sheet"></dialog>`;
  wireTabs(); steppers(); tracker();
  if (DEMO) $('#tsel').onchange = e => { table.id = Number(e.target.value); cart = {}; ordering(); };
  $('#cart').onclick = review;
  every(4000, tracker);
}
const lines = () => Object.entries(cart).map(([id, qty]) => ({ ...menu.find(x => x.id === id), qty }));
const sum = () => lines().reduce((s, l) => s + l.price * l.qty, 0);
function change(id, d) { const q = Math.min(20, (cart[id] || 0) + d); if (q > 0) cart[id] = q; else delete cart[id]; steppers(); }
function steppers() {
  $$('.step').forEach(s => {
    const id = s.dataset.id, q = cart[id] || 0, n = menu.find(x => x.id === id).name;
    s.innerHTML = q ? `<button data-d="-1" aria-label="Remove one ${n}">−</button><output>${q}</output><button data-d="1" aria-label="Add one ${n}">+</button>` : `<button data-d="1" class="add" aria-label="Add ${n}">Add</button>`;
    $$('button', s).forEach(b => b.onclick = () => { change(id, Number(b.dataset.d)); $(`.step[data-id="${id}"] button:last-child`).focus(); });
  });
  const c = $('#cart'), n = lines().reduce((s, l) => s + l.qty, 0);
  c.hidden = !n; c.textContent = `Review order · ${n} item${n > 1 ? 's' : ''} · ${money(sum())}`;
}
function review() {
  const d = $('#sheet');
  d.innerHTML = `<h2>Table ${table.id} order</h2><ul class="lines">${lines().map(l => `<li><span>${l.qty} × ${esc(l.name)}</span><b>${money(l.price * l.qty)}</b></li>`).join('')}<li class="total"><span>Total</span><b>${money(sum())}</b></li></ul>
    <label>Note for the kitchen<textarea id="onote" maxlength="200" placeholder="Less sugar, no chilli…"></textarea></label><p class="error" id="oerr" role="alert"></p>
    <div class="actions"><button class="btn" id="send">Send order to desk</button><button class="btn ghost" id="back">Add more</button></div>`;
  d.showModal();
  $('#back').onclick = () => d.close();
  $('#send').onclick = async () => {
    const b = $('#send'); b.disabled = true; b.textContent = 'Sending…';
    try {
      const o = await api.order({ table: table.id, key: table.key, note: $('#onote').value, items: lines().map(l => ({ id: l.id, qty: l.qty })) });
      store.set('mine', [...(store.get('mine') || []), o.id].slice(-5));
      cart = {}; d.close(); steppers(); tracker(); scrollTo({ top: 0, behavior: 'smooth' }); toast(`Order #${o.number} is at the desk`);
    } catch (e) { $('#oerr').textContent = e.message; b.disabled = false; b.textContent = 'Send order to desk'; }
  };
}
async function tracker() {
  const mine = view, ids = store.get('mine') || [];
  const got = await Promise.all(ids.map(id => api.getOrder(id).catch(() => null)));
  const box = $('#mine'); if (!box || mine !== view) return;
  const steps = ['new', 'preparing', 'served'], names = ['Received', 'Preparing', 'Served'];
  box.innerHTML = got.filter(o => o && o.table === table.id && o.status !== 'paid' && Date.now() - o.createdAt < 6 * 3600e3).reverse().map(o =>
    `<article class="track"><div><b>Order #${o.number}</b><span>${money(o.total)}</span></div><p>${o.items.map(i => `${i.qty} × ${esc(i.name)}`).join(', ')}</p>
    ${o.status === 'cancelled' ? '<p class="error">Cancelled. Please speak to the desk.</p>' : `<ol>${names.map((n, i) => `<li class="${i <= steps.indexOf(o.status) ? 'on' : ''}">${n}</li>`).join('')}</ol>`}</article>`).join('');
}

/* ---------- front desk ---------- */
let seen = null, audio = null;
function beep() {
  if (!audio) return;
  [0, .22].forEach((at, i) => { const o = audio.createOscillator(), g = audio.createGain(); o.frequency.value = i ? 1175 : 880; g.gain.setValueAtTime(.25, audio.currentTime + at); g.gain.exponentialRampToValueAtTime(.001, audio.currentTime + at + .2); o.connect(g).connect(audio.destination); o.start(audio.currentTime + at); o.stop(audio.currentTime + at + .2); });
}
function login(message) {
  clearInterval(timer);
  app.innerHTML = `<main class="gate"><h1>Staff only</h1><p>Enter the staff PIN shown when the server starts.</p><form id="pinf"><label>PIN<input id="pin" type="password" inputmode="numeric" autocomplete="current-password"></label><p class="error" role="alert">${esc(message || '')}</p><button class="btn">Open</button></form><p><a href="#home">Back to website</a></p></main>`;
  $('#pinf').onsubmit = e => { e.preventDefault(); pin = $('#pin').value.trim(); try { sessionStorage.setItem('tos:pin', pin); } catch {} route(); };
}
function desk() {
  if (!DEMO && !pin) return login();
  seen = null;
  app.innerHTML = `${demoBar()}<header class="thead"><div class="wrap"><span class="logo"><i></i>Front desk</span><span><button class="btn small" id="manual">Add order</button> <button class="btn small ghost" id="sound">${audio ? 'Sound is on' : 'Turn on sound'}</button> <a class="btn small ghost" href="#qr">QR codes</a></span></div></header>
    <main class="wrap deskm"><p class="error" id="derr" role="alert"></p><h2>Orders</h2><div class="cols" id="cols"></div><h2>Tables</h2><div class="floor live" id="map"></div><h2>Reservations</h2><div id="res"></div></main><dialog id="entry" aria-label="Add order"></dialog>`;
  $('#manual').onclick = manualOrder;
  $('#sound').onclick = e => { audio = audio || new AudioContext(); audio.resume(); e.target.textContent = 'Sound is on'; beep(); };
  every(3000, refresh);
}
const ago = t => { const m = Math.floor((Date.now() - t) / 60000); return m < 1 ? 'just now' : m < 60 ? m + ' min ago' : Math.floor(m / 60) + ' h ago'; };
let last = '';
async function refresh() {
  const mine = view;
  let data;
  try { data = await api.desk(); } catch (e) {
    if (mine !== view) return;
    if (e.status === 401 || e.status === 429) { pin = ''; return login(e.message); }
    return $('#derr').textContent = e.message + ' Retrying…';
  }
  if (mine !== view) return;
  $('#derr').textContent = '';
  const fresh = data.orders.filter(o => o.status === 'new');
  const ids = new Set([...data.orders.map(o => o.id), ...data.reservations.map(r => r.id)]);
  if (seen) {
    const orders = fresh.filter(o => !seen.has(o.id) && o.source !== 'desk');
    const bookings = data.reservations.filter(r => !seen.has(r.id));
    if (orders.length || bookings.length) {
      beep();
      toast([...orders.map(o => `Table ${o.table} ordered online: ${o.items.map(i => `${i.qty} × ${i.name}`).join(', ')}`), ...bookings.map(r => `New booking: table ${r.table}, ${r.date} ${r.time}`)].join(' | '));
    }
  }
  seen = ids;
  document.title = fresh.length ? `(${fresh.length}) Front desk` : 'Front desk';
  const sig = JSON.stringify(data) + Math.floor(Date.now() / 60000);
  if (sig === last && $('#cols').children.length) return;
  last = sig;
  const today = Core.now();
  const toMin = t => Number(t.slice(0, 2)) * 60 + Number(t.slice(3));
  $('#map').innerHTML = C.tables.map(t => {
    const os = data.orders.filter(o => o.table === t.id && !['paid', 'cancelled'].includes(o.status));
    const r = data.reservations.find(r => r.table === t.id && r.date === today.date && (r.status === 'seated' || (['pending', 'confirmed'].includes(r.status) && Math.abs(toMin(r.time) - toMin(today.time)) < 90)));
    const [cls, label] = os.some(o => o.status === 'new') ? ['new', 'New order'] : os.length ? ['busy', money(os.reduce((s, o) => s + o.total, 0))] : r ? ['res', r.status === 'seated' ? 'Seated' : 'Booked ' + r.time] : ['', 'Free'];
    return `<div class="${cls}"><strong>${t.id}</strong><small>${label}</small></div>`;
  }).join('');
  const col = (title, status, next, label) => {
    const list = data.orders.filter(o => o.status === status);
    return `<section><h3>${title} <span>${list.length}</span></h3>${list.map(o => `<article class="ticket ${status}"><header><b>Table ${o.table}</b><span>#${o.number} · ${ago(o.createdAt)}</span></header>
      <em class="from ${o.source === 'desk' ? 'hand' : ''}">${o.source === 'desk' ? 'Added by staff' : 'Online (QR)'}</em><ul>${o.items.map(i => `<li>${i.qty} × ${esc(i.name)}</li>`).join('')}</ul>${o.note ? `<p class="note">${esc(o.note)}</p>` : ''}<p><b>${money(o.total)}</b></p>
      <div><button class="btn small" data-k="orders" data-id="${o.id}" data-s="${next}">${label}</button>${status !== 'served' ? `<button class="link" data-k="orders" data-id="${o.id}" data-s="cancelled">Cancel</button>` : ''}</div></article>`).join('') || '<p class="none">Nothing here.</p>'}</section>`;
  };
  $('#cols').innerHTML = col('New', 'new', 'preparing', 'Start preparing') + col('Preparing', 'preparing', 'served', 'Mark served') + col('Served', 'served', 'paid', 'Mark paid');
  const rs = data.reservations.filter(r => !['done', 'cancelled'].includes(r.status)).sort((a, b) => (a.date + a.time).localeCompare(b.date + b.time));
  const step = { pending: ['confirmed', 'Confirm'], confirmed: ['seated', 'Guests arrived'], seated: ['done', 'Finished'] };
  $('#res').innerHTML = rs.length ? `<ul class="bookings">${rs.map(r => `<li><div><b>${r.date} · ${r.time} · Table ${r.table}</b><span>${esc(r.name)}, ${r.guests} guests, ${esc(r.phone)} · code ${esc(r.code)}${r.note ? ' · ' + esc(r.note) : ''}</span></div><em class="${r.status}">${r.status}</em>
    <div><button class="btn small" data-k="reservations" data-id="${r.id}" data-s="${step[r.status][0]}">${step[r.status][1]}</button><button class="link" data-k="reservations" data-id="${r.id}" data-s="cancelled">Cancel</button></div></li>`).join('')}</ul>` : '<p class="none">No upcoming reservations.</p>';
  $$('[data-s]').forEach(b => b.onclick = async () => {
    // cancelling needs a second click
    if (b.dataset.s === 'cancelled' && !b.dataset.sure) { b.dataset.sure = 1; return b.textContent = 'Click again to cancel'; }
    b.disabled = true;
    try { await api.status(b.dataset.k, b.dataset.id, b.dataset.s); await refresh(); } catch (e) { toast(e.message); b.disabled = false; }
  });
}

/* ---------- order typed in by staff ---------- */
function manualOrder() {
  const d = $('#entry'), cats = [...new Set(menu.map(x => x.cat))];
  d.innerHTML = `<form><h2>Add order</h2><label>Table<select id="mtable" required><option value="">Choose a table</option>${C.tables.map(t => `<option value="${t.id}">Table ${t.id}</option>`).join('')}</select></label>
    <div class="pick">${cats.map(c => `<h3>${c}</h3>${menu.filter(x => x.cat === c).map(x => `<label><span>${esc(x.name)}<small>${money(x.price)}</small></span><input type="number" id="q-${x.id}" data-id="${x.id}" min="0" max="20" step="1" inputmode="numeric" placeholder="0"></label>`).join('')}`).join('')}</div>
    <label>Note for the kitchen<input id="mnote" maxlength="200"></label><p class="lines total" id="mtotal" aria-live="polite">Total: ${money(0)}</p><p class="error" id="merr" role="alert"></p>
    <div class="actions"><button class="btn" id="msave">Save order</button><button type="button" class="btn ghost" id="mclose">Close</button></div></form>`;
  const picked = () => $$('input[data-id]', d).map(i => ({ id: i.dataset.id, qty: Number(i.value) })).filter(i => i.qty);
  $('.pick', d).oninput = () => $('#mtotal').textContent = 'Total: ' + money(picked().reduce((s, i) => s + menu.find(x => x.id === i.id).price * i.qty, 0));
  $('#mclose').onclick = () => d.close();
  $('form', d).onsubmit = async e => {
    e.preventDefault();
    if (!$('#mtable').value) return $('#merr').textContent = 'Choose a table.';
    const b = $('#msave'); b.disabled = true;
    try { const o = await api.deskOrder({ table: Number($('#mtable').value), items: picked(), note: $('#mnote').value }); d.close(); toast(`Order #${o.number} added`); await refresh(); }
    catch (x) { $('#merr').textContent = x.message === 'Your order is empty.' ? 'Enter a quantity for at least one item.' : x.message; b.disabled = false; }
  };
  d.showModal();
}

/* ---------- printable table QR cards ---------- */
function qrSvg(text) {
  const q = new QRLib.QRCode(-1, QRLib.Level.M); q.addData(text); q.make();
  const n = q.getModuleCount(); let d = '';
  for (let r = 0; r < n; r++) for (let c = 0; c < n; c++) if (q.isDark(r, c)) d += `M${c + 4} ${r + 4}h1v1h-1z`;
  return `<svg viewBox="0 0 ${n + 8} ${n + 8}" shape-rendering="crispEdges" role="img" aria-label="QR code"><rect width="100%" height="100%" fill="#fff"/><path d="${d}" fill="#12163a"/></svg>`;
}
async function qrPage() {
  const mine = view;
  if (!DEMO && !pin) return login();
  let data;
  try { data = await api.qr(); } catch (e) { pin = ''; return login(e.message); }
  if (mine !== view) return;
  const local = /\/\/(localhost|127\.|192\.168\.|10\.|172\.)/.test(data.base);
  app.innerHTML = `${demoBar()}<header class="thead noprint"><div class="wrap"><span class="logo"><i></i>Table QR codes</span><span>${DEMO ? '' : '<button class="btn small" id="print">Print cards</button> '}<a class="btn small ghost" href="#desk">Front desk</a></span></div></header>
    <main class="wrap"><p class="warn noprint">${DEMO ? 'These are sample codes. Real codes are created by your own server after you put the website online. Click a card to try that table.' : `Codes point to <b>${esc(data.base)}</b>. ${local ? 'This is a local network address, so phones must be on the café Wi-Fi. Set PUBLIC_URL to your web address before printing permanent cards.' : 'Scan one with your phone before printing them all.'}`}</p>
    <div class="cards">${data.tables.map(t => `<article data-t="${t.table}"><p class="logo"><i></i>The Other Side</p>${qrSvg(t.url)}<h2>Table ${t.table}</h2><p>Scan to order. We bring it to you.</p></article>`).join('')}</div></main>`;
  if (DEMO) $$('.cards article').forEach(a => a.onclick = () => { table = { id: Number(a.dataset.t), key: 'sample' }; cart = {}; location.hash = 'order'; });
  else $('#print').onclick = () => print();
}

/* ---------- routing ---------- */
function route() {
  view++; clearInterval(timer); last = ''; document.title = C.name;
  const h = location.hash.slice(1);
  if (h === 'desk') desk(); else if (h === 'qr') qrPage(); else if (table && !DEMO || h === 'order') ordering(); else home();
  scrollTo(0, 0);
}
document.addEventListener('click', e => {
  const a = e.target.closest('[data-go]'); if (!a) return;
  e.preventDefault();
  if (!$('#' + a.dataset.go)) { history.replaceState(null, '', '#home'); route(); }
  $('#' + a.dataset.go).scrollIntoView({ behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' });
});
addEventListener('hashchange', route);
route();
})();
