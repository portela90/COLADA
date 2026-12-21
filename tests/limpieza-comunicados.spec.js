// Limpieza: comunicados con respuesta (21/12/2026). Personas y avisos inventados.
// Operario: bandeja arriba en «Mi día» con «Enterado», «Sí» / «No» o respuesta corta.
// Jefe: panel en «Avisos» con borradores (de Muse o suyos) que solo salen al pulsar «Enviar», quién ha contestado,
// quién no tiene notificaciones, recordatorio a los que faltan, nuevo comunicado y clave de Muse.
const { test, expect } = require('@playwright/test');
const { abre, ADMIN, OPER } = require('./limp');
const { R } = require('./mocks/limpieza');
const { desbordes } = require('./util');

const CLAVES = ['comunicados_mios', 'comunicados_panel', 'comunicado_enviar', 'comunicado_guardar', 'comunicado_recordatorio', 'muse_clave_nueva'];
const guarda = {};
test.beforeEach(() => { CLAVES.forEach(k => { guarda[k] = R[k]; }); });
test.afterEach(() => { CLAVES.forEach(k => { R[k] = guarda[k]; }); });

const hace = h => new Date(Date.now() - h * 3600e3).toISOString();
const mio = (id, tipo, titulo, extra) => Object.assign({ id, tipo, titulo, texto: 'Texto inventado de ' + titulo, urgente: false, caduca: null, caducado: false,
  enviado: hace(2), leido: null, confirmado: null, respuesta: null, respondido: null, contestado: false }, extra || {});

test('Operario: bandeja con «Enterado», «Sí» / «No» y respuesta corta; marca como leídos los que ve', async ({ page }) => {
  R.comunicados_mios = [mio('c1', 'confirmacion', 'Simulacro de incendio el jueves', { urgente: true }), mio('c2', 'sino', '¿Puedes venir el sábado?'),
    mio('c3', 'respuesta', '¿Qué talla de chaqueta usas?'), mio('c0', 'aviso', 'Cambio de vestuario', { enviado: hace(80), leido: hace(70), contestado: true })];
  await page.setViewportSize({ width: 320, height: 800 });
  const { err, llamadas } = await abre(page, OPER);
  const b = page.locator('#comBandeja');
  await expect(b).toContainText('Tienes 3 avisos');
  await expect(b).toContainText('⚠ Simulacro de incendio el jueves');
  await expect(b.getByRole('button', { name: 'Ver avisos anteriores' })).toBeVisible();
  expect(await desbordes(page)).toEqual([]);
  await expect.poll(() => llamadas.filter(x => x[0] === 'comunicado_leer').length).toBeGreaterThan(0);
  expect(llamadas.find(x => x[0] === 'comunicado_leer')[1].p_ids).toEqual(['c1', 'c2', 'c3']);
  // tras cada respuesta la bandeja se vuelve a pintar: se espera a que quede apuntada y a que se repinte antes de seguir
  const contestadas = () => llamadas.filter(x => x[0] === 'comunicado_contestar').length;
  const repintada = async n => { await expect.poll(contestadas).toBe(n); await expect.poll(() => llamadas.filter(x => x[0] === 'comunicados_mios').length).toBeGreaterThan(n); await page.waitForTimeout(300); };
  await b.locator('.com-av', { hasText: 'Simulacro' }).getByRole('button', { name: 'Enterado' }).click();
  await repintada(1);
  await page.locator('#comBandeja .com-av', { hasText: 'sábado' }).getByRole('button', { name: 'Sí', exact: true }).click();
  await repintada(2);
  await page.locator('#comBandeja .com-av', { hasText: 'talla' }).getByRole('textbox', { name: 'Tu respuesta' }).fill(' Talla L ');
  await page.locator('#comBandeja .com-av', { hasText: 'talla' }).getByRole('button', { name: 'Enviar respuesta' }).click();
  await expect.poll(contestadas).toBe(3);
  const c = llamadas.filter(x => x[0] === 'comunicado_contestar').map(x => [x[1].p_id, x[1].p]);
  expect(c).toEqual([['c1', { enterado: true }], ['c2', { respuesta: 'si' }], ['c3', { respuesta: 'Talla L' }]]);
  expect(err).toEqual([]);
});

