// Calendario laboral de Limpieza por persona (10/12/2026), como en gestión de fábrica:
// el jefe pone qué días trabaja cada uno y cuántas horas; las horas del año salen solas. Trabajadores inventados.
const { test, expect } = require('@playwright/test');
const { original, vigila, desbordes } = require('./util');

const JEFA = { id: 'j1', nombre: 'Jefa Inventada', rol: 'admin', equipos: ['Semana'] };
const ANA = { id: 't1', nombre: 'Ana Prueba Uno', equipos: ['Semana'], horario: { lunes: [['08:00', '13:00'], ['14:00', '16:00']], martes: [['08:00', '13:00'], ['14:00', '16:00']], miercoles: [['08:00', '13:00'], ['14:00', '16:00']], jueves: [['08:00', '13:00'], ['14:00', '16:00']], viernes: [['07:00', '14:00']] } };
const LUIS = { id: 't2', nombre: 'Luis Ficticio Dos', equipos: ['Finde'], horario: { sabado: [['07:00', '15:00']], domingo: [['07:00', '15:00']] } };
const FAB = [{ equipo: 'Semana', fecha: '2027-01-01', tipo: 'festivo', nombre: 'Año Nuevo' }, { equipo: 'Semana', fecha: '2027-01-06', tipo: 'festivo', nombre: 'Reyes' },
  { equipo: 'Semana', fecha: '2027-12-24', tipo: 'puente', nombre: 'Puente' }, { equipo: 'Finde', fecha: '2027-01-01', tipo: 'festivo', nombre: 'Año Nuevo' }];

async function abre(page, yo, R, ruta) {
  const llamadas = [];
  await page.addInitScript(([yo]) => { localStorage.setItem('limp.tok', 't'); localStorage.setItem('limp.yo', JSON.stringify(yo)); }, [yo]);
  const err = await vigila(page, r => {
    const u = r.request().url(); if (!u.includes('/rpc/')) return null;
    const fn = u.split('/rpc/')[1].split('?')[0]; let body = {}; try { body = JSON.parse(r.request().postData() || '{}'); } catch (e) {}
    llamadas.push([fn, body]);
    const out = typeof R[fn] === 'function' ? R[fn](body) : R[fn];
    return r.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(out !== undefined ? out : []) });
  });
  await page.goto(original('calendario.html') + (ruta || '')); await page.waitForTimeout(1200);
  return { err, llamadas };
}

test('jefe: hace el calendario de una persona partiendo de su horario y de los festivos, y se suman las horas', async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 900 });
  const R = { cal_p_lista: { trabajadores: [ANA, LUIS], horas: [], vac: [], firmas: [] }, cal_p_ver: { dias: [], vac: [], fab: FAB }, cal_p_guardar: 1 };
  const { err, llamadas } = await abre(page, JEFA, R);
  await expect(page.locator('.pest button[aria-pressed=true]')).toHaveText('Trabajadores');
  await expect(page.locator('.pfila')).toHaveCount(2);
  await expect(page.locator('.pfila').first()).toContainText('Sin calendario de 2027');
  await page.locator('.ptxt', { hasText: 'Ana Prueba Uno' }).click();
  await page.waitForTimeout(400);
  // 2027: 261 días de lunes a viernes; quitamos 1/1 (vie, 7 h), 6/1 (mié, 9 h) y 24/12 (vie, 7 h)
  // lun-jue 8-13 y 14-16 (7 h) y vie 7-14 (7 h) → 261 días de lunes a viernes en 2027, menos los 3 de fiesta
  const total = 261 * 7 - 3 * 7;
  await expect(page.locator('.contador')).toContainText(total.toLocaleString('es-ES') + ' h');
  await expect(page.locator('.contador')).toContainText((261 - 3) + ' días de trabajo');
  // el 6 de enero sale como festivo y el 24/12 como puente
  await expect(page.locator('.d.festivo[aria-label^="miércoles, 6 de enero"]')).toHaveCount(1);
  await expect(page.locator('.d.puente[aria-label^="viernes, 24 de diciembre"]')).toHaveCount(1);
  // pincel: 4 h y tocar el sábado 2/1 → suma 4 h
  await page.locator('.pin-h input').fill('4');
  await page.locator('.d[aria-label^="sábado, 2 de enero"]').click();
  await expect(page.locator('.contador')).toContainText((total + 4).toLocaleString('es-ES') + ' h');
  // vacaciones: el lunes 4/1 deja de sumar sus 7 h
  await page.locator('.pincel .chip', { hasText: 'Vacaciones' }).click();
  await page.locator('.d[aria-label^="lunes, 4 de enero"]').click();
  await expect(page.locator('.contador')).toContainText((total + 4 - 7).toLocaleString('es-ES') + ' h');
  await expect(page.locator('.vacchip.nueva')).toHaveText('4 ene · sin guardar');
  await page.locator('.barra-ab .btn', { hasText: 'Guardar' }).click();
  await page.waitForTimeout(400);
  const g = llamadas.find(x => x[0] === 'cal_p_guardar')[1];
  expect(g.p_trab).toEqual(['t1']);
  expect(g.p_anio).toBe(2027);
  expect(g.p_dias.find(d => d.fecha === '2027-01-02')).toEqual({ fecha: '2027-01-02', tipo: 'trabaja', horas: 4, nombre: null });
  expect(g.p_dias.find(d => d.fecha === '2027-01-04')).toEqual({ fecha: '2027-01-04', tipo: 'trabaja', horas: 7, nombre: null });
  expect(g.p_dias.find(d => d.fecha === '2027-12-24')).toMatchObject({ tipo: 'puente' });
  expect(g.p_dias.find(d => d.fecha === '2027-01-03')).toBeUndefined(); // domingo: libra
  expect(g.p_vac).toEqual([{ trabajador: 't1', desde: '2027-01-04', hasta: '2027-01-04' }]);
  expect(err).toEqual([]);
});

