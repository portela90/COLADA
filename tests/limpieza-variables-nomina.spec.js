// Limpieza: variables para nómina (ISS), 21/12/2026. Personas y datos inventados.
// Por persona: horas, nocturnidad, plus festivo domingo (días: domingos trabajados), festivo diurno y nocturno (horas en
// festivos del calendario; un domingo normal no cuenta aquí), extra,
// fuera de presupuesto, sustitución con motivo, ausencias y pluses del mes. En «Resumen» (Excel del mes y pluses)
// y en el informe semanal (Excel con la hoja «Variables ISS»).
const { test, expect } = require('@playwright/test');
const ExcelJS = require('exceljs');
const fs = require('fs');
const { abre, ADMIN } = require('./limp');
const { R } = require('./mocks/limpieza');
const { filasExcel, desbordes } = require('./util');

const guarda = {};
const CLAVES = ['trabajadores_admin', 'sust_rango', 'horas_rango', 'ots_rango', 'festivos_listar', 'var_nomina_mes', 'var_nomina_guardar'];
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
  expect(D).toMatchObject({ version: 3, semana: '2026-W43', fechaInicio: '2026-10-19', fechaFin: '2026-10-25', centro: 'CENTRO INVENTADO, S.A.', ds: '0000000001' });
  expect(D.generadoEl).toMatch(/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}[+-]\d{2}:\d{2}$/);
  const ah = D.personas.find(p => p.nombre === 'Ahmed El Hait'), jo = D.personas.find(p => p.nombre === 'Josefa Ruiz');
  expect(Object.keys(ah).sort()).toEqual(['ausencias', 'bolsaHoras', 'diasTrabajados', 'extraHoras', 'festivoDiurno', 'fueraPresupuestoHoras', 'horasTrabajadas', 'jornada', 'nocturnidadHoras', 'nombre', 'notas', 'plusFestivoDomingos', 'plusTransporteFechas', 'sabadosExtra', 'sustituciones'].sort());
  expect(ah.diasTrabajados).toEqual(['2026-10-19', '2026-10-20', '2026-10-21', '2026-10-22', '2026-10-23', '2026-10-25']);
  expect(ah.plusTransporteFechas).toEqual(ah.diasTrabajados);
  expect(ah.plusFestivoDomingos).toEqual(['2026-10-25']);                     // domingo trabajado: plus de domingo…
  expect(ah.festivoDiurno).toEqual([]);                                         // …y no es festivo del calendario
  expect(ah.nocturnidadHoras).toBe(30);                                        // 6 h de noche × 5 días
  expect(ah.sustituciones).toEqual(['20', '21', '22', '23'].map(d => ({ fecha: '2026-10-' + d, horas: 1, sustituyeA: 'Josefa Ruiz', motivo: 'baja' })));
  expect(typeof ah.bolsaHoras).toBe('number');
  expect(ah.sabadosExtra).toEqual([]);
  expect(ah.notas).toBeNull();
  expect(jo.ausencias).toEqual(['20', '21', '22', '23'].map(d => ({ fecha: '2026-10-' + d, motivo: 'baja' })));
  expect(jo.diasTrabajados).toEqual(['2026-10-19']);
  expect(JSON.stringify(D)).not.toContain('600000000');                         // sin teléfonos
});
