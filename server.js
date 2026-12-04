/* The Other Side: website + QR table ordering + front desk. No packages to install. */
const http = require('http'), fs = require('fs'), path = require('path'), crypto = require('crypto'), os = require('os');
const core = require('./lib/core');

const PORT = Number(process.env.PORT) || 3000;
const DATA = process.env.DATA_DIR || path.join(__dirname, 'data');
fs.mkdirSync(DATA, { recursive: true });
const file = n => path.join(DATA, n);
const load = (n, fallback) => {
  if (!fs.existsSync(file(n))) return fallback();
  return JSON.parse(fs.readFileSync(file(n), 'utf8')); // a damaged file stops the server instead of being overwritten
};
const write = (n, v) => { fs.writeFileSync(file(n + '.tmp'), JSON.stringify(v, null, 2)); fs.renameSync(file(n + '.tmp'), file(n)); };

const secret = load('secret.json', () => {
  const s = { pin: String(crypto.randomInt(100000, 1000000)), key: crypto.randomBytes(24).toString('hex') };
  write('secret.json', s); return s;
});
const PIN = process.env.DESK_PIN || secret.pin;
const db = load('db.json', core.empty);
const save = () => write('db.json', db);
if (!db.menu) { db.menu = JSON.parse(JSON.stringify(core.menu)); save(); }

const tableKey = t => crypto.createHmac('sha256', secret.key).update('table:' + t).digest('hex').slice(0, 10);
const same = (a, b) => { const x = Buffer.from(String(a)), y = Buffer.from(String(b)); return x.length === y.length && crypto.timingSafeEqual(x, y); };
const newId = () => crypto.randomBytes(12).toString('hex');
const lanIp = () => Object.values(os.networkInterfaces()).flat().find(i => i && i.family === 'IPv4' && !i.internal)?.address;

const hits = new Map();
function limit(req, bucket, max, ms) {
  const ip = (process.env.TRUST_PROXY && String(req.headers['x-forwarded-for'] || '').split(',').pop().trim()) || req.socket.remoteAddress;
  const k = bucket + ip, t = Date.now(), list = (hits.get(k) || []).filter(x => t - x < ms);
  if (list.length >= max) { const e = new Error('Too many tries. Please wait a few minutes or ask at the desk.'); e.status = 429; throw e; }
  list.push(t); hits.set(k, list);
}
const err = (msg, status) => Object.assign(new Error(msg), { status });
function staff(req) {
  if (same(req.headers['x-desk-pin'] || '', PIN)) return;
  limit(req, 'pin', 10, 10 * 60e3);
  throw err('Wrong PIN.', 401);
}
const body = req => new Promise((ok, no) => {
  let s = '';
  req.on('data', c => { s += c; if (s.length > 20000) { no(err('Request too large.', 413)); req.destroy(); } });
  req.on('end', () => { try { const v = JSON.parse(s || '{}'); v && typeof v === 'object' ? ok(v) : no(err('Bad request.', 400)); } catch { no(err('Bad request.', 400)); } });
});

