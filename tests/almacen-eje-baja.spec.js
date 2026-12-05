// Almacén › Ejes: dar de baja un eje sin arreglo y liberar su código para un eje nuevo (4/12/2026). Datos inventados.
const { test, expect } = require('@playwright/test');
const { montar, vigila } = require('./util');
let url;
test.beforeAll(() => { url = montar('almacen.html', 'almacen.html'); });

const conEje = page => page.addInitScript(() => { let d; Object.defineProperty(window, '__D', { configurable: true, get: () => d, set: v => { d = v; const k = Object.keys(v.rep)[0];
  v.ejes['ex'] = { cod: '3.2.B-77', mod: '3.2.B', num: 77, estado: 'planta', marcado: true };
  v.rep[k].items.push({ id: 'rx1', eje: '3.2.B-77', desp: 'FUGA DE AGUA (INVENTADA)', alta: '2026-06-01', env: '2026-06-02', rec: '2026-06-20', res: 'ok', alb: 'T-1', imp: 300 });
  v.cat.app.ejeRecup = (v.cat.app.ejeRecup || []).concat([{ id: 'rc1', f: '2026-07-01', maq: 'F22', mods: ['3.2.B'], eje: '3.2.B-77' }]); } }); });
const abreFicha = async (page, cod) => { await page.fill('#eBus', cod); await page.waitForTimeout(300); await page.locator('#eRes button.it').first().click(); await page.waitForTimeout(400); return page.locator('.op-ov').last(); };

test('baja con el código liberado: la historia pasa a «COD (baja …)» y el eje nuevo con ese código empieza limpio', async ({ page }) => {
  const err = await vigila(page);
  await conEje(page);
  await page.goto(url + '#ejes'); await page.waitForTimeout(1300);
  const fe = await abreFicha(page, '3.2.B-77');
  await fe.getByRole('button', { name: 'Dar de baja…' }).click(); await page.waitForTimeout(200);
  const d = page.locator('.dlg').last();
  await expect(d.locator('#bjL')).toBeChecked();
  await expect(d).toContainText('Liberar el código para un eje nuevo');
  await d.locator('#bjF').fill('2026-11-20');
  // el resumen cambia con la fecha
  await expect(d.locator('.banner')).toContainText('Se da de baja el eje 3.2.B-77 el 20/11/26 · Sin arreglo. Pasa a llamarse «3.2.B-77 (baja 20/11/26)»');
  await d.getByRole('button', { name: 'Dar de baja' }).click(); await page.waitForTimeout(700);
  const D = await page.evaluate(() => ({ e: window.__D.ejes.ex, rep: Object.values(window.__D.rep).flatMap(x => x.items).find(r => r.id === 'rx1'), rc: window.__D.cat.app.ejeRecup.find(x => x.id === 'rc1') }));
  expect(D.e).toMatchObject({ estado: 'baja', baja: '2026-11-20', motivoBaja: 'Sin arreglo', codOrig: '3.2.B-77', cod: '3.2.B-77 (baja 20/11/26)' });
  expect(D.rep).toMatchObject({ eje: '3.2.B-77 (baja 20/11/26)', ejeCod: '3.2.B-77', res: 'ok', imp: 300 }); // la historia se queda, con el nombre nuevo
  expect(D.rc).toMatchObject({ eje: '3.2.B-77 (baja 20/11/26)' });
  // eje nuevo con el mismo código: no pisa el de baja y no hereda sus reparaciones
  await page.getByRole('button', { name: 'Más acciones de ejes' }).click(); await page.getByRole('button', { name: 'Nuevo eje' }).click(); await page.waitForTimeout(200);
  const n = page.locator('.dlg').last();
  await n.locator('#eMod').selectOption('3.2.B'); await n.locator('#eNum').fill('77');
  await n.getByRole('button', { name: 'Guardar' }).click(); await page.waitForTimeout(700);
  const E = await page.evaluate(() => Object.entries(window.__D.ejes).filter(([, e]) => (e.codOrig || e.cod) === '3.2.B-77').map(([id, e]) => [id, e.cod, e.estado]));
  expect(E).toHaveLength(2);
  expect(E.find(x => x[2] === 'planta')[1]).toBe('3.2.B-77');
  const fn = await abreFicha(page, '3.2.B-77');
  await expect(fn).toContainText('Reparaciones (0)'); await expect(fn).toContainText('Ha costado0 €');
  expect(err).toEqual([]);
});

