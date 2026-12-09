// Almacén › Aceites: nivel del GRG de abajo y cambio de bidones, con aviso esa misma mañana (4/12/2026). Datos inventados.
const { test, expect } = require('@playwright/test');
const { montar, vigila } = require('./util');
let url;
test.beforeAll(() => { url = montar('almacen.html', 'almacen.html'); });

test('GRG de abajo por rellenar y bidón que toca hoy: salen en «Lo importante ahora» y en Aceites', async ({ page }) => {
  const err = await vigila(page);
  await page.clock.setFixedTime(new Date('2026-12-04T09:00:00+01:00')); // viernes
  await page.addInitScript(() => { let d; Object.defineProperty(window, '__D', { configurable: true, get: () => d, set: v => { d = v; const k = Object.keys(v.mov)[0];
    v.cat.app.articulos.push({ id: 'ater', desc: 'ACEITE TÉRMICO BESTERM HT', fam: 'consumible', grupo: 'aceite', ud: 'kg', alms: ['gen'] },
      { id: 'tal', desc: 'TALADRINA ECOCOOL MS 831 BFF', fam: 'consumible', grupo: 'taladrina', ud: 'kg', alms: ['gen'] });
    const sal = (id, f, nave) => ({ id, f, alm: 'gen', art: 'tal', cant: 190, tipo: 'salida', nota: 'Limpieza: Cambiar bidón de taladrina Ecocool MS 831 BFF · ' + nave });
    // Nave 2: lunes 23, jueves 26 y martes 1 → cada 3 días de trabajo → toca el viernes 4 (hoy). Nave 1: 24/11 y 1/12 → cada 5 → el 8/12
    // Pistonwax: antes se apuntaba en «Nave 1»; desde el 11/11 en «Nave 1A» y «Nave 1B» → «Nave 1» ya no cuenta
    v.cat.app.articulos.push({ id: 'pw', desc: 'Pistonwax dúo 15', fam: 'consumible', ud: 'kg', alms: ['gen'] });
    const pw = (id, f, nave) => ({ id, f, alm: 'gen', art: 'pw', cant: 110, tipo: 'salida', nota: 'Limpieza: Reponer Pistonwax dúo 15 · ' + nave });
    v.mov[k].items.push(pw('p1', '2026-10-27', 'Nave 1'), pw('p2', '2026-11-03', 'Nave 1'), pw('p3', '2026-11-11', 'Nave 1A'), pw('p4', '2026-11-18', 'Nave 1A'), pw('p5', '2026-11-25', 'Nave 1A'), pw('p6', '2026-12-02', 'Nave 1A'));
    v.mov[k].items.push(sal('b1', '2026-11-23', 'Nave 2'), sal('b2', '2026-11-26', 'Nave 2'), sal('b3', '2026-12-01', 'Nave 2'), sal('b4', '2026-11-24', 'Nave 1'), sal('b5', '2026-12-01', 'Nave 1'));
    // el 25/11 se apuntó el nivel: abajo 500 l, arriba 900 l; desde entonces los contadores marcan 260 + 100 = 360 l → abajo ≈ 140 l
    v.cont = { '2026': { items: [
      { id: 'r1', f: '2026-11-25', nave: 'Nave 1', c: { ter: 0 }, ts: 1 }, { id: 'r2', f: '2026-11-25', nave: 'Nave 2', c: { ter: 0 }, grg: { ter: { ab: 500, ar: 900 } }, ts: 2 },
      { id: 'r3', f: '2026-12-02', nave: 'Nave 1', c: { ter: 200 }, ts: 3 }, { id: 'r4', f: '2026-12-04', nave: 'Nave 1', c: { ter: 260 }, ts: 4 }, { id: 'r5', f: '2026-12-04', nave: 'Nave 2', c: { ter: 100 }, ts: 5 }] } }; } }); });
  await page.goto(url); await page.waitForTimeout(1300);
  // «Lo importante ahora»
  const body = page.locator('#view');
  await expect(body).toContainText('Rellenar el GRG de abajo');
  await expect(body).toContainText('Térmico: ≈ 140 l (para 3 días)');
  await expect(body).toContainText('Hoy toca cambiar un bidón');
  await expect(body).toContainText('ECOCOOL MS 831 BFF · Nave 2');
  await expect(body).not.toContainText('ECOCOOL MS 831 BFF · Nave 1');
  // tarjeta en Aceites, taladrinas y jabones
  await page.evaluate(() => [...document.querySelectorAll('#tabs button')].find(b => b.textContent.includes('Más')).click());
  await page.locator('.tile .tt', { hasText: /^Aceites, taladrinas y jabones$/ }).click(); await page.waitForTimeout(400);
  const c = page.locator('#cardNiveles');
  await expect(c).toContainText('Nivel de los GRG y cambio de bidones');
  const fT = c.locator('tr', { hasText: 'Térmico' });
  await expect(fT).toContainText('≈ 140 l'); await expect(fT).toContainText('≈ 900 l'); await expect(fT).toContainText('último nivel apuntado el 25/11/26 (500 l abajo)');
  await expect(c.locator('tr', { hasText: 'Nave 2' }).filter({ hasText: 'ECOCOOL' })).toContainText('cada 3 días');
  await expect(c.locator('tr', { hasText: 'Nave 2' }).filter({ hasText: 'ECOCOOL' })).toContainText('HOY');
  await expect(c.locator('tr', { hasText: 'Nave 1' }).filter({ hasText: 'ECOCOOL' })).toContainText('08/12/26');
  // Pistonwax: cada 5 días de trabajo en Nave 1A (próximo el 9/12); la «Nave 1» de antes ya no sale
  await expect(c.locator('tr').filter({ hasText: 'Pistonwax' })).toHaveCount(1);
  await expect(c.locator('tr').filter({ hasText: 'Pistonwax' })).toContainText('Nave 1A');
  await expect(c.locator('tr').filter({ hasText: 'Pistonwax' })).toContainText('09/12/26');
  expect(err).toEqual([]);
});

