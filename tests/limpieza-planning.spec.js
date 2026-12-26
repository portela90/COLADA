// Limpieza: planning (registro) de inyectoras y revisión con fotos al llegar y al terminar. Datos inventados. «Hoy» es sábado 31/10/2026.
const { test, expect } = require('@playwright/test');
const { abre, ADMIN, OPER } = require('./limp');
const { R } = require('./mocks/limpieza');
const { desbordes } = require('./util');

const PNG = 'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNkYPhfDwAChwGA60e6kgAAAABJRU5ErkJggg==';
const FOTO = { name: 'f.png', mimeType: 'image/png', buffer: Buffer.from(PNG, 'base64') };
const CLAVES = ['ots_dia', 'planning_ver', 'planning_maquina', 'revision_ver', 'revision_punto', 'revision_cerrar', 'foto_reservar', 'foto_confirmar', 'foto_add', 'check_ot_puntos', 'terminar_ot'];
const guarda = {};
test.beforeEach(() => { CLAVES.forEach(k => { guarda[k] = R[k]; }); });
test.afterEach(() => { CLAVES.forEach(k => { if (guarda[k] === undefined) delete R[k]; else R[k] = guarda[k]; }); });

const ent = (sabado, codigo, estado, x) => ({ sabado, codigo, nave: 'Nave 1', ot: Object.assign({ id: 'o' + codigo + sabado, fecha: sabado, estado, titulo: 'Limpieza ' + codigo, quien: 'Ana Prueba', nota: null, revision: null }, x || {}) });
const maq = (codigo, ultima, x) => Object.assign({ id: 'e' + codigo, codigo, nave: 'Nave 1', fuera: false, ultima, veces: ultima ? 1 : 0 }, x || {});
const plan = () => ({ libres: [{ id: 'eF90', codigo: 'F90', nave: 'Nave 2' }], maquinas: [maq('F81', '2026-10-24'), maq('F82', null), maq('F83', '2026-10-03'), maq('F84', '2026-05-02', { fuera: true })],
  entradas: [ent('2026-10-03', 'F83', 'hecha'), ent('2026-10-24', 'F81', 'hecha'), ent('2026-10-24', 'F82', 'no_hecha', { nota: 'Estaba produciendo' }), ent('2026-10-31', 'F82', 'pendiente'), ent('2026-10-31', 'F83', 'hecha', { revision: { llegada: '2026-10-31T06:00:00Z', salida: '2026-10-31T08:00:00Z', olvidada: false, mal: 1 } })] });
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

/* ---------- revisión con fotos ---------- */
const PUNTOS = [{ texto: 'Llaves del molde', ayuda: 'Que se vea si están abiertas' }, { texto: 'Setas de seguridad', ayuda: null }];
const trabajo = rev => ({ id: 'or', titulo: 'Limpieza F81', descripcion: '', fecha: '2026-10-31', estado: 'pendiente', equipo: 'Finde', origen: 'excel', asignados: ['w2'], nombres: ['Abdoul kader Maiga'], prioridad: 'normal', lugar: 'Nave 1', nfotos: 0, cubre: [], minutos_est: 60, revision: rev });
const dia = o => ({ dia: [o], atrasadas: [], ausencias: [], extras: [], mi_horario: [['06:00', '14:00']] });
const SIN = { llegada: null, salida: null, olvidada: false, mal: 0 }, LLEG = { llegada: '2026-10-31T06:10:00Z', salida: null, olvidada: false, mal: 1 };
const subir = page => page.route('**/storage/v1/object/fotos/**', r => r.fulfill({ status: 200, contentType: 'application/json', body: '{}' }));
const punto = async (page, mal) => { const d = page.locator('.rev'); await d.locator('input[type=file]').setInputFiles(FOTO); await d.getByRole('button', { name: mal ? 'Mal' : 'Bien', exact: true }).click(); await d.getByRole('button', { name: 'Guardar y seguir' }).click(); };

