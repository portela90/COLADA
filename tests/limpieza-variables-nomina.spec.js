// Limpieza: variables para nómina (ISS), 21/12/2026. Personas y datos inventados.
// Por persona: horas, nocturnidad, plus festivo domingo (días: domingos de su horario trabajados), extra de sábado y de
// domingo (fin de semana fuera de su horario), festivo diurno y nocturno (horas en festivos del calendario; un domingo
// normal no cuenta aquí), extra,
// fuera de presupuesto, sustitución con motivo, ausencias y pluses del mes. En «Resumen» (Excel del mes y pluses)
// y en el informe semanal (Excel con la hoja «Variables ISS»).
const { test, expect } = require('@playwright/test');
const ExcelJS = require('exceljs');
const fs = require('fs');
const { abre, ADMIN } = require('./limp');
const { R } = require('./mocks/limpieza');
const { filasExcel, desbordes } = require('./util');

const guarda = {};
const CLAVES = ['trabajadores_admin', 'sust_rango', 'horas_rango', 'ots_rango', 'festivos_listar', 'var_nomina_mes', 'var_nomina_guardar', 'var_nomina_bolsas'];
test.beforeEach(() => { CLAVES.forEach(k => { guarda[k] = R[k]; }); });
test.afterEach(() => { CLAVES.forEach(k => { R[k] = guarda[k]; }); });

// Ahmed (w3): de lunes a viernes de 00:00 a 04:00 y de 20:00 a 24:00 (6 h de noche) y los domingos de 06:00 a 14:00.
// El lunes 12/10 es festivo del calendario y trabaja 8 h. Del 20 al 23/10 cubre a Josefa (w4), de baja.
const preparar = () => {
  const n = [['00:00', '04:00'], ['20:00', '24:00']], d = [['06:00', '14:00']], h9 = [['06:00', '15:00']];
  R.trabajadores_admin = guarda.trabajadores_admin.map(w => w.id === 'w3' ? Object.assign({}, w, { horario: { lunes: n, martes: n, miercoles: n, jueves: n, viernes: n, sabado: [], domingo: d } })
    : w.id === 'w4' ? Object.assign({}, w, { horario: { lunes: h9, martes: h9, miercoles: h9, jueves: h9, viernes: h9, sabado: [], domingo: [] } }) : w);
  R.festivos_listar = [{ fecha: '2026-10-12', nombre: 'Fiesta inventada' }];
  R.horas_rango = [{ fecha: '2026-10-12', trabajador: 'w3', trabajadas: 8, fuera: 0, extra_mano: 2, falta: null, nota: null, banco: null }];
  R.sust_rango = [{ id: 's1', ausente: 'w4', ausente_n: 'Josefa Ruiz', sustituto: 'w3', sustituto_n: 'Ahmed El Hait', desde: '2026-10-20', hasta: '2026-10-23', motivo: 'Baja' }];
  R.ots_rango = [{ id: 'q1', fecha: '2026-10-21', titulo: 'Pasillo inventado', estado: 'hecha', origen: 'fija', hecho_por_n: 'Ahmed El Hait', nombres: ['Josefa Ruiz'], asignados: ['w4'], minutos: 30, borrado: false }];
  R.var_nomina_mes = { ds: '0000000001', centro: 'CENTRO INVENTADO, S.A.', filas: [{ trabajador: 'w3', datos: { resp: 'sí', km: '120' } }] };
};

