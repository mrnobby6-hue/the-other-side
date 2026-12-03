// run: node test.js  (starts a temporary server)
const { spawn } = require('child_process'), assert = require('assert'), fs = require('fs'), os = require('os'), path = require('path');
const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'tos-')), B = 'http://127.0.0.1:3987';
const s = spawn('node', [path.join(__dirname, 'server.js')], { env: { ...process.env, PORT: 3987, DATA_DIR: dir, DESK_PIN: '123456' } });
const call = async (p, method = 'GET', body, pin) => { const r = await fetch(B + p, { method, headers: pin ? { 'x-desk-pin': pin } : {}, body: body && JSON.stringify(body) }); return [r.status, await r.json().catch(() => null)]; };
s.stdout.once('data', async () => {
  try {
    assert.equal((await call('/api/desk'))[0], 401);
    const [, qr] = await call('/api/qr', 'GET', null, '123456'); assert.equal(qr.tables.length, 10);
    const key = new URL(qr.tables[2].url).searchParams.get('k');
    const items = [{ id: 'm1', qty: 2 }];
    assert.equal((await call('/api/orders', 'POST', { table: 4, key, items }))[0], 403);
    assert.equal((await call('/api/orders', 'POST', { table: 3, key, items: [{ id: 'm1', qty: -1 }] }))[0], 400);
    const [st, o] = await call('/api/orders', 'POST', { table: 3, key, items }); assert.equal(st, 200); assert.equal(o.total, 880);
    assert.equal((await call('/api/desk', 'GET', null, '123456'))[1].orders[0].table, 3);
    await call('/api/desk/orders/' + o.id, 'PATCH', { status: 'preparing' }, '123456');
    assert.equal((await call('/api/orders/' + o.id))[1].status, 'preparing');
    assert.equal((await call('/api/desk/orders', 'POST', { table: 2, items }))[0], 401);
    const [, h] = await call('/api/desk/orders', 'POST', { table: 2, items }, '123456'); assert.equal(h.source, 'desk'); assert.equal(o.source, 'online');
    const date = new Date(Date.now() + 3 * 864e5).toISOString().slice(0, 10);
    const b = { date, time: '10:00', guests: 2, table: 1, name: 'Test Guest', phone: '03001234567' };
    assert.equal((await call('/api/reservations', 'POST', b))[0], 200);
    assert.equal((await call('/api/reservations', 'POST', { ...b, time: '11:00' }))[0], 409);
    assert.equal((await call('/api/reservations', 'POST', { ...b, time: '11:30' }))[0], 200);
    assert.equal((await call('/api/reservations', 'POST', { ...b, table: 2, guests: 5 }))[0], 400);
    const cakeReq = { mood: 'Quietly grand', taste: 'Pistachio and berry', people: '6 to 8', name: 'Test Guest', phone: '03001234567', date: new Date(Date.now() + 20 * 864e5).toISOString().slice(0, 10) };
    assert.equal((await call('/api/cakes', 'POST', { ...cakeReq, date }))[0], 400);
    const [cs, ck] = await call('/api/cakes', 'POST', cakeReq); assert.equal(cs, 200);
    assert.equal((await call('/api/desk', 'GET', null, '123456'))[1].cakes.length, 1);
    assert.equal((await call('/api/desk/cakes/' + ck.id, 'PATCH', { status: 'confirmed' }, '123456'))[0], 200);
    assert.equal((await call('/data/secret.json'))[0], 404);
    const [, mn] = await call('/api/menu'); assert.ok(mn.length > 50);
    assert.equal((await call('/api/desk/menu', 'POST', { cat: 'X', name: 'Y', price: 5 }))[0], 401);
    const [as, ni] = await call('/api/desk/menu', 'POST', { cat: 'Specials', name: 'Test Tea', price: 500 }, '123456'); assert.equal(as, 200);
    assert.equal((await call('/api/desk/menu', 'POST', { ...ni, price: -5 }, '123456'))[0], 400);
    await call('/api/desk/menu', 'POST', { ...ni, price: 650, available: false }, '123456');
    assert.equal((await call('/api/menu'))[1].find(x => x.id === ni.id).price, 650);
    assert.equal((await call('/api/orders', 'POST', { table: 3, key, items: [{ id: ni.id, qty: 1 }] }))[0], 400);
    assert.equal((await call('/api/desk/menu/' + ni.id, 'DELETE', null, '123456'))[0], 200);
    assert.equal((await call('/api/web-orders', 'POST', { items, name: 'A', phone: '1' }))[0], 400);
    const [ws, wo] = await call('/api/web-orders', 'POST', { items, name: 'Web Guest', phone: '03001234567', pickup: 'In 15 minutes' }); assert.equal(ws, 200); assert.equal(wo.table, null); assert.equal(wo.source, 'website');
    assert.ok((await call('/api/desk', 'GET', null, '123456'))[1].orders.some(x => x.id === wo.id && x.customer.name === 'Web Guest'));
    console.log('All server checks passed');
  } catch (e) { console.error(e); process.exitCode = 1; }
  s.kill(); fs.rmSync(dir, { recursive: true, force: true });
});