async function api(req, url) {
  const p = url.pathname, q = url.searchParams, M = req.method;
  let m;
  if (M === 'GET' && p === '/api/table') {
    if (!same(q.get('k') || '', tableKey(Number(q.get('t'))))) throw err('This QR link is not valid. Please scan the code on your table.', 403);
    return { ok: true };
  }
  if (M === 'POST' && p === '/api/orders') {
    const b = await body(req);
    if (!same(b.key || '', tableKey(Number(b.table)))) throw err('Please scan the QR code on your table again.', 403);
    limit(req, 'order', 60, 10 * 60e3);
    const o = core.placeOrder(db, b, newId()); save();
    console.log(`New order #${o.number} from table ${o.table}`);
    return o;
  }
  if (M === 'GET' && (m = p.match(/^\/api\/orders\/(\w+)$/))) {
    const o = db.orders.find(x => x.id === m[1]); if (!o) throw err('Order not found.', 404);
    return o;
  }
  if (M === 'GET' && p === '/api/availability') return { booked: core.booked(db, q.get('date') || '', q.get('time') || '00:00') };
  if (M === 'POST' && p === '/api/reservations') {
    const b = await body(req);
    limit(req, 'book', 12, 60 * 60e3);
    const r = core.reserve(db, b, newId()); save();
    console.log(`New reservation ${r.code} for table ${r.table} on ${r.date} ${r.time}`);
    return r;
  }
  if (M === 'POST' && p === '/api/cakes') {
    const b = await body(req);
    limit(req, 'cake', 8, 60 * 60e3);
    const c = core.cake(db, b, newId()); save();
    console.log(`New cake request for ${c.date}`);
    return c;
  }
  if (M === 'GET' && p === '/api/desk') {
    staff(req);
    const today = core.now().date, recent = Date.now() - 24 * 3600e3;
    return {
      orders: db.orders.filter(o => o.createdAt > recent || !['paid', 'cancelled'].includes(o.status)),
      reservations: db.reservations.filter(r => r.date >= today),
      cakes: (db.cakes || []).filter(c => !['done', 'cancelled'].includes(c.status))
    };
  }
  if (M === 'POST' && p === '/api/web-orders') {
    const b = await body(req);
    limit(req, 'web', 10, 60 * 60e3);
    const o = core.placeOrder(db, b, newId(), 'web'); save();
    console.log(`New website order #${o.number} from ${o.customer.name}`);
    return o;
  }
  if (M === 'GET' && p === '/api/menu') return core.menuOf(db);
  if (M === 'POST' && p === '/api/desk/menu') {
    staff(req);
    const it = core.saveItem(db, await body(req), newId()); save();
    return it;
  }
  if (M === 'DELETE' && (m = p.match(/^\/api\/desk\/menu\/(\w+)$/))) {
    staff(req);
    core.deleteItem(db, m[1]); save();
    return { ok: true };
  }
  if (M === 'POST' && p === '/api/desk/orders') {
    staff(req);
    const o = core.placeOrder(db, await body(req), newId(), 'desk'); save();
    return o;
  }
  if (M === 'PATCH' && (m = p.match(/^\/api\/desk\/(orders|reservations|cakes)\/(\w+)$/))) {
    staff(req);
    const b = await body(req);
    const row = b.unavailable ? core.unavailableItem(db, m[2], b.unavailable) : b.pay ? core.payOrder(db, m[2], b.pay, b.credit) : b.payment ? core.setPayment(db, m[2], b.payment) : core.setStatus(db, m[1], m[2], b.status, newId()); save(); return row;
  }
  if (M === 'GET' && p === '/api/qr') {
    staff(req);
    const host = String(req.headers.host || '').replace(/^(localhost|127\.0\.0\.1)(?=:|$)/, h => lanIp() || h);
    const base = (process.env.PUBLIC_URL || `http://${host}`).replace(/\/+$/, '');
    return { base, tables: core.config.tables.map(t => ({ table: t.id, url: `${base}/?t=${t.id}&k=${tableKey(t.id)}` })) };
  }
  throw err('Not found.', 404);
}

const FILES = {
  '/': ['public/index.html', 'text/html'], '/styles.css': ['public/styles.css', 'text/css'],
  '/app.js': ['public/app.js', 'text/javascript'], '/qr.js': ['public/qr.js', 'text/javascript'],
  '/core.js': ['lib/core.js', 'text/javascript']
};

http.createServer(async (req, res) => {
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('Referrer-Policy', 'no-referrer');
  try {
    const url = new URL(req.url, 'http://x');
    if (url.pathname.startsWith('/api/')) {
      const out = await api(req, url);
      res.writeHead(200, { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' });
      return res.end(JSON.stringify(out));
    }
    const f = Object.hasOwn(FILES, url.pathname) && FILES[url.pathname];
    if (!f) { res.writeHead(404); return res.end('Not found'); }
    res.writeHead(200, { 'Content-Type': f[1] + '; charset=utf-8', 'Cache-Control': 'no-cache' });
    fs.createReadStream(path.join(__dirname, f[0])).pipe(res);
  } catch (e) {
    if (!e.status) console.error(e);
    res.writeHead(e.status || 500, { 'Content-Type': 'application/json' });
    res.end(JSON.stringify({ error: e.status ? e.message : 'Something went wrong. Please ask at the desk.' }));
  }
}).listen(PORT, () => {
  const ip = lanIp();
  console.log(`\n  ${core.config.name} is open\n  Website:     http://localhost:${PORT}\n  Front desk:  http://localhost:${PORT}/#desk\n  QR codes:    http://localhost:${PORT}/#qr` +
    (ip ? `\n  On Wi-Fi:    http://${ip}:${PORT}` : '') + `\n  Staff PIN:   ${PIN}\n`);
});