test('Resumen: Excel de variables del mes con nocturnidad, festivos, sustitución, ausencias y pluses', async ({ page }) => {
  preparar();
  const { err } = await abre(page, ADMIN, '?ir=resumen');
  const card = page.locator('#cardNomina');
  await expect(card).toContainText('Variables para nómina (ISS)');
  const [dl] = await Promise.all([page.waitForEvent('download'), card.getByRole('button', { name: 'Descargar variables del mes' }).click()]);
  expect(dl.suggestedFilename()).toBe('variables_nomina_2026-10.xlsx');
  const X = filasExcel(fs.readFileSync(await dl.path()));
  const F = X[X._hojas[0]];
  const cab = F.find(r => r[0] === 'Persona'), c = t => cab.indexOf(t);
  const ah = F.find(r => r[0] === 'Ahmed El Hait'), jo = F.find(r => r[0] === 'Josefa Ruiz');
  // octubre hasta el 31: 21 días de lunes a viernes sin el festivo (6 h de noche cada uno); 4 domingos trabajados; el festivo 8 h (6 de noche)
  expect(ah[c('Nocturnidad')]).toBe(String(21 * 6));
  expect(ah[c('Plus festivo domingo (días)')]).toBe('4');
  expect(ah[c('Festivo diurno (horas)')]).toBe('2');
  expect(ah[c('Festivo nocturno (horas)')]).toBe('6');
  expect(ah[c('Extra')]).toBe('2');
  expect(+ah[c('Sustitución')]).toBeGreaterThan(0);
  expect(ah[c('Motivo')]).toContain('Sustituye a Josefa Ruiz (baja)');
  expect(ah[c('Pluses y otros conceptos')]).toBe('Plus responsabilidad: sí · Kilómetros: 120');
  expect(jo[c('Ausencias')]).toBe('Baja 4 d');
  const wb = new ExcelJS.Workbook(); await wb.xlsx.load(fs.readFileSync(await dl.path()));
  const todo = []; wb.worksheets[0].eachRow(r => todo.push(r.values.filter(v => v != null).join(' ')));
  expect(todo.join('\n')).toContain('Centro: CENTRO INVENTADO, S.A.  ·  DS: 0000000001');
  expect(err).toEqual([]);
});

test('Resumen: pluses y otros conceptos de una persona se guardan para ese mes', async ({ page }) => {
  preparar();
  await page.setViewportSize({ width: 390, height: 800 });
  const { err, llamadas } = await abre(page, ADMIN, '?ir=resumen');
  await page.locator('#cardNomina').getByRole('button', { name: 'Pluses y otros conceptos del mes…' }).click();
  const d = page.locator('.dlg').last();
  await expect(d.locator('.nom-per', { hasText: 'Ahmed El Hait' })).toContainText('Plus responsabilidad: sí');
  await d.locator('.nom-per', { hasText: 'Josefa Ruiz' }).click();
  await page.getByRole('textbox', { name: 'Plus turnicidad' }).fill('sí');
  await page.getByRole('textbox', { name: 'Dietas' }).fill('3');
  expect(await desbordes(page)).toEqual([]);
  await page.locator('.dlg').last().getByRole('button', { name: 'Guardar' }).click(); await page.waitForTimeout(400);
  const llam = llamadas.filter(x => x[0] === 'var_nomina_guardar').map(x => x[1]);
  expect(llam.length).toBe(1);
  expect(llam[0]).toMatchObject({ p_mes: '2026-10', p_trab: 'w4', p_datos: { turn: 'sí', dietas: '3' } });
  expect(err).toEqual([]);
});

test('Informe semanal: el Excel lleva la hoja «Variables ISS» con el centro y el DS', async ({ page }) => {
  preparar();
  await page.addInitScript(() => { const o = URL.createObjectURL; URL.createObjectURL = x => { (window.__blobs = window.__blobs || []).push(x); return o(x); }; window.open = () => ({}); });
  const { err } = await abre(page, ADMIN, '?ir=resumen');
  await page.locator('#informe').getByRole('button', { name: 'Solo Excel' }).click();
  const d = page.locator('.dlg', { hasText: 'Informe listo' });
  await d.getByRole('button', { name: /informe-limpieza-semana-.*\.xlsx/ }).click();
  const b64 = await page.evaluate(async () => { const b = (window.__blobs || []).filter(x => x.name && /informe-limpieza-semana.*xlsx/.test(x.name)).pop(); if (!b) return null;
    return await new Promise(ok => { const fr = new FileReader(); fr.onload = () => ok(fr.result.split(',')[1]); fr.readAsDataURL(b); }); });
  expect(b64).not.toBeNull();
  const wb = new ExcelJS.Workbook(); await wb.xlsx.load(Buffer.from(b64, 'base64'));
  const ws = wb.getWorksheet('Variables ISS'); expect(ws).toBeTruthy();
  const txt = []; ws.eachRow(r => txt.push(r.values.filter(v => v != null).join(' | ')));
  expect(txt.join('\n')).toContain('Centro: CENTRO INVENTADO, S.A.  ·  DS: 0000000001');
  const fila = txt.find(t => t.startsWith('Ahmed El Hait'));
  expect(fila).toContain('Sustituye a Josefa Ruiz (baja)');
  expect(err).toEqual([]);
});

