// Calendario verificado (17/12/2026): huella y código de comprobación, hoja de pruebas en el PDF,
// comprobar con el código sin entrar en la app, y pasos legales (consulta al delegado, informe, tablón). Personas inventadas.
const { test, expect } = require('@playwright/test');
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const { original, vigila, desbordes } = require('./util');

const sha = t => crypto.createHash('sha256').update(t, 'utf8').digest('hex');
const JSPDF = fs.readFileSync(path.join(__dirname, 'node_modules/jspdf/dist/jspdf.umd.min.js'), 'utf8');
const JEFA = { id: 'j1', nombre: 'Jefa Inventada', rol: 'admin', equipos: ['Semana'] };
const ANA = { id: 't1', nombre: 'Ana Prueba Uno', rol: 'operario', equipos: ['Semana'] };
const DATOS = { modo: 'persona', anio: 2027, equipo: 'Persona', nombre: 'Ana Prueba Uno', horas: 14, dias: [
  { fecha: '2027-01-04', tipo: 'trabaja', horas: 7, nombre: null }, { fecha: '2027-01-05', tipo: 'trabaja', horas: 7, nombre: null },
  { fecha: '2027-01-06', tipo: 'festivo', horas: null, nombre: 'Reyes' }], vac: [], empresa: 'Empresa Inventada', centro: 'Centro de Prueba' };

async function abre(page, yo, R, ruta) {
  const llamadas = [];
  await page.addInitScript(([yo]) => { if (yo) { localStorage.setItem('limp.tok', 't'); localStorage.setItem('limp.yo', JSON.stringify(yo)); } }, [yo]);
  const err = await vigila(page, r => {
    const u = r.request().url();
    if (u.includes('/jspdf')) return r.fulfill({ status: 200, contentType: 'application/javascript', body: JSPDF });
    if (!u.includes('/rpc/')) return null;
    const fn = u.split('/rpc/')[1].split('?')[0]; let body = {}; try { body = JSON.parse(r.request().postData() || '{}'); } catch (e) {}
    llamadas.push([fn, body]);
    const out = typeof R[fn] === 'function' ? R[fn](body) : R[fn];
    return r.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(out !== undefined ? out : []) });
  });
  await page.goto(original('calendario.html') + (ruta || '')); await page.waitForTimeout(1000);
  return { err, llamadas };
}
function comprobado(cambiar) {
  const datos_txt = JSON.stringify(DATOS), huella = sha(datos_txt), firma_huella = sha('data:image/png;base64,AAAA');
  const firmado_txt = '2026-12-20T10:15:00.000000Z';
  const R = { codigo: 'AB12CD34EF56AB78', anio: 2027, nombre: 'Ana Prueba Uno', enviado: '2026-12-18T09:00:00Z', anulado: false, hay_otro_posterior: false,
    datos_txt, huella, firmado_en: '2026-12-20T10:15:00Z', firmado_txt, conforme: true, comentario: null, firma_huella,
    huella_firma: sha([huella, firmado_txt, 'true', '', firma_huella].join('|')),
    eventos: [{ cuando: '2026-12-18T09:00:00Z', que: 'enviado' }, { cuando: '2026-12-20T10:14:00Z', que: 'abierto' }, { cuando: '2026-12-20T10:15:00Z', que: 'firmado' }] };
  return cambiar ? Object.assign(R, cambiar(R)) : R;
}

test('comprobar con el código: sin entrar en la app dice si es auténtico y enseña el calendario', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 800 });
  const { err, llamadas } = await abre(page, null, { cal_comprobar: comprobado() }, '?v=ab12-cd34-ef56-ab78');
  await expect(page.locator('.veredicto.ok')).toContainText('Auténtico');
  await expect(page.locator('.veredicto.ok')).toContainText('Ana Prueba Uno');
  await expect(page.locator('.veredicto.ok')).toContainText('recibido y conforme');
  expect(llamadas.find(x => x[0] === 'cal_comprobar')[1].p_codigo).toBe('AB12-CD34-EF56-AB78');
  await expect(page.locator('.pruebas')).toContainText(comprobado().huella);
  await expect(page.locator('.res')).toContainText('14');               // horas del año del calendario guardado
  await expect(page.locator('.d.festivo')).toHaveCount(1);
  await expect(page.locator('.linea', { hasText: /Firma$/ })).toHaveCount(1);
  expect(await desbordes(page)).toEqual([]);
  expect(err).toEqual([]);
});

