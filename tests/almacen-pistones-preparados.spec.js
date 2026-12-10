// Almacén › Pistones usados: «Preparar envío» a MEYUSA antes de enviarlos (10/12/2026). Datos inventados.
const { test, expect } = require('@playwright/test');
const { montar, vigila, desbordes } = require('./util');
let url;
test.beforeAll(() => { url = montar('almacen.html', 'almacen.html'); });

test('Pistones usados: preparar, devolver uno y enviar lo preparado con el diámetro elegido', async ({ page }) => {
  const err = await vigila(page);
  await page.addInitScript(() => { let d; Object.defineProperty(window, '__D', { configurable: true, get: () => d, set: v => { d = v;
    v.cat.app.pusados = { ev: [{ id: 'c0', t: 'cuenta', f: '2026-01-01', ts: 1, b: { Z1: {}, Z2: {}, R: { 'Ø 80': 5, 'Ø 100': 2 }, M: {}, C: {} } }] }; } }); });
  await page.goto(url); await page.waitForTimeout(1300);
  await page.evaluate(() => [...document.querySelectorAll('#tabs button')].find(b => b.textContent.includes('Más')).click());
  await page.locator('.tile .tt', { hasText: /^Pistones$/ }).click(); await page.waitForTimeout(400);
  const card = page.locator('section.card', { has: page.locator('h2', { hasText: /^Pistones usados$/ }) });
  await expect(card.locator('thead')).toContainText('Preparados');
  // preparar: 4 de 80 (a 70) y los 2 de 100 (a 90)
  await card.getByRole('button', { name: 'Preparar envío' }).click(); await page.waitForTimeout(300);
  let d = page.locator('.dlg').last();
  await d.locator('#puc80').fill('4');
  await d.locator('#pua100').selectOption('Ø 90').catch(() => {});
  await d.getByRole('button', { name: 'Guardar preparados' }).click(); await page.waitForTimeout(500);
  const tot = () => page.evaluate(() => { const r = {}; (window.__D.cat.app.pusados.ev || []).forEach(e => { r[e.t] = (r[e.t] || 0) + 1; }); return r; });
  expect(await tot()).toMatchObject({ prep: 1 });
  const fila = d => card.locator('tbody tr', { hasText: d });
  await expect(fila('Ø 80')).toContainText('1'); // queda 1 para recuperar
  // devolver 1 de 80 a «para recuperar»
  await card.getByRole('button', { name: 'Devolver preparados' }).click(); await page.waitForTimeout(300);
  d = page.locator('.dlg').last(); await d.locator('#puc80').fill('1');
  await d.getByRole('button', { name: /^Devolver$/ }).click(); await page.waitForTimeout(500);
  // enviar: sale lo preparado (3 de 80 y 2 de 100), con el diámetro elegido al preparar
  await card.getByRole('button', { name: 'Enviar a MEYUSA' }).click(); await page.waitForTimeout(300);
  d = page.locator('.dlg').last();
  await expect(d).toContainText('Viene puesto todo lo que tienes preparado');
  await expect(d.locator('#puc80')).toHaveValue('3'); await expect(d.locator('#puc100')).toHaveValue('2');
  await d.getByRole('button', { name: 'Registrar envío' }).click(); await page.waitForTimeout(500);
  const ev = await page.evaluate(() => window.__D.cat.app.pusados.ev);
  const envio = ev.find(e => e.t === 'envio'), prep = ev.find(e => e.t === 'prep');
  expect(envio).toMatchObject({ dePrep: true, c: { 'Ø 80': 3, 'Ø 100': 2 } });
  expect(envio.a['Ø 80']).toBe(prep.a['Ø 80']);
  // quedan 2 de 80 para recuperar, 0 preparados, 5 en MEYUSA
  await expect(card.locator('tfoot')).toContainText('2');
  await expect(card.locator('tfoot td').nth(3)).toHaveText('0'); await expect(card.locator('tfoot td').nth(4)).toHaveText('5');
  await card.locator('summary', { hasText: 'Movimientos de usados' }).click(); await expect(card).toContainText('Preparado para MEYUSA');
  expect(await desbordes(page)).toEqual([]);
  expect(err).toEqual([]);
});
