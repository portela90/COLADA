// Limpieza: pausar los trabajos fijos (parón de la fábrica). Datos inventados.
const { test, expect } = require('@playwright/test');
const { abre, ADMIN, OPER } = require('./limp');
const { R } = require('./mocks/limpieza');
const { desbordes } = require('./util');

const CLAVES = ['pausas_listar', 'pausa_crear', 'pausa_cancelar'];
const guarda = {};
test.beforeEach(() => { CLAVES.forEach(k => { guarda[k] = R[k]; }); });
test.afterEach(() => { CLAVES.forEach(k => { R[k] = guarda[k]; }); });

test('Jefe: pausar los trabajos fijos entre dos fechas', async ({ page }) => {
  R.pausas_listar = []; R.pausa_crear = { id: 'z1', quitados: 44 };
  await page.setViewportSize({ width: 320, height: 800 });
  const { err, llamadas } = await abre(page, ADMIN, '?ir=tareas');
  const c = page.locator('#cardPausa');
  await expect(c).toContainText('Pausar los trabajos fijos');
  expect(await desbordes(page)).toEqual([]);
  await c.getByRole('button', { name: 'Pausar trabajos fijos…' }).click();
  const d = page.locator('.dlg', { hasText: 'Pausar trabajos fijos' });
  await d.getByLabel('Hasta').fill('2026-11-15');
  await d.getByRole('button', { name: 'Pausar', exact: true }).click();
  await expect.poll(() => llamadas.filter(x => x[0] === 'pausa_crear').length).toBe(1);
  expect(llamadas.find(x => x[0] === 'pausa_crear')[1].p).toEqual({ desde: '2026-10-31', hasta: '2026-11-15', equipo: null, motivo: 'Parón de la fábrica' });
  expect(err).toEqual([]);
});

test('Jefe: la pausa en marcha se ve en «Tareas» y se puede reanudar antes', async ({ page }) => {
  R.pausas_listar = [{ id: 'z1', desde: '2026-10-31', hasta: '2026-11-15', equipo: null, motivo: 'Parón de la fábrica', quitados: 44 }];
  R.pausa_cancelar = { vuelven: 40 };
  const { err, llamadas } = await abre(page, ADMIN, '?ir=tareas');
  const it = page.locator('#cardPausa .pz-item');
  await expect(it).toContainText('Del 31/10/2026 al 15/11/2026');
  await expect(it).toContainText('44 trabajos pausados');
  await it.getByRole('button', { name: 'Reanudar ya' }).click();
  await page.locator('.dlg').last().getByRole('button', { name: 'Reanudar ya' }).click();
  await expect.poll(() => llamadas.filter(x => x[0] === 'pausa_cancelar').length).toBe(1);
  expect(llamadas.find(x => x[0] === 'pausa_cancelar')[1].p_id).toBe('z1');
  expect(err).toEqual([]);
});

test('Operario: mientras dura la pausa ve el aviso arriba en su día', async ({ page }) => {
  R.pausas_listar = [{ id: 'z1', desde: '2026-10-30', hasta: '2026-11-15', equipo: null, motivo: 'Parón de la fábrica', quitados: null }];
  const { err } = await abre(page, OPER);
  await expect(page.locator('#pausaBan')).toContainText('Trabajos fijos en pausa hasta el 15/11/2026 · Parón de la fábrica');
  expect(err).toEqual([]);
});

test('Operario: una pausa que todavía no ha empezado no sale', async ({ page }) => {
  R.pausas_listar = [{ id: 'z1', desde: '2026-11-10', hasta: '2026-11-15', equipo: null, motivo: 'Parón', quitados: null }];
  await abre(page, OPER);
  await page.waitForTimeout(500);
  await expect(page.locator('#pausaBan')).toHaveCount(0);
});
