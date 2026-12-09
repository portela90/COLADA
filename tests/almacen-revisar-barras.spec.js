// Almacén › Barras expulsoras › Revisar barras usadas (9/12/2026). Datos inventados.
const { test, expect } = require('@playwright/test');
const { montar, vigila } = require('./util');
let url;
test.beforeAll(() => { url = montar('almacen.html', 'almacen.html'); });

test('Revisar barras usadas: grabar si coincide, cortar al que menos stock tiene, chatarra si no llega', async ({ page }) => {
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
  await L.fill('488'); await expect(d).toContainText('Córtala a BX-02 (460 mm)');
  await d.locator('button', { hasText: 'La de la punta' }).click(); await expect(d).toContainText('Córtala a BX-02');
  await expect(d).toContainText('25 para rehacer la rosca de la punta');
  await d.locator('button', { hasText: 'La de atrás' }).click(); await expect(d).toContainText('Córtala a BX-01 (425 mm)');
  await d.locator('button', { hasText: 'Guardar: cortar a BX-01' }).click(); await page.waitForTimeout(500);
  await expect(L).toHaveValue('');
  await L.fill('490'); await expect(d).toContainText('Es la BX-03: grábala');
  await L.fill('489'); await expect(d).toContainText('Córtala a BX-02');
  await L.fill('400'); await expect(d).toContainText('Chatarra');
  await d.locator('button', { hasText: 'Guardar: chatarra' }).click(); await page.waitForTimeout(500);
  // agujero M12: solo con los modelos M12
  await d.locator('button', { hasText: 'Agujero M12' }).click(); await L.fill('470'); await expect(d).toContainText('Es la BX-04: grábala');
  await d.locator('button', { hasText: 'Guardar: grabar BX-04' }).click(); await page.waitForTimeout(500);
  await d.locator('button', { hasText: /^Cerrar$/ }).click(); await page.waitForTimeout(300);
  const card = page.locator('#cardBrev');
  await expect(card).toContainText('3 en esta revisión');
  await expect(card).toContainText('Cortar a BX-01: 1');
  const items = await page.evaluate(() => window.__D.brev.lista.items);
  expect(items.map(x => [x.n, x.res, x.cod, x.L, x.pm, x.am])).toEqual([[1, 'cortar', 'BX-01', 488, true, true], [2, 'chatarra', null, 400, false, false], [3, 'grabar', 'BX-04', 470, false, false]]);
  // terminar la revisión
  await card.locator('button', { hasText: 'Terminar revisión' }).click(); await page.waitForTimeout(200);
  await page.locator('.dlg').last().locator('button', { hasText: /^Terminar$/ }).click(); await page.waitForTimeout(500);
  await expect(page.locator('#cardBrev')).toContainText('última revisión');
  expect(err).toEqual([]);
});