test('Informe semanal en PDF: guarda la semana para Muse (una fila por semana, sin inventar datos)', async ({ page }) => {
  preparar();
  await page.addInitScript(() => { window.open = () => ({}); });
  const { llamadas } = await abre(page, ADMIN, '?ir=resumen');
  await page.locator('#informe').getByRole('button', { name: 'Solo PDF' }).click();
  await expect.poll(() => llamadas.filter(x => x[0] === 'variables_semana_guardar').length, { timeout: 10000 }).toBe(1);
  const b = llamadas.find(x => x[0] === 'variables_semana_guardar')[1];
  expect(b.p_semana).toBe('2026-W43');
  const D = b.p_data;
  expect(D).toMatchObject({ version: 5, semana: '2026-W43', fechaInicio: '2026-10-19', fechaFin: '2026-10-25', centro: 'CENTRO INVENTADO, S.A.', ds: '0000000001' });
  expect(D.generadoEl).toMatch(/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}[+-]\d{2}:\d{2}$/);
  const ah = D.personas.find(p => p.nombre === 'Ahmed El Hait'), jo = D.personas.find(p => p.nombre === 'Josefa Ruiz');
  expect(Object.keys(ah).sort()).toEqual(['ausencias', 'bolsaEleccion', 'bolsaHoras', 'bolsaHorasCobrar', 'bolsaHorasCompensar', 'bolsaCobrarFechas', 'diasTrabajados', 'domingosExtra', 'extraHoras', 'festivoDiurno', 'fueraPresupuestoHoras', 'horasTrabajadas', 'jornada', 'nocturnidadHoras', 'nombre', 'notas', 'plusFestivoDomingos', 'plusTransporteFechas', 'sabadosExtra', 'sustituciones'].sort());
  expect(ah.diasTrabajados).toEqual(['2026-10-19', '2026-10-20', '2026-10-21', '2026-10-22', '2026-10-23', '2026-10-25']);
  expect(ah.plusTransporteFechas).toEqual(ah.diasTrabajados);
  expect(ah.plusFestivoDomingos).toEqual(['2026-10-25']);                     // domingo trabajado: plus de domingo…
  expect(ah.festivoDiurno).toEqual([]);                                         // …y no es festivo del calendario
  expect(ah.nocturnidadHoras).toBe(30);                                        // 6 h de noche × 5 días
  expect(ah.sustituciones).toEqual(['20', '21', '22', '23'].map(d => ({ fecha: '2026-10-' + d, horas: 1, sustituyeA: 'Josefa Ruiz', motivo: 'baja' })));
  expect(typeof ah.bolsaHoras).toBe('number');
  expect(ah.sabadosExtra).toEqual([]);
  expect(ah.domingosExtra).toEqual([]);
  expect(ah.notas).toBeNull();
  expect(jo.ausencias).toEqual(['20', '21', '22', '23'].map(d => ({ fecha: '2026-10-' + d, motivo: 'baja' })));
  expect(jo.diasTrabajados).toEqual(['2026-10-19']);
  expect(JSON.stringify(D)).not.toContain('600000000');                         // sin teléfonos
});

