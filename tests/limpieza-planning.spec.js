// Limpieza: planning (registro) de inyectoras. Datos inventados. «Hoy» es sábado 31/10/2026.
const { test, expect } = require('@playwright/test');
const { abre, ADMIN, OPER } = require('./limp');
const { R } = require('./mocks/limpieza');
const { desbordes } = require('./util');

const CLAVES = ['planning_ver', 'planning_maquina'];
const guarda = {};
test.beforeEach(() => { CLAVES.forEach(k => { guarda[k] = R[k]; }); });
test.afterEach(() => { CLAVES.forEach(k => { if (guarda[k] === undefined) delete R[k]; else R[k] = guarda[k]; }); });

const ent = (sabado, codigo, estado, x) => ({ sabado, codigo, nave: 'Nave 1', ot: Object.assign({ id: 'o' + codigo + sabado, fecha: sabado, estado, titulo: 'Limpieza ' + codigo, quien: 'Ana Prueba', nota: null, revision: null }, x || {}) });
const maq = (codigo, ultima, x) => Object.assign({ id: 'e' + codigo, codigo, nave: 'Nave 1', fuera: false, ultima, veces: ultima ? 1 : 0 }, x || {});
const plan = () => ({ libres: [{ id: 'eF90', codigo: 'F90', nave: 'Nave 2' }], maquinas: [maq('F81', '2026-10-24'), maq('F82', null), maq('F83', '2026-10-03'), maq('F84', '2026-05-02', { fuera: true })],
  entradas: [ent('2026-10-03', 'F83', 'hecha'), ent('2026-10-24', 'F81', 'hecha'), ent('2026-10-24', 'F82', 'no_hecha', { nota: 'Estaba produciendo' }), ent('2026-10-31', 'F82', 'pendiente'), ent('2026-10-31', 'F83', 'hecha')] });
const veces = (ll, f) => ll.filter(x => x[0] === f);

test('Planning: las limpiezas del fin de semana, a 320 px', async ({ page }) => {
  R.planning_ver = plan(); await page.setViewportSize({ width: 320, height: 800 });
  const { err, llamadas } = await abre(page, ADMIN, '?ir=planning'); const p = page.locator('#planning');
  await expect(p).toContainText('3 limpiezas hechas en 2026'); await expect(p.getByRole('group')).toHaveCount(3);
  await expect(p.getByRole('group').first()).toContainText('F82PendienteF83Hecha'); await expect(p.getByRole('group', { name: '24 y 25 oct' })).toContainText('F82Sin hacer');
  await expect(page.getByRole('button', { name: /Proponer|Crear los trabajos|repartir/i })).toHaveCount(0); expect(await desbordes(page)).toEqual([]);
  await p.getByRole('button', { name: 'F82 Sin hacer' }).click(); await expect(page.locator('.dlg')).toContainText('Estaba produciendo'); await expect(page.locator('.dlg')).toContainText('Ana Prueba'); await page.locator('.dlg').getByRole('button', { name: 'Cerrar' }).click();
  await page.getByRole('button', { name: 'Año anterior' }).click(); await expect.poll(() => veces(llamadas, 'planning_ver').at(-1)[1].p_anio).toBe(2025); expect(err).toEqual([]);
});

test('Planning: un año sin limpiezas lo dice', async ({ page }) => {
  R.planning_ver = Object.assign(plan(), { entradas: [] }); await abre(page, ADMIN, '?ir=planning'); await expect(page.locator('#planning')).toContainText('Todavía no hay limpiezas de máquinas en 2026');
});

test('Planning: máquinas, primero la que lleva más sin limpiarse', async ({ page }) => {
  R.planning_ver = plan(); R.planning_maquina = null; await page.setViewportSize({ width: 320, height: 800 });
  const { llamadas, err } = await abre(page, ADMIN, '?ir=planning'); await page.getByRole('button', { name: 'Máquinas', exact: true }).last().click();
  const L = page.getByRole('region', { name: 'Máquinas que se limpian' }); expect(await L.locator('.plcod').allTextContents()).toEqual(['F82', 'F83', 'F81']); await expect(L).toContainText('Sin limpiezas apuntadas'); await expect(L).toContainText('Hace 4 semanas'); expect(await desbordes(page)).toEqual([]);
  await L.getByRole('button', { name: /^F81/ }).click(); await page.getByRole('button', { name: 'Ya no se limpia', exact: true }).click(); await page.locator('.dlg').last().getByRole('button', { name: 'Ya no se limpia', exact: true }).click();
  await expect.poll(() => veces(llamadas, 'planning_maquina').length).toBe(1); expect(veces(llamadas, 'planning_maquina')[0][1]).toMatchObject({ p_el: 'eF81', p_fuera: true });
  await page.getByRole('button', { name: '＋ Añadir máquina' }).click(); await page.getByRole('button', { name: 'F90' }).click();
  await expect.poll(() => veces(llamadas, 'planning_maquina').length).toBe(2); await expect(page.locator('.dlg')).toHaveCount(0); expect(err).toEqual([]);
});

test('Un operario no ve el planning', async ({ page }) => {
  const { llamadas } = await abre(page, OPER, '?ir=planning'); await expect(page.locator('#planning')).toHaveCount(0); expect(veces(llamadas, 'planning_ver')).toEqual([]);
});
