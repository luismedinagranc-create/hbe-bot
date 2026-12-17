// HBE · Servidor del bot de SGMAS
// Revisa cada pocos segundos la cola de Supabase y da de alta los servicios en SGMAS.
// Variables: SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY, SGMAS_URL (opcional), ENVIAR=1 para guardar de verdad.
const { enviarServicio } = require('./sgmas-bot')

const BASE = process.env.SUPABASE_URL
const KEY = process.env.SUPABASE_SERVICE_ROLE_KEY
const SGMAS_URL = process.env.SGMAS_URL || 'http://94.143.138.178'
const ENVIAR = process.env.ENVIAR === '1'
if (!BASE || !KEY) { console.error('Faltan SUPABASE_URL y SUPABASE_SERVICE_ROLE_KEY'); process.exit(1) }

async function rpc(name, body = {}) {
  const r = await fetch(`${BASE}/rest/v1/rpc/${name}`, {
    method: 'POST',
    headers: { apikey: KEY, Authorization: `Bearer ${KEY}`, 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  })
  if (!r.ok) throw new Error(`${name}: ${r.status}`)
  const t = await r.text()
  return t ? JSON.parse(t) : null
}
const dormir = (ms) => new Promise((r) => setTimeout(r, ms))

async function unaVuelta() {
  const t = await rpc('sgmas_claim')
  if (!t) return false
  if (t.skip) return true
  let res
  try {
    res = await enviarServicio({ url: SGMAS_URL, usuario: t.usuario, contrasena: t.contrasena, servicio: t.servicio, enviar: ENVIAR })
  } catch (e) { res = { estado: 'error', mensaje: e.message } }
  const estado = res.estado === 'enviado' ? 'sent' : res.estado === 'prueba' ? 'test' : 'error'
  await rpc('sgmas_finish', { p_job: t.job, p_status: estado, p_msg: res.mensaje })
  console.log(new Date().toISOString(), t.job, estado) // sin el mensaje: el registro de GitHub es publico
  return true
}

;(async () => {
  console.log(`Bot SGMAS en marcha · modo ${ENVIAR ? 'ENVIAR (guarda de verdad)' : 'PRUEBA (no guarda)'}`)
  const UNA_VEZ = process.env.ONCE === '1' // en GitHub Actions: procesa lo pendiente y termina
  for (;;) {
    try { if (await unaVuelta()) continue } catch (e) { console.error('Error:', e.message); if (UNA_VEZ) process.exit(1) }
    if (UNA_VEZ) process.exit(0)
    await dormir(10000)
  }
})()
