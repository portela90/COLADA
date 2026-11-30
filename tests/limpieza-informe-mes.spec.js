// Limpieza: informe mensual para el jefe y faltas de «Faltas y sustituciones» en las horas (30/11/2026). Datos inventados.
// - Las faltas apuntadas solo en «Equipo › Faltas y sustituciones» cuentan como falta al calcular las horas
//   (antes la persona salía con sus horas trabajadas aunque estuviera de baja).
// - Nuevo motivo «Formación».
// - Informe del mes (PDF + Excel): resumen por persona, ausencias con su nota y quién cubrió, y el día a día.
const { test, expect } = require('@playwright/test');
const XLSX = require('xlsx');
const fs = require('fs');
const { abre, ADMIN } = require('./limp');
const { R } = require('./mocks/limpieza');

const SUST = [
  { id: 's1', ausente: 'w4', ausente_n: 'Josefa Ruiz', sustituto: 'w3', sustituto_n: 'Ahmed El Hait', desde: '2026-10-20', hasta: '2026-10-23', motivo: 'Baja', nota: 'Le duele la espalda ' },
  { id: 's2', ausente: 'w2', ausente_n: 'Abdoul kader Maiga', sustituto: null, sustituto_n: null, desde: '2026-10-14', hasta: '2026-10-14', motivo: 'Formación', nota: 'Curso inventado de carretilla' },
  { id: 's3', ausente: 'w4', ausente_n: 'Josefa Ruiz', sustituto: null, sustituto_n: null, desde: '2026-10-07', hasta: '2026-10-07', motivo: 'Permiso', nota: 'Médico (inventado)' }];
function conDatos(fn) {
  return async ({ page }) => {
    const g = { s: R.sust_rango, h: R.horas_rango, o: R.ots_rango };
    R.sust_rango = SUST; R.horas_rango = [{ fecha: '2026-10-28', trabajador: 'w3', trabajadas: 10, fuera: 2, extra_mano: null, falta: null, nota: 'Limpieza inventada de fosos', banco: null }];
    R.ots_rango = [{ id: 'q1', fecha: '2026-10-21', titulo: 'Pasillo Nave 2', estado: 'hecha', origen: 'fija', hecho_por_n: 'Ahmed El Hait', nombres: ['Josefa Ruiz'], asignados: ['w4'], cubre: [{ ausente: 'Josefa Ruiz', sustituto: 'Ahmed El Hait' }], minutos: 30, borrado: false }];
    try { await fn(page); } finally { R.sust_rango = g.s; R.horas_rango = g.h; R.ots_rango = g.o; }
  };
}
/* guarda los archivos que la app crea (en vez de abrirlos) para leerlos en la prueba */
async function atrapaArchivos(page) {
  await page.addInitScript(() => { const o = URL.createObjectURL; URL.createObjectURL = x => { (window.__blobs = window.__blobs || []).push(x); return o(x); }; window.open = () => ({}); });
}
const archivo = (page, re) => page.evaluate(async src => { const re = new RegExp(src); const b = (window.__blobs || []).filter(x => x.name && re.test(x.name)).pop(); if (!b) return null;
  return await new Promise(ok => { const fr = new FileReader(); fr.onload = () => ok(fr.result.split(',')[1]); fr.readAsDataURL(b); }); }, re.source);

