// El encargado de limpieza (sin ser jefe) tiene que poder llegar al Toolbox (entregas de EPI y firmas del mes)
// desde todos los sitios por donde pasa: barra de abajo y «Mi día» de Limpieza, y la app Encargado.
// Usuario inventado.
const { test, expect } = require('@playwright/test');
const { abre } = require('./limp');
const { original, vigila } = require('./util');
const { R } = require('./mocks/limpieza');
const ENC = { id: 'w9', nombre: 'Encargado Inventado', rol: 'operario', equipos: ['Semana'], encargado: true };

test.use({ hasTouch: true, isMobile: true, viewport: { width: 390, height: 780 } });

test('Limpieza: el encargado ve «Toolbox EPI» abajo y el botón del Toolbox en Mi día', async ({ page }) => {
  const y0 = R.yo; R.yo = ENC;
  try {
    const { err } = await abre(page, ENC);
    await expect(page.locator('nav#nav')).toBeVisible();
    await expect(page.locator('nav#nav button', { hasText: 'Toolbox EPI' })).toBeVisible();
    const b = page.locator('a', { hasText: 'Toolbox y EPIs: entregas y recoger firmas' });
    await expect(b).toBeVisible();
    expect(await b.getAttribute('href')).toMatch(/^toolbox\.html/);
    expect(err).toEqual([]);
  } finally { R.yo = y0; }
});

test('App Encargado: pestaña «Toolbox EPI» que lleva al Toolbox', async ({ page }) => {
  await page.addInitScript(([yo]) => { localStorage.setItem('limp.tok', 't'); localStorage.setItem('limp.yo', JSON.stringify(yo)); }, [ENC]);
  const err = await vigila(page, r => {
    const u = r.request().url(); if (!u.includes('/rpc/')) return null;
    const fn = u.split('/rpc/')[1].split('?')[0];
    const out = fn === 'enc_resumen' ? { rol: 'encargado', inc_abiertas: 0, traspasos_sin_leer: 0 } : fn === 'yo' ? ENC : [];
    return r.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(out) });
  });
  await page.goto(original('encargado.html')); await page.waitForTimeout(1500);
  const t = page.locator('nav#nav button', { hasText: 'Toolbox EPI' });
  await expect(t).toBeVisible();
  await t.click();
  await page.waitForURL(/toolbox\.html/, { timeout: 4000 });
  expect(err.filter(e => !/toolbox/i.test(e))).toEqual([]);
});