test('comprobar: si los datos no cuadran con la huella, o la firma se ha cambiado, dice que no coincide', async ({ page }) => {
  const { err } = await abre(page, null, { cal_comprobar: comprobado(R => ({ datos_txt: R.datos_txt.replace('"horas":7', '"horas":8') })) }, '?v=AB12CD34EF56AB78');
  await expect(page.locator('.veredicto.mal')).toContainText('No coincide');
  expect(err).toEqual([]);
});
test('comprobar: firma cambiada → no coincide; código que no existe → lo dice', async ({ page }) => {
  let R = comprobado(x => ({ conforme: false, comentario: 'cambiado a escondidas' }));
  const { err } = await abre(page, null, { cal_comprobar: () => R }, '?v=AB12CD34EF56AB78');
  await expect(page.locator('.veredicto.mal')).toContainText('No coincide');
  R = null;
  await page.locator('.cod-in').fill('0000-0000-0000-0000');
  await page.getByRole('button', { name: 'Comprobar' }).click();
  await expect(page.locator('.veredicto.mal')).toContainText('No hay ningún calendario con ese código');
  expect(err).toEqual([]);
});

test('trabajador: ya firmado ve el código y se descarga su copia con la hoja de pruebas', async ({ page }) => {
  const F = { id: 'f1', anio: 2027, equipo: 'Persona', datos: DATOS, enviado: '2026-12-18T09:00:00Z', enviado_por: 'Jefa Inventada', firmado_en: '2026-12-20T10:15:00Z',
    firma: null, conforme: true, comentario: null, codigo: 'AB12CD34EF56AB78', huella: 'a'.repeat(64), huella_firma: 'b'.repeat(64),
    firmado_ip: '81.0.0.7', firmado_ua: 'Mozilla/5.0 (Linux; Android 14) Chrome/120', mio: true,
    eventos: [{ cuando: '2026-12-18T09:00:00Z', que: 'enviado', quien: 'Jefa Inventada' }, { cuando: '2026-12-20T10:15:00Z', que: 'firmado', quien: 'Ana Prueba Uno', ip: '81.0.0.7', ua: 'Mozilla/5.0 (Linux; Android 14) Chrome/120' }] };
  const { err, llamadas } = await abre(page, ANA, { cal_mios: [{ id: 'f1', anio: 2027, firmado_en: F.firmado_en, conforme: true }], cal_ver: F, cal_copia: null });
  await expect(page.locator('.codigo')).toContainText('AB12-CD34-EF56-AB78');
  const [dl] = await Promise.all([page.waitForEvent('download'), page.getByRole('button', { name: 'Descargar mi copia (PDF)' }).click()]);
  const pdf = fs.readFileSync(await dl.path(), 'latin1');
  expect(pdf).toContain('Hoja de pruebas de la firma');
  expect(pdf).toContain('AB12-CD34-EF56-AB78');
  expect(pdf).toContain('a'.repeat(64));
  expect(pdf).toContain('Android');
  expect((pdf.match(/\/Type \/Page\b/g) || []).length).toBe(2);   // calendario + hoja de pruebas
  await page.waitForTimeout(300);
  expect(llamadas.some(x => x[0] === 'cal_copia' && x[1].p_id === 'f1')).toBe(true);
  expect(err).toEqual([]);
});

const LISTA = { convenio: 1592, trabajadores: [Object.assign({ debe: 1592, recup: 0 }, ANA)], horas: [{ trabajador: 't1', horas: 14, dias: 2, marcados: 3, cambiado: '2026-12-10T10:00:00Z' }], vac: [], firmas: [] };
test('jefe: pasos legales; sin el informe del delegado avisa antes de mandar a firmar', async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 900 });
  let pasos = [];
  const R = { cal_p_lista: LISTA, cal_tramites: () => ({ pasos, empresa: 'Empresa Inventada', centro: 'Centro de Prueba' }), cal_tramite_guardar: { id: 'x1', ruta: null } };
  const { err, llamadas } = await abre(page, JEFA, R);
  await expect(page.locator('.pasos .meta')).toHaveText('0 de 3 hechos');
  await page.getByRole('button', { name: 'Enviar a firmar…' }).click();
  await expect(page.locator('.dlg .aviso-legal')).toContainText('informe del delegado');
  await expect(page.locator('.dlg .btn', { hasText: 'Enviar igualmente' })).toHaveCount(1);
  await page.locator('.dlg .btn', { hasText: 'Cancelar' }).click();
  // apuntar el informe: «no conforme» pide lo que dice
  await page.getByRole('button', { name: 'Apuntar su informe…' }).click();
  await page.locator('.dlg input').nth(1).fill('Delegado Inventado');
  await page.locator('.dlg .chip', { hasText: 'No conforme' }).click();
  await page.locator('.dlg .btn', { hasText: 'Apuntar' }).click();
  await expect(page.locator('.toast').last()).toHaveText('Escribe lo que dice');
  await page.locator('.dlg input').nth(2).fill('Quiere el puente de mayo');
  pasos = [{ id: 'x0', paso: 'consulta', fecha: '2026-12-17', quien: 'Delegado Inventado', como: 'WhatsApp', adjunto: { nombre: 'propuesta.pdf', tipo: 'application/pdf' } },
    { id: 'x1', paso: 'informe', fecha: '2026-12-17', quien: 'Delegado Inventado', resultado: 'no_conforme', texto: 'Quiere el puente de mayo' }];
  await page.locator('.dlg .btn', { hasText: 'Apuntar' }).click();
  await page.waitForTimeout(500);
  const g = llamadas.find(x => x[0] === 'cal_tramite_guardar')[1].p;
  expect(g).toMatchObject({ anio: 2027, paso: 'informe', fecha: '2026-10-31', quien: 'Delegado Inventado', resultado: 'no_conforme', texto: 'Quiere el puente de mayo' });
  expect(g.adj_tipo).toBeUndefined();
  await expect(page.locator('.pasos .meta')).toHaveText('2 de 3 hechos');
  await expect(page.locator('.pasos .hecho')).toHaveCount(2);
  await expect(page.locator('.pasos')).toContainText('No conforme · 17 dic 2026 · Delegado Inventado');
  await expect(page.locator('.pasos .doc')).toContainText('propuesta.pdf');
  // con el informe apuntado ya no avisa
  await page.getByRole('button', { name: 'Enviar a firmar…' }).click();
  await expect(page.locator('.dlg .aviso-legal')).toHaveCount(0);
  await expect(page.locator('.dlg .btn.ok')).toHaveText('Enviar');
  expect(err).toEqual([]);
});

