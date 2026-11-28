// Atrás del móvil (comun/navegar.js) en Coladas: cerrar una ventana deja el historial limpio,
// pero si al cerrarla se va a otra app (menú «Ir a Almacén», campana…), hay que dejar que se vaya.
const { test, expect } = require('@playwright/test');
const { montar, vigila } = require('./util');
let url;
test.beforeAll(() => { url = montar('index.html', 'coladas.html'); });

/* una ventana como la del menú del usuario: al pulsar, se cierra y se cambia de página */
const abreMenu = (page, destino) => page.evaluate(d => {
  const ov = document.createElement('div'); ov.className = 'dlg-ov';
  const b = document.createElement('button'); b.id = 'ir'; b.textContent = 'Ir a otra app';
  b.onclick = () => { ov.remove(); location.href = d; };
  ov.appendChild(b); document.body.appendChild(ov);
}, destino);

test('desde un menú que se cierra se puede ir a otra app (Inicio, Almacén)', async ({ page }) => {
  await vigila(page);
  await page.goto(url); await page.waitForTimeout(900);
  await abreMenu(page, 'index.html?t=ronda'); await page.waitForTimeout(150);
  await page.locator('#ir').click();
  await page.waitForURL(/index\.html\?t=ronda/, { timeout: 4000 });
});

test('cerrar una ventana sin salir de la app quita su paso del historial', async ({ page }) => {
  await vigila(page);
  await page.goto(url); await page.waitForTimeout(900);
  const n0 = await page.evaluate(() => history.length);
  await page.evaluate(() => { const ov = document.createElement('div'); ov.className = 'dlg-ov'; ov.id = 'v1'; document.body.appendChild(ov); });
  await page.waitForTimeout(150);
  expect(await page.evaluate(() => history.state && history.state.nv)).toBeTruthy();
  await page.evaluate(() => document.getElementById('v1').remove());
  await page.waitForTimeout(800);
  expect(await page.evaluate(() => history.state && history.state.nv)).toBeFalsy();
  expect(await page.evaluate(() => history.length)).toBe(n0 + 1);
  /* y el atrás del móvil cierra la que está abierta en vez de salir */
  await page.evaluate(() => { const ov = document.createElement('div'); ov.className = 'dlg-ov'; ov.id = 'v2'; document.body.appendChild(ov); });
  await page.waitForTimeout(150);
  await page.goBack(); await page.waitForTimeout(300);
  await expect(page.locator('#v2')).toHaveCount(0);
  expect(page.url()).toContain('index.html');
});
