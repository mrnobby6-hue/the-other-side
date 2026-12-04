(() => {
const { config: C } = Core;
let menu = Core.menu;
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
  cake: async b => keep(Core.cake(mem, b, rid())),
  webOrder: async b => keep(Core.placeOrder(mem, b, rid(), 'web')),
  menu: async () => structuredClone(Core.menuOf(mem)),
  saveItem: async b => keep(Core.saveItem(mem, b, rid())),
  delItem: async id => { Core.deleteItem(mem, id); keep({}); },
  desk: async () => structuredClone(mem),
  status: async (k, id, s) => keep(Core.setStatus(mem, k, id, s, rid())),
  pay: async (id, s) => keep(Core.setPayment(mem, id, s)),
  payOrder: async (id, m, c) => keep(Core.payOrder(mem, id, m, c)),
  unavailable: async (oid, iid) => keep(Core.unavailableItem(mem, oid, iid)),
  qr: async () => ({ base: 'https://your-website.example', tables: C.tables.map(t => ({ table: t.id, url: `https://your-website.example/?t=${t.id}&k=sample` })) })
} : {
  checkTable: (t, k) => http(`/api/table?t=${encodeURIComponent(t)}&k=${encodeURIComponent(k)}`),
  order: b => http('/api/orders', 'POST', b),
  deskOrder: b => http('/api/desk/orders', 'POST', b),
  getOrder: id => http('/api/orders/' + id),
  availability: (d, t) => http(`/api/availability?date=${d}&time=${t}`),
  reserve: b => http('/api/reservations', 'POST', b),
  cake: b => http('/api/cakes', 'POST', b),
  webOrder: b => http('/api/web-orders', 'POST', b),
  menu: () => http('/api/menu'),
  saveItem: b => http('/api/desk/menu', 'POST', b),
  delItem: id => http('/api/desk/menu/' + id, 'DELETE'),
  desk: () => http('/api/desk'),
  status: (k, id, s) => http(`/api/desk/${k}/${id}`, 'PATCH', { status: s }),
  pay: (id, s) => http('/api/desk/reservations/' + id, 'PATCH', { payment: s }),
  payOrder: (id, m, c) => http('/api/desk/orders/' + id, 'PATCH', { pay: m, credit: c }),
  unavailable: (oid, iid) => http('/api/desk/orders/' + oid, 'PATCH', { unavailable: iid }),
  qr: () => http('/api/qr')
};

const params = new URLSearchParams(location.search);
let table = !DEMO && params.get('t') ? { id: Number(params.get('t')), key: params.get('k') || '' } : null;
let cart = {}, timer = null, view = 0;
const app = $('#app');
const due = o => {
  if (!o.dueAt) return '';
  const m = Math.ceil((o.dueAt - Date.now()) / 60000), t = new Date(o.dueAt).toLocaleTimeString('en-PK', { hour: '2-digit', minute: '2-digit' });
  return m > 0 ? `<p class="due ${m <= 5 ? 'soon' : ''}">Due ${t} · ${m} min left</p>` : `<p class="due late">${m === 0 ? 'Due now' : 'Overdue by ' + -m + ' min'} · was due ${t}</p>`;
};
const payInfo = r => (r.payment ? `<span><b>Deposit ${money(r.payment.amount)}</b> of ${money(r.total)} · ${esc(r.payment.method)} · ref ${esc(r.payment.reference)} · ${r.payment.status === 'received' ? 'received' : r.payment.status === 'missing' ? 'NOT FOUND, check the account' : 'check your account'}</span>` : '')
  + (r.items && r.items.length ? `<span>Pre-order: ${r.items.map(i => `${i.qty} × ${esc(i.name)}`).join(', ')}${r.orderId ? ' (sent to kitchen)' : r.preorderFailed ? ' (could not be sent, add it with Add order)' : ''}</span>` : '');
const clock = t => new Date(t).toLocaleTimeString('en-PK', { hour: '2-digit', minute: '2-digit' });
const svcChips = def => `<fieldset class="svc"><legend>Your order is</legend><div class="chips"><label><input type="radio" name="svc" value="dine-in" ${def === 'dine-in' ? 'checked' : ''}><span>Dine in</span></label><label><input type="radio" name="svc" value="takeaway" ${def === 'takeaway' ? 'checked' : ''}><span>Take away</span></label></div></fieldset>`;
const svc = () => (document.querySelector('input[name=svc]:checked') || {}).value || 'dine-in';
const unavMsg = o => o.unavailable && o.unavailable.length ? `<p class="error">Sorry, we don't have ${o.unavailable.map(u => esc(u.name)).join(', ')} right now. ${o.status === 'cancelled' ? 'Your order has been cancelled.' : 'It has been removed from your order.'}</p>` : '';
const payLine = o => !o.pay ? '' : o.pay.when === 'counter' ? '<p class="due">Pays at the counter</p>' : `<p class="due ${o.pay.status === 'missing' ? 'late' : ''}">Paid online ${money(o.pay.amount)} · ${esc(o.pay.method)} · ref ${esc(o.pay.reference)} · ${o.pay.status === 'received' ? 'received' : o.pay.status === 'missing' ? 'NOT FOUND' : 'check your account'}</p>${o.pay.status === 'awaiting' ? `<div><button class="btn small" data-p="received" data-id="${o.id}">Payment received</button> <button class="link" data-p="missing" data-id="${o.id}">Not found</button></div>` : ''}`;
const where = o => o.table ? 'Table ' + o.table : 'Pickup';
const every = (ms, fn) => { clearInterval(timer); timer = setInterval(fn, ms); fn(); };

/* ---------- shared pieces ---------- */
const nav = () => `<header class="nav"><div class="wrap">
  <a class="logo" href="#home">the other side<i></i></a>
  <nav><a href="#home" data-go="menu">The counter</a><a href="#home" data-go="cake">Cakes</a><a href="#home" data-go="visit">Visit</a><a class="btn small" href="#home" data-go="reserve">Reserve a table</a></nav>
</div></header>`;
const demoBar = () => DEMO ? `<div class="demo"><span>Preview. Orders and bookings stay in this browser.</span>
  <span><a href="#home">Website</a><a href="#order">Table ordering</a><a href="#desk">Front desk</a><a href="#qr">QR codes</a></span></div>` : '';

function menuBlock(ordering) {
  const cats = [...new Set(menu.map(x => x.cat))];
  return `<div class="tabs" role="tablist">${cats.map((c, i) => `<button role="tab" data-cat="${esc(c)}" aria-selected="${!i}">${esc(c)}</button>`).join('')}</div>
  <ul class="dishes">${menu.map(d => `<li data-c="${esc(d.cat)}" ${d.cat !== cats[0] ? 'hidden' : ''}>
    <div><h3>${esc(d.name)}</h3>${d.desc ? `<p>${esc(d.desc)}</p>` : ''}<b>${money(d.price)}</b></div>
    ${d.available === false ? '<span class="soldout">Sold out</span>' : ordering ? `<div class="step" data-id="${esc(d.id)}"></div>` : ''}</li>`).join('')}</ul>`;
}
function wireTabs() {
  $$('.tabs button').forEach(b => b.onclick = () => {
    $$('.tabs button').forEach(x => x.setAttribute('aria-selected', x === b));
    $$('.dishes li').forEach(li => li.hidden = li.dataset.c !== b.dataset.cat);
  });
}

/* ---------- website ---------- */
const still = `<svg id="still" viewBox="0 0 1400 760" preserveAspectRatio="xMaxYMid slice" role="img" aria-label="Illustration of a sourdough loaf, croissants and espresso on a linen cloth in window light">
   <defs>
    <linearGradient id="oak" x2="0" y2="1"><stop stop-color="#bd915e"/><stop offset="1" stop-color="#9a6f42"/></linearGradient>
    <radialGradient id="crust" cx=".38" cy=".3" r=".8"><stop stop-color="#e0a75c"/><stop offset=".55" stop-color="#a55f27"/><stop offset="1" stop-color="#5d2f12"/></radialGradient>
    <radialGradient id="past" cx=".4" cy=".3" r=".75"><stop stop-color="#f2c377"/><stop offset=".7" stop-color="#c0782f"/><stop offset="1" stop-color="#87491a"/></radialGradient>
    <radialGradient id="crema" cx=".4" cy=".35" r=".7"><stop stop-color="#c98d4e"/><stop offset=".55" stop-color="#7a421d"/><stop offset="1" stop-color="#2e170b"/></radialGradient>
    <linearGradient id="brass" x2="1" y2="1"><stop stop-color="#ecd391"/><stop offset=".5" stop-color="#a98438"/><stop offset="1" stop-color="#dbc07a"/></linearGradient>
    <linearGradient id="sun" x2="1" y2=".6"><stop stop-color="#fff8e6" stop-opacity=".75"/><stop offset="1" stop-color="#fff8e6" stop-opacity="0"/></linearGradient>
    <pattern id="weave" width="9" height="9" patternUnits="userSpaceOnUse"><path d="M0 2H9M2 0V9" stroke="#a5916c" stroke-width=".8" opacity=".25"/></pattern>
    <filter id="sh" x="-30%" y="-30%" width="170%" height="180%"><feDropShadow dx="20" dy="26" stdDeviation="18" flood-color="#2b1709" flood-opacity=".42"/></filter>
    <filter id="tex" x="0" y="0" width="100%" height="100%"><feTurbulence type="fractalNoise" baseFrequency=".045" numOctaves="4" seed="7"/><feColorMatrix values="0 0 0 0 .25 0 0 0 0 .12 0 0 0 0 .04 0 0 0 1.5 -.55"/><feComposite in2="SourceGraphic" operator="in"/></filter>
    <filter id="grain" x="0" y="0" width="100%" height="100%"><feTurbulence type="fractalNoise" baseFrequency=".004 .09" numOctaves="3" seed="3"/><feColorMatrix values="0 0 0 0 .2 0 0 0 0 .1 0 0 0 0 .03 0 0 0 1 -.3"/></filter>
   </defs>
   <rect width="1400" height="760" fill="#e8dcc5"/><rect width="1400" height="760" fill="url(#weave)"/>
   <g><path d="M720 0H1400V760H610C665 560 640 330 720 0Z" fill="url(#oak)"/><clipPath id="wood"><path d="M720 0H1400V760H610C665 560 640 330 720 0Z"/></clipPath>
   <g clip-path="url(#wood)"><rect x="600" width="800" height="760" filter="url(#grain)" opacity=".7"/><path d="M600 252H1400M600 538H1400" stroke="#6c4622" stroke-width="3" opacity=".55"/></g></g>
   <g filter="url(#sh)"><path d="M760 118C900 70 1110 105 1180 215 1235 350 1180 525 1030 560 890 600 735 520 722 390 700 265 690 165 760 118Z" fill="#cdbd9e"/></g>
   <path d="M770 140C860 220 850 400 790 505M1120 190C1050 260 1070 420 1150 470" stroke="#a8956f" stroke-width="5" fill="none" opacity=".45"/>
   <g transform="translate(945 305) rotate(-18)"><g filter="url(#sh)"><ellipse rx="205" ry="162" fill="url(#crust)"/></g><ellipse rx="205" ry="162" filter="url(#tex)"/>
    <path d="M-150 25C-80-95 70-112 155-35 75-55-45-22-150 25Z" fill="#e9bd7c"/><path d="M-150 25C-80-95 70-112 155-35" stroke="#4d2208" stroke-width="9" fill="none" stroke-linecap="round"/>
    <path d="M-90 75q45-22 80 4M20 92q45-24 85-8" stroke="#e8bd80" stroke-width="7" fill="none" stroke-linecap="round"/><g id="flour" fill="#fff3da"></g></g>
   <g transform="translate(1235 190)"><g filter="url(#sh)"><circle r="118" fill="#f5eee0"/></g><circle r="92" fill="none" stroke="#d9cbb0" stroke-width="3"/><path d="M52 18l62 25a17 17 0 0 1-12 31L45 50Z" fill="#fbf6ea"/><circle r="68" fill="#fbf6ea"/><circle r="55" fill="url(#crema)"/><path d="M-26-8C-8-34 27-27 31-6" stroke="#dca96a" stroke-width="5" fill="none" stroke-linecap="round" opacity=".8"/>
    <g class="steam" stroke="#fffaf0" stroke-width="7" fill="none" stroke-linecap="round" opacity=".7"><path d="M-14-38c-30-30 24-45-3-80"/><path d="M20-30c-22-28 25-40 6-66"/></g></g>
   <g id="cr" filter="url(#sh)"><g transform="translate(1185 555) rotate(-28)">
     <ellipse cx="-118" cy="38" rx="34" ry="23" transform="rotate(38 -118 38)" fill="url(#past)"/><ellipse cx="118" cy="38" rx="34" ry="23" transform="rotate(-38 118 38)" fill="url(#past)"/>
     <ellipse cx="-72" cy="12" rx="48" ry="52" transform="rotate(22 -72 12)" fill="url(#past)"/><ellipse cx="72" cy="12" rx="48" ry="52" transform="rotate(-22 72 12)" fill="url(#past)"/><ellipse rx="64" ry="70" fill="url(#past)"/>
     <path d="M-36-52C-52-15-50 25-34 55M32-55C50-18 50 22 33 56M-98-18q-14 28-4 52M96-20q16 28 6 54" stroke="#8a4a18" stroke-width="4" fill="none" opacity=".65"/></g></g>
   <g transform="translate(845 640) rotate(-14)" filter="url(#sh)"><ellipse rx="42" ry="28" fill="url(#brass)"/><rect x="34" y="-7" width="190" height="14" rx="7" fill="url(#brass)"/><ellipse rx="28" ry="17" fill="#c5a256"/></g>
   <g id="crumbs" fill="#8d5524"></g>
   <g style="mix-blend-mode:soft-light" fill="url(#sun)"><path d="M520 0H760L1260 760H940Z"/><path d="M850 0H980L1400 640V760Z"/></g>
  </svg>`;
function dress() {
  let seed = 11; const rnd = () => (seed = seed * 16807 % 2147483647) / 2147483647;
  const dots = (el, n, fn) => { for (let i = 0; i < n; i++) { const [x, y, r] = fn(); const c = document.createElementNS('http://www.w3.org/2000/svg', 'circle'); c.setAttribute('cx', x); c.setAttribute('cy', y); c.setAttribute('r', r); c.setAttribute('opacity', .45 + rnd() * .5); $(el).append(c); } };
  dots('#crumbs', 90, () => [900 + rnd() * 300 + (rnd() - .5) * 220, 575 + rnd() * 140, 1 + rnd() ** 3 * 7]);
  dots('#flour', 130, () => { const a = rnd() * 6.28, d = Math.sqrt(rnd()); return [Math.cos(a) * d * 150, 40 + Math.sin(a) * d * 95, .5 + rnd() * 1.8]; });
  frame();
}
const narrow = matchMedia('(max-width:900px)');
function frame() { const s = $('#still'); if (s) s.setAttribute('viewBox', narrow.matches ? '660 0 740 740' : '0 0 1400 760'); }
narrow.addEventListener('change', frame);
const chapter = (id, num, inner) => `<section id="${id}" class="block"><div class="wrap chapter"><p class="num" aria-hidden="true">${num}</p><div>${inner}</div></div></section>`;
const chips = (name, list) => list.map(v => `<label><input type="radio" name="${name}" value="${v}"><span>${v}</span></label>`).join('');

const mug = '<path d="M32 98h56v20a14 14 0 0 1-14 14H46a14 14 0 0 1-14-14z" fill="#b3501f"/><path d="M88 104h6a9 9 0 0 1 0 18h-6" fill="none" stroke="#b3501f" stroke-width="5"/>';
const brewers = {
  v60: { blurb: 'Clean, bright and sweet. Poured by hand through a paper cone.', art: `<path d="M22 20h76L70 76H50z" fill="#e6d8bf" stroke="#33231a" stroke-width="3" stroke-linejoin="round"/><path d="M30 20h60" stroke="#33231a" stroke-width="5" stroke-linecap="round"/><path d="M60 82v10" stroke="#b4854d" stroke-width="4" stroke-dasharray="1 6" stroke-linecap="round"/>${mug}` },
  chemex: { blurb: 'Light, clear and delicate. Brewed slowly through a thick paper filter.', art: `<path d="M36 8h48L68 58l24 62a8 8 0 0 1-7 11H35a8 8 0 0 1-7-11l24-62z" fill="#e6d8bf" stroke="#33231a" stroke-width="3" stroke-linejoin="round"/><path d="M33 112h54l5 10a6 6 0 0 1-5 9H33a6 6 0 0 1-5-9z" fill="#b3501f"/><path d="M50 54h20v12H50z" fill="#b4854d" stroke="#33231a" stroke-width="3"/>` },
  aero: { blurb: 'Smooth and rich. Pressed by hand for a rounded cup.', art: `<rect x="42" y="4" width="36" height="10" rx="3" fill="#33231a"/><rect x="53" y="12" width="14" height="26" fill="#e6d8bf" stroke="#33231a" stroke-width="3"/><rect x="40" y="38" width="40" height="46" rx="4" fill="#e6d8bf" stroke="#33231a" stroke-width="3"/><path d="M60 86v8" stroke="#b4854d" stroke-width="4" stroke-dasharray="1 6" stroke-linecap="round"/>${mug}` },
  cup: { blurb: '', art: `<path d="M32 50h56v40a20 20 0 0 1-20 20H52a20 20 0 0 1-20-20z" fill="#b3501f"/><path d="M88 58h6a11 11 0 0 1 0 22h-6" fill="none" stroke="#b3501f" stroke-width="5"/>` }
};
function specialBanner() {
  const items = menu.filter(x => x.cat === 'Speciality Coffees');
  if (!items.length) return '';
  const kind = n => /v60/i.test(n) ? 'v60' : /chemex/i.test(n) ? 'chemex' : /aero/i.test(n) ? 'aero' : 'cup';
  return `<section id="speciality" class="spec" aria-labelledby="spech"><div class="wrap"><div class="spec-copy">
    <svg class="badge" viewBox="0 0 120 120" aria-hidden="true"><defs><path id="ring" d="M60 60m-46 0a46 46 0 1 1 92 0a46 46 0 1 1-92 0"/></defs><text><textPath href="#ring">HAND POURED · ONE CUP AT A TIME · HAND POURED · ONE CUP AT A TIME · </textPath></text></svg>
    <p class="kicker">Brewed by hand</p><h2 id="spech">Speciality <em>coffee</em></h2><p>Choose your brew and we pour it to order.</p></div>
    <div class="spec-cards">${items.map(d => `<article class="spec-card"><svg class="brew" viewBox="0 0 120 140" aria-hidden="true">${brewers[kind(d.name)].art}</svg><h3>${esc(d.name)}</h3><p>${esc(d.desc || brewers[kind(d.name)].blurb)}</p>
      <div class="spec-foot"><b>${money(d.price)}</b>${d.available === false ? '<span class="soldout">Sold out</span>' : `<div class="step" data-id="${esc(d.id)}"></div>`}</div></article>`).join('')}</div></div></section>`;
}
function home() {
  const today = Core.now().date;
  app.innerHTML = `${demoBar()}${nav()}
  <section class="hero"><div class="scene">${still}<div class="wrap"><div class="copy">
      <h1>Good mornings <em>start here.</em></h1>
      <p class="lead">Small-batch bread, slow coffee, and cakes for the moments that deserve more care.</p>
      <div class="actions"><a class="btn" href="#home" data-go="menu">Browse the counter</a><a class="btn ghost" href="#home" data-go="cake">Plan a cake</a></div>
    </div></div></div>
    <div class="wrap"><ul class="signals"><li><small>Doors open daily</small><b>${C.open}</b></li><li><small>Sourdough rhythm</small><b>${esc(C.sourdough)}</b></li><li><small>Seating</small><b>${C.tables.length} tables, ${C.tables.reduce((n, t) => n + t.seats, 0)} seats</b></li></ul></div></section>
  ${specialBanner()}
  ${chapter('menu', '01', `<h2>On the counter</h2><p class="sub">Order ahead for pickup and pay when you collect. Sitting in? Scan the code on your table instead.</p><div id="webtrack"></div>${menuBlock(true)}`)}
  <section class="how"><div class="wrap"><h2>Order from your table</h2><ol>
    <li><h3>Scan</h3><p>Point your phone camera at the QR code on your table.</p></li>
    <li><h3>Choose</h3><p>Pick your coffee and food, and add a note if you like.</p></li>
    <li><h3>Settle in</h3><p>Your order goes straight to our desk. Watch it go from received to served.</p></li></ol></div></section>
  <section id="reserve" class="block"><div class="wrap chapter"><p class="num" aria-hidden="true">02</p><div><h2>Save yourself a seat</h2><p class="sub">Ten tables, from a window seat for two to the long table for eight.</p>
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
      <details class="pre"><summary>Pre-order food for your table (optional)</summary><div class="pick" id="pre"></div></details>
      <div class="pay"><h3>Pay ${C.deposit.percent}% to hold your table</h3>
        <p>Booking amount <b id="pbase"></b> <small id="pwhy"></small><br>Pay now <b id="pdep"></b></p>
        <p><small>${esc(C.deposit.terms)} Send the amount below, then enter the transaction ID.</small></p>
        <ul class="methods">${C.payment.methods.map(x => `<li><b>${esc(x.name)}</b><br>${esc(x.account)}<br><small>${esc(x.holder)}</small></li>`).join('')}</ul>
        <div class="fields"><label>How you paid<select id="paym">${C.payment.methods.map(x => `<option>${esc(x.name)}</option>`).join('')}</select></label>
        <label>Transaction ID<input id="payref" maxlength="40" autocomplete="off"></label></div></div>
      <p class="error" id="berr" role="alert"></p>
      <button class="btn">Request reservation</button>
    </form><div id="booked" class="done" hidden></div>
  </div></div></section>
  ${chapter('cake', '03', `<h2>Tell us what the cake should feel like.</h2><p class="sub">Start with a mood. We will phone you to talk through the rest.</p>
    <form id="cakef" novalidate>
      <fieldset><legend>It should feel</legend><div class="chips">${chips('mood', ['A garden lunch', 'Quietly grand', 'Cosy and nostalgic', 'Bright and playful'])}</div></fieldset>
      <fieldset><legend>It should taste of</legend><div class="chips">${chips('taste', ['Brown butter and pear', 'Dark chocolate and coffee', 'Lemon and elderflower', 'Pistachio and berry'])}</div></fieldset>
      <div class="fields"><label>Date needed<input type="date" name="date" min="${Core.addDays(today, C.cakeNoticeDays)}"></label><label>People to feed<select name="people"><option>6 to 8</option><option>10 to 14</option><option>16 to 24</option><option>25 or more</option></select></label></div>
      <div class="fields"><label>Your name<input name="name" autocomplete="name" maxlength="60"></label><label>Phone<input name="phone" type="tel" autocomplete="tel" maxlength="25"></label></div>
      <label>The moment, in your words<textarea name="story" maxlength="300" placeholder="Dad turns sixty. He loves figs and hates fuss."></textarea></label>
      <div class="pay"><h3>Advance for your cake</h3><p>Pay <b>${money(C.cakeAdvance.amount)}</b> in advance to book your cake. ${esc(C.cakeAdvance.terms)} Send the amount below, then enter the transaction ID.</p>
        <ul class="methods">${C.payment.methods.map(x => `<li><b>${esc(x.name)}</b><br>${esc(x.account)}<br><small>${esc(x.holder)}</small></li>`).join('')}</ul>
        <div class="fields"><label>How you paid<select name="payMethod">${C.payment.methods.map(x => `<option>${esc(x.name)}</option>`).join('')}</select></label><label>Transaction ID<input name="payRef" maxlength="40" autocomplete="off"></label></div></div>
      <p class="error" id="cerr" role="alert"></p><div><button class="btn">Send cake request</button></div></form><div id="caked" class="done" role="status" hidden></div>`)}
  <footer id="visit"><div class="wrap"><div><h2>Baked for the first good thing.</h2><p>${esc(C.tagline)}</p></div>
    <div><h3>Visit</h3><p>${esc(C.address)}</p><p>${esc(C.phone)}</p></div>
    <div><h3>Opening hours</h3><p>Every day from ${C.open}<br>Last table booking ${C.lastBooking}</p></div>
    <div><h3>Staff</h3><p><a href="#desk">Front desk</a><br><a href="#qr">Table QR codes</a></p></div></div></footer>
  <button class="cart btn" id="cart" hidden></button><dialog id="sheet"></dialog>`;
  wireTabs(); wireBooking(); dress(); steppers(); $('#cart').onclick = reviewWeb; every(5000, webTrack);
  $('#cakef').onsubmit = async e => {
    e.preventDefault();
    const f = e.target, b = $('button', f); $('#cerr').textContent = ''; b.disabled = true;
    try { const r = await api.cake(Object.fromEntries(new FormData(f))); f.hidden = true; const d = $('#caked'); d.hidden = false;
      d.innerHTML = `<h3>Your cake note is with us</h3><p>${esc(r.mood)}, ${esc(r.taste)}, for ${r.date}. We will call ${esc(r.phone)} to talk it through.</p><p>Advance sent: ${money(r.advance.amount)} by ${esc(r.advance.method)}, reference ${esc(r.advance.reference)}. We confirm your cake once we see the payment.</p>`; }
    catch (x) { $('#cerr').textContent = x.message; }
    b.disabled = false;
  };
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
  const cats = [...new Set(menu.filter(x => x.available !== false).map(x => x.cat))];
  $('#pre').innerHTML = cats.map(c => `<h3>${esc(c)}</h3>${menu.filter(x => x.cat === c && x.available !== false).map(x => `<label><span>${esc(x.name)}<small>${money(x.price)}</small></span><input type="number" data-pre="${esc(x.id)}" min="0" max="20" step="1" inputmode="numeric" placeholder="0" aria-label="Quantity of ${esc(x.name)}"></label>`).join('')}`).join('');
  const preItems = () => $$('#pre input').map(i => ({ id: i.dataset.pre, qty: Math.floor(Number(i.value)) || 0 })).filter(i => i.qty > 0);
  const quoteUI = () => {
    const q = Core.quote(preItems().map(i => ({ price: menu.find(x => x.id === i.id).price, qty: i.qty })), Number(guests.value));
    $('#pbase').textContent = money(q.base); $('#pdep').textContent = money(q.amount);
    $('#pwhy').textContent = q.food > q.minimum ? '(your pre-order)' : `(minimum ${money(C.deposit.minSpendPerGuest)} per guest)`;
  };
  $('#pre').oninput = quoteUI; guests.addEventListener('change', quoteUI); quoteUI();
  draw(); times();
  $('#book').onsubmit = async e => {
    e.preventDefault();
    const btn = $('#book .btn'); $('#berr').textContent = '';
    if (!chosen) return $('#berr').textContent = 'Pick a table first.';
    btn.disabled = true;
    try {
      const r = await api.reserve({ date: date.value, time: time.value, guests: guests.value, table: chosen, name: $('#name').value, phone: $('#phone').value, note: $('#note').value, items: preItems(), payMethod: $('#paym').value, payRef: $('#payref').value });
      $('#book').hidden = true;
      const d = $('#booked'); d.hidden = false;
      d.innerHTML = `<h3>Request sent to the desk</h3><p>Table ${r.table} for ${r.guests} on ${r.date} at ${r.time}. We will call ${esc(r.phone)} once we have checked your payment.</p><p>Deposit sent: ${money(r.payment.amount)} by ${esc(r.payment.method)}, reference ${esc(r.payment.reference)}.</p><p>Your booking code is <b>${esc(r.code)}</b></p><button class="btn" id="again">Make another booking</button>`;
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
function reviewWeb() { orderSheet(true); }
function review() { orderSheet(false); }
const billRows = b => `${b.service ? `<li><span>Service charge</span><b>${money(b.service)}</b></li>` : ''}${b.tax ? `<li><span>${esc(C.bill.taxLabel)}</span><b>${money(b.tax)}</b></li>` : ''}<li class="total"><span>Total</span><b>${money(b.total)}</b></li>`;
function orderSheet(web) {
  const d = $('#sheet');
  d.innerHTML = `<h2>${web ? 'Your order' : 'Table ' + table.id + ' order'}</h2>${svcChips(web ? 'takeaway' : 'dine-in')}<div id="obill"></div>
    ${web ? `<label>Your name<input id="wname" autocomplete="name" maxlength="60"></label><label>Phone<input id="wphone" type="tel" autocomplete="tel" maxlength="25"></label>
    <label>Pickup<select id="wpick"><option>As soon as possible</option><option>In 15 minutes</option><option>In 30 minutes</option><option>In 1 hour</option></select></label>` : ''}
    <fieldset class="svc"><legend>How would you like to pay?</legend><div class="chips"><label><input type="radio" name="pw" value="counter" checked><span>Pay at the counter</span></label><label><input type="radio" name="pw" value="now"><span>Pay now</span></label></div></fieldset>
    <div id="paynow" hidden><p>Send <b id="npay"></b> to one of these accounts, then enter the transaction ID.</p>
      <ul class="methods">${C.payment.methods.map(x => `<li><b>${esc(x.name)}</b><br>${esc(x.account)}<br><small>${esc(x.holder)}</small></li>`).join('')}</ul>
      <div class="fields"><label>How you paid<select id="opm">${C.payment.methods.map(x => `<option>${esc(x.name)}</option>`).join('')}</select></label><label>Transaction ID<input id="opref" maxlength="40" autocomplete="off"></label></div></div>
    <label>Note for the kitchen<textarea id="onote" maxlength="200" placeholder="Less sugar, no chilli…"></textarea></label><p class="error" id="oerr" role="alert"></p>
    <div class="actions"><button class="btn" id="send">Confirm order</button><button class="btn ghost" id="back">Add more</button></div>`;
  const paint = () => {
    const b = Core.billOf({ items: lines(), service: svc() });
    $('#obill').innerHTML = `<ul class="lines">${lines().map(l => `<li><span>${l.qty} × ${esc(l.name)}</span><b>${money(l.price * l.qty)}</b></li>`).join('')}${billRows(b)}</ul>`;
    $('#npay').textContent = money(b.total);
  };
  paint();
  d.onchange = () => { paint(); $('#paynow').hidden = (document.querySelector('input[name=pw]:checked') || {}).value !== 'now'; };
  d.showModal();
  $('#back').onclick = () => d.close();
  $('#send').onclick = async () => {
    const btn = $('#send'); btn.disabled = true; btn.textContent = 'Sending…';
    const now = (document.querySelector('input[name=pw]:checked') || {}).value === 'now';
    const pay = now ? { when: 'now', method: $('#opm').value, ref: $('#opref').value } : { when: 'counter' };
    const items = lines().map(l => ({ id: l.id, qty: l.qty }));
    try {
      const o = await (web ? api.webOrder({ name: $('#wname').value, phone: $('#wphone').value, pickup: $('#wpick').value, service: svc(), pay, note: $('#onote').value, items })
        : api.order({ table: table.id, key: table.key, service: svc(), pay, note: $('#onote').value, items }));
      const k = web ? 'web' : 'mine'; store.set(k, [...(store.get(k) || []), o.id].slice(-5));
      confirmed(o, web);
    } catch (e) {
      $('#oerr').textContent = e.message; btn.disabled = false; btn.textContent = 'Confirm order';
      if (/we don't have/.test(e.message)) missing(web, e.message);
    }
  };
}
async function missing(web, msg) {
  try { menu = await api.menu(); } catch {}
  Object.keys(cart).forEach(id => { const m = menu.find(x => x.id === id); if (!m || m.available === false) delete cart[id]; });
  $('#sheet').close(); web ? home() : ordering();
  toast(msg.split('.')[0] + '. We removed it from your order.');
}
function confirmed(o, web) {
  const d = $('#sheet'), b = Core.billOf(o);
  cart = {}; steppers();
  d.innerHTML = `<h2>Order confirmed</h2><p><b>Thank you${o.customer ? ', ' + esc(o.customer.name) : ''}. Your order #${o.number} is confirmed.</b></p>
    <p>${o.service === 'takeaway' ? 'Take away' : 'Dine in'}${o.table ? ' · Table ' + o.table : ''}<br>Ready by ${clock(o.dueAt)}</p>
    <ul class="lines">${o.items.map(i => `<li><span>${i.qty} × ${esc(i.name)}</span><b>${money(i.price * i.qty)}</b></li>`).join('')}${billRows(b)}</ul>
    <p>${o.pay && o.pay.when === 'now' ? `You sent ${money(o.pay.amount)} by ${esc(o.pay.method)} (ref ${esc(o.pay.reference)}). We will check the payment shortly.` : 'Pay at the counter when you are ready. Ask for your bill any time.'}</p>
    <div class="actions"><button class="btn" id="done">Done</button></div>`;
  $('#done').onclick = () => { d.close(); if (web) { const t = $('#webtrack'); if (t) t.scrollIntoView({ block: 'center' }); } else scrollTo({ top: 0, behavior: 'smooth' }); };
  web ? webTrack() : tracker();
}
async function webTrack() {
  const mine = view, ids = store.get('web') || [];
  const got = await Promise.all(ids.map(id => api.getOrder(id).catch(() => null)));
  const box = $('#webtrack'); if (!box || mine !== view) return;
  const steps = ['new', 'preparing', 'served'], names = ['Confirmed', 'Preparing', 'Ready'];
  box.innerHTML = got.filter(o => o && o.source === 'website' && o.status !== 'paid' && Date.now() - o.createdAt < 6 * 3600e3).reverse().map(o =>
    `<article class="track"><div><b>Your order #${o.number}</b><span>${money(o.total)}</span></div>${o.dueAt ? `<p><b>Ready by ${new Date(o.dueAt).toLocaleTimeString('en-PK', { hour: '2-digit', minute: '2-digit' })}</b></p>` : ''}<p>${o.items.map(i => `${i.qty} × ${esc(i.name)}`).join(', ')}</p>
    ${unavMsg(o)}${o.status === 'cancelled' ? '<p class="error">Cancelled. Please phone us.</p>' : `<ol>${names.map((n, i) => `<li class="${i <= steps.indexOf(o.status) ? 'on' : ''}">${n}</li>`).join('')}</ol>`}</article>`).join('');
}
async function tracker() {
  const mine = view, ids = store.get('mine') || [];
  const got = await Promise.all(ids.map(id => api.getOrder(id).catch(() => null)));
  const box = $('#mine'); if (!box || mine !== view) return;
  const steps = ['new', 'preparing', 'served'], names = ['Confirmed', 'Preparing', 'Served'];
  box.innerHTML = got.filter(o => o && o.table === table.id && o.status !== 'paid' && Date.now() - o.createdAt < 6 * 3600e3).reverse().map(o =>
    `<article class="track"><div><b>Order #${o.number}</b><span>${money(o.total)}</span></div><p>${o.items.map(i => `${i.qty} × ${esc(i.name)}`).join(', ')}</p>
    ${unavMsg(o)}${o.status === 'cancelled' ? '<p class="error">Cancelled. Please speak to the desk.</p>' : `<ol>${names.map((n, i) => `<li class="${i <= steps.indexOf(o.status) ? 'on' : ''}">${n}</li>`).join('')}</ol>`}</article>`).join('');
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
  app.innerHTML = `${demoBar()}<header class="thead"><div class="wrap"><span class="logo"><i></i>Front desk</span><span><button class="btn small" id="manual">Add order</button> <button class="btn small ghost" id="medit">Edit menu</button> <button class="btn small ghost" id="sound">${audio ? 'Sound is on' : 'Turn on sound'}</button> <a class="btn small ghost" href="#qr">QR codes</a></span></div></header>
    <main class="wrap deskm"><p class="error" id="derr" role="alert"></p><h2>Orders</h2><div class="cols" id="cols"></div><h2>Finished orders</h2><div id="hist"></div><h2>Tables</h2><div class="floor live" id="map"></div><h2>Reservations</h2><div id="res"></div><h2>Cake requests</h2><div id="cakes"></div></main><dialog id="entry" aria-label="Add order"></dialog>`;
  $('#manual').onclick = manualOrder;
  $('#medit').onclick = menuEditor;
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
  const ids = new Set([...data.orders.map(o => o.id), ...data.reservations.map(r => r.id), ...(data.cakes || []).map(c => c.id)]);
  if (seen) {
    const orders = fresh.filter(o => !seen.has(o.id) && !['desk', 'booking'].includes(o.source));
    const bookings = data.reservations.filter(r => !seen.has(r.id));
    const cakes = (data.cakes || []).filter(c => !seen.has(c.id));
    if (orders.length || bookings.length || cakes.length) {
      beep();
      toast([...orders.map(o => `${o.customer ? 'Website order from ' + o.customer.name : 'Table ' + o.table + ' ordered online'}: ${o.items.map(i => `${i.qty} × ${i.name}`).join(', ')}`), ...bookings.map(r => `New booking: table ${r.table}, ${r.date} ${r.time}`), ...cakes.map(c => `New cake request for ${c.date}`)].join(' | '));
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
    const list = data.orders.filter(o => o.status === status).sort((x, y) => (x.dueAt || x.createdAt) - (y.dueAt || y.createdAt));
    return `<section><h3>${title} <span>${list.length}</span></h3>${list.map(o => `<article class="ticket ${status}"><header><b>${where(o)}</b><span>#${o.number} · ordered ${clock(o.createdAt)} (${ago(o.createdAt)})</span></header>
      <em class="from ${o.source === 'desk' ? 'hand' : ''}">${o.source === 'desk' ? 'Added by staff' : o.source === 'website' ? 'Website order' : o.source === 'booking' ? 'Booking pre-order' : 'Online (QR)'}</em><em class="from ${o.service === 'takeaway' ? 'take' : 'dine'}">${o.service === 'takeaway' ? 'Take away' : 'Dine in'}</em>${o.customer ? `<p class="cust"><b>${esc(o.customer.name)}</b>${o.customer.phone ? ' · ' + esc(o.customer.phone) : ''}${o.pickup ? '<br>Pickup: ' + esc(o.pickup) : ''}</p>` : ''}${status !== 'served' ? due(o) : ''}${payLine(o)}<ul>${o.items.map(i => `<li>${i.qty} × ${esc(i.name)}${status !== 'served' ? ` <button class="link" data-na="${o.id}:${i.id}">Not available</button>` : ''}</li>`).join('')}</ul>${o.note ? `<p class="note">${esc(o.note)}</p>` : ''}<p><b>${money(o.total)}</b></p>
      <div>${status === 'served' ? `<button class="btn small" data-bill="${o.id}">Bill and payment</button>` : `<button class="btn small" data-k="orders" data-id="${o.id}" data-s="${next}">${label}</button><button class="link" data-bill="${o.id}">Bill</button>`}${status !== 'served' ? `<button class="link" data-k="orders" data-id="${o.id}" data-s="cancelled">Cancel</button>` : ''}</div></article>`).join('') || '<p class="none">Nothing here.</p>'}</section>`;
  };
  $('#cols').innerHTML = col('New', 'new', 'preparing', 'Start preparing') + col('Preparing', 'preparing', 'served', 'Mark served') + col('Served', 'served', 'paid', 'Mark paid');
  const done = data.orders.filter(o => ['paid', 'cancelled'].includes(o.status)).sort((a, b) => b.createdAt - a.createdAt);
  const paidTotal = done.filter(o => o.status === 'paid').reduce((t, o) => t + o.total, 0);
  $('#hist').innerHTML = done.length ? `<p><b>Paid in the last 24 hours: ${money(paidTotal)}</b></p><ul class="bookings">${done.map(o => `<li><div><b>#${o.number} · ${o.service === 'takeaway' ? 'Take away' : 'Dine in'} · ${where(o)} · ${new Date(o.createdAt).toLocaleTimeString('en-PK', { hour: '2-digit', minute: '2-digit' })} · ${money(o.total)}</b><span>${o.items.map(i => `${i.qty} × ${esc(i.name)}`).join(', ')}${o.note ? ' · ' + esc(o.note) : ''}</span></div><em>${o.status}${o.paidWith ? ' · ' + esc(o.paidWith) : ''}</em><div><button class="link" data-bill="${o.id}">View bill</button></div></li>`).join('')}</ul>` : '<p class="none">Nothing yet. Orders marked paid or cancelled appear here.</p>';
  const rs = data.reservations.filter(r => !['done', 'cancelled'].includes(r.status)).sort((a, b) => (a.date + a.time).localeCompare(b.date + b.time));
  const step = { pending: ['confirmed', 'Confirm'], confirmed: ['seated', 'Guests arrived'], seated: ['done', 'Finished'] };
  $('#res').innerHTML = rs.length ? `<ul class="bookings">${rs.map(r => `<li><div><b>${r.date} · ${r.time} · Table ${r.table}</b><span>${esc(r.name)}, ${r.guests} guests, ${esc(r.phone)} · code ${esc(r.code)}${r.note ? ' · ' + esc(r.note) : ''}</span>${payInfo(r)}</div><em class="${r.status}">${r.status}</em>
    <div>${r.payment && r.payment.status === 'awaiting' ? `<button class="btn small" data-k="reservations" data-id="${r.id}" data-p="received">Payment received</button><button class="link" data-k="reservations" data-id="${r.id}" data-p="missing">Not found</button>` : `<button class="btn small" data-k="reservations" data-id="${r.id}" data-s="${step[r.status][0]}">${step[r.status][1]}</button>`}<button class="link" data-k="reservations" data-id="${r.id}" data-s="cancelled">Cancel</button></div></li>`).join('')}</ul>` : '<p class="none">No upcoming reservations.</p>';
  const cl = (data.cakes || []).filter(c => !['done', 'cancelled'].includes(c.status)).sort((a, b) => a.date.localeCompare(b.date));
  $('#cakes').innerHTML = cl.length ? `<ul class="bookings">${cl.map(c => `<li><div><b>${c.date} · ${esc(c.taste)} · ${esc(c.people)} people</b><span>${esc(c.name)}, ${esc(c.phone)} · ${esc(c.mood)}${c.story ? ' · ' + esc(c.story) : ''}</span>${c.advance ? `<span><b>Advance ${money(c.advance.amount)}</b> · ${esc(c.advance.method)} · ref ${esc(c.advance.reference)} · ${c.advance.status === 'received' ? 'received' : c.advance.status === 'missing' ? 'NOT FOUND, check the account' : 'check your account'}</span>` : ''}</div><em class="${c.status === 'new' ? 'pending' : ''}">${c.status}</em>
    <div>${c.advance && c.advance.status === 'awaiting' ? `<button class="btn small" data-k="cakes" data-id="${c.id}" data-p="received">Payment received</button><button class="link" data-k="cakes" data-id="${c.id}" data-p="missing">Not found</button>` : `<button class="btn small" data-k="cakes" data-id="${c.id}" data-s="${c.status === 'new' ? 'confirmed' : 'done'}">${c.status === 'new' ? 'Confirm' : 'Finished'}</button>`}<button class="link" data-k="cakes" data-id="${c.id}" data-s="cancelled">Cancel</button></div></li>`).join('')}</ul>` : '<p class="none">No cake requests.</p>';
  $$('[data-na]').forEach(b => b.onclick = async () => {
    if (!b.dataset.sure) { b.dataset.sure = 1; return b.textContent = 'Click again: we do not have it'; }
    b.disabled = true;
    try { const [oid, iid] = b.dataset.na.split(':'); await api.unavailable(oid, iid); toast('Removed and marked sold out. The customer sees a message. Refund any online payment.'); await refresh(); }
    catch (e) { toast(e.message); b.disabled = false; }
  });
  $$('[data-bill]').forEach(b => b.onclick = () => {
    const o = data.orders.find(x => x.id === b.dataset.bill); if (!o) return;
    const dep = o.table ? data.reservations.find(r => r.table === o.table && r.status === 'seated' && r.payment && r.payment.status === 'received') : null;
    showBill(o, dep ? dep.payment.amount : 0);
  });
  $$('[data-p]').forEach(b => b.onclick = async () => { b.disabled = true; try { await api.pay(b.dataset.id, b.dataset.p); await refresh(); } catch (e) { toast(e.message); b.disabled = false; } });
  $$('[data-s]').forEach(b => b.onclick = async () => {
    // cancelling needs a second click
    if (b.dataset.s === 'cancelled' && !b.dataset.sure) { b.dataset.sure = 1; return b.textContent = 'Click again to cancel'; }
    b.disabled = true;
    try { await api.status(b.dataset.k, b.dataset.id, b.dataset.s); await refresh(); } catch (e) { toast(e.message); b.disabled = false; }
  });
}

/* ---------- order typed in by staff ---------- */
function manualOrder() {
  const d = $('#entry'); d.classList.remove('wide');
  const cats = [...new Set(menu.map(x => x.cat))];
  d.innerHTML = `<form><h2>Add order</h2>${svcChips('dine-in')}<label>Table<select id="mtable"><option value="">Choose a table</option>${C.tables.map(t => `<option value="${t.id}">Table ${t.id}</option>`).join('')}</select></label>
    <div class="pick">${cats.map(c => `<h3>${c}</h3>${menu.filter(x => x.cat === c).map(x => `<label><span>${esc(x.name)}<small>${money(x.price)}</small></span><input type="number" id="q-${x.id}" data-id="${x.id}" min="0" max="20" step="1" inputmode="numeric" placeholder="0"></label>`).join('')}`).join('')}</div>
    <label>Customer name (optional)<input id="mname" maxlength="60"></label><label>Note for the kitchen<input id="mnote" maxlength="200"></label><p class="lines total" id="mtotal" aria-live="polite">Total: ${money(0)}</p><p class="error" id="merr" role="alert"></p>
    <div class="actions"><button class="btn" id="msave">Save order</button><button type="button" class="btn ghost" id="mclose">Close</button></div></form>`;
  const picked = () => $$('input[data-id]', d).map(i => ({ id: i.dataset.id, qty: Number(i.value) })).filter(i => i.qty);
  $('.pick', d).oninput = () => $('#mtotal').textContent = 'Total: ' + money(picked().reduce((s, i) => s + menu.find(x => x.id === i.id).price * i.qty, 0));
  $('#mclose').onclick = () => d.close();
  $('form', d).onsubmit = async e => {
    e.preventDefault();
    if (svc() === 'dine-in' && !$('#mtable').value) return $('#merr').textContent = 'Choose a table.';
    const b = $('#msave'); b.disabled = true;
    try { const o = await api.deskOrder({ table: Number($('#mtable').value) || undefined, service: svc(), name: $('#mname').value, items: picked(), note: $('#mnote').value }); d.close(); toast(`Order #${o.number} added`); await refresh(); }
    catch (x) { $('#merr').textContent = x.message === 'Your order is empty.' ? 'Enter a quantity for at least one item.' : x.message; b.disabled = false; }
  };
  d.showModal();
}

/* ---------- bill and payment (staff) ---------- */
const stamp = t => new Date(t).toLocaleString('en-PK', { day: '2-digit', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' });
function billHtml(o, credit) {
  const b = Core.billOf({ ...o, credit: credit ? { amount: credit } : null });
  const row = (x, v, cls) => `<tr class="${cls || ''}"><td>${x}</td><td>${v}</td></tr>`;
  return `<div class="rc"><h2>${esc(C.name)}</h2><p>${esc(C.tagline)}</p><p>${esc(C.address)}<br>${esc(C.phone)}</p><hr>
    <p><b>Bill #${o.number}</b><br>Ordered ${stamp(o.createdAt)}<br>${o.service === 'takeaway' ? 'Take away' : 'Dine in'}${o.table ? ' · Table ' + o.table : ''}${o.customer ? '<br>' + esc(o.customer.name) + (o.customer.phone ? ' · ' + esc(o.customer.phone) : '') : ''}</p><hr>
    <table>${o.items.map(i => row(`${i.qty} × ${esc(i.name)}`, money(i.price * i.qty))).join('')}</table><hr>
    <table>${row('Subtotal', money(b.subtotal))}${b.service ? row(`Service charge (${C.bill.serviceChargePercent}%)`, money(b.service)) : ''}${b.tax ? row(`${esc(C.bill.taxLabel)} (${C.bill.taxPercent}%)`, money(b.tax)) : ''}${row('Total', money(b.total), 'big')}${b.credit ? row('Less table deposit', '- ' + money(b.credit)) : ''}${b.online ? row(`Paid online (${esc(o.pay.method)})`, '- ' + money(b.online)) : ''}${b.credit || b.online ? row('Amount due', money(b.due), 'big') : ''}</table>
    ${o.paidWith ? `<hr><p>Paid by ${esc(o.paidWith)}<br>${stamp(o.paidAt)}</p>` : ''}<hr><p>${esc(C.bill.footer)}</p></div>`;
}
function printHtml(inner) {
  const f = document.createElement('iframe'); f.style.cssText = 'position:fixed;width:0;height:0;border:0;right:0;bottom:0'; document.body.append(f);
  const w = f.contentWindow; w.document.open();
  w.document.write(`<!doctype html><title>Bill</title><style>body{font:13px/1.4 monospace;width:72mm;margin:0 auto;color:#000}h2{margin:0;text-align:center}p{margin:4px 0;text-align:center}table{width:100%;border-collapse:collapse}td:last-child{text-align:right}tr.big td{font-weight:bold;font-size:15px}hr{border:0;border-top:1px dashed #000}</style>${inner}`);
  w.document.close(); w.focus(); w.print(); setTimeout(() => f.remove(), 2000);
}
function showBill(o, dep) {
  const d = $('#entry'), paid = o.status === 'paid'; d.classList.remove('wide');
  const credit = o.credit ? o.credit.amount : paid ? 0 : dep || 0;
  d.innerHTML = `<div id="rcpt"></div>${paid ? '' : `<label>Less table deposit already paid (Rs)<input id="bcredit" type="number" min="0" step="1" inputmode="numeric" value="${credit}"></label>
    <label>Customer paid by<select id="bpay">${Core.PAY_METHODS.map(m => `<option ${o.pay && o.pay.when === 'now' && o.pay.method === m ? 'selected' : ''}>${m}</option>`).join('')}</select></label>`}${o.pay && o.pay.when === 'now' && o.pay.status !== 'received' && !paid ? '<p class="error">The online payment has not been marked as received yet.</p>' : ''}<p class="error" id="berr2" role="alert"></p>
    <div class="actions">${paid ? '' : '<button class="btn" id="bconfirm">Confirm payment</button>'}${DEMO ? '' : '<button class="btn ghost" id="bprint">Print bill</button>'}<button class="btn ghost" id="bclose">Close</button></div>`;
  const paint = () => $('#rcpt').innerHTML = billHtml(o, paid ? credit : Math.max(0, Math.floor(Number($('#bcredit').value) || 0)));
  paint(); if (!paid) $('#bcredit').oninput = paint;
  $('#bclose').onclick = () => d.close();
  if (!DEMO) $('#bprint').onclick = () => printHtml($('#rcpt').innerHTML);
  if (!paid) $('#bconfirm').onclick = async () => {
    const btn = $('#bconfirm'); btn.disabled = true;
    try { const r = await api.payOrder(o.id, $('#bpay').value, Math.floor(Number($('#bcredit').value) || 0)); d.close(); toast(`Order #${r.number} paid by ${r.paidWith}`); await refresh(); }
    catch (e) { $('#berr2').textContent = e.message; btn.disabled = false; }
  };
  d.showModal();
}

/* ---------- menu editor (staff) ---------- */
async function menuEditor() {
  const d = $('#entry');
  try { menu = await api.menu(); } catch (e) { return toast(e.message); }
  const row = x => `<form class="mrow" data-id="${esc(x.id)}"><input name="name" value="${esc(x.name)}" maxlength="80" aria-label="Name"><input name="price" type="number" min="0" max="100000" step="1" inputmode="numeric" value="${x.price}" aria-label="Price in rupees">
    <label class="chk"><input type="checkbox" name="available" ${x.available !== false ? 'checked' : ''}> On sale</label><input type="hidden" name="cat" value="${esc(x.cat)}"><input type="hidden" name="desc" value="${esc(x.desc || '')}">
    <button class="btn small">Save</button><button type="button" class="link" data-del>Delete</button>${x.edited ? '<em class="from hand">Changed by staff</em>' : ''}</form>`;
  d.classList.add('wide');
  d.innerHTML = `<h2>Edit menu</h2><p class="none">Changes show on the website and the table QR menu straight away. Untick "On sale" to mark an item sold out.</p>
    <form id="madd"><h3>Add an item</h3><div class="fields"><label>Category<input name="cat" list="mcats" required maxlength="40"></label><label>Name<input name="name" required maxlength="80"></label>
    <label>Price (Rs)<input name="price" type="number" min="0" max="100000" step="1" inputmode="numeric" required></label><label>Description (optional)<input name="desc" maxlength="150"></label></div>
    <datalist id="mcats"></datalist><p class="error" id="maerr" role="alert"></p><div><button class="btn small">Add to menu</button></div></form>
    <div id="mlist"></div><div class="actions"><button type="button" class="btn ghost" id="mclose">Close</button></div>`;
  const paint = () => {
    const cs = [...new Set(menu.map(x => x.cat))];
    $('#mcats').innerHTML = cs.map(c => `<option value="${esc(c)}">`).join('');
    $('#mlist').innerHTML = cs.map(c => `<h3>${esc(c)}</h3>${menu.filter(x => x.cat === c).map(row).join('')}`).join('') || '<p class="none">The menu is empty.</p>';
  };
  paint();
  $('#mclose').onclick = () => d.close();
  $('#mlist').onsubmit = async e => {
    e.preventDefault();
    const f = e.target, v = Object.fromEntries(new FormData(f)), b = $('.btn', f);
    b.disabled = true;
    try {
      const it = await api.saveItem({ id: f.dataset.id, name: v.name, cat: v.cat, desc: v.desc, price: v.price, available: !!v.available });
      menu = menu.map(x => x.id === it.id ? it : x); f.outerHTML = row(it); toast('Saved');
    } catch (x) { toast(x.message); b.disabled = false; }
  };
  $('#mlist').onclick = async e => {
    const x = e.target.closest('[data-del]'); if (!x) return;
    if (!x.dataset.sure) { x.dataset.sure = 1; return x.textContent = 'Click again to delete'; }
    const id = x.closest('form').dataset.id;
    try { await api.delItem(id); menu = menu.filter(i => i.id !== id); paint(); toast('Deleted'); } catch (err) { toast(err.message); }
  };
  $('#madd').onsubmit = async e => {
    e.preventDefault(); $('#maerr').textContent = '';
    try { const it = await api.saveItem({ ...Object.fromEntries(new FormData(e.target)), available: true }); menu.push(it); e.target.reset(); paint(); toast('Added to the menu'); }
    catch (x) { $('#maerr').textContent = x.message; }
  };
  d.showModal();
}

/* ---------- printable table QR cards ---------- */
function qrSvg(text) {
  const q = new QRLib.QRCode(-1, QRLib.Level.M); q.addData(text); q.make();
  const n = q.getModuleCount(); let d = '';
  for (let r = 0; r < n; r++) for (let c = 0; c < n; c++) if (q.isDark(r, c)) d += `M${c + 4} ${r + 4}h1v1h-1z`;
  return `<svg viewBox="0 0 ${n + 8} ${n + 8}" shape-rendering="crispEdges" role="img" aria-label="QR code"><rect width="100%" height="100%" fill="#fff"/><path d="${d}" fill="#33231a"/></svg>`;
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
async function route() {
  const mine = ++view; cart = {}; clearInterval(timer); last = ''; document.title = C.name;
  const h = location.hash.slice(1);
  if (h !== 'qr') { try { menu = await api.menu(); } catch {} if (mine !== view) return; }
  if (h === 'desk') desk(); else if (h === 'qr') qrPage(); else if (table && !DEMO || h === 'order') ordering(); else home();
  scrollTo(0, 0);
}
document.addEventListener('click', async e => {
  const a = e.target.closest('[data-go]'); if (!a) return;
  e.preventDefault();
  if (!$('#' + a.dataset.go)) { history.replaceState(null, '', '#home'); await route(); }
  $('#' + a.dataset.go).scrollIntoView({ behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' });
});
addEventListener('hashchange', route);
route();
})();
