// =====================================================================
// MiTaxi · Bot de SGMAS
// Da de alta un servicio "Pre contratado" en SGMAS con los datos de MiTaxi.
//
// Pasos (los mismos que haces tú en el móvil):
//   1. Entrar con usuario y contraseña  -> botón ACCEDER
//   2. Pulsar el icono SERVICIOS
//   3. Pulsar "+ Opciones"
//   4. Pulsar "Pre contratado"
//   5. Rellenar: Zona, Fecha, Hora, Nombre pasajero/a, Tipo documento,
//      Nº documento, Cantidad PX, Nº vuelo, Silla
//   6. Pulsar "Guardar" (solo si ENVIAR=1; por defecto NO guarda)
//   7. Comprobar que el servicio aparece en el listado como PENDIENTE
//
// Uso de prueba (rellena pero no envía, y guarda capturas de cada paso):
//   npm i playwright && npx playwright install chromium
//   SGMAS_USER=xxx SGMAS_PASS=yyy \      (la dirección por defecto es http://94.143.138.178)
//     node sgmas-bot.js servicio.json
//
// Para guardar de verdad añade ENVIAR=1 (después de revisar las capturas del modo prueba).
// En la app real, MiTaxi llamará a enviarServicio() con los datos del servicio
// y la cuenta de SGMAS del usuario (guardada cifrada).
// =====================================================================

const { chromium } = require('playwright');
const fs = require('fs');

const ESPERA = 15000; // ms máximos para cada paso
const CAPTURAS = process.env.CAPTURAS !== '0';

// --- Utilidades -------------------------------------------------------

// Busca el campo (input/select/textarea) que va justo después de una etiqueta
// con ese texto, p. ej. "ZONA" o "Nº VUELO". No depende del diseño de la web.
function campo(page, etiqueta) {
  const t = etiqueta.toUpperCase();
  return page.locator(
    `xpath=//*[self::label or self::span or self::div or self::p]` +
    `[translate(normalize-space(text()),'abcdefghijklmnopqrstuvwxyzáéíóúñº','ABCDEFGHIJKLMNOPQRSTUVWXYZÁÉÍÓÚÑº')="${t}"]` +
    `/following::*[self::input or self::select or self::textarea][1]`
  ).first();
}

async function captura(page, nombre) {
  if (!CAPTURAS) return;
  fs.mkdirSync('capturas', { recursive: true });
  await page.screenshot({ path: `capturas/${Date.now()}-${nombre}.png`, fullPage: true });
}

async function rellenarTexto(page, etiqueta, valor) {
  if (valor == null || valor === '') return;
  const c = campo(page, etiqueta);
  await c.waitFor({ timeout: ESPERA });
  await c.fill(String(valor));
}

async function elegir(page, etiqueta, opcion) {
  if (!opcion) return;
  const c = campo(page, etiqueta);
  await c.waitFor({ timeout: ESPERA });
  await c.selectOption({ label: String(opcion).toUpperCase() });
}

async function rellenarFecha(page, etiqueta, iso) { // iso = AAAA-MM-DD
  if (!iso) return;
  const c = campo(page, etiqueta);
  await c.waitFor({ timeout: ESPERA });
  const tipo = await c.getAttribute('type');
  if (tipo === 'date') return c.fill(iso);
  const [a, m, d] = iso.split('-');
  await c.fill(`${d}/${m}/${a}`); // si fuera un campo de texto
}

async function rellenarHora(page, etiqueta, hhmm) {
  if (!hhmm) return;
  const c = campo(page, etiqueta);
  await c.waitFor({ timeout: ESPERA });
  await c.fill(hhmm.padStart(5, '0'));
}

// Textos de aviso/error visibles en pantalla (validaciones, avisos emergentes)
async function avisosVisibles(page) {
  try {
    const t = await page.evaluate(() => {
      const sel = '[role=alert],.alert,.error,.toast,.swal2-popup,.modal,[class*=error],[class*=alert],[class*=toast],[class*=invalid],[class*=msg]';
      const v = (e) => !!(e.offsetWidth || e.offsetHeight || e.getClientRects().length);
      return [...document.querySelectorAll(sel)].filter(v).map((e) => (e.innerText || '').trim()).filter(Boolean).join(' | ');
    });
    return t.replace(/\s+/g, ' ').slice(0, 250);
  } catch { return ''; }
}

// --- El recorrido -----------------------------------------------------

