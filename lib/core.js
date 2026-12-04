/* Menu, opening hours and the ordering / booking rules.
   Used by the server and by the browser preview. EDIT YOUR MENU AND PRICES HERE. */
(function (g) {
  const config = {
    name: 'The Other Side',
    tagline: 'Coffee Vibe Bakery & Breakfast',
    currency: 'Rs',
    timezone: 'Asia/Karachi',
    open: '08:00',
    lastBooking: '21:30',
    slotMinutes: 30,
    sittingMinutes: 90,
    maxDaysAhead: 30,
    cakeNoticeDays: 7,
    // Table deposit: the customer pays this share of the booking amount to hold a table.
    // Booking amount = the pre-ordered food, or the minimum spend for the party, whichever is higher.
    deposit: { percent: 50, minSpendPerGuest: 1000, terms: 'Your deposit counts towards your bill. Ask us about cancellations.' },
    // Where customers send the deposit. REPLACE with your real accounts.
    payment: { methods: [
      { name: 'Easypaisa', account: 'Add your Easypaisa number', holder: 'Add account name' },
      { name: 'JazzCash', account: 'Add your JazzCash number', holder: 'Add account name' },
      { name: 'Bank transfer', account: 'Add your bank and account number', holder: 'Add account name' }
    ] },
    // Advance paid when a customer requests a cake. The rest is paid when the cake is collected.
    cakeAdvance: { amount: 2000, terms: 'The advance counts towards the price of your cake. We phone you to confirm the final price.' },
    // Bill settings. Set your own rates (0 means none).
    bill: { serviceChargePercent: 0, taxPercent: 0, taxLabel: 'Sales tax', footer: 'Thank you for visiting The Other Side.' },
    prepMinutes: 10, // target time to serve a table order, shown as the countdown on the desk
    sourdough: 'Mixed at noon, baked at dawn', // example: change to your own
    // Replace with your real details
    address: 'Add your street address here',
    phone: 'Add your phone number here',
    tables: [
      { id: 1, seats: 2, spot: 'Window' }, { id: 2, seats: 2, spot: 'Window' },
      { id: 3, seats: 2, spot: 'Window' }, { id: 4, seats: 4, spot: 'Main room' },
      { id: 5, seats: 4, spot: 'Main room' }, { id: 6, seats: 4, spot: 'Main room' },
      { id: 7, seats: 4, spot: 'Main room' }, { id: 8, seats: 6, spot: 'Sofa corner' },
      { id: 9, seats: 6, spot: 'Sofa corner' }, { id: 10, seats: 8, spot: 'Long table' }
    ]
  };
  // Starting menu (from the printed menu). After the first start, staff edit the menu from the front desk.
  let n = 0;
  const m = (cat, name, price, desc) => ({ id: 'm' + (++n), cat, name, price, desc: desc || '', available: true });
  const pair = (cat, name, iced, hot, desc) => [m(cat, `${name} (Iced)`, iced, desc), ...(hot ? [m(cat, `${name} (Hot)`, hot, desc)] : [])];
  const menu = [
    ...[['The Espresso', 440], ['The Americano', 550], ['The Cortado', 560], ['The Flat White', 660], ['The Cappuccino', 660], ['The Café Latte', 670]].map(([a, b]) => m('The Classics', a, b)),
    ...[['The Spanish Latte', 750, 740], ['The French Vanilla Latte', 760, 740], ['The Caramel Latte', 760, 720], ['The Caramel Popcorn Latte', 770, 770], ['The Salted Caramel Latte', 770, 730],
        ['The Hazelnut Latte', 760, 740], ['The Roasted Toffee Nut Latte', 790, 770], ['The Tiramisu Latte', 880, 0], ['The Pistachio Latte', 1080, 990], ['The Mocha Latte', 860, 840]]
      .flatMap(([a, i, h]) => pair('The Flavored Latte', a, i, h)),
    ...pair('The Flavored Latte', 'The Irish Latte', 760, 750, 'New in town'),
    ...[['The French Vanilla Frappe', 930], ['The Caramel Frappe', 930], ['The Salted Caramel Frappe', 930], ['The Hazelnut Frappe', 930], ['The Mocha Frappe', 990], ['The Lotus Frappe', 990],
        ['The Pistachio Frappe', 1270], ['The Cookies & Cream Frappe', 980]].map(([a, b]) => m('The Frappes', a, b, 'Iced')),
    m('The Frappes', 'The KitKat Frappe', 1049, 'Iced. Introduced for the first time in Gujranwala.'),
    ...pair('The Matcha', 'The Vanilla Matcha', 970, 980),
    ...['Strawberry', 'Blueberry', 'Mango'].flatMap(f => pair('The Matcha', `The ${f} Matcha`, 1099, 0)),
    m('The Cool Side', 'Pink Obsession (The Strawberry)', 760, 'Iced'), m('The Cool Side', 'The Blue Ocean', 760, 'Iced'),
    ...['Strawberry', 'Blueberry', 'Mango'].map(f => m('The Smoothies', `The ${f} Smoothie`, 1149, 'Iced')),
    m('The Hot Chocolates', 'The Belgium Hot Chocolate', 949, 'Hot'),
    ...pair('The Taro', 'Taro Milk Tea', 899, 870, 'A sweet, creamy and vibrant purple beverage made from taro root, taro powder, milk and tea.'),
    ...[['Oreo Cookie', 549], ['Lotus Cookie', 549], ['Chocolate Cookie', 549], ['Dark Chocolate Cookie', 599], ['Chocolate Banana Bread', 599], ['Chocolate Eclair', 649], ['Dark Chocolate Eclair', 690],
        ['Nutella Brownie', 640], ['Coffee Cake', 790], ['Lotus Cake', 930], ['Chocolate Dream Cake', 710], ['San Sebastian Cheesecake', 999]].map(([a, b]) => m('The Sweet Finale', a, b)),
    m('Speciality Coffees', 'V60', 1199), m('Speciality Coffees', 'Chemex', 1149), m('Speciality Coffees', 'Aeropress', 1199),
    m('Extras', 'Extra Shot', 160), m('Extras', 'Extra Flavor', 99), m('Extras', 'Mineral Water', 95)
  ];
  const menuOf = db => db.menu || menu;

  const fail = (msg, status) => { const e = new Error(msg); e.status = status || 400; throw e; };
  const clean = (v, n) => String(v == null ? '' : v).replace(/[\u0000-\u001f]/g, ' ').trim().slice(0, n);
  const mins = t => { const [h, mm] = t.split(':').map(Number); return h * 60 + mm; };
  function now() {
    const p = {};
    new Intl.DateTimeFormat('en-CA', { timeZone: config.timezone, year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' })
      .formatToParts(new Date()).forEach(x => p[x.type] = x.value);
    return { date: `${p.year}-${p.month}-${p.day}`, time: `${p.hour}:${p.minute}` };
  }
  const addDays = (d, n) => new Date(Date.parse(d + 'T00:00:00Z') + n * 864e5).toISOString().slice(0, 10);
  function slots(date) {
    const out = [], t = now();
    for (let x = mins(config.open); x <= mins(config.lastBooking); x += config.slotMinutes) {
      const s = String(x / 60 | 0).padStart(2, '0') + ':' + String(x % 60).padStart(2, '0');
      if (date > t.date || (date === t.date && s > t.time)) out.push(s);
    }
    return out;
  }
  const holds = r => r.status === 'pending' || r.status === 'confirmed' || r.status === 'seated';
  const booked = (db, date, time) => db.reservations
    .filter(r => holds(r) && r.date === date && Math.abs(mins(r.time) - mins(time)) < config.sittingMinutes)
    .map(r => r.table);

  const PICKUP = { 'As soon as possible': 10, 'In 15 minutes': 15, 'In 30 minutes': 30, 'In 1 hour': 60 };
  function placeOrder(db, body, id, source) {
    const web = source === 'web';
    const service = ['dine-in', 'takeaway'].includes(body.service) ? body.service : web ? 'takeaway' : 'dine-in';
    const found = config.tables.find(t => t.id === Number(body.table)) || null, table = web ? null : found;
    if (!web && !found && !(source === 'desk' && service === 'takeaway')) fail('That table does not exist. Please scan the QR code on your table.');
    const from = web ? 'website' : source === 'desk' ? 'desk' : source === 'booking' ? 'booking' : 'online';
    let customer, pickup, dueAt = Date.now() + config.prepMinutes * 60000;
    if (web) {
      customer = { name: clean(body.name, 60), phone: clean(body.phone, 25) };
      if (customer.name.length < 2) fail('Enter your name.');
      if (customer.phone.replace(/\D/g, '').length < 7) fail('Enter a phone number we can reach you on.');
      pickup = clean(body.pickup, 30);
      if (!Object.hasOwn(PICKUP, pickup)) pickup = 'As soon as possible';
      dueAt = Date.now() + PICKUP[pickup] * 60000;
    } else if (source === 'desk' && service === 'takeaway') {
      customer = { name: clean(body.name, 60) || 'Walk-in', phone: clean(body.phone, 25) };
    }
    if (!Array.isArray(body.items) || !body.items.length) fail('Your order is empty.');
    if (body.items.length > 40) fail('That order is too large. Please ask at the desk.');
    const gone = [];
    const items = body.items.map(i => {
      const it = menuOf(db).find(x => x.id === i.id), qty = Number(i.qty);
      if (!it || !Number.isInteger(qty) || qty < 1 || qty > 20) fail('An item in your order is not valid. Refresh and try again.');
      if (it.available === false) { gone.push(it.name); return null; }
      return { id: it.id, name: it.name, price: it.price, qty };
    });
    if (gone.length) fail(`Sorry, we don't have ${gone.join(', ')} right now. Please remove ${gone.length > 1 ? 'them' : 'it'} and order again.`);
    let pay;
    if (source !== 'desk' && source !== 'booking') {
      const p = body.pay || {};
      if (p.when === 'now') {
        const method = config.payment.methods.find(x => x.name === clean(p.method, 30));
        if (!method) fail('Choose how you paid.');
        const ref = clean(p.ref, 40);
        if (ref.length < 4) fail('Enter the transaction ID from your payment.');
        if (refUsed(db, method.name, ref)) fail('That transaction ID has already been used.');
        pay = { when: 'now', method: method.name, reference: ref, amount: billOf({ items, service }).total, status: 'awaiting' };
      } else pay = { when: 'counter' };
    }
    const order = {
      id, number: ++db.counter, table: table ? table.id : null, customer, pickup, dueAt, service, pay, items, note: clean(body.note, 200),
      total: items.reduce((s, i) => s + i.price * i.qty, 0), status: 'new', source: from, createdAt: Date.now()
    };
    db.orders.push(order);
    return order;
  }

  const refUsed = (db, method, ref) => [
    ...db.reservations.filter(x => x.payment && x.status !== 'cancelled').map(x => x.payment),
    ...(db.cakes || []).filter(x => x.advance && x.status !== 'cancelled').map(x => x.advance),
    ...db.orders.filter(x => x.pay && x.pay.reference && x.status !== 'cancelled').map(x => x.pay)
  ].some(p => p.method === method && p.reference.toLowerCase() === ref.toLowerCase());
  function cleanItems(db, raw) {
    if (raw == null) return [];
    if (!Array.isArray(raw) || raw.length > 40) fail('That pre-order is too large. Please ask at the desk.');
    return raw.map(i => {
      const it = menuOf(db).find(x => x.id === i.id), qty = Number(i.qty);
      if (!it || !Number.isInteger(qty) || qty < 1 || qty > 20) fail('An item in your pre-order is not valid. Refresh and try again.');
      if (it.available === false) fail(`Sorry, we don't have ${it.name} right now. Please remove it from your pre-order.`);
      return { id: it.id, name: it.name, price: it.price, qty };
    });
  }
  function quote(items, guests) {
    const food = items.reduce((s, i) => s + i.price * i.qty, 0), minimum = guests * config.deposit.minSpendPerGuest, base = Math.max(food, minimum);
    return { food, minimum, base, amount: Math.ceil(base * config.deposit.percent / 100) };
  }
  function reserve(db, body, id) {
    const name = clean(body.name, 60), phone = clean(body.phone, 25), guests = Number(body.guests);
    const date = clean(body.date, 10), time = clean(body.time, 5);
    const table = config.tables.find(t => t.id === Number(body.table));
    if (name.length < 2) fail('Enter your name.');
    if (phone.replace(/\D/g, '').length < 7) fail('Enter a phone number we can reach you on.');
    if (!/^\d{4}-\d\d-\d\d$/.test(date) || date > addDays(now().date, config.maxDaysAhead)) fail(`Choose a date within the next ${config.maxDaysAhead} days.`);
    if (!slots(date).includes(time)) fail('Choose a time that is still ahead, during opening hours.');
    if (!table) fail('Choose a table.');
    if (!Number.isInteger(guests) || guests < 1 || guests > table.seats) fail(`Table ${table.id} seats up to ${table.seats}.`);
    if (booked(db, date, time).includes(table.id)) fail('That table was just booked. Choose another table or time.', 409);
    const items = cleanItems(db, body.items), q = quote(items, guests);
    const method = config.payment.methods.find(x => x.name === clean(body.payMethod, 30));
    if (!method) fail('Choose how you paid.');
    const ref = clean(body.payRef, 40);
    if (ref.length < 4) fail('Enter the transaction ID from your payment.');
    if (refUsed(db, method.name, ref)) fail('That transaction ID has already been used.');
    const r = { id, code: id.slice(-5).toUpperCase(), name, phone, guests, date, time, table: table.id, note: clean(body.note, 200), items, total: q.base,
      payment: { method: method.name, reference: ref, amount: q.amount, status: 'awaiting' }, status: 'pending', createdAt: Date.now() };
    db.reservations.push(r);
    return r;
  }

  function cake(db, body, id) {
    const name = clean(body.name, 60), phone = clean(body.phone, 25), date = clean(body.date, 10);
    const mood = clean(body.mood, 60), taste = clean(body.taste, 60), people = clean(body.people, 20);
    if (!mood || !taste) fail('Choose a feeling and a flavour.');
    if (!/^\d{4}-\d\d-\d\d$/.test(date) || date < addDays(now().date, config.cakeNoticeDays) || date > addDays(now().date, 365)) fail(`Pick a date at least ${config.cakeNoticeDays} days from today.`);
    if (name.length < 2) fail('Enter your name.');
    if (phone.replace(/\D/g, '').length < 7) fail('Enter a phone number we can reach you on.');
    const method = config.payment.methods.find(x => x.name === clean(body.payMethod, 30));
    if (!method) fail('Choose how you paid the advance.');
    const ref = clean(body.payRef, 40);
    if (ref.length < 4) fail('Enter the transaction ID from your advance payment.');
    if (refUsed(db, method.name, ref)) fail('That transaction ID has already been used.');
    const row = { id, name, phone, date, mood, taste, people, story: clean(body.story, 300),
      advance: { method: method.name, reference: ref, amount: config.cakeAdvance.amount, status: 'awaiting' }, status: 'new', createdAt: Date.now() };
    (db.cakes = db.cakes || []).push(row);
    return row;
  }

  function saveItem(db, b, newId) {
    const name = clean(b.name, 80), cat = clean(b.cat, 40), desc = clean(b.desc, 150), price = Number(b.price);
    if (!name) fail('Enter a name.');
    if (!cat) fail('Enter a category.');
    if (b.price === '' || b.price == null || !Number.isInteger(price) || price < 0 || price > 100000) fail('Price must be a whole number of rupees.');
    db.menu = db.menu || JSON.parse(JSON.stringify(menu));
    let it = b.id ? db.menu.find(x => x.id === b.id) : null;
    if (b.id && !it) fail('That item no longer exists.', 404);
    if (!it) { if (db.menu.length >= 300) fail('The menu is full.'); it = { id: newId }; db.menu.push(it); }
    Object.assign(it, { name, cat, desc, price, available: b.available !== false, edited: true });
    return it;
  }
  function deleteItem(db, id) {
    db.menu = db.menu || JSON.parse(JSON.stringify(menu));
    if (!db.menu.some(x => x.id === id)) fail('That item no longer exists.', 404);
    db.menu = db.menu.filter(x => x.id !== id);
  }

  const CAKE_STATUS = ['new', 'confirmed', 'done', 'cancelled'];
  const ORDER_STATUS = ['new', 'preparing', 'served', 'paid', 'cancelled'];
  const BOOKING_STATUS = ['pending', 'confirmed', 'seated', 'done', 'cancelled'];
  function setPayment(db, id, state) {
    const r = db.reservations.find(x => x.id === id) || (db.cakes || []).find(x => x.id === id) || db.orders.find(x => x.id === id);
    const p = r && (r.payment || r.advance || (r.pay && r.pay.when === 'now' ? r.pay : null));
    if (!p) fail('Not found.', 404);
    if (!['received', 'missing'].includes(state)) fail('Unknown payment status.');
    p.status = state;
    if (state === 'received' && (r.payment || r.advance) && (r.status === 'pending' || r.status === 'new')) r.status = 'confirmed';
    return r;
  }
  const PAY_METHODS = ['Cash', 'Card', 'Easypaisa', 'JazzCash', 'Bank transfer'];
  function billOf(o) {
    const subtotal = o.items.reduce((s, i) => s + i.price * i.qty, 0);
    const service = o.service === 'takeaway' ? 0 : Math.round(subtotal * config.bill.serviceChargePercent / 100);
    const tax = Math.round((subtotal + service) * config.bill.taxPercent / 100);
    const total = subtotal + service + tax, credit = Math.min(total, (o.credit && o.credit.amount) || 0);
    const online = o.pay && o.pay.when === 'now' && o.pay.status === 'received' ? Math.min(o.pay.amount, total - credit) : 0;
    return { subtotal, service, tax, total, credit, online, due: total - credit - online };
  }
  function unavailableItem(db, orderId, itemId) {
    const o = db.orders.find(x => x.id === orderId);
    if (!o) fail('Not found.', 404);
    if (o.status === 'paid' || o.status === 'cancelled') fail('This order is already finished.');
    const it = o.items.find(i => i.id === itemId);
    if (!it) fail('That item is not in this order.', 404);
    o.items = o.items.filter(i => i.id !== itemId);
    (o.unavailable = o.unavailable || []).push({ id: it.id, name: it.name, qty: it.qty });
    o.total = o.items.reduce((s, i) => s + i.price * i.qty, 0);
    if (!o.items.length) o.status = 'cancelled';
    if (db.menu) { const m = db.menu.find(x => x.id === itemId); if (m) { m.available = false; m.edited = true; } }
    return o;
  }
  function payOrder(db, id, method, credit) {
    const o = db.orders.find(x => x.id === id);
    if (!o) fail('Not found.', 404);
    if (!PAY_METHODS.includes(method)) fail('Choose how the customer paid.');
    if (o.status === 'paid') fail('This order is already paid.');
    if (o.status === 'cancelled') fail('This order was cancelled.');
    if (credit != null) {
      const k = Math.floor(Number(credit));
      if (!(k >= 0)) fail('Enter a valid deposit amount.');
      if (k) o.credit = { label: 'Table deposit', amount: k }; else delete o.credit;
    }
    o.bill = billOf(o); o.paidWith = method; o.paidAt = Date.now(); o.status = 'paid';
    return o;
  }
  function setStatus(db, kind, id, status, newId) {
    const list = (kind === 'orders' ? db.orders : kind === 'cakes' ? db.cakes : db.reservations) || [];
    const row = list.find(x => x.id === id);
    if (!row) fail('Not found.', 404);
    if (!(kind === 'orders' ? ORDER_STATUS : kind === 'cakes' ? CAKE_STATUS : BOOKING_STATUS).includes(status)) fail('Unknown status.');
    row.status = status;
    if (kind === 'reservations' && status === 'seated' && row.items && row.items.length && !row.orderId) {
      try {
        const o = placeOrder(db, { table: row.table, items: row.items, note: `Pre-order, booking ${row.code}` }, newId, 'booking');
        row.orderId = o.id;
        if (row.payment && row.payment.status === 'received') o.credit = { label: 'Table deposit', amount: row.payment.amount };
      }
      catch { row.preorderFailed = true; }
    }
    return row;
  }
  const empty = () => ({ counter: 100, orders: [], reservations: [], cakes: [], menu: JSON.parse(JSON.stringify(menu)) });

  const core = { config, menu, now, addDays, slots, booked, placeOrder, reserve, cake, setStatus, setPayment, quote, unavailableItem, payOrder, billOf, PAY_METHODS, menuOf, saveItem, deleteItem, empty };
  if (typeof module !== 'undefined') module.exports = core; else g.Core = core;
})(this);