test('Operario: sin avisos pendientes no sale la bandeja; desde la notificación se abren «Mis avisos»', async ({ page }) => {
  R.comunicados_mios = [mio('c0', 'sino', '¿Vienes a la cena?', { respuesta: 'no', respondido: hace(5), leido: hace(6), contestado: true })];
  const { err } = await abre(page, OPER, '?ir=comunicados');
  await expect(page.locator('#comBandeja')).toHaveCount(0);
  const d = page.locator('.dlg', { hasText: 'Mis avisos' });
  await expect(d).toContainText('¿Vienes a la cena?');
  await expect(d).toContainText('Contestado: No');
  expect(err).toEqual([]);
});

const per = (id, nombre, extra) => Object.assign({ id, nombre, push: true, enviado: hace(30), leido: null, confirmado: null, respuesta: null, respondido: null, recordatorios: 0, contestado: false }, extra || {});
const panel = () => ({ muse: false, lista: [
  { id: 'b1', titulo: 'Reunión el viernes', texto: 'A las 13:00 en el comedor', tipo: 'confirmacion', urgente: false, caduca: null, caducado: false, destino_txt: 'Bea Inventada, Carlos Inventado',
    estado: 'borrador', recuerda: null, origen: 'muse', creado: hace(1), creado_por: 'Muse', personas: [per('p2', 'Bea Inventada', { push: false }), per('p3', 'Carlos Inventado')] },
  { id: 'e1', titulo: 'Simulacro el jueves', texto: '', tipo: 'confirmacion', urgente: true, caduca: null, caducado: false, destino_txt: 'Todo el equipo', estado: 'enviado', recuerda: null,
    origen: 'app', creado: hace(30), creado_por: 'Jefa', enviado: hace(30),
    personas: [per('p1', 'Ana Inventada', { leido: hace(20), confirmado: hace(20), contestado: true }), per('p2', 'Bea Inventada', { push: false, recordatorios: 1 }), per('p3', 'Carlos Inventado', { leido: hace(3) })] },
  { id: 'e2', titulo: 'Recordatorio: Simulacro el jueves', tipo: 'confirmacion', urgente: true, destino_txt: 'Los que no han contestado', estado: 'enviado', recuerda: 'e1', recuerda_titulo: 'Simulacro el jueves',
    origen: 'app', creado: hace(4), enviado: hace(4), personas: [] }]});

test('Jefe: el borrador de Muse solo sale al pulsar «Enviar», avisando de quién no tiene notificaciones', async ({ page }) => {
  R.comunicados_panel = panel(); R.comunicado_enviar = { ok: true, personas: 2, sin_notificaciones: 1 };
  await page.setViewportSize({ width: 320, height: 800 });
  const { err, llamadas } = await abre(page, ADMIN, '?ir=avisos');
  const c = page.locator('#cardCom');
  await expect(c).toContainText('Para revisar y enviar (1)');
  const bor = c.locator('.com-bor');
  await expect(bor).toContainText('Preparado por Muse');
  await expect(bor).toContainText('1 sin notificaciones');
  await expect(c.locator('.com-env', { hasText: 'Simulacro el jueves' }).first()).toContainText('1 de 3 han contestado');
  expect(await desbordes(page)).toEqual([]);
  expect(llamadas.filter(x => x[0] === 'comunicado_enviar').length).toBe(0);
  await bor.getByRole('button', { name: 'Enviar…' }).click();
  const d = page.locator('.dlg', { hasText: 'Enviar «Reunión el viernes»' });
  await expect(d).toContainText('Le llegará a 2 personas: Bea Inventada, Carlos Inventado');
  await expect(d).toContainText('Sin notificaciones activadas: Bea Inventada');
  await d.getByRole('button', { name: 'Enviar ahora' }).click();
  await expect.poll(() => llamadas.filter(x => x[0] === 'comunicado_enviar').length).toBe(1);
  expect(llamadas.find(x => x[0] === 'comunicado_enviar')[1].p_id).toBe('b1');
  expect(err).toEqual([]);
});

