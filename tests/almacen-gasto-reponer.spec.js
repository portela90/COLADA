// Almacén: «Se da por gastado al reponer» (10/12/2026). Datos inventados.
const { test, expect } = require('@playwright/test');
const { montar, vigila } = require('./util');
let url;
test.beforeAll(() => { url = montar('almacen.html', 'almacen.html'); });

test('Traslado a un almacén de producción: lo que quedaba allí se apunta como gastado; al borrar el traslado se borra también', async ({ page }) => {
  const err = await vigila(page);
  await page.addInitScript(() => { let d; Object.defineProperty(window, '__D', { configurable: true, get: () => d, set: v => { d = v; const k = Object.keys(v.mov)[0];
    v.cat.app.articulos.push({ id: 'mgx', desc: 'MANGUERA DE PRUEBA', fam: 'consumible', ud: 'm', gastaAlReponer: true });
    v.mov[k].items.push({ id: 'g1', f: '2026-11-02', tipo: 'entrada', art: 'mgx', alm: 'cn1', cant: 150, ts: 1 }, { id: 'g2', f: '2026-11-03', tipo: 'traslado', art: 'mgx', alm: 'cn1', dest: 'n1', cant: 50, ts: 2 }); } }); });
  await page.goto(url); await page.waitForTimeout(1200);
  await page.evaluate(() => [...document.querySelectorAll('#tabs button')].find(b => b.textContent.includes('Apuntar')).click()); await page.waitForTimeout(300);
  await page.locator('.rap-b', { hasText: 'Traslado' }).click(); await page.waitForTimeout(400);
  await page.evaluate(() => { const s = document.getElementById('mArt'); if (s.tagName === 'SELECT') { s.value = 'mgx'; s.dispatchEvent(new Event('change')); } });
  await page.locator('#mArt').selectOption('mgx').catch(() => {}); await page.waitForTimeout(300);
  await page.locator('#mAlm').selectOption('cn1'); await page.waitForTimeout(300);
  await page.locator('#mDest').selectOption('n1'); await page.fill('#mCant', '50');
  await page.locator('#mBtn').click(); await page.waitForTimeout(800);
  const movs = () => page.evaluate(() => Object.values(window.__D.mov).flatMap(x => x.items).filter(m => m.art === 'mgx'));
  let M = await movs();
  const tr = M.filter(m => m.tipo === 'traslado' && m.id !== 'g2')[0], sa = M.find(m => m.auto === 'reponer');
  expect(tr).toBeTruthy(); expect(sa).toMatchObject({ tipo: 'salida', alm: 'n1', cant: 50, de: tr.id, nave: 'Nave 1' });
  // el stock de N1A queda en 50 (el rollo nuevo)
  const st = (alm) => M.reduce((s, m) => s + (m.tipo === 'entrada' && m.alm === alm ? m.cant : 0) - (m.tipo === 'salida' && m.alm === alm ? m.cant : 0) + (m.tipo === 'traslado' ? (m.dest === alm ? m.cant : m.alm === alm ? -m.cant : 0) : 0), 0);
  expect(st('n1')).toBe(50); expect(st('cn1')).toBe(50);
  // borrar el traslado: se borra también la salida automática
  await page.evaluate(() => [...document.querySelectorAll('#tabs button')].find(b => b.textContent.includes('Más')).click());
  await page.locator('.tile .tt', { hasText: /^Movimientos$/ }).click(); await page.waitForTimeout(400);
  const fila = page.locator('tr', { hasText: 'MANGUERA DE PRUEBA' }).filter({ hasText: '→' }).first();
  await fila.locator('button', { hasText: 'Borrar' }).click(); await page.waitForTimeout(200);
  await page.locator('.dlg').last().locator('button', { hasText: 'Borrar' }).click(); await page.waitForTimeout(800);
  M = await movs();
  expect(M.some(m => m.auto === 'reponer')).toBe(false); expect(M.filter(m => m.tipo === 'traslado').map(m => m.id)).toEqual(['g2']);
  expect(err).toEqual([]);
});