test('Apuntar solo el nivel de los GRG, sin leer los contadores (9/12/2026)', async ({ page }) => {
  const err = await vigila(page);
  await page.clock.setFixedTime(new Date('2026-12-07T09:00:00+01:00')); // lunes, sin lecturas de hoy
  await page.addInitScript(() => { let d; Object.defineProperty(window, '__D', { configurable: true, get: () => d, set: v => { d = v;
    v.cat.app.articulos.push({ id: 'ater', desc: 'ACEITE TÉRMICO BESTERM HT', fam: 'consumible', grupo: 'aceite', ud: 'kg', alms: ['gen'] });
    v.cont = { '2026': { items: [
      { id: 'r1', f: '2026-11-25', nave: 'Nave 1', c: { ter: 0 }, ts: 1 }, { id: 'r2', f: '2026-11-25', nave: 'Nave 2', c: { ter: 0 }, grg: { ter: { ab: 500, ar: 900 } }, ts: 2 },
      { id: 'r4', f: '2026-12-04', nave: 'Nave 1', c: { ter: 260 }, ts: 4 }, { id: 'r5', f: '2026-12-04', nave: 'Nave 2', c: { ter: 100 }, ts: 5 }] } }; } }); });
  await page.goto(url); await page.waitForTimeout(1300);
  await page.evaluate(() => [...document.querySelectorAll('#tabs button')].find(b => b.textContent.includes('Más')).click());
  await page.locator('.tile .tt', { hasText: /^Aceites, taladrinas y jabones$/ }).click(); await page.waitForTimeout(400);
  await page.locator('#cardNiveles button', { hasText: 'Apuntar el nivel de los GRG' }).click(); await page.waitForTimeout(300);
  const d = page.locator('.dlg').last();
  await d.locator('.chips .chip', { hasText: /^Térmico$/ }).click(); await page.waitForTimeout(150);
  await d.locator('button', { hasText: 'Solo apunto el nivel' }).click(); await page.waitForTimeout(150);
  await d.locator('#ctGarter').fill('300'); await d.locator('#ctGabter').fill('950');
  await d.locator('button', { hasText: /^Guardar$/ }).click(); await page.waitForTimeout(600);
  await expect(page.locator('#toast')).toContainText('Nivel de los GRG guardado');
  await expect(page.locator('.dlg')).toHaveCount(0);
  const r = await page.evaluate(() => window.__D.cont['2026'].items.find(x => x.f === '2026-12-07'));
  expect(r.nave).toBe('Nave 2'); expect(r.c).toEqual({}); expect(r.grg).toEqual({ ter: { ab: 950, ar: 300 } });
  // la tarjeta cuenta desde el nivel nuevo y sigue pidiendo la lectura de contadores de hoy
  await expect(page.locator('#cardNiveles tr', { hasText: 'Térmico' })).toContainText('≈ 950 l');
  await expect(page.locator('#view')).toContainText('Falta la lectura de hoy de Nave 1 y Nave 2');
  expect(err).toEqual([]);
});
