// Entrada con llave del móvil + PIN: alta sola con la sesión abierta, código del jefe, bloqueo, y Toolbox manda a Limpieza.
// Todo simulado (sin internet). Personas inventadas.
const { test, expect } = require('@playwright/test');
const fs = require('fs'), path = require('path');
const { vigila, desbordes } = require('./util');
const { R } = require('./mocks/limpieza');
const ROOT = path.resolve(__dirname, '..');
const ANA = { id: 'w9', nombre: 'Ana Prueba', rol: 'operario', equipos: ['Semana'], encargado: false };
const JEFE = { id: 'w1', nombre: 'Jefe Prueba', rol: 'admin', equipos: ['Semana'], encargado: true };
const MOVIL = [{ trab: 'w9', nombre: 'Ana Prueba', movil: 'm1', llave: 'k1' }];

async function abre(page, { ls = {}, resp = {}, pagina = 'limpieza.html' } = {}) {
  const llamadas = [];
  await page.addInitScript(o => { if (sessionStorage.getItem('puesto')) return; sessionStorage.setItem('puesto', '1'); for (const k in o) localStorage.setItem(k, typeof o[k] === 'string' ? o[k] : JSON.stringify(o[k])); }, ls);
  const err = await vigila(page, r => {
    const u = r.request().url();
    if (u.startsWith('https://app.test/')) { const f = path.join(ROOT, decodeURIComponent(new URL(u).pathname)); return fs.existsSync(f) && fs.statSync(f).isFile() ? r.fulfill({ path: f }) : r.fulfill({ status: 404, body: '' }); }
    if (!u.includes('/rpc/')) return null;
    const fn = u.split('/rpc/')[1].split('?')[0]; let b = {}; try { b = JSON.parse(r.request().postData() || '{}'); } catch (e) {}
    llamadas.push([fn, b]);
    if (fn === 'lista_trabajadores' && !resp.lista_trabajadores) return r.fulfill({ status: 401, contentType: 'application/json', body: JSON.stringify({ code: '42501', message: 'permission denied for function lista_trabajadores' }) });
    const x = resp[fn] !== undefined ? resp[fn] : R[fn]; const out = typeof x === 'function' ? x(b) : x;
    return r.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(out !== undefined ? out : []) });
  });
  await page.goto('https://app.test/' + pagina); await page.waitForTimeout(900);
  return { err, llamadas, de: fn => llamadas.filter(l => l[0] === fn).map(l => l[1]) };
}
const pon = async (page, pin) => { for (const d of pin) await page.locator('.pad button', { hasText: new RegExp('^' + d + '$') }).click(); await page.waitForTimeout(400); };
const guardados = page => page.evaluate(() => JSON.parse(localStorage.getItem('limp.moviles') || '[]'));
const token = page => page.evaluate(() => localStorage.getItem('limp.tok'));

