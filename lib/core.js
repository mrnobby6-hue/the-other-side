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
  const m = (id, cat, name, price, desc) => ({ id, cat, name, price, desc });
  const menu = [
    m('esp', 'Coffee', 'Espresso', 350, 'Short, dark and syrupy.'),
    m('cap', 'Coffee', 'Cappuccino', 550, 'Equal parts espresso, milk and foam.'),
    m('flat', 'Coffee', 'Flat White', 600, 'Double shot under silky milk.'),
    m('span', 'Coffee', 'Spanish Latte', 700, 'Espresso with sweetened milk.'),
    m('moc', 'Coffee', 'Mocha', 680, 'Espresso, chocolate, steamed milk.'),
    m('cold', 'Cold', 'Cold Brew', 600, 'Steeped slowly, served over ice.'),
    m('ilat', 'Cold', 'Iced Latte', 650, 'Chilled milk and a double shot.'),
    m('mang', 'Cold', 'Mango Smoothie', 590, 'Mango and yoghurt.'),
    m('lime', 'Cold', 'Mint Lemonade', 450, 'Fresh lime, mint, a little sparkle.'),
    m('side', 'Breakfast', 'The Other Side Platter', 1450, 'Eggs, toast, sausages, beans, hash brown.'),
    m('ome', 'Breakfast', 'Cheese Omelette', 750, 'Three eggs, cheddar, toasted sourdough.'),
    m('avo', 'Breakfast', 'Avocado Toast', 950, 'Sourdough, avocado, poached egg, chilli.'),
    m('pan', 'Breakfast', 'Pancake Stack', 850, 'Maple syrup, butter and berries.'),
    m('halwa', 'Breakfast', 'Halwa Puri', 690, 'Two puri, chana, aloo and sooji halwa.'),
    m('croi', 'Bakery', 'Butter Croissant', 420, 'Flaky, baked in the morning.'),
    m('almd', 'Bakery', 'Almond Croissant', 580, 'Filled with almond cream.'),
    m('cinn', 'Bakery', 'Cinnamon Roll', 520, 'Warm, with cream cheese icing.'),
    m('brow', 'Bakery', 'Fudge Brownie', 450, 'Dense dark chocolate.'),
    m('chee', 'Bakery', 'Baked Cheesecake', 750, 'A generous slice.')
  ];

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

  function placeOrder(db, body, id, source) {
    const table = config.tables.find(t => t.id === Number(body.table));
    if (!table) fail('That table does not exist. Please scan the QR code on your table.');
    const from = source === 'desk' ? 'desk' : 'online';
    if (!Array.isArray(body.items) || !body.items.length) fail('Your order is empty.');
    if (body.items.length > 40) fail('That order is too large. Please ask at the desk.');
    const items = body.items.map(i => {
      const it = menu.find(x => x.id === i.id), qty = Number(i.qty);
      if (!it || !Number.isInteger(qty) || qty < 1 || qty > 20) fail('An item in your order is not valid. Refresh and try again.');
      return { id: it.id, name: it.name, price: it.price, qty };
    });
    const order = {
      id, number: ++db.counter, table: table.id, items, note: clean(body.note, 200),
      total: items.reduce((s, i) => s + i.price * i.qty, 0), status: 'new', source: from, createdAt: Date.now()
    };
    db.orders.push(order);
    return order;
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
    const r = { id, code: id.slice(-5).toUpperCase(), name, phone, guests, date, time, table: table.id, note: clean(body.note, 200), status: 'pending', createdAt: Date.now() };
    db.reservations.push(r);
    return r;
  }

  const ORDER_STATUS = ['new', 'preparing', 'served', 'paid', 'cancelled'];
  const BOOKING_STATUS = ['pending', 'confirmed', 'seated', 'done', 'cancelled'];
  function setStatus(db, kind, id, status) {
    const list = kind === 'orders' ? db.orders : db.reservations;
    const row = list.find(x => x.id === id);
    if (!row) fail('Not found.', 404);
    if (!(kind === 'orders' ? ORDER_STATUS : BOOKING_STATUS).includes(status)) fail('Unknown status.');
    row.status = status;
    return row;
  }
  const empty = () => ({ counter: 100, orders: [], reservations: [] });

  const core = { config, menu, now, addDays, slots, booked, placeOrder, reserve, setStatus, empty };
  if (typeof module !== 'undefined') module.exports = core; else g.Core = core;
})(this);
