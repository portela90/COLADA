// Coladas › Consumo › Hoja del cobre: se pasa la hoja de papel línea a línea (operario, fecha, hora, máquina,
// kg de aluminio y kg de cobre). Cada carga va sola a su relevo por la hora y a la nave de su máquina, y se guardan
// todas de golpe. Datos inventados. En las pruebas «hoy» es el 31/10/2026.
const { test, expect } = require('@playwright/test');
const { montar, vigila, desbordes } = require('./util');
let url;
test.beforeAll(() => { url = montar('index.html', 'coladas.html'); });

async function abrirHoja(page) {
  await page.goto(url); await page.waitForTimeout(900);
  await page.evaluate(() => [...document.querySelectorAll('nav button')].find(b => b.textContent === 'Consumo').click()); await page.waitForTimeout(300);
  await page.locator('.stk-t', { hasText: 'Hoja del cobre' }).first().click(); await page.waitForTimeout(300);
}
/* escribe en una casilla y pulsa Intro («Siguiente» del teclado) */
const escribe = async (page, id, v) => { await page.locator('#' + id).fill(v); await page.locator('#' + id).press('Enter'); };
const cobre = page => page.evaluate(() => Object.values(window.__D.mov).flatMap(m => m.items || []).filter(r => r.t === 'G' && r.cg)
  .sort((a, b) => (a.cg.f + a.cg.h).localeCompare(b.cg.f + b.cg.h)));

test('se pasa la hoja con el teclado: cada línea copia la anterior y va a su relevo', async ({ page }) => {
  const err = await vigila(page);
  await abrirHoja(page);
  // línea 1, completa: 174 · 30 · 11 · 22 · 480 · 3,370
  for (const [k, v] of [['op', '174'], ['f', '30'], ['h', '11'], ['mq', '22'], ['al', '480'], ['cu', '3,370']]) await escribe(page, 'cb-' + k + '-0', v);
  await expect(page.locator('.cb-est').first()).toHaveText('vie 30/10 11:00 → Mañana del 30/10 · Nave 1 · 0,7 % de cobre');
  // al acabar la línea se abre otra con el operario, la fecha y la máquina, y el cursor en la hora
  await expect(page.locator('#cb-op-1')).toHaveValue('174'); await expect(page.locator('#cb-f-1')).toHaveValue('30'); await expect(page.locator('#cb-mq-1')).toHaveValue('22');
  await expect(page.locator('#cb-h-1')).toBeFocused();
  await escribe(page, 'cb-h-1', '1300'); await escribe(page, 'cb-mq-1', '22'); await escribe(page, 'cb-al-1', '488'); await escribe(page, 'cb-cu-1', '3.385');
  // línea 3: otro operario y sin aluminio
  await page.locator('#cb-op-2').fill('22'); await page.locator('#cb-h-2').fill('14.30'); await page.locator('#cb-cu-2').fill('4,55');
  // línea 4: de madrugada (noche del día anterior)
  await page.getByRole('button', { name: '＋ Otra línea' }).click();
  await page.locator('#cb-h-3').fill('2.15'); await page.locator('#cb-cu-3').fill('2');
  await expect(page.locator('.cb-est').nth(3)).toContainText('Noche del 29/10');
  const res = page.locator('.cb-res');
  await expect(res).toContainText('Mañana del 30/10 · Nave 1'); await expect(res).toContainText('6,755 kg');
  await expect(res).toContainText('Tarde del 30/10 · Nave 1'); await expect(res).toContainText('4,550 kg');
  await expect(page.locator('#cb-go')).toHaveText('Guardar 4 cargas');
  expect(await desbordes(page)).toEqual([]);
  await page.locator('#cb-go').click();
  await page.locator('.dlg').getByRole('button', { name: 'Guardar' }).click(); await page.waitForTimeout(500);
  const L = await cobre(page);
  expect(L.map(r => [r.f, r.u, r.nv, r.kg, r.cg.f, r.cg.h, r.cg.mq, r.cg.op || '', r.cg.al || null])).toEqual([
    ['2026-10-29', 'Noche', 'Nave 1', -2, '2026-10-30', '02:15', 'F22', '22', null],
    ['2026-10-30', 'Mañana', 'Nave 1', -3.37, '2026-10-30', '11:00', 'F22', '174', 480],
    ['2026-10-30', 'Mañana', 'Nave 1', -3.385, '2026-10-30', '13:00', 'F22', '174', 488],
    ['2026-10-30', 'Tarde', 'Nave 1', -4.55, '2026-10-30', '14:30', 'F22', '22', null]]);
  // la hoja queda limpia (una línea con el último operario y máquina) y abajo se ven las apuntadas
  await expect(page.locator('.cb-fila')).toHaveCount(1); await expect(page.locator('#cb-op-0')).toHaveValue('22'); await expect(page.locator('#cb-h-0')).toHaveValue('');
  const ap = page.locator('.card', { hasText: 'Apuntadas el 30/10' });
  await expect(ap).toContainText('Nave 1: 6,755 kg'); await expect(ap).toContainText('Noche del 29/10');
  // volver a pasar una línea ya guardada: avisa y no la duplica
  await page.locator('#cb-f-0').fill('30'); await page.locator('#cb-h-0').fill('11'); await page.locator('#cb-mq-0').fill('22'); await page.locator('#cb-cu-0').fill('3,37');
  await expect(page.locator('.cb-est').first()).toContainText('Ya está apuntada');
  await expect(page.locator('#cb-go')).toBeDisabled();
  // borrar una carga apuntada
  await ap.getByRole('button', { name: 'Borrar la carga de las 02:15' }).click();
  await page.locator('.dlg').getByRole('button', { name: 'Borrar' }).click(); await page.waitForTimeout(400);
  expect((await cobre(page)).length).toBe(3);
  expect(err).toEqual([]);
});