// Fin de semana: cinco casos con personas inventadas en la semana del 19 al 25/10/2026 (sábado 24, domingo 25).
//  · Luisa Findesemana: turno de fin de semana (sábado y domingo de 06:00 a 14:00 en su ficha).
//  · Pedro Entresemana: de lunes a viernes; viene el sábado 24 (8 h apuntadas como trabajadas).
//  · Sara Entresemana: de lunes a viernes; viene el domingo 25 (6 h apuntadas como extra a mano).
//  · Hugo Festivo: de lunes a viernes; trabaja el miércoles 21, festivo del calendario inventado.
//  · Nora Normal: de lunes a viernes, sin nada de esto.
const prepFinde = () => {
  const lv = [['08:00', '16:00']], fd = [['06:00', '14:00']], sem = { lunes: lv, martes: lv, miercoles: lv, jueves: lv, viernes: lv, sabado: [], domingo: [] };
  const per = (id, nombre, jornada, horario) => ({ id, nombre, rol: 'operario', jornada, activo: true, horario, horas_contrato: jornada === 'completa' ? 40 : 16 });
  R.trabajadores_admin = guarda.trabajadores_admin.filter(w => w.rol === 'admin').concat([
    per('f1', 'Luisa Findesemana', 'parcial', { lunes: [], martes: [], miercoles: [], jueves: [], viernes: [], sabado: fd, domingo: fd }),
    per('p1', 'Pedro Entresemana', 'completa', sem), per('p2', 'Sara Entresemana', 'completa', sem),
    per('p3', 'Hugo Festivo', 'completa', sem), per('p4', 'Nora Normal', 'completa', sem)]);
  R.festivos_listar = [{ fecha: '2026-10-21', nombre: 'Fiesta inventada' }];
  const hd = (trabajador, fecha, trabajadas, extra_mano) => ({ fecha, trabajador, trabajadas, fuera: 0, extra_mano, falta: null, nota: null, banco: null });
  R.horas_rango = [hd('p1', '2026-10-24', 8, null), hd('p2', '2026-10-25', 6, 6), hd('p3', '2026-10-21', 8, null)];
  R.sust_rango = [];
  R.ots_rango = [{ id: 'q9', fecha: '2026-10-20', titulo: 'Pasillo inventado', estado: 'hecha', origen: 'fija', hecho_por_n: 'Nora Normal', nombres: ['Nora Normal'], asignados: ['p4'], minutos: 30, borrado: false }];
  R.var_nomina_mes = { ds: '0000000001', centro: 'CENTRO INVENTADO, S.A.', filas: [] };
};

test('Para Muse: plus festivo domingo solo en domingos de su horario; fin de semana fuera de horario = extra sábado / domingo', async ({ page }) => {
  prepFinde();
  await page.addInitScript(() => { window.open = () => ({}); });
  const { llamadas } = await abre(page, ADMIN, '?ir=resumen');
  await page.locator('#informe').getByRole('button', { name: 'Solo PDF' }).click();
  await expect.poll(() => llamadas.filter(x => x[0] === 'variables_semana_guardar').length, { timeout: 10000 }).toBe(1);
  const D = llamadas.find(x => x[0] === 'variables_semana_guardar')[1].p_data;
  expect(D.version).toBe(5);
  const P = n => D.personas.find(p => p.nombre === n);
  const lu = P('Luisa Findesemana'), pe = P('Pedro Entresemana'), sa = P('Sara Entresemana'), hu = P('Hugo Festivo'), no = P('Nora Normal');
  // turno de fin de semana: su jornada normal; el domingo, 1 día de plus
  expect(lu.diasTrabajados).toEqual(['2026-10-24', '2026-10-25']);
  expect(lu.plusFestivoDomingos).toEqual(['2026-10-25']);
  expect([lu.sabadosExtra, lu.domingosExtra, lu.festivoDiurno]).toEqual([[], [], []]);
  // entre semana que viene un sábado: todo extra de sábado (aunque esté apuntado como horas trabajadas)
  expect(pe.sabadosExtra).toEqual([{ fecha: '2026-10-24', horas: 8 }]);
  expect([pe.domingosExtra, pe.plusFestivoDomingos, pe.festivoDiurno]).toEqual([[], [], []]);
  expect(pe.diasTrabajados).toContain('2026-10-24');
  expect(pe.plusTransporteFechas).toEqual(pe.diasTrabajados);
  // entre semana que viene un domingo: extra de domingo, sin plus festivo domingo y sin contar dos veces el extra a mano
  expect(sa.domingosExtra).toEqual([{ fecha: '2026-10-25', horas: 6 }]);
  expect(sa.plusFestivoDomingos).toEqual([]);
  expect(sa.extraHoras).toBe(0);
  expect(sa.diasTrabajados).toContain('2026-10-25');
  // festivo real del calendario trabajado
  expect(hu.festivoDiurno).toEqual([{ fecha: '2026-10-21', horas: 8 }]);
  expect([hu.plusFestivoDomingos, hu.sabadosExtra, hu.domingosExtra]).toEqual([[], [], []]);
  // semana sin nada de esto (el festivo no lo trabaja)
  expect([no.plusFestivoDomingos, no.sabadosExtra, no.domingosExtra, no.festivoDiurno]).toEqual([[], [], [], []]);
  expect(no.diasTrabajados).toEqual(['2026-10-19', '2026-10-20', '2026-10-22', '2026-10-23']);
  expect(no.notas).toBeNull();
});

