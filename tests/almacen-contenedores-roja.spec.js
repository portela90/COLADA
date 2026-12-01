// Almacén › Contenedores: pegatina roja (se retira), viaje al taller y vuelta ampliado a un Ø mayor (1/12/2026). Datos inventados.
const { test, expect } = require('@playwright/test');
const { montar, vigila, desbordes } = require('./util');
let url;
test.beforeAll(() => { url = montar('almacen.html', 'almacen.html'); });

test('roja: «se puede ampliar» → para el taller → al taller → vuelve con el código propuesto; «no» → de baja', async ({ page }) => {
  const err = await vigila(page);
  await page.goto(url); await page.waitForTimeout(1200);
  await page.evaluate(() => [...document.querySelectorAll('#tabs button')].find(b => b.textContent.includes('Más')).click());
  await page.waitForTimeout(250); await page.locator('.tile .tt', { hasText: /^Contenedores$/ }).click(); await page.waitForTimeout(300);
  // alta: D4-01, D4-02 y D5-01
  const alta = async (t, ns) => { await page.getByRole('button', { name: 'Inventario rápido' }).click(); const d = page.locator('.dlg').last();
    await d.getByRole('button', { name: t, exact: true }).click(); for (const n of ns) await d.getByRole('button', { name: t + '-' + n }).click();
    await d.getByRole('button', { name: 'Dar de alta' }).click(); await page.waitForTimeout(200); };
  await alta('D4', ['01', '02']); await alta('D5', ['01']);
  await expect(page.locator('.ct-c', { hasText: 'D4' }).locator('.ct-n')).toHaveText('2');
  // D4-01: pegatina roja, sí se puede ampliar
  const ficha = async cod => { await page.locator('.it .t1', { hasText: new RegExp('^' + cod + '$') }).first().click(); return page.locator('.dlg').last(); };
  let f = await ficha('D4-01');
  await f.getByRole('button', { name: 'Roja' }).click();
  await expect(f).toContainText('¿Se puede ampliar a un Ø mayor?');
  await f.getByRole('button', { name: 'Guardar' }).click();
  await expect(page.locator('.toast, #toast').last()).toContainText('Di si se puede ampliar');
  await f.getByRole('button', { name: 'Sí: para mandar al taller' }).click();
  await f.getByRole('button', { name: 'Guardar' }).click(); await page.waitForTimeout(300);
  // ya no cuenta como repuesto y sale «para mandar al taller»
  await expect(page.locator('.ct-c', { hasText: 'D4' }).locator('.ct-n')).toHaveText('1');
  const taller = page.locator('section.card', { has: page.locator('h2', { hasText: /^Taller$/ }) });
  await expect(taller).toContainText('D4-01');
  // no se ofrece para poner en una máquina (F4 es de largo D)
  await page.locator('.it', { hasText: 'F4 · sin apuntar' }).click();
  const ops = await page.locator('.dlg').last().locator('#ccV option').allTextContents();
  expect(ops.some(o => o.startsWith('D4-01'))).toBe(false); expect(ops.some(o => o.startsWith('D4-02'))).toBe(true);
  await page.locator('.dlg').last().getByRole('button', { name: 'Cancelar' }).click();
  // al taller
  await taller.getByRole('button', { name: 'Mandar al taller' }).click();
  const m = page.locator('.dlg').last();
  await m.locator('#ctTA').fill('ALB-INV-1');
  await m.getByRole('button', { name: 'Mandar', exact: true }).click(); await page.waitForTimeout(300);
  const en = taller;
  await expect(en).toContainText('D4-01');
  // vuelve ampliado: propone D5-02 (siguiente Ø del largo D y siguiente número) y se firma
  await en.getByRole('button', { name: 'Ha vuelto' }).click();
  const v = page.locator('.dlg').last();
  await v.getByRole('button', { name: 'Sí, ampliado' }).click();
  await expect(v).toContainText('Código nuevo propuesto: D5-02');
  await v.getByRole('button', { name: 'Firmar' }).click(); await page.waitForTimeout(300);
  await expect(page.locator('.ct-c', { hasText: 'D5' }).locator('.ct-n')).toHaveText('2');
  f = await ficha('D5-02');
  await expect(f).toContainText('Vuelve ampliado: D4-01 → D5-02');
  await expect(f).toContainText('Al taller');
  await expect(f).toContainText('Pegatina: sin → roja');
  await f.getByRole('button', { name: 'Cancelar' }).click();
  // D4-02: roja y no se puede ampliar → de baja
  f = await ficha('D4-02');
  await f.getByRole('button', { name: 'Roja' }).click();
  await f.getByRole('button', { name: 'No: de baja' }).click();
  await f.getByRole('button', { name: 'Guardar' }).click(); await page.waitForTimeout(300);
  await expect(page.locator('.it', { hasText: 'D4-02' }).first()).toContainText('De baja');
  expect(await desbordes(page)).toEqual([]);
  expect(err).toEqual([]);
});