test('lo que no se entiende sale en rojo y no deja guardar; lo escrito no se pierde al salir', async ({ page }) => {
  const err = await vigila(page);
  await abrirHoja(page);
  await page.locator('#cb-f-0').fill('30'); await page.locator('#cb-h-0').fill('25'); await page.locator('#cb-mq-0').fill('999'); await page.locator('#cb-cu-0').fill('3370');
  const st = page.locator('.cb-est').first();
  await expect(st).toContainText('hora'); await expect(st).toContainText('no conozco la máquina «999»'); await expect(st).toContainText('es mucho');
  await expect(page.locator('#cb-go')).toBeDisabled();
  await page.locator('#cb-h-0').fill('7.10'); await page.locator('#cb-mq-0').fill('f-22'); await page.locator('#cb-cu-0').fill('3,195');
  await expect(st).toHaveText('vie 30/10 07:10 → Mañana del 30/10 · Nave 1');
  await expect(page.locator('#cb-go')).toBeEnabled();
  // se va a otra pestaña y vuelve: la línea sigue ahí
  await page.evaluate(() => [...document.querySelectorAll('nav button')].find(b => b.textContent === 'Stock').click()); await page.waitForTimeout(300);
  await page.evaluate(() => [...document.querySelectorAll('nav button')].find(b => b.textContent === 'Consumo').click()); await page.waitForTimeout(300);
  if (!(await page.locator('#cb-h-0').count())) await page.locator('.stk-t', { hasText: 'Hoja del cobre' }).first().click();
  await expect(page.locator('#cb-h-0')).toHaveValue('7.10');
  expect(err).toEqual([]);
});