test('Excel del mes: columnas «Plus festivo domingo (días)», «Extra sábado (horas)», «Extra domingo (horas)» y «Festivo diurno (horas)» separadas', async ({ page }) => {
  prepFinde();
  const { err } = await abre(page, ADMIN, '?ir=resumen');
  const [dl] = await Promise.all([page.waitForEvent('download'), page.locator('#cardNomina').getByRole('button', { name: 'Descargar variables del mes' }).click()]);
  const X = filasExcel(fs.readFileSync(await dl.path())), F = X[X._hojas[0]];
  const cab = F.find(r => r[0] === 'Persona'), c = t => cab.indexOf(t), fila = n => F.find(r => r[0] === n);
  expect(cab).toEqual(['Persona', 'Horas', 'Nocturnidad', 'Plus festivo domingo (días)', 'Festivo diurno (horas)', 'Festivo nocturno (horas)', 'Extra', 'Extra sábado (horas)', 'Extra domingo (horas)', 'Fuera de presupuesto', 'Sustitución', 'Motivo', 'Bolsa: elección', 'Bolsa a cobrar (horas)', 'Bolsa a compensar (horas)', 'Ausencias', 'Pluses y otros conceptos']);
  const v = (n, col) => fila(n)[c(col)];
  expect(v('Luisa Findesemana', 'Plus festivo domingo (días)')).toBe('4');      // 4, 11, 18 y 25 de octubre: días, nunca horas
  expect(v('Luisa Findesemana', 'Extra domingo (horas)')).toBe('0');
  expect(v('Pedro Entresemana', 'Extra sábado (horas)')).toBe('8');
  expect(v('Pedro Entresemana', 'Plus festivo domingo (días)')).toBe('0');
  expect(v('Sara Entresemana', 'Extra domingo (horas)')).toBe('6');
  expect(v('Sara Entresemana', 'Extra')).toBe('0');
  expect(v('Sara Entresemana', 'Plus festivo domingo (días)')).toBe('0');
  expect(v('Hugo Festivo', 'Festivo diurno (horas)')).toBe('8');
  expect(v('Nora Normal', 'Festivo diurno (horas)')).toBe('0');
  expect(err).toEqual([]);
});

// Bolsa de horas y festivos en fin de semana. Personas inventadas, jornada completa de 40 h (8 h de lunes a viernes).
// Todas trabajan además el sábado 24/10 (fuera de su horario): +8 h en la bolsa al cerrar el domingo 25/10.
//  · Cobra Cobrar: elige cobrar · Cora Compensar: compensar · Pepe Pendiente: nada (pendiente) · Rita Reparto: 3 h a cobrar.
//  · Dora Domingo: turno de fin de semana; el domingo 25/10 es festivo del calendario inventado y lo trabaja.
//  · Fede Fuera: de lunes a viernes; viene el domingo 25/10 (festivo) 6 h.
//  · Prueba Encargado: ficha de pruebas, activa, que no sale en las variables.
const prepBolsa = () => {
  const lv = [['08:00', '16:00']], fd = [['06:00', '14:00']], sem = { lunes: lv, martes: lv, miercoles: lv, jueves: lv, viernes: lv, sabado: [], domingo: [] };
  const per = (id, nombre, jornada, horario) => ({ id, nombre, rol: 'operario', jornada, activo: true, horario, horas_contrato: jornada === 'completa' ? 40 : 16 });
  R.trabajadores_admin = guarda.trabajadores_admin.filter(w => w.rol === 'admin').concat([
    per('b1', 'Cobra Cobrar', 'completa', sem), per('b2', 'Cora Compensar', 'completa', sem), per('b3', 'Pepe Pendiente', 'completa', sem),
    per('b4', 'Rita Reparto', 'completa', sem), per('d1', 'Dora Domingo', 'parcial', { lunes: [], martes: [], miercoles: [], jueves: [], viernes: [], sabado: fd, domingo: fd }),
    per('e1', 'Fede Fuera', 'completa', sem), per('x9', 'Prueba Encargado', 'completa', sem)]);
  R.festivos_listar = [{ fecha: '2026-10-25', nombre: 'Fiesta inventada en domingo' }];
  const hd = (trabajador, fecha, trabajadas) => ({ fecha, trabajador, trabajadas, fuera: 0, extra_mano: null, falta: null, nota: null, banco: null });
  R.horas_rango = ['b1', 'b2', 'b3', 'b4'].map(id => hd(id, '2026-10-24', 8)).concat([hd('d1', '2026-10-25', 8), hd('e1', '2026-10-25', 6)]);
  R.sust_rango = [];
  R.ots_rango = [{ id: 'q8', fecha: '2026-10-20', titulo: 'Pasillo inventado', estado: 'hecha', origen: 'fija', hecho_por_n: 'Pepe Pendiente', nombres: ['Pepe Pendiente'], asignados: ['b3'], minutos: 30, borrado: false }];
  R.var_nomina_mes = { ds: '0000000001', centro: 'CENTRO INVENTADO, S.A.', excluir: ['x9'], filas: [] };
  R.var_nomina_bolsas = [{ mes: '2026-10', trabajador: 'b1', bolsa: 'cobrar', bolsa_cobrar: null }, { mes: '2026-10', trabajador: 'b2', bolsa: 'compensar', bolsa_cobrar: null },
    { mes: '2026-10', trabajador: 'b4', bolsa: 'repartir', bolsa_cobrar: 3 }];
};

