// Spec 045: prueba nginx.conf con la imagen real. Levanta una API de mentira y el contenedor, y comprueba que el tope de 100 MB es solo de la subida de
// documentos, y que esa subida llega a la API mientras se manda, sin guardarse antes en el proxy. Lo corre la CI: `node scripts/probar-nginx.mjs`.
import { execFileSync } from 'node:child_process'
import http from 'node:http'
import { fileURLToPath } from 'node:url'

const [PUERTO, PUERTO_API] = [18080, 18081]
const IMAGEN = 'nginx:1.29-alpine'
const ID = '0b5e2c1a-1111-4222-8333-444455556666'
const SUBIDA = `/api/v1/titulares/${ID}/documentos`
const PAPEL = `/api/v1/titulares/${ID}/firmas/papel`
const ALTA = `/api/v1/altas-en-espera/${ID}/firmas`
const docker = (...x) => execFileSync('docker', x, { encoding: 'utf8' }).trim()
const espera = (ms) => new Promise((r) => setTimeout(r, ms))

/** Lo primero que llega de cada petición, y cuántos bytes en total. */
let primero = () => undefined
const api = http.createServer((req, res) => {
  let bytes = 0
  req.on('data', (d) => { bytes += d.length; primero() })
  req.on('end', () => { res.setHeader('Content-Type', 'application/json'); res.end(JSON.stringify({ bytes, ruta: req.url, protocolo: req.headers['x-forwarded-proto'] ?? null })) })
})
await new Promise((r) => api.listen(PUERTO_API, '0.0.0.0', r))

/** Manda `mb` megas; con `aMedias`, solo cierra el cuerpo cuando se le diga. */
function mandar(ruta, mb, aMedias) {
  return new Promise((listo, mal) => {
    const bytes = mb * 1024 * 1024
    const req = http.request({ host: '127.0.0.1', port: PUERTO, path: ruta, method: 'POST', headers: { 'Content-Length': bytes, 'X-Forwarded-Proto': 'https' } }, (res) => {
      let t = ''
      res.on('data', (d) => { t += d })
      res.on('end', () => listo({ estado: res.statusCode, texto: t, nosniff: res.headers['x-content-type-options'] }))
    })
    // Un 413 puede cerrar la conexión mientras todavía se manda.
    req.on('error', (e) => { if (!res413) mal(e) })
    let res413 = false
    req.on('response', (r) => { res413 = r.statusCode === 413 })
    const trozo = Buffer.alloc(1024 * 1024)
    void (async () => {
      for (let i = 0; i < mb; i++) {
        if (res413 || req.destroyed) return
        if (aMedias && i === mb - 1) await aMedias()
        if (!req.write(trozo)) await Promise.race([new Promise((r) => req.once('drain', r)), new Promise((r) => req.once('close', r))])
      }
      req.end()
    })()
  })
}