test('jefe: enviar al delegado hace el PDF de la propuesta, lo guarda como prueba y lo descarga', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 800 });
  const subidas = [];
  const R = { cal_p_lista: LISTA, cal_tramites: { pasos: [] }, cal_tramite_guardar: { id: 'x9', ruta: 'cal/prueba.pdf' }, cal_tramite_confirmar: null,
    cal_p_ver: { dias: DATOS.dias.map(d => Object.assign({ trabajador: 't1' }, d)), vac: [], fab: [{ equipo: 'Semana', fecha: '2027-01-06', tipo: 'festivo', nombre: 'Reyes' }] } };
  await page.addInitScript(() => { localStorage.setItem('limp.tok', 't'); localStorage.setItem('limp.yo', JSON.stringify({ id: 'j1', nombre: 'Jefa Inventada', rol: 'admin' })); });
  const llamadas = [];
  const err = await vigila(page, r => {
    const u = r.request().url();
    if (u.includes('/jspdf')) return r.fulfill({ status: 200, contentType: 'application/javascript', body: JSPDF });
    if (u.includes('/storage/v1/object/docs/')) { subidas.push([u.split('/docs/')[1], r.request().postDataBuffer()]); return r.fulfill({ status: 200, contentType: 'application/json', body: '{}' }); }
    if (!u.includes('/rpc/')) return null;
    const fn = u.split('/rpc/')[1]; const body = JSON.parse(r.request().postData() || '{}'); llamadas.push([fn, body]);
    return r.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(R[fn] !== undefined ? R[fn] : []) });
  });
  await page.goto(original('calendario.html')); await page.waitForTimeout(1000);
  expect(await desbordes(page)).toEqual([]);
  await page.getByRole('button', { name: 'Enviar al delegado…' }).click();
  await page.locator('.dlg input').nth(1).fill('Delegado Inventado');
  expect(await desbordes(page)).toEqual([]);
  const [dl] = await Promise.all([page.waitForEvent('download'), page.locator('.dlg .btn', { hasText: 'Hacer PDF y apuntar' }).click()]);
  const bajado = fs.readFileSync(await dl.path());
  expect(dl.suggestedFilename()).toBe('Calendario-2027-propuesta-delegado.pdf');
  expect(bajado.toString('latin1')).toContain('Propuesta para consulta');
  const g = llamadas.find(x => x[0] === 'cal_tramite_guardar')[1].p;
  expect(g).toMatchObject({ paso: 'consulta', quien: 'Delegado Inventado', como: 'WhatsApp', adj_tipo: 'application/pdf', adj_nombre: 'Calendario-2027-propuesta-delegado.pdf' });
  // lo que se sube es exactamente lo que se descarga, y su huella es la apuntada
  expect(subidas.length).toBe(1);
  expect(subidas[0][0]).toBe('cal/prueba.pdf');
  expect(Buffer.compare(subidas[0][1], bajado)).toBe(0);
  expect(g.adj_huella).toBe(crypto.createHash('sha256').update(bajado).digest('hex'));
  expect(llamadas.some(x => x[0] === 'cal_tramite_confirmar' && x[1].p_id === 'x9')).toBe(true);
  expect(err).toEqual([]);
});

