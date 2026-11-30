// Coladas › Consumo › Hoja del cobre: cada carga de cobre (operario, fecha, hora, máquina, kg de aluminio y de cobre)
// va sola a su relevo por la hora y a la nave de su máquina, y se suma por relevo. Datos inventados.
const { test, expect } = require('@playwright/test');
const { montar, vigila, desbordes } = require('./util');
let url;
test.beforeAll(() => { url = montar('index.html', 'coladas.html'); });

async function abrirHoja(page) {
  await page.goto(url); await page.waitForTimeout(900);
  await page.evaluate(() => [...document.querySelectorAll('nav button')].find(b => b.textContent === 'Consumo').click()); await page.waitForTimeout(300);
  await page.locator('.stk-t', { hasText: 'Hoja del cobre' }).first().click(); await page.waitForTimeout(300);
}
const carga = async (page, o) => {
  await page.fill('#cb-op', o.op); await page.fill('#cb-f', o.f); await page.fill('#cb-h', o.h);
  await page.selectOption('#cb-mq-otra', o.mq).catch(async () => { await page.locator('.seg button', { hasText: o.mq }).click(); });
  await page.fill('#cb-al', o.al || ''); await page.fill('#cb-cu', o.cu); await page.waitForTimeout(150);
};
const cobre = page => page.evaluate(() => (window.__D.mov['2026-10'] ? window.__D.mov['2026-10'].items : []).filter(r => r.t === 'G' && r.cg));

test('cada carga va a su relevo y nave, y se suma por relevo', async ({ page }) => {
  const err = await vigila(page);
  await abrirHoja(page);
  await carga(page, { op: '174', f: '2026-10-30', h: '11:00', mq: 'F22', al: '480', cu: '3,370' });
  await expect(page.locator('.banner', { hasText: 'Va al relevo de mañana del 30/10' })).toContainText('granalla de Nave 1');
  await expect(page.locator('.banner', { hasText: 'Va al relevo' })).toContainText('0,7 % de cobre');
  await page.locator('#cb-go').click(); await page.waitForTimeout(400);
  // la segunda ya tiene puestos el operario, la fecha y la máquina; «3.385» con punto son 3,385 kg
  await expect(page.locator('#cb-op')).toHaveValue('174');
  await page.fill('#cb-h', '13:00'); await page.fill('#cb-al', '488'); await page.fill('#cb-cu', '3.385'); await page.waitForTimeout(150);
  await page.locator('#cb-go').click(); await page.waitForTimeout(400);
  await page.fill('#cb-op', '22'); await page.fill('#cb-h', '14:30'); await page.fill('#cb-cu', '4,55'); await page.waitForTimeout(150);
  await page.locator('#cb-go').click(); await page.waitForTimeout(400);
  // de madrugada: es la noche del día anterior
  await page.fill('#cb-h', '02:15'); await page.fill('#cb-cu', '2'); await page.waitForTimeout(150);
  await expect(page.locator('.banner', { hasText: 'Va al relevo' })).toContainText('noche del 29/10');
  await page.locator('#cb-go').click(); await page.waitForTimeout(400);
  const L = await cobre(page);
  expect(L.map(r => [r.f, r.u, r.nv, r.kg, r.cg.h, r.cg.mq, r.cg.op || ''])).toEqual([
    ['2026-10-30', 'Mañana', 'Nave 1', -3.37, '11:00', 'F22', '174'], ['2026-10-30', 'Mañana', 'Nave 1', -3.385, '13:00', 'F22', '174'],
    ['2026-10-30', 'Tarde', 'Nave 1', -4.55, '14:30', 'F22', '22'], ['2026-10-29', 'Noche', 'Nave 1', -2, '02:15', 'F22', '22']]);
  expect(L[0].cg.al).toBe(480);
  const lista = page.locator('.card', { hasText: 'Cargas del 30/10' });
  await expect(lista).toContainText('Nave 1: 6,755 kg');
  await expect(lista).toContainText('Nave 1: 4,550 kg');
  await expect(lista).toContainText('Noche del 29/10');
  expect(await desbordes(page)).toEqual([]);
  // borrar una carga
  await lista.getByRole('button', { name: 'Borrar la carga de las 02:15' }).click();
  await page.locator('.dlg').getByRole('button', { name: 'Borrar' }).click(); await page.waitForTimeout(400);
  expect((await cobre(page)).length).toBe(3);
  expect(err).toEqual([]);
});

test('no deja apuntar sin máquina ni con kilos imposibles', async ({ page }) => {
  const err = await vigila(page);
  await abrirHoja(page);
  await page.fill('#cb-cu', '3,2'); await page.waitForTimeout(150);
  await expect(page.locator('#cb-go')).toBeDisabled();
  await page.selectOption('#cb-mq-otra', 'F22'); await page.fill('#cb-cu', '3370'); await page.waitForTimeout(150);
  await expect(page.locator('.banner.b')).toContainText('es mucho');
  await expect(page.locator('#cb-go')).toBeDisabled();
  await page.fill('#cb-cu', '3,370'); await page.waitForTimeout(150);
  await expect(page.locator('#cb-go')).toBeEnabled();
  expect(err).toEqual([]);
});

test.describe('en el móvil', () => {
  test.use({ hasTouch: true, isMobile: true, viewport: { width: 360, height: 740 } });
  test('la hoja del cobre no se sale de la pantalla', async ({ page }) => {
    const err = await vigila(page);
    await abrirHoja(page);
    await carga(page, { op: '174', f: '2026-10-30', h: '11:00', mq: 'F22', al: '480', cu: '3,370' });
    await page.locator('#cb-go').click(); await page.waitForTimeout(400);
    expect(await desbordes(page)).toEqual([]);
    expect(err).toEqual([]);
  });
});
