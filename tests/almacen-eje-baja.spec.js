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
  await expect(d).toContainText('Liberar el código 3.2.B-77 para un eje nuevo');
  await d.locator('#bjF').fill('2026-11-20');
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