test('Al llegar: una foto por punto, y lo que está mal se avisa', async ({ page }) => {
  R.ots_dia = dia(trabajo(SIN)); R.revision_ver = { puntos: PUNTOS, hechos: [], estado: SIN }; R.foto_reservar = { id: 'f9', ruta: 'x.jpg' }; R.foto_confirmar = 1; R.revision_punto = null; R.revision_cerrar = trabajo(LLEG);
  await page.setViewportSize({ width: 320, height: 720 }); const { err, llamadas } = await abre(page, OPER); await subir(page);
  await expect(page.getByRole('button', { name: 'Hecha', exact: true })).toHaveCount(0);
  await page.getByRole('button', { name: 'He llegado' }).first().click(); const d = page.locator('.rev');
  await expect(d).toContainText('1 de 2'); await expect(d.getByRole('button', { name: 'Guardar y seguir' })).toBeHidden(); expect(await desbordes(page)).toEqual([]);
  await d.locator('input[type=file]').setInputFiles(FOTO); await expect(d.getByRole('button', { name: 'Guardar y seguir' })).toBeDisabled();
  await d.getByRole('button', { name: 'Mal', exact: true }).click(); await expect(d).toContainText('No lo toques'); await d.locator('textarea').fill('Está cerrada'); await d.getByRole('button', { name: 'Guardar y seguir' }).click();
  await expect(d).toContainText('2 de 2'); await punto(page, false); await expect(d).toContainText('ya no se puede cambiar');
  await d.getByRole('button', { name: 'Listo, empiezo a limpiar' }).click(); await expect(d).toHaveCount(0);
  expect(veces(llamadas, 'revision_punto').map(x => [x[1].p_momento, x[1].p_texto, x[1].p_valor, x[1].p_foto, x[1].p_nota])).toEqual([['llegada', 'Llaves del molde', 'NO-OK', 'f9', 'Está cerrada'], ['llegada', 'Setas de seguridad', 'OK', 'f9', null]]);
  expect(veces(llamadas, 'revision_cerrar')[0][1]).toMatchObject({ p_momento: 'llegada', p_olvidada: false }); expect(err).toEqual([]);
});

test('Al llegar: se sigue donde se dejó, y se puede decir que no se hicieron las fotos', async ({ page }) => {
  R.ots_dia = dia(trabajo(SIN)); R.revision_ver = { puntos: PUNTOS, hechos: [{ momento: 'llegada', texto: 'Llaves del molde', valor: 'OK', en: '2026-10-31T06:00:00Z', por: 'A', foto: null }], estado: SIN }; R.revision_cerrar = trabajo(Object.assign({}, LLEG, { olvidada: true }));
  const { llamadas } = await abre(page, OPER); await page.getByRole('button', { name: 'He llegado' }).first().click(); await expect(page.locator('.rev')).toContainText('2 de 2');
  await expect(page.getByRole('button', { name: /no hice las fotos/ })).toHaveCount(0); await page.locator('.rev').getByRole('button', { name: 'Salir' }).click();
  R.revision_ver = { puntos: PUNTOS, hechos: [], estado: SIN }; await page.getByRole('button', { name: 'He llegado' }).first().click(); await page.getByRole('button', { name: /no hice las fotos/ }).click(); await page.getByRole('button', { name: 'Seguir sin fotos' }).click();
  await expect.poll(() => veces(llamadas, 'revision_cerrar').map(x => x[1].p_olvidada)).toEqual([true]); await expect(page.locator('.rev')).toHaveCount(0);
});

test('Si falla la red, la foto no se pierde y se puede volver a intentar', async ({ page }) => {
  R.ots_dia = dia(trabajo(SIN)); R.revision_ver = { puntos: PUNTOS, hechos: [], estado: SIN }; R.foto_reservar = { id: 'f9', ruta: 'x.jpg' }; R.foto_confirmar = 1; R.revision_punto = null;
  const { llamadas } = await abre(page, OPER); let va = false; await page.route('**/storage/v1/object/fotos/**', r => va ? r.fulfill({ status: 200, body: '{}' }) : r.fulfill({ status: 500, body: '' }));
  await page.getByRole('button', { name: 'He llegado' }).first().click(); await punto(page, false); const d = page.locator('.rev');
  await expect(page.locator('.toast')).toContainText('No se pudo subir'); await expect(d).toContainText('1 de 2'); await expect(d.locator('.rev-foto img')).toBeVisible(); expect(veces(llamadas, 'revision_punto')).toEqual([]);
  va = true; await d.getByRole('button', { name: 'Guardar y seguir' }).click(); await expect(d).toContainText('2 de 2');
});

