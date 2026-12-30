// Lo común de las capturas de las SPEC 050 (F2) y 051: la API simulada de e2e, la ancla del alta con sus firmas y la vuelta por tamaños.
import { chromium } from '@playwright/test'
import { AnclasFalsas } from '../../../e2e/altas-en-espera-falsas.ts'
import { ApiFalsa, CONTRASENA, fichaDeMaria } from '../../../e2e/api-falsa.ts'
import { doc, DocumentosFalsos } from '../../../e2e/documentos-falsos.ts'

const AHORA = Date.parse('2026-12-29T17:40:00.000Z')
const EN_30_MIN = new Date(AHORA + 30 * 60_000).toISOString()

export const ALTA = '5a0c2f1e-0000-4000-8000-000000000050'
const D = (x = {}) => ({ nombre: 'María Ejemplo', celular: '5555550100', correo: '', tenencia: 'propietario', razonSocial: '', puesto: '', escuela: '', alumno: '', nivel: '', dependenciaMotivo: '', nota: '', ...x })
export const BORRADOR = (x = {}) => ({ tipo: 'residente', unidad: { id: 'u102', clave: 'UNO-A-102' }, vehiculos: [{ marcaModelo: 'Nissan Versa', placas: 'ABC-123-D' }], tags: [{ numero: '10000881', vehiculo: '0' }], fiscales: null, altaId: ALTA, ...x, d: D(x.d) })
export const INQUILINO = BORRADOR({ d: { tenencia: 'inquilino' } })
export const PROVEEDOR = BORRADOR({ tipo: 'proveedor', unidad: null, d: { nombre: 'Transportes Demo', tenencia: '' } })
export const ESCOLAR = BORRADOR({ tipo: 'escolar', unidad: null, d: { nombre: 'Laura Ejemplo', tenencia: '', puesto: 'padre', alumno: 'Diego Ejemplo', nivel: 'primaria' } })
export const VISITA = BORRADOR({ tipo: 'visita_programada', unidad: null, d: { nombre: 'Visita Demo', tenencia: '' } })
export const INE = doc('ine', { subidoEn: '2026-12-29T17:28:00.000Z' })
export const COMP = doc('comprobante_domicilio', { origen: 'pdf', paginas: null, subidoEn: '2026-12-29T17:29:00.000Z' })
export const firma = (clase, x = {}) => ({ id: `f-${clase}`, documentoId: `df-${clase}`, clase, titulo: clase === 'reglamento' ? 'Reglamento de residentes' : 'Aviso de privacidad', tipoPersona: 'residente', version: '2026-12-27', firmadoEn: clase === 'reglamento' ? '2026-12-29T17:36:00.000Z' : '2026-12-29T17:34:00.000Z', medio: 'caja', paginas: 3, atendio: { id: 'u1', nombre: 'caja.norte' }, alCorriente: true, ...x })
export const boton = (page, name) => page.getByRole('button', { name, exact: true })
export const texto = (page) => page.getByRole('region', { name: /^Texto de/ })
/** Una rúbrica inventada. */
export async function rubrica(page) {
  const c = await page.getByRole('img', { name: /^Recuadro para firmar/ }).boundingBox()
  await page.mouse.move(c.x + c.width * 0.22, c.y + c.height * 0.55)
  await page.mouse.down()
  for (let i = 0; i < 70; i++) await page.mouse.move(c.x + c.width * (0.22 + 0.5 * (i / 69)), c.y + c.height * (0.52 + 0.24 * Math.sin(i / 3.4) * (1 - i / 95)))
  await page.mouse.up()
}

