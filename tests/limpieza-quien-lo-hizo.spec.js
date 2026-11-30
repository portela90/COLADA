// Limpieza: los trabajos cuentan para quien los hizo (30/11/2026). Datos inventados.
// - El jefe o el encargado, al marcar como hecho un trabajo de otra persona, dice «¿Quién lo ha hecho?» (p_por).
// - En los informes, lo que el jefe marcó por otro cuenta para quien lo tenía (o quien le cubría), y lo hecho en
//   equipo cuenta para cada uno.
const { test, expect } = require('@playwright/test');
const { abre, ADMIN } = require('./limp');
const { R } = require('./mocks/limpieza');

test('el jefe marca un trabajo de otra persona: «¿Quién lo ha hecho?» y queda a su nombre', async ({ page }) => {
  const { err, llamadas } = await abre(page, ADMIN);
  const ot = page.locator('.ot', { hasText: 'Barrer pasillo central Nave 1' });
  await ot.getByRole('button', { name: 'Terminar' }).first().click();
  const d = page.locator('.dlg', { hasText: 'Terminar: Barrer pasillo central Nave 1' });
  await expect(d).toContainText('¿Quién lo ha hecho?');
  await expect(d.locator('.quien-hizo .chip[aria-pressed="true"]')).toHaveText('Ahmed El Hait');
  // se puede elegir a otra persona
  await d.locator('select[aria-label="Otra persona"]').selectOption({ label: 'Josefa Ruiz' });
  await expect(d.locator('.quien-hizo .chip[aria-pressed="true"]')).toHaveText('Josefa Ruiz');
  await d.locator('.chip', { hasText: 'Ahmed El Hait' }).click();
  // el tiempo y, si la pide, la checklist
  const si = d.getByRole('button', { name: /^Sí, / }); if (await si.count()) await si.click(); else await d.locator('.tpreg button').first().click();
  for (const b of await d.locator('.seg button', { hasText: /^OK$/ }).all()) await b.click();
  await d.getByRole('button', { name: 'Guardar como hecha' }).click();
  await expect.poll(() => llamadas.filter(([f]) => f === 'terminar_ot').map(([, b]) => b.p_por)).toEqual(['w3']);
  expect(err).toEqual([]);
});

test('un trabajo de una misma persona no pregunta', async ({ page }) => {
  const yo = Object.assign({}, ADMIN);
  const D0 = R.ots_dia;
  R.ots_dia = Object.assign({}, D0, { dia: [Object.assign({}, D0.dia.find(o => o.estado === 'pendiente'), { asignados: ['w1'], nombres: ['Cristian Portela'] })] });
  try {
    const { err } = await abre(page, yo);
    await page.locator('.ot', { hasText: 'Limpieza F25 y foso' }).getByRole('button', { name: 'Terminar' }).first().click();
    await expect(page.locator('.dlg', { hasText: 'Terminar: Limpieza F25 y foso' })).toBeVisible();
    await expect(page.locator('.dlg')).not.toContainText('¿Quién lo ha hecho?');
    expect(err).toEqual([]);
  } finally { R.ots_dia = D0; }
});

test('Resumen › Por persona: lo que el jefe marcó por otro cuenta para quien lo tenía; en equipo, para cada uno', async ({ page }) => {
  const g = R.ots_rango; let n = 0;
  const ot = (titulo, nombres, hecho_por_n, extra) => Object.assign({ id: 'q' + (++n), fecha: '2026-10-28', titulo, lugar: 'Nave 1', estado: 'hecha', origen: 'fija', hecho_por_n, minutos: 30, minutos_est: 30,
    tiempo_auto: false, nombres, asignados: [], cubre: [], borrado: false }, extra || {});
  R.ots_rango = [
    ot('Basuras Nave 1', ['Ahmed El Hait'], 'Cristian Portela'),                                    // lo marcó el jefe por Ahmed
    ot('Pasillo Nave 2', ['Josefa Ruiz'], 'Cristian Portela', { cubre: [{ ausente: 'Josefa Ruiz', sustituto: 'Ahmed El Hait' }] }), // Ahmed cubría a Josefa
    ot('Limpieza F29', ['Ahmed El Hait', 'Abdoul kader Maiga'], 'Abdoul kader Maiga'),              // en equipo
    ot('Fregadora', ['Ahmed El Hait'], 'Josefa Ruiz'),                                               // lo hizo otra persona (no es jefe)
    ot('Revisión del jefe', ['Cristian Portela'], 'Cristian Portela')];
  try {
    const { err } = await abre(page, ADMIN, '?ir=resumen'); await page.waitForTimeout(500);
    const fila = nombre => page.locator('.card', { hasText: 'Por persona' }).locator('tr', { hasText: nombre }).locator('td').nth(1);
    await expect(fila('Ahmed El Hait')).toHaveText('3/3');
    await expect(fila('Abdoul kader Maiga')).toHaveText('1/1');
    await expect(fila('Josefa Ruiz')).toHaveText('1/1');
    await expect(fila('Cristian Portela')).toHaveText('1/1');
    expect(err).toEqual([]);
  } finally { R.ots_rango = g; }
});