test('Al terminar: se ve la foto de la llegada y luego se da por hecha', async ({ page }) => {
  const ya = { momento: 'llegada', texto: 'Llaves del molde', valor: 'NO-OK', nota: 'Está cerrada', en: '2026-10-31T06:10:00Z', por: 'Ana Prueba', foto: { id: 'f1', data: 'data:image/png;base64,' + PNG } };
  R.ots_dia = dia(trabajo(LLEG)); R.revision_ver = { puntos: PUNTOS.slice(0, 1), hechos: [ya], estado: LLEG }; R.foto_reservar = { id: 'f9', ruta: 'x.jpg' }; R.foto_confirmar = 1; R.revision_punto = null; R.revision_cerrar = trabajo(Object.assign({}, LLEG, { salida: '2026-10-31T08:00:00Z' })); R.check_ot_puntos = []; R.terminar_ot = trabajo(LLEG);
  const { err, llamadas } = await abre(page, OPER); await subir(page); await expect(page.locator('.ot').first()).toContainText('Fotos al llegar'); await page.getByRole('button', { name: 'Hecha', exact: true }).first().click(); const d = page.locator('.rev');
  await expect(d.locator('.rev-an')).toContainText('Está cerrada'); await expect(d.locator('.rev-an img')).toBeVisible(); await punto(page, false); await d.getByRole('button', { name: 'Listo, seguir' }).click();
  const t = page.locator('.dlg', { hasText: 'Terminar: Limpieza F81' }); await t.getByRole('button', { name: /^Sí, / }).click(); await t.getByRole('button', { name: 'Guardar como hecha' }).click();
  await expect.poll(() => veces(llamadas, 'terminar_ot').length).toBe(1); expect(veces(llamadas, 'revision_cerrar')[0][1].p_momento).toBe('salida'); expect(err).toEqual([]);
});

test('El jefe compara las dos fotos y puede terminar sin ellas', async ({ page }) => {
  const h = (momento, valor, en) => ({ momento, texto: 'Llaves del molde', valor, nota: null, en, por: 'Ana Prueba', foto: { id: 'f' + momento, data: 'data:image/png;base64,' + PNG } });
  R.planning_ver = plan(); R.revision_ver = { puntos: PUNTOS, hechos: [h('llegada', 'NO-OK', '2026-10-31T06:10:00Z'), h('salida', 'OK', '2026-10-31T08:00:00Z')], estado: LLEG };
  await page.setViewportSize({ width: 320, height: 720 }); const { err } = await abre(page, ADMIN, '?ir=planning'); await page.getByRole('button', { name: 'F83 Hecha' }).first().click(); await page.getByRole('button', { name: 'Comparar las fotos' }).click();
  const c = page.getByRole('region', { name: 'Llaves del molde' }); await expect(c.locator('img')).toHaveCount(2); await expect(c).toContainText('Mal'); await expect(c).toContainText('Bien'); expect(await desbordes(page)).toEqual([]);
  R.ots_dia = dia(trabajo(LLEG)); R.check_ot_puntos = []; await page.goto(page.url().split('?')[0]); await page.getByRole('button', { name: 'Hecha', exact: true }).first().click(); await page.getByRole('button', { name: 'Terminar sin fotos' }).click();
  await expect(page.locator('.dlg', { hasText: 'Terminar: Limpieza F81' })).toBeVisible(); expect(err).toEqual([]);
});

test('Un trabajo sin revisión sigue como siempre', async ({ page }) => {
  R.ots_dia = dia(trabajo(null)); R.check_ot_puntos = []; await abre(page, OPER); await expect(page.getByRole('button', { name: 'He llegado' })).toHaveCount(0); await page.getByRole('button', { name: 'Hecha', exact: true }).first().click();
  await expect(page.locator('.dlg', { hasText: 'Terminar: Limpieza F81' })).toBeVisible(); await expect(page.locator('.rev')).toHaveCount(0);
});