test('fechas y horas como se escriben en la hoja', async ({ page }) => {
  await vigila(page);
  await abrirHoja(page);
  const prueba = async (f, h) => { await page.locator('#cb-f-0').fill(f); await page.locator('#cb-h-0').fill(h); await page.locator('#cb-mq-0').fill('22'); await page.locator('#cb-cu-0').fill('3'); return page.locator('.cb-est').first().textContent(); };
  expect(await prueba('27-10-26', '1430')).toMatch(/→ Tarde del 27\/10 · Nave 1$/);
  expect(await prueba('2710', '22')).toMatch(/→ Noche del 27\/10 · Nave 1$/);
  expect(await prueba('28/10', '5,50')).toMatch(/→ Noche del 27\/10 · Nave 1$/);
  expect(await prueba('30', '6')).toMatch(/^vie 30\/10 06:00 → Mañana del 30\/10 · Nave 1$/);
  // en el móvil el teclado de números no tiene «/»: día y mes con punto o con coma
  expect(await prueba('27.10', '11')).toMatch(/^mar 27\/10 11:00 → Mañana del 27\/10/);
  expect(await prueba('27,10', '11')).toMatch(/^mar 27\/10 11:00/);
  // solo el día: el más cercano sin pasar de hoy (31/10): «1» es el 1/10, no el 1/11
  expect(await prueba('1', '11')).toMatch(/^jue 01\/10 11:00/);
});

test('una cuchara para varias máquinas de la misma nave en una sola línea', async ({ page }) => {
  await vigila(page);
  await abrirHoja(page);
  const prueba = async mq => { await page.locator('#cb-f-0').fill('30'); await page.locator('#cb-h-0').fill('11'); await page.locator('#cb-mq-0').fill(mq); await page.locator('#cb-cu-0').fill('6,5'); return page.locator('.cb-est').first().textContent(); };
  expect(await prueba('22 25 28')).toBe('vie 30/10 11:00 → Mañana del 30/10 · Nave 1 · F22 + F25 + F28');
  expect(await prueba('22,25')).toMatch(/· Nave 1 · F22 \+ F25$/);
  expect(await prueba('F-27/32')).toMatch(/· Nave 1 · F27 \+ F32$/);
  expect(await prueba('22 55')).toMatch(/son de naves distintas/);
  expect(await prueba('22 99')).toMatch(/no conozco la máquina «99»/);
  await prueba('22 25');
  await expect(page.locator('.cb-res')).toContainText('6,500 kg');
});

test('cambio de mes: después de una línea del 30/09, «1» es el 1/10 (no el 1/09)', async ({ page }) => {
  await vigila(page);
  await abrirHoja(page);
  await page.locator('#cb-f-0').fill('30.9'); await page.locator('#cb-h-0').fill('23'); await page.locator('#cb-mq-0').fill('22'); await page.locator('#cb-cu-0').fill('3');
  await page.getByRole('button', { name: '＋ Otra línea' }).click();
  await page.locator('#cb-f-1').fill('1'); await page.locator('#cb-h-1').fill('8'); await page.locator('#cb-mq-1').fill('22'); await page.locator('#cb-cu-1').fill('3');
  await expect(page.locator('.cb-est').nth(1)).toHaveText(/^jue 01\/10 08:00 → Mañana del 01\/10/);
});

test('mes cerrado: la carga de las 05:00 del día 1 (noche del último día) se apunta en la mañana del día 1 y la hoja se guarda', async ({ page }) => {
  const err = await vigila(page);
  await abrirHoja(page);
  await page.evaluate(async () => { const app = Object.assign({}, __D.cfg.app); app.candado = { '2026-09': { ts: 1, por: 'Prueba' } }; await db.doc('cfg/app').set(app); });
  await page.waitForTimeout(300);
  await page.locator('#cb-f-0').fill('1.10'); await page.locator('#cb-h-0').fill('5'); await page.locator('#cb-mq-0').fill('22'); await page.locator('#cb-cu-0').fill('3,1');
  await page.getByRole('button', { name: '＋ Otra línea' }).click();
  await page.locator('#cb-h-1').fill('9'); await page.locator('#cb-mq-1').fill('22'); await page.locator('#cb-cu-1').fill('2');
  await expect(page.locator('.cb-est').first()).toHaveText(/^jue 01\/10 05:00 → Noche del 30\/09, pero septiembre está cerrado: se apunta en mañana del 01\/10 · Nave 1/);
  await expect(page.locator('.cb-res')).not.toContainText('30/09');
  await page.locator('#cb-go').click(); await page.locator('.dlg').getByRole('button', { name: 'Guardar' }).click(); await page.waitForTimeout(500);
  const C = await cobre(page);
  expect(C).toHaveLength(2);
  expect(C[0]).toMatchObject({ f: '2026-10-01', u: 'Mañana', kg: -3.1, cg: { f: '2026-10-01', h: '05:00' } });
  expect(C[0].n).toContain('era del relevo Noche del 30/09 (mes cerrado)');
  expect(C[1]).toMatchObject({ f: '2026-10-01', u: 'Mañana', kg: -2 });
  expect(err).toEqual([]);
});