test('con la sesión abierta el móvil se da de alta solo, una vez', async ({ page }) => {
  const a = await abre(page, { ls: { 'limp.tok': 't', 'limp.yo': ANA }, resp: { yo: ANA, movil_apuntar: { movil: 'm1', llave: 'k1', nombre: ANA.nombre } } });
  expect(await guardados(page)).toEqual(MOVIL);
  await page.reload(); await page.waitForTimeout(700);
  expect(a.de('movil_apuntar').length).toBe(1); expect(a.err).toEqual([]);
});
test('móvil dado de alta: su nombre y el PIN; envía la llave', async ({ page }) => {
  const a = await abre(page, { ls: { 'limp.moviles': MOVIL }, resp: { yo: ANA, movil_entrar: b => b.p_pin === '5678' ? { token: 'nuevo', yo: ANA } : { error: 'PIN_MAL' } } });
  await page.getByRole('button', { name: 'Ana Prueba' }).click();
  await pon(page, '0000'); await expect(page.locator('.toast').last()).toContainText('PIN incorrecto');
  await pon(page, '5678'); expect(await token(page)).toBe('nuevo');
  expect(a.de('movil_entrar')[1]).toEqual({ p_movil: 'm1', p_llave: 'k1', p_pin: '5678' });
  expect(a.de('entrar')).toEqual([]); expect(a.err).toEqual([]);
});
test('móvil bloqueado: se olvida la llave y pide un código', async ({ page }) => {
  const a = await abre(page, { ls: { 'limp.moviles': MOVIL }, resp: { movil_entrar: { error: 'MOVIL_BLOQUEADO' } } });
  await page.getByRole('button', { name: 'Ana Prueba' }).click(); await pon(page, '0000');
  expect(await guardados(page)).toEqual([]); await expect(page.locator('main, #v').first()).toContainText('necesitas un código del jefe'); expect(a.err).toEqual([]);
});
test('sin la lista pública: código del jefe, PIN nuevo dos veces, y queda dado de alta', async ({ page }) => {
  const a = await abre(page, { resp: { yo: ANA, movil_codigo_ver: { nombre: ANA.nombre, tiene_pin: false }, movil_alta: { token: 'nuevo', yo: ANA, movil: 'm1', llave: 'k1' } } });
  await expect(page.locator('#v')).not.toContainText('No se puede conectar'); expect(await desbordes(page)).toEqual([]);
  await page.getByRole('button', { name: 'Tengo un código del jefe' }).click(); await page.locator('.dlg input').fill('ABCDE-23456'); await page.getByRole('button', { name: 'Seguir' }).click();
  await expect(page.locator('.dlg').last()).toContainText('Inventa tu PIN'); await pon(page, '2468'); await expect(page.locator('.dlg').last()).toContainText('Repite'); await pon(page, '2468');
  expect(a.de('movil_alta')).toEqual([{ p_codigo: 'ABCDE-23456', p_pin: '2468' }]); expect(await token(page)).toBe('nuevo'); expect(await guardados(page)).toEqual(MOVIL); expect(a.err).toEqual([]);
});
test('mientras exista la entrada antigua, quien entra con ella queda dado de alta', async ({ page }) => {
  const a = await abre(page, { resp: { lista_trabajadores: [{ id: 'w9', nombre: ANA.nombre, tiene_pin: true }, { id: 'w8', nombre: 'Sin Pin', tiene_pin: false }], yo: ANA, entrar: { token: 'nuevo', yo: ANA }, movil_apuntar: { movil: 'm1', llave: 'k1' } } });
  await expect(page.getByRole('button', { name: 'Sin Pin' })).toHaveCount(0);
  await page.getByRole('button', { name: 'Ana Prueba' }).click(); await pon(page, '5678');
  expect(await token(page)).toBe('nuevo'); expect(await guardados(page)).toEqual(MOVIL); expect(a.err).toEqual([]);
});
test('Toolbox manda a entrar en Limpieza y vuelve al mismo enlace', async ({ page }) => {
  const a = await abre(page, { pagina: 'toolbox.html?a=2026&m=10', ls: { 'limp.moviles': MOVIL }, resp: { yo: ANA, movil_entrar: { token: 'nuevo', yo: ANA } } });
  await page.getByRole('button', { name: 'Entrar con mi PIN' }).click(); await page.waitForTimeout(900);
  await page.getByRole('button', { name: 'Ana Prueba' }).click();
  const vuelta = page.waitForRequest(r => r.url() === 'https://app.test/toolbox.html?a=2026&m=10'); await pon(page, '5678'); await vuelta;
  await page.waitForTimeout(500); await expect(page.getByRole('button', { name: 'Entrar con mi PIN' })).toHaveCount(0); expect(a.de('entrar')).toEqual([]);
});
test('«volver» solo admite toolbox.html', async ({ page }) => {
  await abre(page, { pagina: 'limpieza.html?volver=' + encodeURIComponent('https://otra.test/toolbox.html'), ls: { 'limp.moviles': MOVIL }, resp: { yo: ANA, movil_entrar: { token: 'nuevo', yo: ANA } } });
  await page.getByRole('button', { name: 'Ana Prueba' }).click(); await pon(page, '5678'); expect(page.url()).toContain('https://app.test/limpieza.html');
});
test('jefe: código para otro móvil o para uno perdido; a sí mismo no se quita', async ({ page }) => {
  const T = [Object.assign({ activo: true, tiene_pin: true, naves: [], horario: {} }, ANA), Object.assign({ activo: true, tiene_pin: true, naves: [], horario: {} }, JEFE)];
  const a = await abre(page, { ls: { 'limp.tok': 't', 'limp.yo': JEFE }, resp: { yo: JEFE, trabajadores_admin: T, resp_hornos_admin: [], movil_codigo: { codigo: 'ABCDE-23456', nombre: ANA.nombre, hasta: '2026-11-07T10:00:00Z' } } });
  const ficha = async n => { await page.locator('nav button', { hasText: 'Equipo' }).first().click(); await page.waitForTimeout(400); await page.locator('#v').getByText(n).first().click(); await page.waitForTimeout(400); await page.getByRole('button', { name: 'Otro móvil, móvil perdido o PIN olvidado' }).click(); };
  await ficha('Ana Prueba'); await page.getByRole('button', { name: 'Perdido u olvidado' }).click(); await expect(page.locator('.cod-movil')).toHaveText('ABCDE-23456');
  expect(a.de('movil_codigo')[0]).toMatchObject({ p_trab: 'w9', p_quitar: true });
  await page.evaluate(() => document.querySelectorAll('.ov').forEach(o => o.remove()));
  await ficha('Jefe Prueba'); await expect(page.getByRole('button', { name: 'Otro móvil', exact: true })).toBeVisible(); await expect(page.getByRole('button', { name: 'Perdido u olvidado' })).toHaveCount(0); expect(a.err).toEqual([]);
});