const TRES = [[1366, 768], [1180, 820], [360, 740]]
/** Entra a la caja con la API simulada; regresa lo que se puede mover durante la captura. */
export async function preparar(page, c) {
  const b = c.b ?? BORRADOR()
  const api = new ApiFalsa()
  api.solicitudesPendientes = 0
  const residente = b.tipo === 'residente'
  api.titulares.set(ALTA, { ...fichaDeMaria(), tipo: b.tipo, tenencia: residente ? b.d.tenencia : null, nombre: b.d.nombre })
  const docs = new DocumentosFalsos(api)
  docs.conFirmas = true
  docs.conCelular = true
  docs.impreso = { nombre: c.impresoNombre ?? b.d.nombre, domicilio: residente ? 'Calle Uno, edificio Torre A, int. 102, Demo Norte' : null }
  const suyo = { proveedor: 'Reglamento de proveedores', escolar: 'Reglamento escolar' }[b.tipo]
  docs.firmas = (c.docs?.firmas ?? []).map((f) => ({ ...f, tipoPersona: b.tipo, ...(suyo && f.clase === 'reglamento' ? { titulo: suyo } : {}) }))
  docs.impresos = c.docs?.impresos ?? {}
  const pendientes = docs.pendientes.bind(docs)
  docs.pendientes = (t) => pendientes(t).map((p) => ({ ...p, borrador: false }))
  const firmar = docs.firmar.bind(docs)
  docs.firmar = (clase, t, ...x) => { firmar(clase, t, ...x); docs.firmas = docs.firmas.map((f) => ({ ...f, firmadoEn: f.firmadoEn.replace(/^2026-12-05T17:30/, '2026-12-29T17:41') })) }
  const anclas = new AnclasFalsas()
  anclas.apagada = !!c.apagada
  anclas.anclas.set(ALTA, { tipo: b.tipo, tenencia: b.d.tenencia || null, documentos: residente ? (c.docs?.documentos ?? [INE, COMP]) : [], vencida: false })
  const lista = anclas.lista.bind(anclas)
  anclas.lista = (id) => { const { firmas, firmasPendientes, enlaceFirma } = docs.lista(id); return { ...lista(id), firmas, firmasPendientes, enlaceFirma } }
  await api.instalar(page)
  await docs.instalar(page)
  // El código de la firma en el celular, con el reloj ficticio de la página.
  docs.enlace = () => { const c = docs.codigos.at(-1); return c?.vivo ? { id: c.id, venceEn: EN_30_MIN, abiertoEn: c.abiertoEn, por: { id: 'u1', nombre: 'caja.norte' } } : null }
  await page.route(/\/api\/v1\/titulares\/[^/]+\/enlaces-firma$/, (r) => {
    docs.codigos.forEach((x) => { x.vivo = false })
    if (r.request().method() === 'DELETE') return r.fulfill({ status: 204 })
    const id = `e${docs.codigos.length + 1}`
    const token = `inventado-${id}-`.padEnd(43, 'Ab_9')
    docs.codigos.push({ id, token, vivo: true, abiertoEn: null })
    return r.fulfill({ status: 201, contentType: 'application/json', body: JSON.stringify({ id, token, venceEn: EN_30_MIN, documentos: docs.pendientes(b.tipo).map(({ clase, titulo }) => ({ clase, titulo })) }) })
  })
  await anclas.instalar(page)
  await c.antes?.(page)
  await page.goto('/entrar')
  await page.getByLabel('Usuario').fill('caja.norte')
  await page.getByLabel('Contraseña').fill(CONTRASENA)
  await page.getByRole('button', { name: /^Entrar/ }).click()
  await page.waitForURL('/')
  return { api, docs, anclas, b }
}