test('Para Muse: bolsa a cobrar, a compensar, pendiente y repartida; festivo en domingo = solo festivo diurno; sin la ficha de pruebas', async ({ page }) => {
  prepBolsa();
  await page.addInitScript(() => { window.open = () => ({}); });
  const { llamadas } = await abre(page, ADMIN, '?ir=resumen');
  await page.locator('#informe').getByRole('button', { name: 'Solo PDF' }).click();
  await expect.poll(() => llamadas.filter(x => x[0] === 'variables_semana_guardar').length, { timeout: 10000 }).toBe(1);
  const D = llamadas.find(x => x[0] === 'variables_semana_guardar')[1].p_data;
  expect(D.version).toBe(5);
  const P = n => D.personas.find(p => p.nombre === n), B = p => [p.bolsaEleccion, p.bolsaHorasCobrar, p.bolsaHorasCompensar];
  expect(P('Prueba Encargado')).toBeUndefined();
  expect(B(P('Cobra Cobrar'))).toEqual(['cobrar', 8, 0]);
  expect(B(P('Cora Compensar'))).toEqual(['compensar', 0, 8]);
  expect(B(P('Pepe Pendiente'))).toEqual(['pendiente', 0, 0]);
  expect(B(P('Rita Reparto'))).toEqual(['cobrar', 3, 5]);
  // fechas de las horas a cobrar: las horas de más más antiguas primero
  expect(P('Rita Reparto').bolsaCobrarFechas).toEqual([{ fecha: '2026-10-24', horas: 3 }]);
  expect(P('Cobra Cobrar').bolsaCobrarFechas).toEqual([{ fecha: '2026-10-24', horas: 8 }]);
  expect([P('Cora Compensar').bolsaCobrarFechas, P('Pepe Pendiente').bolsaCobrarFechas, P('Dora Domingo').bolsaCobrarFechas]).toEqual([[], [], null]);
  expect(P('Pepe Pendiente').bolsaHoras).toBe(8);                               // la bolsa de la semana, tal cual
  expect(P('Pepe Pendiente').sabadosExtra).toEqual([{ fecha: '2026-10-24', horas: 8 }]);
  expect(B(P('Dora Domingo'))).toEqual([null, null, null]);                    // jornada parcial: sin bolsa
  // domingo de su turno que es festivo del calendario: solo festivo diurno
  const dora = P('Dora Domingo');
  expect(dora.festivoDiurno).toEqual([{ fecha: '2026-10-25', horas: 8 }]);
  expect(dora.plusFestivoDomingos).toEqual([]);
  expect(dora.diasTrabajados).toContain('2026-10-25');
  expect(dora.plusTransporteFechas).toEqual(dora.diasTrabajados);
  // domingo fuera de horario que es festivo: solo festivo diurno, no extra de domingo
  const fede = P('Fede Fuera');
  expect(fede.festivoDiurno).toEqual([{ fecha: '2026-10-25', horas: 6 }]);
  expect([fede.domingosExtra, fede.plusFestivoDomingos]).toEqual([[], []]);
  expect(fede.diasTrabajados).toContain('2026-10-25');
});