test('eje dado de baja antes sin liberar: al dar de alta uno nuevo con su código, pregunta y lo libera', async ({ page }) => {
  const err = await vigila(page);
  await page.addInitScript(() => { let d; Object.defineProperty(window, '__D', { configurable: true, get: () => d, set: v => { d = v; const k = Object.keys(v.rep)[0];
    v.ejes['e-3.2.B-88'] = { cod: '3.2.B-88', mod: '3.2.B', num: 88, estado: 'baja', baja: '2026-10-01' };
    v.rep[k].items.push({ id: 'rx2', eje: '3.2.B-88', desp: 'ROTO (INVENTADO)', alta: '2026-05-01', env: '2026-05-02', rec: '2026-05-20', res: 'ok' }); } }); });
  await page.goto(url + '#ejes'); await page.waitForTimeout(1300);
  await page.getByRole('button', { name: 'Más acciones de ejes' }).click(); await page.getByRole('button', { name: 'Nuevo eje' }).click(); await page.waitForTimeout(200);
  const n = page.locator('.dlg').last();
  await n.locator('#eMod').selectOption('3.2.B'); await n.locator('#eNum').fill('88');
  await n.getByRole('button', { name: 'Guardar' }).click(); await page.waitForTimeout(300);
  const c = page.locator('.dlg').last();
  await expect(c).toContainText('Era de un eje dado de baja el 01/10/26');
  await c.getByRole('button', { name: 'Liberar y dar de alta' }).click(); await page.waitForTimeout(700);
  const D = await page.evaluate(() => ({ viejo: window.__D.ejes['e-3.2.B-88'], nuevo: Object.entries(window.__D.ejes).find(([id, e]) => e.cod === '3.2.B-88'), rep: Object.values(window.__D.rep).flatMap(x => x.items).find(r => r.id === 'rx2') }));
  expect(D.viejo).toMatchObject({ estado: 'baja', cod: '3.2.B-88 (baja 01/10/26)', codOrig: '3.2.B-88' });
  expect(D.nuevo[0]).toBe('e-3.2.B-88-2'); expect(D.nuevo[1]).toMatchObject({ estado: 'planta', num: 88 });
  expect(D.rep.eje).toBe('3.2.B-88 (baja 01/10/26)');
  expect(err).toEqual([]);
});