test('Excel del informe mensual: ausencias con nota y quién cubrió, días trabajados y día a día', conDatos(async page => {
  await atrapaArchivos(page);
  const { err } = await abre(page, ADMIN, '?ir=resumen');
  const card = page.locator('#informe-mes');
  await expect(card).toContainText('Informe mensual para el jefe');
  await expect(card).toContainText('Octubre de 2026');
  await card.getByRole('button', { name: 'Solo Excel' }).click();
  const d = page.locator('.dlg', { hasText: 'Informe listo' });
  await d.getByRole('button', { name: 'informe-mensual-limpieza-2026-10.xlsx' }).click();
  await expect.poll(() => archivo(page, /informe-mensual.*xlsx/)).not.toBeNull();
  const wb = XLSX.read(Buffer.from(await archivo(page, /informe-mensual.*xlsx/), 'base64'));
  const hoja = n => XLSX.utils.sheet_to_json(wb.Sheets[n], { header: 1 });
  expect(wb.SheetNames).toEqual(['Resumen', 'Ausencias y quién cubrió', 'Día a día', 'Cómo leer']);
  // ausencias: la baja de Josefa con su nota y quién le cubrió; la formación de Abdoul sin nadie
  const A = hoja('Ausencias y quién cubrió');
  const baja = A.find(r => r[0] === 'Josefa Ruiz' && r[1] === 'Baja');
  expect(baja.slice(0, 8)).toEqual(['Josefa Ruiz', 'Baja', '2026-10-20', '2026-10-23', 4, 4, 'Le duele la espalda', 'Ahmed El Hait']);
  expect(baja[8]).toBe(4); // Ahmed trabajó 4 días cubriéndola
  const form = A.find(r => r[0] === 'Abdoul kader Maiga');
  expect(form.slice(0, 8)).toEqual(['Abdoul kader Maiga', 'Formación', '2026-10-14', '2026-10-14', 1, 1, 'Curso inventado de carretilla', 'Nadie']);
  // resumen: los días de baja no son días trabajados; Ahmed cubrió 4 días
  const Rz = hoja('Resumen'); const cab = Rz[3]; const fila = n => { const r = Rz.find(x => x[0] === n); return k => r[cab.indexOf(k)]; };
  const jo = fila('Josefa Ruiz'), ah = fila('Ahmed El Hait'), ab = fila('Abdoul kader Maiga');
  expect(jo('Días de baja')).toBe(4);
  expect(jo('Días trabajados')).toBe(22 - 4 - 1); // octubre: 22 laborables (lunes a viernes), menos la baja y el permiso
  expect(jo('Días de permiso')).toBe(1);
  expect(ah('Días cubriendo a otros')).toBe(4);
  expect(ah('A quién cubrió')).toContain('Josefa Ruiz (baja): 4 días');
  expect(ah('Otras de más (sobre su horario)')).toBe(2); // el 28/10 trabajó 10 h y su horario es de 8
  expect(ah('Fuera de presupuesto (ya dentro de las trabajadas)')).toBe(2);
  expect(ab('Días de formación')).toBe(1);
  // día a día
  const DD = hoja('Día a día');
  const dia = (n, f) => DD.find(r => r[0] === n && r[1] === f);
  expect(dia('Josefa Ruiz', '2026-10-21')[4]).toBe('Baja: Le duele la espalda · le cubre Ahmed El Hait');
  expect(dia('Josefa Ruiz', '2026-10-21')[5]).toBe(0);
  expect(dia('Ahmed El Hait', '2026-10-21')[4]).toContain('Cubre a Josefa Ruiz (baja: Le duele la espalda)');
  expect(dia('Ahmed El Hait', '2026-10-21')[14]).toBe(1); // el trabajo de Josefa que hizo Ahmed cuenta para él
  // «Quién cubre»: una sola columna con la frase, para quien falta y para quien cubre
  expect(DD[0][13]).toBe('Quién cubre');
  expect(dia('Josefa Ruiz', '2026-10-21')[13]).toBe('Le cubre Ahmed El Hait');
  expect(dia('Ahmed El Hait', '2026-10-21')[13]).toBe('Cubre a Josefa Ruiz (baja)');
  expect(dia('Abdoul kader Maiga', '2026-10-14')[13]).toBe('Nadie le cubre');
  expect(dia('Ahmed El Hait', '2026-10-28')[4]).toContain('motivo: Limpieza inventada de fosos');
  expect(dia('Abdoul kader Maiga', '2026-10-14')[4]).toBe('Formación: Curso inventado de carretilla · nadie le cubre');
  expect(err).toEqual([]);
}));

test('Excel de horas del mes: la baja apuntada en «Faltas y sustituciones» cuenta como baja (no como horas trabajadas) y el permiso no resta de la bolsa', conDatos(async page => {
  const { err } = await abre(page, ADMIN, '?ir=resumen');
  const [dl] = await Promise.all([page.waitForEvent('download'), page.getByRole('button', { name: 'Descargar horas del mes' }).click()]);
  const txt = fs.readFileSync(await dl.path(), 'utf8').replace(/^﻿/, '');
  const filas = txt.split('\r\n').map(l => l.split(';')); const cab = filas[0];
  const de = (n, k) => filas.find(r => r[0] === n)[cab.indexOf(k)];
  expect(cab).toContain('Días de formación');
  expect(de('Josefa Ruiz', 'Días de baja')).toBe('4');
  expect(de('Josefa Ruiz', 'Días de permiso')).toBe('1');
  expect(de('Josefa Ruiz', 'Variación de la bolsa (h)')).toBe('0'); // la baja y el permiso no restan de la bolsa
  expect(de('Abdoul kader Maiga', 'Días de formación')).toBe('1'); // la semana se cuenta en el mes de su domingo
  expect(err).toEqual([]);
}));

test('«Formación» es un motivo de falta en «Alguien falta»', async ({ page }) => {
  const { err } = await abre(page, ADMIN, '?ir=equipo');
  const b = page.getByRole('button', { name: /Alguien falta|＋ Falta/ }).first();
  await b.click();
  await expect(page.locator('.dlg .chip', { hasText: 'Formación' })).toBeVisible();
  expect(err).toEqual([]);
});
