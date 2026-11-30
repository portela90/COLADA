// Utilidades: montar cada app con datos de prueba (sin internet ni Supabase) y vigilar errores.
const fs = require('fs');
const path = require('path');
const ROOT = path.resolve(__dirname, '..');
const TMP = path.join(__dirname, '.tmp');

/* Copia la página cambiando el bloque que habla con Supabase por un simulador con datos de prueba. */
function montar(nombre, mock) {
  const html = fs.readFileSync(path.join(ROOT, nombre), 'utf8');
  const i = html.indexOf('<script src="https://cdn.jsdelivr.net/npm/@supabase/supabase-js');
  const fin = html.match(/<script src="js\/supabase-web\.[0-9a-f]+\.js"><\/script>/);
  if (i < 0 || !fin) throw new Error('No encuentro el bloque de Supabase en ' + nombre + ' (¿has ejecutado node build.mjs?)');
  const m = fs.readFileSync(path.join(__dirname, 'mocks', mock), 'utf8');
  const out = html.slice(0, i) + m + html.slice(fin.index + fin[0].length);
  fs.mkdirSync(path.join(TMP, 'js'), { recursive: true });
  for (const f of fs.readdirSync(ROOT).filter(f => f.endsWith('.js'))) fs.copyFileSync(path.join(ROOT, f), path.join(TMP, f));
  for (const f of fs.readdirSync(path.join(ROOT, 'js'))) fs.copyFileSync(path.join(ROOT, 'js', f), path.join(TMP, 'js', f));
  const dest = path.join(TMP, nombre);
  fs.writeFileSync(dest, out);
  return 'file://' + dest;
}
/* Página tal cual (para Limpieza, que se simula interceptando las llamadas). */
function original(nombre) { return 'file://' + path.join(ROOT, nombre); }

/* Recoge errores de la página y corta todo acceso a internet. */
const ECHARTS = path.join(__dirname, 'node_modules/echarts/dist/echarts.min.js');
/* Los datos de prueba tienen fechas de octubre de 2026 (y otras alrededor de «hoy»). Para que las pruebas den lo mismo
   cualquier día, el navegador siempre está a 31/10/2026 a mediodía (las pruebas que necesitan otra fecha la fijan ellas). */