test.describe('en el móvil', () => {
  test.use({ hasTouch: true, isMobile: true, viewport: { width: 360, height: 740 } });
  test('la hoja del cobre no se sale de la pantalla', async ({ page }) => {
    const err = await vigila(page);
    await abrirHoja(page);
    for (const [k, v] of [['op', '174'], ['f', '30'], ['h', '11'], ['mq', '22'], ['al', '480'], ['cu', '3,370']]) await escribe(page, 'cb-' + k + '-0', v);
    expect(await desbordes(page)).toEqual([]);
    expect(err).toEqual([]);
  });
});

test('recuento diario: el cobre de cada relevo, aviso si falta, y el parte con decimales y por relevo', async ({ page }) => {
  const err = await vigila(page);
  await page.goto(url); await page.waitForTimeout(900);
  await page.evaluate(() => [...document.querySelectorAll('nav button')].find(b => b.textContent === 'Consumo').click()); await page.waitForTimeout(300);
  await page.locator('.stk-t', { hasText: 'Recuento diario' }).first().click(); await page.waitForTimeout(400);
  // «hoy» es sábado 31/10: desde el último recuento entran el viernes por la mañana y por la tarde, sin cobre todavía
  const cu = page.locator('#rd-cobre');
  await expect(cu).toContainText('2 relevos sin cobre');
  await expect(cu).toContainText('sin apuntar');
  // «Pasar la hoja del cobre» lleva a la hoja; se pasan dos cargas del viernes
  await cu.getByRole('button', { name: 'Pasar la hoja del cobre' }).click(); await page.waitForTimeout(300);
  for (const [k, v] of [['op', '174'], ['f', '30'], ['h', '11'], ['mq', '22'], ['al', '480'], ['cu', '3,370']]) { await page.locator('#cb-' + k + '-0').fill(v); }
  await page.locator('#cb-cu-0').press('Enter');
  await page.locator('#cb-h-1').fill('15'); await page.locator('#cb-cu-1').fill('4,55');
  await page.locator('#cb-go').click(); await page.locator('.dlg').getByRole('button', { name: 'Guardar' }).click(); await page.waitForTimeout(500);
  await page.getByRole('button', { name: '← Panel' }).first().click(); await page.waitForTimeout(300); await page.locator('.stk-t', { hasText: 'Recuento diario' }).first().click(); await page.waitForTimeout(400);
  await expect(cu).toContainText('3,370 kg · 1 carga'); await expect(cu).toContainText('4,550 kg · 1 carga');
  await expect(cu).not.toContainText('sin apuntar');
  // el parte para compras: el cobre del viernes con decimales y por relevo
  await page.getByRole('button', { name: 'Ver parte' }).click(); await page.waitForTimeout(300);
  const parte = await page.locator('.dlg textarea').inputValue();
  expect(parte).toContain('GRANALLA DE COBRE');
  expect(parte).toContain('Consumo del viernes 30/10: 7,920 kg (2 cargas de la hoja)');
  expect(parte).toContain('Por relevo: mañana 3,370 kg · tarde 4,550 kg');
  expect(err).toEqual([]);
});

/* para los dos siguientes: una carga de cobre el viernes por la mañana (así la Nave 1 «usa cobre») y el recuento de la Nave 1 */
async function cargaYRecuento(page) {
  await abrirHoja(page);
  for (const [k, v] of [['op', '174'], ['f', '30'], ['h', '11'], ['mq', '22'], ['cu', '3,370']]) await page.locator('#cb-' + k + '-0').fill(v);
  await page.locator('#cb-go').click(); await page.locator('.dlg').getByRole('button', { name: 'Guardar' }).click(); await page.waitForTimeout(500);
  await page.getByRole('button', { name: '← Panel' }).first().click(); await page.waitForTimeout(300);
  await page.locator('.stk-t', { hasText: 'Recuento diario' }).first().click(); await page.waitForTimeout(400);
  await page.locator('[id="rdc-l3"]').fill('8');
  await page.locator('#rd-go').click(); await page.waitForTimeout(300);
  await page.locator('.dlg button', { hasText: 'Guardar' }).click(); await page.waitForTimeout(700);
}

