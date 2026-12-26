// Limpieza: quitar de la app a quien ya no trabaja (26/12/2026). Personas inventadas.
// Sin nada guardado → «Borrar para siempre». Con historial → «Archivar» (sale de la lista, sus datos se quedan).
// Si tiene tareas a su nombre, primero se le pasan a otra persona.
const { test, expect } = require('@playwright/test');
const { abre, ADMIN } = require('./limp');
const { R } = require('./mocks/limpieza');
const { desbordes } = require('./util');

const CLAVES = ['trabajadores_admin', 'trabajador_baja_info', 'trabajador_borrar', 'trabajador_archivar', 'trabajador_pasar_tareas'];
const guarda = {};
test.beforeEach(() => { CLAVES.forEach(k => { guarda[k] = R[k]; }); });
test.afterEach(() => { CLAVES.forEach(k => { R[k] = guarda[k]; }); });

const p = (id, nombre, extra) => Object.assign({ id, nombre, rol: 'operario', activo: true, equipos: ['Semana'], naves: [], horario: {}, tiene_pin: true, avisos: false, archivado: null, tareas_fijas: 0 }, extra || {});
const prep = () => {
  R.trabajadores_admin = guarda.trabajadores_admin.filter(w => w.rol === 'admin').concat([
    p('a1', 'Ana Activa'), p('i1', 'Iker Sindatos', { activo: false }), p('h1', 'Hugo Historial', { activo: false, tareas_fijas: 2 }),
    p('x1', 'Xabi Archivado', { activo: false, archivado: '2026-12-01T10:00:00Z' })]);
};
const ficha = async (page, nombre) => { await page.locator('#cardComp .ot', { hasText: nombre }).first().click(); return page.locator('.dlg').last(); };

test('Compañeros: los archivados van aparte y se avisa de quien no trabaja pero tiene tareas fijas', async ({ page }) => {
  prep();
  await page.setViewportSize({ width: 320, height: 800 });
  const { err } = await abre(page, ADMIN, '?ir=equipo');
  const c = page.locator('#cardComp');
  await expect(c.locator(':scope > .ot', { hasText: 'Xabi Archivado' })).toHaveCount(0);
  await expect(c.getByRole('button', { name: 'Archivados (1)' })).toBeVisible();
  await expect(c.locator(':scope > .ot', { hasText: 'Hugo Historial' })).toContainText('Tiene 2 tareas fijas a su nombre');
  expect(await desbordes(page)).toEqual([]);
  expect(err).toEqual([]);
});

test('Sin nada guardado: «Quitar de la app…» lo borra para siempre', async ({ page }) => {
  prep(); R.trabajador_baja_info = { activo: false, admin: false, historial: {}, trabajos: 0, horas: 0, tareas_fijas: [], tareas_habituales: 0, pendientes: 0, borrable: true };
  const { err, llamadas } = await abre(page, ADMIN, '?ir=equipo');
  const d = await ficha(page, 'Iker Sindatos');
  await d.getByRole('button', { name: 'Quitar de la app…' }).click();
  const q = page.locator('.dlg', { hasText: 'Quitar a Iker Sindatos' });
  await expect(q).toContainText('No tiene nada guardado');
  await q.getByRole('button', { name: 'Borrar para siempre' }).click();
  await expect.poll(() => llamadas.filter(x => x[0] === 'trabajador_borrar').length).toBe(1);
  expect(llamadas.find(x => x[0] === 'trabajador_borrar')[1].p_id).toBe('i1');
  expect(llamadas.filter(x => x[0] === 'trabajador_archivar').length).toBe(0);
  expect(err).toEqual([]);
});

test('Con historial y tareas: primero se pasan sus tareas y después se archiva (no se borra)', async ({ page }) => {
  prep();
  const info = tf => ({ activo: false, admin: false, historial: { ots: 465, horas_dia: 32 }, trabajos: 465, horas: 32, tareas_fijas: tf, tareas_habituales: 0, pendientes: 0, borrable: false });
  R.trabajador_baja_info = info([{ id: 'f1', titulo: 'Vestuarios inventados' }, { id: 'f2', titulo: 'Oficinas inventadas' }]);
  R.trabajador_pasar_tareas = { tareas_fijas: 2, tareas_habituales: 0, trabajos: 3 };
  await page.setViewportSize({ width: 320, height: 800 });
  const { err, llamadas } = await abre(page, ADMIN, '?ir=equipo');
  const d = await ficha(page, 'Hugo Historial');
  await d.getByRole('button', { name: 'Quitar de la app…' }).click();
  let q = page.locator('.dlg', { hasText: 'Quitar a Hugo Historial' });
  await expect(q).toContainText('Vestuarios inventados');
  await expect(q).toContainText('Tiene historial (465 trabajos, 32 días de horas)');
  await expect(q.getByRole('button', { name: 'Borrar para siempre' })).toHaveCount(0);
  expect(await desbordes(page)).toEqual([]);
  await q.locator('select').selectOption('a1');
  R.trabajador_baja_info = info([]);                                            // ya no tiene tareas
  await q.getByRole('button', { name: 'Pasar sus tareas' }).click();
  await expect.poll(() => llamadas.filter(x => x[0] === 'trabajador_pasar_tareas').length).toBe(1);
  expect(llamadas.find(x => x[0] === 'trabajador_pasar_tareas')[1]).toMatchObject({ p_de: 'h1', p_a: 'a1' });
  q = page.locator('.dlg', { hasText: 'Quitar a Hugo Historial' });
  await expect(q).not.toContainText('Vestuarios inventados');
  await q.getByRole('button', { name: 'Archivar' }).click();
  await expect.poll(() => llamadas.filter(x => x[0] === 'trabajador_archivar').length).toBe(1);
  expect(llamadas.find(x => x[0] === 'trabajador_archivar')[1]).toMatchObject({ p_id: 'h1', p_archivar: true });
  expect(llamadas.filter(x => x[0] === 'trabajador_borrar').length).toBe(0);
  expect(err).toEqual([]);
});

test('Archivado: desde su ficha se saca de archivados', async ({ page }) => {
  prep();
  const { err, llamadas } = await abre(page, ADMIN, '?ir=equipo');
  await page.locator('#cardComp').getByRole('button', { name: 'Archivados (1)' }).click();
  await page.locator('.nv-ov .ot', { hasText: 'Xabi Archivado' }).click();   // «Archivados» se abre como pantalla
  const d = page.locator('.dlg').last();
  await d.getByRole('button', { name: 'Sacar de archivados' }).click();
  await expect.poll(() => llamadas.filter(x => x[0] === 'trabajador_archivar').length).toBe(1);
  expect(llamadas.find(x => x[0] === 'trabajador_archivar')[1]).toMatchObject({ p_id: 'x1', p_archivar: false });
  expect(err).toEqual([]);
});