test('Horas del mes: lo que se cobra de la bolsa ya no queda en la bolsa (no se puede cobrar y compensar la misma hora)', async ({ page }) => {
  prepBolsa();
  const { err } = await abre(page, ADMIN, '?ir=resumen');
  const [dl] = await Promise.all([page.waitForEvent('download'), page.getByRole('button', { name: 'Descargar horas del mes' }).click()]);
  const X = filasExcel(fs.readFileSync(await dl.path())), F = X[X._hojas[0]];
  const cab = F.find(r => r[0] === 'Nombre'), v = (n, col) => F.find(r => r[0] === n)[cab.indexOf(col)];
  expect(v('Cobra Cobrar', 'Cobrada de la bolsa (h)')).toBe('8');
  expect(v('Cobra Cobrar', 'Bolsa al final del mes (h)')).toBe('0');
  expect(v('Rita Reparto', 'Cobrada de la bolsa (h)')).toBe('3');
  expect(v('Rita Reparto', 'Bolsa al final del mes (h)')).toBe('5');
  expect(v('Cora Compensar', 'Bolsa al final del mes (h)')).toBe('8');
  expect(v('Pepe Pendiente', 'Bolsa al final del mes (h)')).toBe('8');
  expect(err).toEqual([]);
});

test('Variables del mes: columnas de la bolsa en el Excel y selector «Bolsa» en los pluses del mes', async ({ page }) => {
  prepBolsa();
  await page.setViewportSize({ width: 390, height: 800 });
  const { err, llamadas } = await abre(page, ADMIN, '?ir=resumen');
  const card = page.locator('#cardNomina');
  const [dl] = await Promise.all([page.waitForEvent('download'), card.getByRole('button', { name: 'Descargar variables del mes' }).click()]);
  const X = filasExcel(fs.readFileSync(await dl.path())), F = X[X._hojas[0]];
  const cab = F.find(r => r[0] === 'Persona'), v = (n, col) => F.find(r => r[0] === n)[cab.indexOf(col)];
  expect(F.find(r => r[0] === 'Prueba Encargado')).toBeUndefined();
  expect(v('Cobra Cobrar', 'Bolsa: elección')).toBe('Cobrar 8 h');
  expect(v('Cora Compensar', 'Bolsa: elección')).toBe('Compensar 8 h');
  expect(v('Pepe Pendiente', 'Bolsa: elección')).toBe('Pendiente');
  expect(v('Rita Reparto', 'Bolsa: elección')).toBe('Cobrar 3 h · compensar 5 h');
  expect([v('Rita Reparto', 'Bolsa a cobrar (horas)'), v('Rita Reparto', 'Bolsa a compensar (horas)')]).toEqual(['3', '5']);
  expect(v('Dora Domingo', 'Plus festivo domingo (días)')).toBe('3');           // 4, 11 y 18 de octubre (el 25 es festivo)
  expect(v('Dora Domingo', 'Festivo diurno (horas)')).toBe('8');
  // selector de la bolsa: Pepe reparte 2,5 h a cobrar
  await card.getByRole('button', { name: 'Pluses y otros conceptos del mes…' }).click();
  const d = page.locator('.dlg').last();
  await expect(d.locator('.nom-per', { hasText: 'Prueba Encargado' })).toHaveCount(0);
  await expect(d.locator('.nom-per', { hasText: 'Rita Reparto' })).toContainText('Bolsa: Cobrar 3 h · compensar 5 h');
  await d.locator('.nom-per', { hasText: 'Pepe Pendiente' }).click();
  const d2 = page.locator('.dlg').last();
  await expect(d2).toContainText('Bolsa positiva a final de mes: 8 h');
  await d2.getByRole('combobox').last().selectOption('repartir');
  await d2.getByRole('textbox', { name: 'Horas a cobrar' }).fill('2,5');
  expect(await desbordes(page)).toEqual([]);
  await d2.getByRole('button', { name: 'Guardar' }).click(); await page.waitForTimeout(400);
  const ll = llamadas.filter(x => x[0] === 'var_nomina_guardar').map(x => x[1]);
  expect(ll.length).toBe(1);
  expect(ll[0]).toMatchObject({ p_mes: '2026-10', p_trab: 'b3', p_datos: { bolsa: 'repartir', bolsa_cobrar: '2,5' } });
  expect(err).toEqual([]);
});