test('cuarentena: «Dar de baja…» pide qué eje es, el motivo (con «Otro» para escribirlo), lo saca de la cuarentena y libera el código', async ({ page }) => {
  const err = await vigila(page);
  await page.addInitScript(() => { let d; Object.defineProperty(window, '__D', { configurable: true, get: () => d, set: v => { d = v;
    v.ejes['e-3.2.B-55'] = { cod: '3.2.B-55', mod: '3.2.B', num: 55, estado: 'planta' };
    v.cat.app.ejePend = (v.cat.app.ejePend || []).concat([{ id: 'pq1', f: '2026-11-10', maq: 'F22', mods: ['3.2.B'], motivo: 'FUGA DE AGUA', nota: 'inventada', manual: true }]); } }); });
  await page.goto(url + '#ejes'); await page.waitForTimeout(1300);
  const q = page.locator('section', { hasText: 'Ejes en cuarentena' }).locator('.it', { hasText: 'F22' });
  await q.getByRole('button', { name: 'Dar de baja…' }).click(); await page.waitForTimeout(200);
  const d = page.locator('.dlg').last();
  await expect(d).toContainText('Dar de baja el eje de la F22');
  await d.locator('#bjE').fill('3.2.B-55');
  // «Cortado» viene marcado; con «Otro» se abre dónde escribir
  await expect(d.getByRole('button', { name: 'Cortado' })).toHaveAttribute('aria-pressed', 'true');
  await expect(d.locator('#bjO')).toBeHidden();
  await d.getByRole('button', { name: 'Otro' }).click();
  await expect(d.locator('#bjO')).toBeVisible();
  await d.getByRole('button', { name: 'Dar de baja' }).click(); await page.waitForTimeout(200);
  await expect(page.locator('#toast')).toContainText('Escribe el motivo');
  await d.locator('#bjO').fill('Se dobló al desmontarlo (inventado)');
  await d.locator('#bjF').fill('2026-12-05');
  await expect(d.locator('.banner')).toContainText('Se da de baja el eje 3.2.B-55 (quitado de la F22) el 05/12/26 · Se dobló al desmontarlo (inventado). Pasa a llamarse «3.2.B-55 (baja 05/12/26)»');
  await d.getByRole('button', { name: 'Dar de baja' }).click(); await page.waitForTimeout(700);
  const D = await page.evaluate(() => ({ e: window.__D.ejes['e-3.2.B-55'], pend: (window.__D.cat.app.ejePend || []).filter(p => p.id === 'pq1') }));
  expect(D.e).toMatchObject({ estado: 'baja', baja: '2026-12-05', motivoBaja: 'Se dobló al desmontarlo (inventado)', maqBaja: 'F22', codOrig: '3.2.B-55', cod: '3.2.B-55 (baja 05/12/26)' });
  expect(D.pend).toEqual([]); // ya no está en cuarentena
  expect(err).toEqual([]);
});

test('cuarentena con pistón agarrotado: al dar de baja el eje pregunta si se sacó el pistón y lo apunta como salvado', async ({ page }) => {
  const err = await vigila(page);
  await page.addInitScript(() => { let d; Object.defineProperty(window, '__D', { configurable: true, get: () => d, set: v => { d = v;
    v.ejes['e-3.2.B-56'] = { cod: '3.2.B-56', mod: '3.2.B', num: 56, estado: 'planta' };
    v.cat.app.ejePend = (v.cat.app.ejePend || []).concat([{ id: 'pq2', f: '2026-11-20', maq: 'F22', mods: ['3.2.B'], motivo: 'PISTÓN AGARROTADO', diam: 'Ø 70' }]); } }); });
  await page.goto(url + '#ejes'); await page.waitForTimeout(1300);
  await page.locator('section', { hasText: 'Ejes en cuarentena' }).locator('.it', { hasText: 'F22' }).getByRole('button', { name: 'Dar de baja…' }).click(); await page.waitForTimeout(200);
  const d = page.locator('.dlg').last();
  await d.locator('#bjE').fill('3.2.B-56');
  await d.getByRole('button', { name: 'Dar de baja' }).click(); await page.waitForTimeout(200);
  await expect(page.locator('#toast')).toContainText('Di si habéis sacado el pistón');
  await d.getByRole('button', { name: 'Sí, lo hemos sacado' }).click();
  await expect(d.locator('#bjD')).toHaveValue('Ø 70');
  await d.getByRole('button', { name: 'Dar de baja' }).click(); await page.waitForTimeout(700);
  const D = await page.evaluate(() => ({ e: window.__D.ejes['e-3.2.B-56'], saca: (window.__D.cat.app.pusados.ev || []).find(x => x.t === 'saca' && x.pend === 'pq2'), pend: (window.__D.cat.app.ejePend || []).filter(p => p.id === 'pq2') }));
  expect(D.e).toMatchObject({ estado: 'baja', motivoBaja: 'Cortado', maqBaja: 'F22' });
  expect(D.saca).toMatchObject({ d: 'Ø 70', maq: 'F22' });
  expect(D.pend).toEqual([]);
  expect(err).toEqual([]);
});