function fechaPruebas() { return new Date(2026, 9, 31, 12, 0, 0); }
async function vigila(page, alInternet) {
  const errores = [];
  const fp = fechaPruebas(); if (fp) await page.clock.setFixedTime(fp);
  page.on('pageerror', e => errores.push(e.message));
  await page.route(/^https?:/, r => {
    if (r.request().url().includes('/echarts')) return r.fulfill({ status: 200, contentType: 'application/javascript', body: fs.readFileSync(ECHARTS, 'utf8') });
    if (r.request().url().includes('/jsqr@')) return r.fulfill({ status: 200, contentType: 'application/javascript', body: fs.readFileSync(path.join(__dirname, 'node_modules/jsqr/dist/jsQR.js'), 'utf8') });
    if (r.request().url().includes('sheetjs.com') || r.request().url().includes('/xlsx')) return r.fulfill({ status: 200, contentType: 'application/javascript', body: fs.readFileSync(path.join(__dirname, 'node_modules/xlsx/dist/xlsx.full.min.js'), 'utf8') });
    if (r.request().url().includes('exceljs')) return r.fulfill({ status: 200, contentType: 'application/javascript', body: fs.readFileSync(path.join(__dirname, 'node_modules/exceljs/dist/exceljs.min.js'), 'utf8') });
    if (r.request().url().includes('/@zxing/browser')) return r.fulfill({ status: 200, contentType: 'application/javascript', body: fs.readFileSync(path.join(__dirname, 'node_modules/@zxing/browser/umd/zxing-browser.min.js'), 'utf8') });
    return (alInternet ? alInternet(r) : null) || r.abort();
  });
  return errores;
}
async function pulsa(page, texto) {
  await page.evaluate(t => {
    const tx = x => { const tt = x.querySelector && x.querySelector('.tt'); return (tt ? tt.textContent : x.textContent).trim(); };
    const b = [...document.querySelectorAll('button,.tile,a.ini-t')].filter(x => tx(x) === t && x.offsetParent !== null).pop()
      || [...document.querySelectorAll('button,.tile')].filter(x => tx(x) === t).pop();
    if (!b) throw new Error('No encuentro el botón «' + t + '»');
    b.click();
  }, texto);
  await page.waitForTimeout(250);
}
/* Nada se sale de la pantalla por la derecha (salvo dentro de zonas con scroll propio). */
async function desbordes(page) {
  return page.evaluate(() => {
    const W = document.documentElement.clientWidth, out = [];
    if (document.documentElement.scrollWidth > W + 1) out.push('la página entera es más ancha que la pantalla');
    document.querySelectorAll('main *, .dlg *').forEach(e => {
      if (!e.offsetParent) return;
      for (let a = e.parentElement; a; a = a.parentElement) { const o = getComputedStyle(a).overflowX; if (o === 'auto' || o === 'scroll' || o === 'hidden') return; }
      const r = e.getBoundingClientRect();
      if (r.width && r.right > W + 1) out.push(e.tagName + '.' + e.className + ' «' + (e.textContent || '').trim().slice(0, 30) + '»');
    });
    /* texto aplastado: una caja tan estrecha que el texto sale en columna, letra a letra */
    document.querySelectorAll('main *, .dlg *, header *').forEach(e => {
      if (!e.offsetParent) return;
      const propio = [...e.childNodes].filter(n => n.nodeType === 3).map(n => n.textContent).join('').replace(/\s+/g, '');
      if (propio.length < 4) return;
      const r = e.getBoundingClientRect(), cs = getComputedStyle(e), fs = parseFloat(cs.fontSize) || 14;
      if (cs.writingMode && cs.writingMode.startsWith('vertical')) return;
      if (r.width > 0 && r.width < fs * 2.6 && r.height > fs * 4.5) out.push('texto aplastado ' + e.tagName + '.' + e.className + ' «' + propio.slice(0, 30) + '» (' + Math.round(r.width) + ' px de ancho)');
    });
    return out.slice(0, 5);
  });
}
/* Lee un Excel de las apps (30/11/2026: ahora llevan título arriba). Devuelve cada hoja como filas desde la cabecera
   (la primera fila con 2 o más datos), con los valores en texto como salían en los CSV: fechas aaaa-mm-dd y números con coma.
   hojaObjetos(buf, hoja): las filas como objetos {cabecera: valor} con los valores tal cual (números como números). */
function ymdExcel(d) { return new Date(d.getTime() + 12 * 3600e3).toISOString().slice(0, 10); }
function filasExcel(buf) {
  const XLSX = require('xlsx'); const wb = XLSX.read(buf, { cellDates: true }); const out = { _hojas: wb.SheetNames };
  wb.SheetNames.forEach(n => { const A = XLSX.utils.sheet_to_json(wb.Sheets[n], { header: 1, raw: true, defval: '' });
    let i = A.findIndex(r => r.filter(v => v !== '').length >= 2); if (i < 0) i = 0;
    out[n] = A.slice(i).map(r => r.map(v => v instanceof Date ? ymdExcel(v) : typeof v === 'number' ? String(Math.round(v * 100) / 100).replace('.', ',') : String(v))); });
  return out;
}
function hojaObjetos(buf, hoja) {
  const XLSX = require('xlsx'); const wb = XLSX.read(buf, { cellDates: true }); const A = XLSX.utils.sheet_to_json(wb.Sheets[hoja], { header: 1, raw: true, defval: '' });
  let i = A.findIndex(r => r.filter(v => v !== '').length >= 2); if (i < 0) i = 0; const cab = A[i];
  return A.slice(i + 1).map(r => { const o = {}; cab.forEach((k, j) => { if (k === '') return; let v = r[j]; if (v instanceof Date) v = ymdExcel(v); if (v !== '') o[k] = v; }); return o; });
}
module.exports = { ROOT, montar, original, vigila, pulsa, desbordes, fechaPruebas, filasExcel, hojaObjetos };