test('jefe: rellenar por días de la semana y enviar a firmar a los que tienen calendario', async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 900 });
  const R = { cal_p_lista: { trabajadores: [ANA, LUIS], horas: [{ trabajador: 't1', horas: 1700, dias: 220, marcados: 240, cambiado: '2026-10-30T10:00:00Z' }], vac: [],
    firmas: [] }, cal_p_ver: { dias: [], vac: [], fab: FAB }, cal_p_enviar: 1 };
  const { err, llamadas } = await abre(page, JEFA, R);
  await expect(page.locator('.pfila').first()).toContainText('1700 h en 220 días');
  await expect(page.locator('.pfila').first().locator('.pill')).toHaveText('Sin enviar');
  // marcar a los dos y enviar: solo se manda a la que tiene calendario
  for (const c of await page.locator('.pfila .marca').all()) await c.check();
  await expect(page.locator('.barra-ab')).toContainText('2 trabajadores');
  await page.locator('.barra-ab .btn', { hasText: 'Enviar a firmar' }).click();
  await expect(page.locator('.dlg')).toContainText('Sin calendario hecho (no se envía): Luis Ficticio Dos');
  await page.locator('.dlg .btn', { hasText: 'Enviar' }).click();
  await page.waitForTimeout(300);
  expect(llamadas.find(x => x[0] === 'cal_p_enviar')[1]).toMatchObject({ p_anio: 2027, p_trab: ['t1'] });
  // Luis (fin de semana): rellenar sábados y domingos con 8 h
  await page.locator('.ptxt', { hasText: 'Luis Ficticio Dos' }).click();
  await page.waitForTimeout(400);
  page.once('dialog', d => d.accept());
  await page.locator('.btn', { hasText: 'Borrar todo' }).click();
  await expect(page.locator('.contador')).toContainText('0 h');
  await page.locator('.btn', { hasText: 'Rellenar por días de la semana' }).click();
  await expect(page.locator('.hsem input[aria-label="Horas del sábado"]')).toHaveValue('8');
  await page.locator('.dlg .btn', { hasText: 'Rellenar' }).click();
  // 2027: 52 sábados y 52 domingos; el festivo de Año Nuevo se borró con «Borrar todo»
  await expect(page.locator('.contador')).toContainText((104 * 8).toLocaleString('es-ES') + ' h en 104 días');
  expect(err).toEqual([]);
});

test('trabajador: ve su calendario con las horas de cada día y el total del año', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 800 });
  const datos = { modo: 'persona', anio: 2027, equipo: 'Persona', nombre: ANA.nombre, horario: ANA.horario, horas: 16,
    dias: [{ fecha: '2027-01-01', tipo: 'festivo', horas: null, nombre: 'Año Nuevo' }, { fecha: '2027-01-04', tipo: 'trabaja', horas: 9, nombre: null }, { fecha: '2027-01-05', tipo: 'trabaja', horas: 7.5, nombre: null },
      { fecha: '2027-01-08', tipo: 'trabaja', horas: 7, nombre: null }], vac: [{ desde: '2027-01-08', hasta: '2027-01-08', nota: null }] };
  const R = { cal_mios: [{ id: 'f1', anio: 2027, equipo: 'Persona', enviado: '2026-10-30T10:00:00Z', firmado_en: null }],
    cal_ver: { id: 'f1', anio: 2027, equipo: 'Persona', datos, enviado: '2026-10-30T10:00:00Z', firmado_en: null, mio: true } };
  const { err } = await abre(page, { id: 't1', nombre: ANA.nombre, rol: 'operario', equipos: ['Semana'] }, R);
  await expect(page.locator('.res')).toContainText('16,5');
  await expect(page.locator('.res')).toContainText('Horas del año');
  await expect(page.locator('.d.trab[aria-label^="martes, 5 de enero"] small')).toHaveText('7,5');
  await expect(page.locator('.d.vac[aria-label^="viernes, 8 de enero"]')).toHaveCount(1);
  await expect(page.locator('.btn', { hasText: 'Firmar y enviar' })).toBeVisible();
  expect(await desbordes(page)).toEqual([]);
  expect(err).toEqual([]);
});

