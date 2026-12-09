// Almacén › Barras expulsoras › Revisar barras usadas (9/12/2026). Datos inventados.
const { test, expect } = require('@playwright/test');
const { montar, vigila } = require('./util');
let url;
test.beforeAll(() => { url = montar('almacen.html', 'almacen.html'); });

test('Revisar barras usadas: grabar si coincide, para cortar con todas las opciones y se decide después según el stock', async ({ page }) => {
  const err = await vigila(page);
  await page.addInitScript(() => { let d; Object.defineProperty(window, '__D', { configurable: true, get: () => d, set: v => { d = v; const k = Object.keys(v.mov)[0];
    const b = (id, cod, L, ext) => ({ id, cod, desc: 'Barra expulsora ' + cod, fam: 'barra', ud: 'ud', alms: ['gen'],
      revs: [{ n: 1, f: '2026-01-15', ts: 0, by: 'Persona Prueba', cambio: 'Plano inicial', gen: { L, d: 30, ec: 25, lr: 25, rd: 'M20', ext, nota: '' }, cotas: [] }] });
    v.cat.app.articulos.push(b('bx1', 'BX-01', 425, 'M16i'), b('bx2', 'BX-02', 460, 'M16i'), b('bx3', 'BX-03', 490, 'M16i'), b('bx4', 'BX-04', 470, 'M12i'));
    const en = (id, art, cant) => ({ id, f: '2026-11-02', tipo: 'entrada', art, alm: 'gen', cant, ts: 1 });
    v.mov[k].items.push(en('e1', 'bx1', 3), en('e2', 'bx2', 1), en('e3', 'bx3', 5)); } }); });
  await page.goto(url); await page.waitForTimeout(1200);
  await page.evaluate(() => [...document.querySelectorAll('#tabs button')].find(b => b.textContent.includes('Más')).click());
  await page.locator('.tile .tt', { hasText: /^Barras expulsoras$/ }).click(); await page.waitForTimeout(300);
  await page.locator('#cardBrev button', { hasText: 'Empezar a revisar' }).click(); await page.waitForTimeout(300);
  const d = page.locator('.dlg').last();
  const L = d.locator('#brvL');
  // 488: no es ningún modelo → para cortar, con todas las opciones (460 y 425); no se elige ahora
  await L.fill('488'); await expect(d).toContainText('Para cortar: vale para 2 modelos');
  await expect(d).toContainText('BX-02 · 460 mm · 1 en stock'); await expect(d).toContainText('BX-01 · 425 mm · 3 en stock');
  await d.locator('button', { hasText: 'La de la punta' }).click(); await d.locator('button', { hasText: 'La de atrás' }).click();
  await expect(d).toContainText('Para cortar: vale para 1 modelo'); // con las dos roscas mal (60 mm) solo llega a 425
  await d.locator('button', { hasText: 'La de atrás' }).click(); await d.locator('button', { hasText: 'La de la punta' }).click();
  await d.locator('button', { hasText: 'Guardar: para cortar' }).click(); await page.waitForTimeout(500);
  await expect(L).toHaveValue('');
  // 490 justo: se graba
  await L.fill('490'); await expect(d).toContainText('Es la BX-03: grábala');
  await d.locator('button', { hasText: 'Guardar: grabar BX-03' }).click(); await page.waitForTimeout(500);
  await L.fill('465'); await d.locator('button', { hasText: 'Guardar: para cortar' }).click(); await page.waitForTimeout(500);
  await L.fill('400'); await expect(d).toContainText('Chatarra');
  await d.locator('button', { hasText: 'Guardar: chatarra' }).click(); await page.waitForTimeout(500);
  // agujero M12: solo con los modelos M12
  await d.locator('button', { hasText: 'Agujero M12' }).click(); await L.fill('470'); await expect(d).toContainText('Es la BX-04: grábala');
  await d.locator('button', { hasText: /^Cerrar$/ }).click(); await page.waitForTimeout(300);
  const card = page.locator('#cardBrev');
  await expect(card).toContainText('4 en esta revisión');
  await expect(card).toContainText('2 (2 sin decidir)');
  await expect(card).toContainText('Para cortar: BX-02, BX-01');
  // decidir los cortes con el stock de hoy: BX-02 (1 en stock) antes que BX-01 (3)
  await card.locator('button', { hasText: 'Decidir los cortes' }).click(); await page.waitForTimeout(300);
  const dd = page.locator('.dlg').last();
  const ids = await page.evaluate(() => window.__D.brev.lista.items.filter(x => x.res === 'cortar').map(x => x.id));
  for (const id of ids) await expect(dd.locator('#brD' + id)).toHaveValue('bx2');
  await dd.locator('#brD' + ids[0]).selectOption('bx1');
  await expect(dd).toContainText('BX-01');
  await dd.locator('button', { hasText: /^Guardar$/ }).click(); await page.waitForTimeout(500);
  const items = await page.evaluate(() => window.__D.brev.lista.items);
  expect(items.map(x => [x.n, x.res, x.cod, x.L])).toEqual([[1, 'cortar', 'BX-01', 488], [2, 'grabar', 'BX-03', 490], [3, 'cortar', 'BX-02', 465], [4, 'chatarra', null, 400]]);
  await expect(page.locator('#cardBrev')).toContainText('Cortar a BX-01');
  // terminar la revisión
  await card.locator('button', { hasText: 'Terminar revisión' }).click(); await page.waitForTimeout(200);
  await page.locator('.dlg').last().locator('button', { hasText: /^Terminar$/ }).click(); await page.waitForTimeout(500);
  await expect(page.locator('#cardBrev')).toContainText('última revisión');
  expect(err).toEqual([]);
});
