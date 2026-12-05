// Almacén › Movimientos: cierre de mes, como en Coladas (5/12/2026). Datos inventados.
const { test, expect } = require('@playwright/test');
const { montar, vigila } = require('./util');
let url;
test.beforeAll(() => { url = montar('almacen.html', 'almacen.html'); });

test('Cerrar noviembre: no se puede apuntar ni cambiar nada de ese mes (sí la nota); se puede reabrir', async ({ page }) => {
  const err = await vigila(page);
  await page.clock.setFixedTime(new Date('2026-12-04T09:00:00+01:00'));
  await page.addInitScript(() => { let d; Object.defineProperty(window, '__D', { configurable: true, get: () => d, set: v => { d = v;
    (v.mov['2026-11'] = v.mov['2026-11'] || { items: [] }).items.push({ id: 'cm1', f: '2026-11-20', alm: 'gen', art: 'pist-60', cant: 3, tipo: 'salida', nota: 'prueba cierre', ts: 5 });
    (v.mov['2026-12'] = v.mov['2026-12'] || { items: [] }).items.push({ id: 'cm2', f: '2026-12-02', alm: 'gen', art: 'pist-60', cant: 1, tipo: 'salida', nota: 'de diciembre', ts: 6 }); } }); });
  await page.goto(url); await page.waitForTimeout(1300);
  // «Lo importante ahora»: recordar cerrar noviembre (primeros días del mes)
  await expect(page.locator('#view')).toContainText('Cerrar noviembre');
  await page.evaluate(() => [...document.querySelectorAll('#tabs button')].find(b => b.textContent.includes('Más')).click());
  await page.locator('.tile .tt', { hasText: /^Movimientos$/ }).click(); await page.waitForTimeout(300);
  // diciembre (el mes en curso) no tiene franja de cierre
  await page.locator('#hMes').selectOption('2026-12'); await page.waitForTimeout(300);
  await expect(page.locator('#cierreMes')).toHaveCount(0);
  await page.locator('#hMes').selectOption('2026-11'); await page.waitForTimeout(300);
  const fr = page.locator('#cierreMes');
  await expect(fr).toContainText('Noviembre de 2026 sin cerrar');
  await fr.locator('button', { hasText: 'Cerrar noviembre' }).click(); await page.waitForTimeout(200);
  await page.locator('.dlg').last().locator('button', { hasText: 'Cerrar el mes' }).click(); await page.waitForTimeout(600);
  expect(await page.evaluate(() => !!(window.__D.cat.app.candado || {})['2026-11'])).toBe(true);
  await expect(page.locator('#cierreMes')).toContainText('Noviembre de 2026 cerrado');
  // cambiar la cantidad: no se deja
  await page.locator('tr', { hasText: 'prueba cierre' }).locator('button', { hasText: 'Modificar' }).click(); await page.waitForTimeout(300);
  let d = page.locator('.dlg').last();
  await d.locator('#emCant').fill('9'); await d.locator('button', { hasText: 'Guardar' }).click(); await page.waitForTimeout(500);
  await expect(page.locator('#toast')).toContainText('Noviembre de 2026 está cerrado');
  const item = () => page.evaluate(() => Object.values(window.__D.mov).flatMap(x => x.items).find(x => x.id === 'cm1'));
  expect((await item()).cant).toBe(3);
  await page.locator('.dlg').last().locator('button', { hasText: 'Cancelar' }).click(); await page.waitForTimeout(200);
  // la nota sí se puede completar
  await page.locator('tr', { hasText: 'prueba cierre' }).locator('button', { hasText: 'Modificar' }).click(); await page.waitForTimeout(300);
  d = page.locator('.dlg').last();
  await d.locator('#emNota').fill('prueba cierre, nota nueva'); await d.locator('button', { hasText: 'Guardar' }).click(); await page.waitForTimeout(600);
  expect((await item()).nota).toBe('prueba cierre, nota nueva'); expect((await item()).cant).toBe(3);
  // borrar un movimiento de noviembre: no se deja
  await page.locator('tr', { hasText: 'prueba cierre' }).locator('button', { hasText: 'Borrar' }).click(); await page.waitForTimeout(200);
  await page.locator('.dlg').last().locator('button', { hasText: 'Borrar' }).click(); await page.waitForTimeout(500);
  await expect(page.locator('#toast')).toContainText('está cerrado');
  expect(await item()).toBeTruthy();
  if (await page.locator('.dlg-ov').count()) await page.locator('.dlg').last().locator('button', { hasText: 'Cancelar' }).click();
  await page.waitForTimeout(200);
  // pasar un movimiento de diciembre a noviembre: no se deja y no se pierde (sigue en diciembre)
  await page.locator('#hMes').selectOption('2026-12'); await page.waitForTimeout(300);
  await page.locator('tr', { hasText: 'de diciembre' }).locator('button', { hasText: 'Modificar' }).click(); await page.waitForTimeout(300);
  d = page.locator('.dlg').last();
  await d.locator('#emF').fill('2026-11-28'); await d.locator('button', { hasText: 'Guardar' }).click(); await page.waitForTimeout(600);
  await expect(page.locator('#toast')).toContainText('está cerrado');
  const donde = await page.evaluate(() => Object.entries(window.__D.mov).filter(([, x]) => (x.items || []).some(i => i.id === 'cm2')).map(([k]) => k));
  expect(donde).toEqual(['2026-12']);
  await page.locator('.dlg').last().locator('button', { hasText: 'Cancelar' }).click(); await page.waitForTimeout(200);
  await page.locator('#hMes').selectOption('2026-11'); await page.waitForTimeout(300);
  // reabrir
  await page.locator('#cierreMes button', { hasText: 'Reabrir' }).click(); await page.waitForTimeout(200);
  await page.locator('.dlg').last().locator('button', { hasText: 'Reabrir' }).click(); await page.waitForTimeout(600);
  expect(await page.evaluate(() => !!(window.__D.cat.app.candado || {})['2026-11'])).toBe(false);
  await expect(page.locator('#cierreMes')).toContainText('sin cerrar');
  expect(err).toEqual([]);
});
