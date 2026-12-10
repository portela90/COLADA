// Almacén: el cambio de pistón por rotura no vuelve a poner en cuarentena un eje que ya está en cuarentena con su número (10/12/2026). Datos inventados.
const { test, expect } = require('@playwright/test');
const { montar, vigila } = require('./util');
let url;
test.beforeAll(() => { url = montar('almacen.html', 'almacen.html'); });

test('Pistón por ROTURA en una máquina cuyo eje ya tiene número en cuarentena: no sale otro eje y se ligan', async ({ page }) => {
  const err = await vigila(page);
  await page.addInitScript(() => { let d; Object.defineProperty(window, '__D', { configurable: true, get: () => d, set: v => { d = v;
    window.__MAQ = (v.cat.app.maquinas || []).find(m => m.cod)?.cod;
    const hoy = new Date(); const f = hoy.getFullYear() + '-' + String(hoy.getMonth() + 1).padStart(2, '0') + '-' + String(hoy.getDate()).padStart(2, '0');
    v.rep = v.rep || {}; const y = f.slice(0, 4); (v.rep[y] = v.rep[y] || { items: [] }).items.push({ id: 'rq1', eje: '9.9.Z-1', maq: window.__MAQ, alta: f, env: null, desp: 'Prueba', pend: 'pq1', ts: 1 });
    v.cat.app.ejePend = []; } }); });
  await page.goto(url); await page.waitForTimeout(1200);
  await page.evaluate(() => [...document.querySelectorAll('#tabs button')].find(b => b.textContent.includes('Apuntar')).click()); await page.waitForTimeout(300);
  await page.locator('#view button', { hasText: /^Consumo/ }).first().click(); await page.waitForTimeout(500);
  const pa = await page.$eval('#mArt', s => [...s.options].find(o => /Pistón/.test(o.text)).value); await page.selectOption('#mArt', pa); await page.waitForTimeout(300);
  await page.fill('#mCant', '1');
  const maq = await page.evaluate(() => window.__MAQ);
  const val = await page.$eval('#mMaq', (s, c) => [...s.options].find(o => o.text.split(' ')[0] === c || o.text.includes(c))?.value, maq); await page.selectOption('#mMaq', val);
  await page.locator('#mMot button[data-v="ROTURA"]').click(); await page.waitForTimeout(300);
  await page.locator('#mDestP button[data-v="DESECHADO"]').click(); await page.fill('#mResp', '707');
  await page.locator('#mBtn').click(); await page.waitForTimeout(3500);
  expect(await page.evaluate(() => (window.__D.cat.app.ejePend || []).length)).toBe(0);
  const rep = await page.evaluate(() => Object.values(window.__D.rep).flatMap(x => x.items).find(x => x.id === 'rq1'));
  expect(rep.pendPist).toBeTruthy();
  expect(err).toEqual([]);
});

test('Control: si el eje con número es de hace más de una semana, el cambio por ROTURA sí deja un eje en cuarentena', async ({ page }) => {
  const err = await vigila(page);
  await page.addInitScript(() => { let d; Object.defineProperty(window, '__D', { configurable: true, get: () => d, set: v => { d = v;
    window.__MAQ = (v.cat.app.maquinas || []).find(m => m.cod)?.cod;
    const hoy = new Date(Date.now() - 20 * 864e5); const f = hoy.getFullYear() + '-' + String(hoy.getMonth() + 1).padStart(2, '0') + '-' + String(hoy.getDate()).padStart(2, '0');
    v.rep = v.rep || {}; const y = f.slice(0, 4); (v.rep[y] = v.rep[y] || { items: [] }).items.push({ id: 'rq1', eje: '9.9.Z-1', maq: window.__MAQ, alta: f, env: null, desp: 'Prueba', pend: 'pq1', ts: 1 });
    v.cat.app.ejePend = []; } }); });
  await page.goto(url); await page.waitForTimeout(1200);
  await page.evaluate(() => [...document.querySelectorAll('#tabs button')].find(b => b.textContent.includes('Apuntar')).click()); await page.waitForTimeout(300);
  await page.locator('#view button', { hasText: /^Consumo/ }).first().click(); await page.waitForTimeout(500);
  const pa = await page.$eval('#mArt', s => [...s.options].find(o => /Pistón/.test(o.text)).value); await page.selectOption('#mArt', pa); await page.waitForTimeout(300);
  await page.fill('#mCant', '1');
  const maq = await page.evaluate(() => window.__MAQ);
  const val = await page.$eval('#mMaq', (s, c) => [...s.options].find(o => o.text.split(' ')[0] === c || o.text.includes(c))?.value, maq); await page.selectOption('#mMaq', val);
  await page.locator('#mMot button[data-v="ROTURA"]').click(); await page.waitForTimeout(300);
  await page.locator('#mDestP button[data-v="DESECHADO"]').click(); await page.fill('#mResp', '707');
  await page.locator('#mBtn').click(); await page.waitForTimeout(3500);
  expect(await page.evaluate(() => (window.__D.cat.app.ejePend || []).length)).toBe(1);
  expect(err).toEqual([]);
});