test('al guardar el recuento de una nave sale su ficha del cobre: «No hubo consumo» y Seguir', async ({ page }) => {
  const err = await vigila(page);
  await cargaYRecuento(page);
  // no sale todavía el parte: primero el cobre de la Nave 1
  await expect(page.locator('.dlg textarea')).toHaveCount(0);
  const paso = page.locator('#cu-paso');
  await expect(paso).toContainText('Cobre · Nave 1'); await expect(paso).toContainText('1 sin apuntar');
  await expect(paso).toContainText('3,370 kg · 1 carga de la hoja');
  await expect(page.locator('#cu-seguir')).toBeDisabled();
  await expect(page.locator('.card', { hasText: 'Pasar la hoja del cobre' })).toHaveCount(1); // la hoja, ahí mismo
  await paso.getByRole('button', { name: 'No hubo consumo' }).click(); await page.waitForTimeout(300);
  await expect(paso).toContainText('Todo apuntado');
  expect(await page.evaluate(() => window.__D.cfg.app.paros)).toContain('2026-10-30|G|Nave 1|Tarde');
  await page.locator('#cu-seguir').click(); await page.waitForTimeout(400);
  await expect(page.locator('.dlg textarea')).toHaveValue(/PARTE DE ALUMINIO[\s\S]*GRANALLA DE COBRE/);
  expect(err).toEqual([]);
});

test('«Ahora no»: deja el cobre para luego y lo recuerda a las 2 horas', async ({ page }) => {
  const err = await vigila(page);
  await cargaYRecuento(page);
  await page.locator('#cu-ahora-no').click(); await page.waitForTimeout(400);
  const P = await page.evaluate(() => window.__D.cfg.app.cobrePend);
  expect(Object.keys(P)).toEqual(['Nave 1']); expect(P['Nave 1'].R).toEqual([{ f: '2026-10-30', u: 'Tarde' }]);
  // sigue al parte como antes; al cerrarlo, en el recuento sale el aviso
  await page.locator('.dlg').getByRole('button', { name: 'Cerrar' }).click(); await page.waitForTimeout(300);
  await expect(page.locator('.banner', { hasText: 'Cobre dejado para luego' })).toContainText('Nave 1 (1 relevo)');
  // dos horas después: al volver a la app, la ventana del recordatorio
  await page.clock.setFixedTime(new Date(2026, 9, 31, 14, 10));
  await page.evaluate(() => document.dispatchEvent(new Event('visibilitychange'))); await page.waitForTimeout(2000);
  const dlg = page.locator('.dlg', { hasText: 'Falta el cobre de Nave 1' });
  await expect(dlg).toContainText('vie 30/10 tarde');
  await dlg.getByRole('button', { name: 'Apuntar ahora' }).click(); await page.waitForTimeout(400);
  await expect(page.locator('#cu-paso')).toContainText('Cobre · Nave 1');
  await page.locator('#cu-paso').getByRole('button', { name: 'No hubo consumo' }).click(); await page.waitForTimeout(400);
  // hecho: «Hecho» (desde el recordatorio no vuelve a abrir el parte) y el recordatorio desaparece solo
  await expect(page.locator('#cu-seguir')).toHaveText('Hecho');
  await page.locator('#cu-seguir').click(); await page.waitForTimeout(400);
  await expect(page.locator('.dlg textarea')).toHaveCount(0);
  expect(await page.evaluate(() => Object.keys(window.__D.cfg.app.cobrePend || {}))).toEqual([]);
  await expect(page.locator('.banner', { hasText: 'Cobre dejado para luego' })).toHaveCount(0);
  expect(err).toEqual([]);
});