const fallas = []
const pide = (que, si, visto) => { console.log(`${si ? 'ok   ' : 'FALLA'} ${que}${si ? '' : ` · se vio ${JSON.stringify(visto)}`}`); if (!si) fallas.push(que) }
// Docker Hub a veces no contesta o limita las descargas: no es un error de nginx.conf, y se dice así.
for (let i = 1; ; i++) {
  try { docker('pull', '--quiet', IMAGEN); break } catch (e) {
    const motivo = String(e.stderr || e.message).trim().split('\n').at(-1)
    if (i < 4) { console.log(`No se pudo bajar ${IMAGEN} (intento ${i} de 4): ${motivo}`); await espera(i * 10_000); continue }
    console.error(`::error title=No se pudo bajar la imagen de nginx::Docker Hub no entregó ${IMAGEN} tras 4 intentos, así que nginx.conf quedó sin probar. No es un error del cambio: vuelve a correr este trabajo («Re-run failed jobs»). ${motivo}`)
    process.exit(1)
  }
}
let nginx
try {
  const puente = docker('network', 'inspect', 'bridge', '--format', '{{(index .IPAM.Config 0).Gateway}}')
  const conf = fileURLToPath(new URL('../nginx.conf', import.meta.url))
  const pagina = fileURLToPath(new URL('../firma.html', import.meta.url))
  nginx = docker('run', '-d', '--rm', '-p', `${PUERTO}:80`, '-e', `API_INTERNA=http://${puente}:${PUERTO_API}`, '-v', `${conf}:/etc/nginx/templates/default.conf.template:ro`, '-v', `${pagina}:/usr/share/nginx/html/firma.html:ro`, IMAGEN)
  docker('exec', nginx, 'sh', '-c', 'until [ -s /etc/nginx/conf.d/default.conf ]; do sleep 0.2; done; nginx -t')
  for (let i = 0; ; i++) {
    try { await fetch(`http://127.0.0.1:${PUERTO}/api/health`); break } catch (e) { if (i > 40) throw e; await espera(250) }
  }

  // La página pública de firma: es la suya, con sus cabeceras completas.
  const publica = await fetch(`http://127.0.0.1:${PUERTO}/firma`)
  const cab = (n) => publica.headers.get(n)
  pide('/firma es la página pública', publica.status === 200 && (await publica.text()).includes('firma-publica'), publica.status)
  pide('/firma con sus cabeceras', cab('referrer-policy') === 'no-referrer' && cab('cache-control') === 'no-store' && /noindex/.test(cab('x-robots-tag')) && cab('x-content-type-options') === 'nosniff' && /^default-src 'none'/.test(cab('content-security-policy')) && !!cab('strict-transport-security'), Object.fromEntries(publica.headers))

  const porSuNombre = await fetch(`http://127.0.0.1:${PUERTO}/firma.html`)
  pide('/firma.html no se abre por su nombre', porSuNombre.status === 404, porSuNombre.status)

  const grande = await mandar(SUBIDA, 60)
  pide('60 MB en la subida de documentos pasan completos', grande.estado === 200 && JSON.parse(grande.texto).bytes === 60 * 1024 * 1024, grande)
  pide('con las mismas cabeceras que las demás rutas', grande.estado === 200 && JSON.parse(grande.texto).protocolo === 'https' && grande.nosniff === 'nosniff', grande)
  const papel = await mandar(PAPEL, 60)
  pide('60 MB del papel firmado, también', papel.estado === 200 && JSON.parse(papel.texto).bytes === 60 * 1024 * 1024, papel)
  for (const ruta of [SUBIDA, PAPEL, `${ALTA}/papel`]) {
    const demasiado = await mandar(ruta, 101)
    pide(`101 MB en ${ruta.replace(ID, ':id')} ya no`, demasiado.estado === 413, demasiado.estado)
  }
  for (const ruta of ['/api/v1/tickets', `/api/v1/documentos/${ID}/archivo`, `${SUBIDA}/otra`, `/api/v1/titulares/${ID}/firmas`, `/api/v1/titulares/${ID}/firmas/impresion`, ALTA, `${ALTA}/impresion`, '/api/v1/firma/firmar', '/api/v1/pre-registros/retomar', `/api/v1/pre-registros/${ID}`]) {
    const r = await mandar(ruta, 6)
    pide(`6 MB en ${ruta.replace(ID, ':id')} siguen sin pasar`, r.estado === 413, r.estado)
  }

  // Con el cuerpo guardado en el proxy, la API no vería nada hasta el último byte.
  for (const [ruta, mb] of [[SUBIDA, 8], [PAPEL, 8], [`/api/v1/titulares/${ID}/firmas`, 2], [`${ALTA}/papel`, 8], [ALTA, 2], ['/api/v1/pre-registros/retomar', 2]]) {
    let llego = false
    primero = () => { llego = true }
    const corta = ruta.replace(ID, ':id')
    const enVivo = await mandar(ruta, mb, async () => { for (let i = 0; i < 40 && !llego; i++) await espera(100); pide(`la API recibe ${corta} mientras se manda, sin copia en el proxy`, llego, llego) })
    pide(`${corta} termina bien`, enVivo.estado === 200, enVivo.estado)
  }
} finally {
  if (nginx) docker('rm', '-f', nginx)
  api.close()
}
if (fallas.length > 0) { console.error(`${fallas.length} de nginx.conf no se cumplen`); process.exit(1) }