// Cambio de un calendario ya firmado (26/12/2026): p. ej. viene a trabajar un día de vacaciones por una urgencia.
const CAMBIO = Object.assign({}, DATOS, {
  vac: [{ desde: '2027-01-08', hasta: '2027-01-08', nota: null }],
  cambia: { id: 'f1', codigo: 'AB12CD34EF56AB78', firmado_en: '2026-12-20T10:15:00Z', horas: 14 },
  motivo: 'Vino a trabajar el 5 por una urgencia; ese día de vacaciones lo disfruta el 8',
  cambios: [{ fecha: '2027-01-05', antes: 'Vacaciones', ahora: 'Trabaja 7 h' }, { fecha: '2027-01-08', antes: 'Trabaja 7 h', ahora: 'Vacaciones' }] });

test('jefe: a quien ya firmó se le manda el cambio con el motivo (obligatorio)', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 800 });
  const L = Object.assign({}, LISTA, { horas: [{ trabajador: 't1', horas: 14, dias: 2, marcados: 3, cambiado: '2026-12-22T10:00:00Z' }],
    firmas: [{ id: 'f1', trabajador: 't1', anio: 2027, enviado: '2026-12-18T09:00:00Z', firmado_en: '2026-12-20T10:15:00Z', conforme: true }] });
  const { err, llamadas } = await abre(page, JEFA, { cal_p_lista: L, cal_tramites: { pasos: [{ id: 'i1', paso: 'informe', fecha: '2026-12-17', resultado: 'conforme' }] }, cal_p_enviar: 1 });
  await expect(page.locator('.pfila')).toContainText('Cambiado después de firmar');
  await page.getByRole('button', { name: 'Enviar a firmar…' }).click();          // sale sola: ha cambiado después de firmar
  const d = page.locator('.dlg');
  await expect(d).toContainText('cambia lo firmado');
  await expect(d.locator('.aviso-legal')).toContainText('Cambio en tu calendario');
  expect(await desbordes(page)).toEqual([]);
  await d.locator('.btn', { hasText: 'Enviar' }).click();
  await expect(page.locator('.toast').last()).toContainText('escribe por qué cambia');
  expect(llamadas.filter(x => x[0] === 'cal_p_enviar').length).toBe(0);
  await d.getByLabel('Por qué cambia').fill(CAMBIO.motivo);
  await d.locator('.btn', { hasText: 'Enviar' }).click();
  await expect.poll(() => llamadas.filter(x => x[0] === 'cal_p_enviar').length).toBe(1);
  expect(llamadas.find(x => x[0] === 'cal_p_enviar')[1]).toMatchObject({ p_anio: 2027, p_trab: ['t1'], p_motivo: CAMBIO.motivo });
  expect(err).toEqual([]);
});

test('trabajador: el cambio dice qué días cambian y por qué, se firma igual y el PDF lo lleva', async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 800 });
  const F = { id: 'f2', anio: 2027, equipo: 'Persona', datos: CAMBIO, enviado: '2026-12-22T09:00:00Z', enviado_por: 'Jefa Inventada', firmado_en: null,
    codigo: 'CD34CD34EF56AB78', huella: 'c'.repeat(64), mio: true, eventos: [{ cuando: '2026-12-22T09:00:00Z', que: 'enviado', quien: 'Jefa Inventada' }] };
  const { err } = await abre(page, ANA, { cal_mios: [{ id: 'f2', anio: 2027, firmado_en: null }], cal_ver: F });
  await expect(page.locator('h2').first()).toHaveText('Cambio en tu calendario 2027');
  const c = page.locator('.cambios');
  await expect(c).toContainText('AB12-CD34-EF56-AB78');
  await expect(c).toContainText('Motivo: ' + CAMBIO.motivo);
  await expect(c.locator('.linea')).toHaveCount(2);
  await expect(c.locator('.linea').first()).toContainText('Vacaciones→Trabaja 7 h');
  await expect(page.getByRole('button', { name: 'Firmar y enviar' })).toBeVisible();
  expect(await desbordes(page)).toEqual([]);
  // el PDF (del jefe o de la copia firmada) lleva los cambios y el código del firmado
  const p2 = await page.context().newPage();
  const F2 = Object.assign({}, F, { firmado_en: '2026-12-23T08:00:00Z', conforme: true, firma: null, huella_firma: 'd'.repeat(64) });
  await abre(p2, ANA, { cal_mios: [{ id: 'f2', anio: 2027, firmado_en: F2.firmado_en, conforme: true }], cal_ver: F2, cal_copia: null });
  const [dl] = await Promise.all([p2.waitForEvent('download'), p2.getByRole('button', { name: 'Descargar mi copia (PDF)' }).click()]);
  const pdf = fs.readFileSync(await dl.path(), 'latin1');
  expect(pdf).toContain('CAMBIA EL CALENDARIO FIRMADO');
  expect(pdf).toContain('Cambia el firmado');
  expect(pdf).toContain('Motivo:');
  expect(err).toEqual([]);
});