async function enviarServicio({ url, usuario, contrasena, servicio, enviar = false }) {
  const navegador = await chromium.launch({ headless: true });
  const page = await navegador.newPage({ viewport: { width: 420, height: 900 } });
  page.setDefaultTimeout(ESPERA);
  try {
    // 1. Login
    await page.goto(url, { waitUntil: 'domcontentloaded' });
    await page.getByPlaceholder(/usuario/i).fill(usuario);
    await page.getByPlaceholder(/contraseña/i).fill(contrasena);
    await page.getByRole('button', { name: /acceder/i }).click();
    await page.getByText(/^servicios$/i).waitFor(); // menú de iconos cargado
    await captura(page, '1-menu');

    // 2. Icono SERVICIOS
    await page.getByText(/^servicios$/i).click();
    await page.getByText(/servicios precontratados/i).waitFor();
    await captura(page, '2-servicios');

    // 3. + Opciones
    await page.getByRole('button', { name: /opciones/i }).or(page.getByText(/opciones/i)).first().click();

    // 4. Pre contratado
    await page.getByText(/pre contratado/i).first().click();
    await page.getByText(/datos del servicio/i).waitFor();
    await captura(page, '3-formulario-vacio');

    // 5. Rellenar
    const s = servicio;
    await elegir(page, 'ZONA', s.zona);                         // INSULAR | NACIONAL | INTERNACIONAL
    await rellenarFecha(page, 'FECHA', s.fecha);
    await rellenarHora(page, 'HORA', s.hora);
    await rellenarTexto(page, 'NOMBRE PASAJERO/A', s.pasajero);
    await elegir(page, 'TIPO DOCUMENTO', s.tipoDoc);           // DNI | NIF | PASAPORTE | TARJETA RESIDENCIA | CIF
    await rellenarTexto(page, 'Nº DOCUMENTO', s.numDoc);
    await rellenarTexto(page, 'CANTIDAD PX', s.pax);
    await rellenarTexto(page, 'Nº VUELO', s.vuelo);
    await elegir(page, 'SILLA', s.silla);                       // SI | NO
    await captura(page, '4-formulario-relleno');

    // 6. Guardar (botón verde "✓ Guardar", al final del formulario; "Pago" no se toca)
    if (!enviar) return { estado: 'prueba', mensaje: 'Formulario rellenado sin enviar (modo prueba).' };
    await page.getByRole('button', { name: /guardar/i }).last().click();
    try {
      // Tras guardar, SGMAS vuelve al listado (se acepta cualquiera de sus dos titulos)
      await page.getByText(/listado de servicios/i).or(page.getByText(/servicios precontratados/i)).first().waitFor();
    } catch {
      const motivo = await avisosVisibles(page);
      throw new Error('Tras pulsar Guardar no se llego al listado de SGMAS. ' +
        (motivo ? 'SGMAS avisa: ' + motivo : 'No se vio ningun aviso.') +
        ' Comprueba en SGMAS si se guardo antes de reintentar.');
    }

    // 7. Comprobar que aparece en el listado: buscar por la fecha del servicio
    try {
      await rellenarFecha(page, 'FECHA', s.fecha);
      await campo(page, 'FECHA').locator('xpath=following::button[1]').click(); // lupa junto a la fecha
      await page.waitForTimeout(1500);
    } catch { /* si no hay buscador, se mira el listado tal cual */ }
    await captura(page, '5-listado');
    const tarjeta = page.getByText(s.pasajero, { exact: false });
    if (await tarjeta.count() === 0) return { estado: 'error', mensaje: 'No aparece en el listado de SGMAS.' };
    return { estado: 'enviado', mensaje: 'Servicio dado de alta en SGMAS como PENDIENTE.' };
  } catch (e) {
    await captura(page, 'error').catch(() => {});
    return { estado: 'error', mensaje: e.message };
  } finally {
    await navegador.close();
  }
}

module.exports = { enviarServicio };

// --- Prueba desde la línea de comandos --------------------------------
if (require.main === module) {
  const servicio = JSON.parse(fs.readFileSync(process.argv[2] || 'servicio.json', 'utf8'));
  enviarServicio({
    url: process.env.SGMAS_URL || 'http://94.143.138.178',
    usuario: process.env.SGMAS_USER,
    contrasena: process.env.SGMAS_PASS,
    servicio,
    enviar: process.env.ENVIAR === '1',
  }).then(r => { console.log(r); process.exit(r.estado === 'error' ? 1 : 0); });
}
