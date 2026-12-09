// Almacén › Barras expulsoras: rosca interior M12 en el extremo (9/12/2026: BE-08 y BE-09 pasan a M12). Datos inventados.
const { test, expect } = require('@playwright/test');
const { montar, vigila } = require('./util');
let url;
test.beforeAll(() => { url = montar('almacen.html', 'almacen.html'); });

test('Cambiar el extremo de una barra a rosca interior M12: nueva revisión con su plano', async ({ page }) => {
  const err = await vigila(page);
  await page.addInitScript(() => { let d; Object.defineProperty(window, '__D', { configurable: true, get: () => d, set: v => { d = v;
    v.cat.app.articulos.push({ id: 'bt-x', cod: 'BE-99', desc: 'Barra expulsora BE-99', fam: 'barra', ud: 'ud', alms: ['gen'],
      revs: [{ n: 1, f: '2026-01-15', ts: 0, by: 'Persona Prueba', cambio: 'Plano inicial', gen: { L: 425, d: 30, ec: 25, lr: 25, rd: 'M20', ext: 'M16i', nota: '' }, cotas: [] }] }); } }); });
  await page.goto(url); await page.waitForTimeout(1200);
  await page.evaluate(() => [...document.querySelectorAll('#tabs button')].find(b => b.textContent.includes('Más')).click());
  await page.locator('.tile .tt', { hasText: /^Barras expulsoras$/ }).click(); await page.waitForTimeout(300);
  await page.locator('button.it', { hasText: 'BE-99' }).first().click(); await page.waitForTimeout(400);
  await page.getByRole('tab', { name: 'Planos y documentos' }).click(); await page.waitForTimeout(300);
  await page.locator('button', { hasText: 'Cambiar medidas (nueva revisión)' }).first().click(); await page.waitForTimeout(400);
  const d = page.locator('.dlg').last();
  await d.locator('#gfE').selectOption('M12i'); await page.waitForTimeout(200);
  await expect(d.locator('svg')).toContainText('M12');
  await expect(d).toContainText('Extremo: Rosca interior M16 → Rosca interior M12');
  await d.locator('#gfB').fill('Persona Prueba');
  await d.locator('button', { hasText: /^Guardar Rev/ }).click(); await page.waitForTimeout(500);
  const r = await page.evaluate(() => window.__D.cat.app.articulos.find(a => a.id === 'bt-x').revs.slice(-1)[0]);
  expect(r.n).toBe(2); expect(r.gen.ext).toBe('M12i');
  expect(r.cotas.find(c => c.n === 'Extremo').v).toBe('Rosca interior M12');
  expect(err).toEqual([]);
});
