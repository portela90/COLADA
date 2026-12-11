// Instrucciones al encargado con documentos adjuntos (11/12/2026): el jefe adjunta un PDF (p. ej. el calendario)
// y el encargado lo abre. Personas inventadas.
const { test, expect } = require('@playwright/test');
const { original, vigila } = require('./util');
const JEFE = { id: 'j1', nombre: 'Jefe Inventado', rol: 'admin', equipos: ['Semana'] };
const ENC = { id: 'w9', nombre: 'Encargado Inventado', rol: 'operario', equipos: ['Finde'], encargado: true };
const T1 = { id: 'tr1', desde: '2026-11-07', hasta: '2026-11-08', titulo: 'Fin de semana 7-8', texto: 'Mira el calendario', leido_en: null,
  adjuntos: [{ id: 'ad1', nombre: 'Calendario 2027.pdf', tipo: 'application/pdf', tamano: 245760 }] };

async function abre(page, yo, rol, lista) {
  const llamadas = [], subidas = [];
  await page.addInitScript(([yo]) => { localStorage.setItem('limp.tok', 't'); localStorage.setItem('limp.yo', JSON.stringify(yo)); localStorage.setItem('enc.tab', 'inicio'); }, [yo]);
  const err = await vigila(page, r => {
    const u = r.request().url();
    if (u.includes('/storage/v1/object/sign/docs/')) return r.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ signedURL: '/object/sign/docs/enc/x.pdf?token=abc' }) });
    if (u.includes('/storage/v1/object/docs/')) { subidas.push([u.split('/object/docs/')[1], r.request().headers()['content-type']]); return r.fulfill({ status: 200, contentType: 'application/json', body: '{}' }); }
    if (!u.includes('/rpc/')) return null;
    const fn = u.split('/rpc/')[1].split('?')[0]; let b = {}; try { b = JSON.parse(r.request().postData() || '{}'); } catch (e) {}
    llamadas.push([fn, b]);
    const out = fn === 'enc_resumen' ? { rol, inc_abiertas: 0, traspasos_sin_leer: 0 } : fn === 'yo' ? yo : fn === 'enc_traspasos' ? lista
      : fn === 'enc_traspaso_guardar' ? { id: 'tr-nuevo' } : fn === 'enc_adjunto_reservar' ? { id: 'ad-n', ruta: 'enc/n1.pdf' } : fn === 'enc_adjunto_abrir' ? 'enc/x.pdf' : null;
    return r.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(out) });
  });
  await page.goto(original('encargado.html')); await page.waitForTimeout(1200);
  return { err, llamadas, subidas };
}

test('jefe: deja instrucciones con un PDF adjunto y se sube al almacén de documentos', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 800 });
  const { err, llamadas, subidas } = await abre(page, JEFE, 'admin', []);
  await page.locator('.btn', { hasText: 'Dejar instrucciones al encargado' }).click();
  await page.locator('.dlg input[placeholder^="p. ej. Fin de semana"]').fill('Fin de semana: calendario nuevo');
  await page.locator('.dlg input[type=file]').setInputFiles({ name: 'Calendario 2027.pdf', mimeType: 'application/pdf', buffer: Buffer.from('%PDF-1.4 prueba') });
  await expect(page.locator('.dlg .doc.nuevo')).toContainText('Calendario 2027.pdf');
  // un tipo que no vale no se añade
  await page.locator('.dlg input[type=file]').setInputFiles({ name: 'virus.exe', mimeType: 'application/x-msdownload', buffer: Buffer.from('MZ') });
  await expect(page.locator('.dlg .doc')).toHaveCount(1);
  await page.locator('.dlg .btn', { hasText: 'Enviar' }).click();
  await page.waitForTimeout(600);
  const r = llamadas.find(x => x[0] === 'enc_adjunto_reservar')[1];
  expect(r).toMatchObject({ p_traspaso: 'tr-nuevo', p_nombre: 'Calendario 2027.pdf', p_tipo: 'application/pdf' });
  expect(subidas).toEqual([['enc/n1.pdf', 'application/pdf']]);
  expect(llamadas.find(x => x[0] === 'enc_adjunto_confirmar')[1]).toMatchObject({ p_id: 'ad-n' });
  expect(err).toEqual([]);
});

test('encargado: ve el documento en las instrucciones y lo abre', async ({ page, context }) => {
  await page.setViewportSize({ width: 390, height: 800 });
  const { err, llamadas } = await abre(page, ENC, 'encargado', [T1]);
  const b = page.locator('button.doc', { hasText: 'Calendario 2027.pdf' });
  await expect(b).toBeVisible();
  await expect(b).toContainText('240 KB');
  const pedidas = [];
  await context.route('**/storage/v1/object/sign/docs/enc/**', r => { pedidas.push(r.request().url()); return r.fulfill({ status: 200, contentType: 'application/pdf', body: '%PDF-1.4' }); });
  await b.click();
  await expect.poll(() => pedidas.length).toBe(1);
  expect(pedidas[0]).toContain('/storage/v1/object/sign/docs/enc/x.pdf?token=abc&download=Calendario%202027.pdf');
  expect(llamadas.find(x => x[0] === 'enc_adjunto_abrir')[1]).toMatchObject({ p_id: 'ad1' });
  expect(err).toEqual([]);
});