export async function aLaPantalla(page, c, b) {
  if (c.ruta) return page.goto(c.ruta)
  await page.evaluate(([b, cobro]) => {
    const { d } = b
    const alta = { nombre: d.nombre, titular: { tipo: b.tipo, nombre: d.nombre, celular: d.celular, tenencia: d.tenencia, unidadId: b.unidad?.id, documentosAlta: b.altaId }, vehiculos: b.vehiculos, tags: [{ numero: '10000881', vehiculoIndice: 0 }], borrador: b }
    history.replaceState({ usr: cobro ? { alta } : { restaurar: b }, key: 'm', idx: 0 }, '', cobro ? '/alta/cobrar' : '/alta')
  }, [b, !!c.cobro])
  await page.reload()
  await page.locator('main h1').waitFor()
  await page.waitForTimeout(700)
  if (c.cobro) {
    await page.getByRole('group', { name: /^Método/ }).getByRole('button', { name: 'Efectivo', exact: true }).click()
    await page.getByRole('button', { name: /^Confirmar/ }).last().click()
    await page.getByRole('button', { name: /^Volver a (Firmas|Documentos)$/ }).first().waitFor()
  }
}

/** Mide desborde y botones chicos, alarga la ventana si hace falta y guarda. */
export async function retratar(page, c, [width, height], ruta, nombre) {
  await page.waitForTimeout(400)
  const enDialogo = !!(await page.locator('[role=dialog]').count())
  if (!enDialogo && !c.foco) await page.evaluate(() => document.activeElement?.blur())
  const r = await page.evaluate(() => ({
    desborde: [document.documentElement, document.querySelector('main')].filter(Boolean).map((e) => e.scrollWidth - e.clientWidth),
    chicos: innerWidth > 1023 ? [] : [...document.querySelectorAll('main button, [role=dialog] button, main a')].filter((b) => b.offsetParent && b.getBoundingClientRect().height < 43.5).map((b) => `${b.textContent.trim()} ${Math.round(b.getBoundingClientRect().height)}`),
  }))
  console.log(nombre, JSON.stringify(r))
  const crece = enDialogo || c.cobro ? 0 : Math.max(0, await page.evaluate(() => Math.max(document.documentElement.scrollHeight - innerHeight, ...[...document.querySelectorAll('main, [data-crece]')].map((m) => m.scrollHeight - m.clientHeight))))
  if (crece > 0) { await page.setViewportSize({ width, height: height + crece }); await page.waitForTimeout(200) }
  await page.screenshot({ path: `${ruta}/${nombre}.png` })
}

export async function correr(ruta, puerto, casos, tamanos = TRES) {
  const filtro = new RegExp(process.argv[2] ?? '')
  const navegador = await chromium.launch()
  for (const [caso, c] of Object.entries(casos)) {
    for (const [width, height] of c.tamanos ?? tamanos) {
      const nombre = `${caso}-${width === 1180 ? 'ipad' : width}`
      if (!filtro.test(nombre)) continue
      const movil = width === 360
      const ctx = await navegador.newContext({ baseURL: `http://localhost:${puerto}`, viewport: { width, height }, deviceScaleFactor: movil ? 2 : 1, isMobile: movil, hasTouch: width !== 1366, locale: 'es-MX', timezoneId: 'America/Monterrey', reducedMotion: 'reduce' })
      const page = await ctx.newPage()
      page.setDefaultTimeout(12_000)
      page.on('pageerror', (e) => { console.log('ERROR', nombre, String(e).slice(0, 300)); process.exitCode = 1 })
      try {
        await page.clock.install({ time: AHORA })
        await page.addInitScript((m) => { window.MAQUETA = m }, { paso: c.paso, caido: c.caido, horas: c.horas, vencieron: c.vencieron, ...c.maqueta })
        if (c.publica) await c.publica(page)
        else {
          const escena = await preparar(page, c)
          await aLaPantalla(page, c, escena.b)
          await c.hacer?.(page, escena)
        }
        await retratar(page, c, [width, height], ruta, nombre)
      } catch (e) {
        console.log('FALLO', nombre, String(e).slice(0, 500)); process.exitCode = 1
        await page.screenshot({ path: `${process.env.FALLOS ?? '/tmp'}/fallo-${nombre}.png` }).catch(() => {})
      }
      await ctx.close()
    }
  }
  await navegador.close()
}
