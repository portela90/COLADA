// Limpieza: Encargado, Toolbox y Calendario con el mismo aspecto que el resto de Limpieza (4/12/2026). Usuarios inventados.
// Mismo menú a la izquierda (con Investigar y Errores), la misma letra (Barlow) y nada en azul.
const { test, expect } = require('@playwright/test');
const { abre, ADMIN } = require('./limp');
const { original, vigila } = require('./util');
test.use({ viewport: { width: 1440, height: 900 } });

async function abrePag(page, p) {
  await page.addInitScript(([yo]) => { localStorage.setItem('limp.tok', 't'); localStorage.setItem('limp.yo', JSON.stringify(yo)); }, [ADMIN]);
  const err = await vigila(page, r => { const u = r.request().url(); if (!u.includes('/rpc/')) return null; const fn = u.split('/rpc/')[1].split('?')[0];
    const out = fn === 'yo' ? ADMIN : fn === 'enc_resumen' ? { rol: 'admin', inc_abiertas: 0, traspasos_sin_leer: 0 } : fn === 'cal_admin_ver' ? { dias: [], vacaciones: [], firmas: [], trabajadores: [] } : fn.endsWith('_leer') || fn === 'prl_mes' ? {} : [];
    return r.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(out) }); });
  await page.goto(original(p + '.html')); await page.waitForTimeout(1500);
  return err;
}
const azules = page => page.evaluate(() => { const L = []; for (const e of document.querySelectorAll('body *')) { if (!e.getClientRects().length) continue; const s = getComputedStyle(e);
  for (const p of ['color', 'backgroundColor', 'borderTopColor']) { const m = s[p].match(/rgba?\((\d+), (\d+), (\d+)(, ([\d.]+))?\)/); if (!m) continue; const a = m[5] == null ? 1 : +m[5];
    if (a > .2 && +m[3] > +m[1] + 50 && +m[3] > +m[2] + 20 && (p !== 'color' || (e.textContent || '').trim())) L.push(e.tagName + '.' + e.className + ' ' + p + ' ' + s[p]); } } return L; });

for (const p of ['encargado', 'toolbox', 'calendario']) test(p + ': el mismo menú, la misma letra y nada en azul que en Limpieza', async ({ page }) => {
  const err = await abrePag(page, p);
  const menu = await page.locator('#cie-side a').allTextContents();
  expect(menu).toEqual(['Día', 'Semana', 'Planning', 'Tareas', 'Equipo', 'Avisos', 'Resumen', 'Investigar', 'Toolbox', 'Encargado', 'Calendario', 'Errores']);
  await expect(page.locator('#cie-side a[aria-current=page]')).toHaveText(p === 'toolbox' ? 'Toolbox' : p === 'encargado' ? 'Encargado' : 'Calendario');
  // menú claro como el de Limpieza
  expect(await page.locator('#cie-side').evaluate(e => getComputedStyle(e).backgroundColor)).toBe('rgb(255, 255, 255)');
  // títulos con la letra estrecha de Limpieza
  expect(await page.locator('.pg-h, .pg-hd h1, .pg-hd h2').first().evaluate(e => getComputedStyle(e).fontFamily)).toContain('Barlow Condensed');
  expect(await page.locator('body').evaluate(e => getComputedStyle(e).fontFamily)).toMatch(/^Barlow/);
  await expect(page.locator('.pg-ruta')).toContainText('Limpieza CIE');
  expect(await azules(page)).toEqual([]);
  expect(err).toEqual([]);
});

test('Toolbox en el móvil: la barra de arriba se ve (letra oscura sobre blanco)', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 780 });
  const err = await abrePag(page, 'toolbox');
  for (const s of ['.top h1', '.top #out', '.top #cfg']) expect(await page.locator(s).evaluate(e => getComputedStyle(e).color)).not.toBe('rgb(255, 255, 255)');
  expect(await page.locator('.top').evaluate(e => getComputedStyle(e).backgroundColor)).toBe('rgb(255, 255, 255)');
  expect(err).toEqual([]);
});

test('«Errores» del menú de las otras páginas abre la lista de errores de Limpieza', async ({ page }) => {
  const err = await abrePag(page, 'encargado');
  expect(await page.locator('#cie-side a', { hasText: 'Errores' }).getAttribute('href')).toBe('limpieza.html?ir=errores');
  await page.close();
});
test('limpieza.html?ir=errores abre «Errores de la app»', async ({ page }) => {
  const { err } = await abre(page, ADMIN, '?ir=errores');
  await expect(page.locator('.dlg', { hasText: 'Errores de la app' })).toBeVisible();
  expect(err).toEqual([]);
});