test('320 px: la lista y el editor no se salen de la pantalla', async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 700 });
  const R = { cal_p_lista: { trabajadores: [ANA, LUIS], horas: [], vac: [], firmas: [] }, cal_p_ver: { dias: [], vac: [], fab: FAB } };
  const { err } = await abre(page, JEFA, R);
  expect(await desbordes(page)).toEqual([]);
  await page.locator('.ptxt', { hasText: 'Ana Prueba Uno' }).click();
  await page.waitForTimeout(400);
  expect(await desbordes(page)).toEqual([]);
  expect(err).toEqual([]);
});

test('bolsa de horas: convenio - calendario - recuperadas, y apuntar horas recuperadas', async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 900 });
  const ANA2 = Object.assign({}, ANA, { horas_contrato: '35', debe: 1592, debe_propio: null, recup: 0 });
  const LUIS2 = Object.assign({}, LUIS, { horas_contrato: '16', debe: 727.77, debe_propio: null, recup: 0 });
  const R = { cal_p_lista: { convenio: 1592, trabajadores: [ANA2, LUIS2], horas: [{ trabajador: 't1', horas: 1575, dias: 225, marcados: 260, cambiado: '2026-10-30T10:00:00Z' }], vac: [], firmas: [] },
    cal_p_ver: { dias: [{ trabajador: 't1', fecha: '2027-01-04', tipo: 'trabaja', horas: 7 }], vac: [], fab: FAB }, cal_rec_ver: [],
    cal_rec_guardar: b => ({ id: 'r1', trabajador: b.p.trabajador, fecha: b.p.fecha, horas: b.p.horas, nota: b.p.nota }) };
  const { err, llamadas } = await abre(page, JEFA, R);
  await expect(page.locator('.card').first()).toContainText('Convenio 2027: 1592 h');
  await expect(page.locator('.pfila').first()).toContainText('Bolsa de horas: faltan 17 h');
  await page.locator('.ptxt', { hasText: 'Ana Prueba Uno' }).click();
  await page.waitForTimeout(400);
  // en el editor: 1 día de 7 h → faltan 1585 h
  await expect(page.locator('.contador')).toContainText('Convenio: 1592 h · Bolsa de horas: faltan 1585 h');
  await page.locator('.btn', { hasText: '＋ Horas recuperadas' }).click();
  await page.locator('.dlg input[type=date]').fill('2027-02-06');
  await page.locator('.dlg input[placeholder="p. ej. 4"]').fill('4');
  await page.locator('.dlg .btn', { hasText: 'Guardar' }).click();
  await page.waitForTimeout(300);
  expect(llamadas.find(x => x[0] === 'cal_rec_guardar')[1].p).toMatchObject({ trabajador: 't1', anio: 2027, fecha: '2027-02-06', horas: 4 });
  await expect(page.locator('.contador')).toContainText('faltan 1581 h');
  await expect(page.locator('.bolsa')).toContainText('Recuperadas 4 h');
  expect(err).toEqual([]);
});

test('trabajador: ve su bolsa de horas en lo que firma', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 800 });
  const datos = { modo: 'persona', anio: 2027, equipo: 'Persona', nombre: ANA.nombre, horario: ANA.horario, horas: 1575, debe: 1592, recup: 0, bolsa: 17,
    dias: [{ fecha: '2027-01-04', tipo: 'trabaja', horas: 7, nombre: null }], vac: [] };
  const R = { cal_mios: [{ id: 'f1', anio: 2027, equipo: 'Persona', enviado: '2026-10-30T10:00:00Z', firmado_en: null }],
    cal_ver: { id: 'f1', anio: 2027, equipo: 'Persona', datos, enviado: '2026-10-30T10:00:00Z', firmado_en: null, mio: true } };
  const { err } = await abre(page, { id: 't1', nombre: ANA.nombre, rol: 'operario', equipos: ['Semana'] }, R);
  await expect(page.locator('.bolsa-tr')).toContainText('Convenio: 1592 h · Bolsa de horas: 17 h por hacer');
  expect(err).toEqual([]);
});
