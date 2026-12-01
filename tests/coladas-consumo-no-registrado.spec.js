// Coladas: desde noviembre de 2026 los ajustes de recuento que son material que ya no está cuentan como consumo:
// «Consumo no registrado en el parte de relevo» (falta → más consumo; sobra → menos). Los errores de datos (otra colada,
// una entrada) quedan como «correcciones de inventario». El stock final no cambia. Datos inventados.
const { test, expect } = require('@playwright/test');
const { vigila, montar } = require('./util');
const url = montar('index.html', 'coladas.html');

test('Cierre de noviembre: consumo = partes + no registrado en el parte; correcciones aparte; octubre sigue igual', async ({ page }) => {
  const err = await vigila(page);
  await page.clock.setFixedTime(new Date(2026, 11, 2, 12, 0, 0)); // 2 de diciembre: el cierre que sale es el de noviembre
  await page.addInitScript(() => { let v; Object.defineProperty(window, '__D', { configurable: true, get() { return v; }, set(x) {
    if (x && x.mov) { x.mov['2026-11'] = { items: [
      { i: 'n1', t: 'C', f: '2026-11-03', u: 'Mañana', o: 'l3', fa: 2 },
      { i: 'n2', t: 'A', f: '2026-11-10', u: 'Mañana', o: 'l3', fa: 1, kg: 650, mot: 'con', n: 'Recuento: falta 1 fardo' },
      { i: 'n3', t: 'A', f: '2026-11-12', u: 'Tarde', o: 'l3', fa: 1, kg: 650, mot: 'eti', n: 'Fardo sin etiqueta' },
      { i: 'n4', t: 'A', f: '2026-11-20', u: 'Tarde', d: 'l3', fa: 1, kg: 650, mot: 'ent', n: 'Albarán mal apuntado' }] };
      x.mov['2026-10'].items.push({ i: 'o9', t: 'A', f: '2026-10-20', u: 'Mañana', o: 'l3', fa: 1, kg: 650, mot: 'con' }); }
    v = x; } }); });
  await page.goto(url); await page.waitForTimeout(900);
  await page.evaluate(() => [...document.querySelectorAll('nav button')].find(b => b.textContent === 'Informes').click()); await page.waitForTimeout(500);
  await page.locator('.stk-t', { hasText: 'Cierre de mes' }).first().click(); await page.waitForTimeout(500);
  const card = page.locator('.card', { hasText: 'Cierre de mes' }).filter({ has: page.locator('#c-m') });
  await expect(card.locator('#c-m')).toHaveValue('2026-11');
  // tabla principal: consumo total 4 fardos (2 de partes + 2 no registrados) y la columna de correcciones
  const tb = card.locator('table').first();
  await expect(tb.locator('thead')).toContainText('Correcciones');
  const fila = tb.locator('tbody tr', { hasText: 'Nave 1' });
  await expect(fila.locator('td').nth(3)).toContainText('4 f');
  await expect(fila.locator('td').nth(3)).toContainText('partes');
  await expect(fila.locator('td').nth(4)).toContainText('+1 f'); // la entrada mal apuntada es una corrección (sobra 1 fardo)
  await expect(fila.locator('td').last()).toContainText('cuadra');
  // desglose con cada caso y su motivo
  await expect(card).toContainText('Desglose del consumo');
  await expect(card).toContainText('Consumo no registrado en el parte de relevo');
  await card.locator('summary', { hasText: 'Ver los 2 casos' }).click();
  await expect(card).toContainText('Fardo sin identificar (etiqueta no localizada)');
  // octubre (antes de noviembre) sigue como antes: el ajuste es corrección, no consumo
  await card.locator('#c-m').selectOption('2026-10'); await page.waitForTimeout(400);
  await expect(page.locator('.card', { hasText: 'Cierre de mes' }).filter({ has: page.locator('#c-m') })).not.toContainText('Desglose del consumo');
  expect(err).toEqual([]);
});

test('Excel del cierre: si el mes ya pasó, hoja «Coladas hoy» con lo de fin de mes, el cambio y lo de hoy', async ({ page }) => {
  const ExcelJS = require('exceljs');
  const err = await vigila(page);
  await page.clock.setFixedTime(new Date(2026, 11, 1, 8, 30, 0)); // 1/12 a las 8:30
  await page.addInitScript(() => {
    let c; Object.defineProperty(window, 'claude', { configurable: true, get: () => c, set: v => { c = { use: async n => n === 'downloads' ? { save: async ({ filename, data }) => {
      const u = new Uint8Array(data instanceof Blob ? await data.arrayBuffer() : data); let s = ''; for (let i = 0; i < u.length; i += 0x8000) s += String.fromCharCode.apply(null, u.subarray(i, i + 0x8000)); window.__dl = { filename, b64: btoa(s) }; } } : v.use(n) }; } });
    let v; Object.defineProperty(window, '__D', { configurable: true, get() { return v; }, set(x) {
      if (x && x.mov) { x.mov['2026-11'] = { items: [{ i: 'n1', t: 'C', f: '2026-11-03', u: 'Mañana', o: 'l3', fa: 2 }] };
        x.mov['2026-12'] = { items: [{ i: 'd1', t: 'C', f: '2026-12-01', u: 'Mañana', o: 'l3', fa: 3, n: 'Recuento diario' }] }; }
      v = x; } }); });
  await page.goto(url); await page.waitForTimeout(900);
  await page.evaluate(() => [...document.querySelectorAll('nav button')].find(b => b.textContent === 'Informes').click()); await page.waitForTimeout(500);
  await page.locator('.stk-t', { hasText: 'Cierre de mes' }).first().click(); await page.waitForTimeout(500);
  await page.getByRole('button', { name: 'Informe de cierre (Excel)' }).click();
  await page.waitForFunction(() => window.__dl, null, { timeout: 15000 });
  const dl = await page.evaluate(() => window.__dl);
  const wb = new ExcelJS.Workbook(); await wb.xlsx.load(Buffer.from(dl.b64, 'base64'));
  const ws = wb.getWorksheet('Coladas hoy'); expect(ws).toBeTruthy();
  expect(String(ws.getCell(1, 1).value)).toMatch(/^Inventario de coladas hoy, 01\/12\/2026 a las \d\d:30$/); // la hora depende de la zona horaria del navegador
  let fila = null; ws.eachRow(r => { if (r.getCell(1).value === 'C25003') fila = r; });
  const fin = fila.getCell(6).value, cambio = fila.getCell(8).value, hoyF = fila.getCell(10).value;
  expect(cambio).toBe(-3); expect(hoyF).toBe(fin - 3);
  expect(err).toEqual([]);
});