test('Jefe: quién ha contestado, quién no tiene notificaciones y recordatorio solo a los que faltan', async ({ page }) => {
  R.comunicados_panel = panel(); R.comunicado_recordatorio = { id: 'r9' };
  const { err, llamadas } = await abre(page, ADMIN, '?ir=avisos');
  await page.locator('#cardCom .com-env', { hasText: 'Simulacro el jueves' }).first().click();
  const d = page.locator('.dlg', { hasText: 'Simulacro el jueves' });
  await expect(d).toContainText('Enterado: 1');
  await expect(d).toContainText('2 sin contestar');
  const bea = d.locator('.com-pers .ot', { hasText: 'Bea Inventada' });
  await expect(bea).toContainText('Sin leer');
  await expect(bea).toContainText('Sin notificaciones');
  await expect(bea).toContainText('Recordado 1 vez');
  await expect(d.locator('.com-pers .ot', { hasText: 'Carlos Inventado' })).toContainText('Leído');
  await d.getByRole('button', { name: 'Preparar recordatorio (2)' }).click();
  await expect.poll(() => llamadas.filter(x => x[0] === 'comunicado_recordatorio').length).toBe(1);
  expect(llamadas.find(x => x[0] === 'comunicado_recordatorio')[1].p_id).toBe('e1');
  expect(llamadas.filter(x => x[0] === 'comunicado_enviar').length).toBe(0);   // el recordatorio queda para revisar
  expect(err).toEqual([]);
});

test('Jefe: nuevo comunicado (pregunta sí / no a personas concretas, o «Enviar ya» a un equipo) y clave de Muse', async ({ page }) => {
  R.comunicados_panel = { muse: false, lista: [] }; R.comunicado_guardar = { id: 'n1' }; R.comunicado_enviar = { ok: true, personas: 3, sin_notificaciones: 0 };
  R.muse_clave_nueva = 'muse_clave_inventada_de_prueba';
  const { err, llamadas } = await abre(page, ADMIN, '?ir=avisos');
  await page.locator('#cardCom').getByRole('button', { name: '＋ Nuevo comunicado' }).click();
  let d = page.locator('.dlg', { hasText: 'Nuevo comunicado' });
  await d.getByRole('textbox', { name: 'Título' }).fill('¿Puedes hacer horas el sábado?');
  await d.locator('select').first().selectOption('sino');
  await d.locator('select').nth(1).selectOption('personas');
  await d.locator('label', { hasText: 'Josefa Ruiz' }).locator('input').check();
  await d.getByRole('button', { name: 'Guardar para revisar' }).click();
  await expect.poll(() => llamadas.filter(x => x[0] === 'comunicado_guardar').length).toBe(1);
  expect(llamadas.find(x => x[0] === 'comunicado_guardar')[1].p).toMatchObject({ titulo: '¿Puedes hacer horas el sábado?', tipo: 'sino', destino: { personas: ['w4'] } });
  expect(llamadas.filter(x => x[0] === 'comunicado_enviar').length).toBe(0);
  // «Enviar ya» al equipo de fin de semana
  await page.locator('#cardCom').getByRole('button', { name: '＋ Nuevo comunicado' }).click();
  d = page.locator('.dlg', { hasText: 'Nuevo comunicado' });
  await d.getByRole('textbox', { name: 'Título' }).fill('Mañana se abre más tarde');
  await d.locator('select').nth(1).selectOption('equipo');
  await d.locator('select').nth(2).selectOption('Finde');
  await d.getByRole('button', { name: 'Enviar ya' }).click();
  await expect.poll(() => llamadas.filter(x => x[0] === 'comunicado_enviar').length).toBe(1);
  expect(llamadas.filter(x => x[0] === 'comunicado_guardar')[1][1].p.destino).toEqual({ equipo: 'Finde', turno: null });
  // clave de Muse: se enseña una vez
  await page.locator('#cardCom').getByRole('button', { name: 'Clave de Muse' }).click();
  await page.locator('.dlg').last().getByRole('button', { name: 'Crear clave' }).click();
  await expect(page.getByRole('textbox', { name: 'Clave de Muse' })).toHaveValue('muse_clave_inventada_de_prueba');
  expect(err).toEqual([]);
});
