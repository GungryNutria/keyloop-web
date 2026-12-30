import { expect, test, type Page } from '@playwright/test'
import type { components } from '../src/api/tipos'
import { fichaDeMaria, fichaDeSofia, type ApiFalsa } from './api-falsa'
import { doc, entrar, revisar, type DocumentosFalsos, type Firma } from './documentos-falsos'

// Spec 048: la ficha, Casa, Solicitudes y Carga al panel usan todo el ancho. API simulada; personas, TAGs, placas y tickets inventados.
// Con CAPTURAS_048=<carpeta> guarda cada pantalla.

const AUTOS = ['Versa gris', 'Aveo rojo', 'Jetta blanco', 'March azul', 'Rio negro', 'Vento plata', 'Mazda 3 rojo', 'Tsuru blanco']
const tickets = (n: number) => Array.from({ length: n }, (_, i) => ({ id: `t${i}`, folio: 140 - i * 7, estado: i === 2 ? 'anulado' : 'vigente', totalCentavos: 30_000 + i * 2_500, creadoEn: `2026-${String(12 - i).padStart(2, '0')}-05T16:00:00.000Z` }))
const CATALOGO = { regimenes: [{ clave: '612', nombre: 'Personas físicas con actividad empresarial', fisica: true, moral: false }], usos: [{ clave: 'G03', nombre: 'Gastos en general', regimenes: ['612'] }] }
const FISCALES = [{ id: 'df1', rfc: 'EEDM800101AA1', razonSocial: 'María Ejemplo Demo', regimenFiscal: '612', cpFiscal: '64000', usoCfdi: 'G03', email: null }]
function maria(api: ApiFalsa, nTags: number, nAutos: number, nTickets: number, x: object = {}) {
  const f = fichaDeMaria()
  const vehiculos = AUTOS.slice(0, nAutos).map((marcaModelo, i) => ({ id: `vm${i + 1}`, marcaModelo, placas: `ABC-${120 + i}`, marbete: null }))
  const tags = Array.from({ length: nTags }, (_, i) => ({ ...(f.tags as object[])[i === 1 ? 1 : 0], ...(i > 1 ? { estadoCobranza: 'OK', suspension: null, mesesAtraso: 0, pagadoHasta: '2026-12' } : {}), id: `tm${i + 1}`, numero: String(10_000_001 + i), vehiculo: { id: vehiculos[i]!.id, descripcion: vehiculos[i]!.marcaModelo, placas: vehiculos[i]!.placas } }))
  api.titulares.set('maria', { ...f, celular: '5555550100', tags, vehiculos, ultimosTickets: tickets(nTickets), ...x } as never)
}
const firma = (clase: Firma['clase'], x: Partial<Firma> = {}): Firma => ({ id: `f-${clase}`, documentoId: `df-${clase}`, clase, titulo: clase === 'reglamento' ? 'Reglamento de residentes' : 'Aviso de privacidad', tipoPersona: 'residente', version: '2026-12-27', firmadoEn: '2026-12-05T17:30:00.000Z', medio: 'caja', paginas: null, alCorriente: true, atendio: { id: 'u1', nombre: 'caja.norte' }, ...x })
const faltan = (d: DocumentosFalsos, api: ApiFalsa) => { api.catalogoFiscal = CATALOGO; d.conFirmas = true; d.documentos = [doc('ine')] }

interface Caso { id?: string; usuario?: string; documentos: boolean; preparar: (d: DocumentosFalsos, api: ApiFalsa) => void; orden: string[] }
const CON = ['TAGs', 'Datos', 'Facturación', 'Documentos', 'Vehículos', 'Últimos tickets']
const CASOS: Record<string, Caso> = {
  '01-ficha': { documentos: true, orden: CON, preparar: (d, api) => { maria(api, 2, 2, 3); faltan(d, api) } },
  '02-muchos': { documentos: true, orden: CON, preparar: (d, api) => { maria(api, 5, 8, 5); faltan(d, api) } },
  '03-por-casa': { documentos: true, orden: CON, preparar: (d, api) => { maria(api, 2, 2, 3); api.modalidad = 'por_unidad'; faltan(d, api) } },
  '04-sin-documentos': { id: 'sofia', documentos: false, orden: ['TAGs', 'Datos', 'Vehículos', 'Últimos tickets'], preparar: (_, api) => { api.titulares.set('sofia', { ...fichaDeSofia(), ultimosTickets: tickets(3) } as never) } },
  '05-apagadas': { documentos: false, orden: ['TAGs', 'Datos', 'Datos fiscales', 'Vehículos', 'Últimos tickets'], preparar: (d, api) => { maria(api, 2, 2, 3, { datosFiscales: FISCALES }); d.habilitado = false } },
  '06-completos': { usuario: 'admin.demo', documentos: true, orden: CON, preparar: (d, api) => { maria(api, 2, 2, 3, { tenencia: 'inquilino' }); faltan(d, api); d.documentos = [doc('ine'), doc('comprobante_domicilio'), doc('contrato_arrendamiento')]; d.firmas = [firma('aviso_privacidad'), firma('reglamento', { medio: 'papel', paginas: 2 })] } },
}
const ANCHOS = [[1920, 950], [1366, 768], [1180, 820], [360, 740]] as const

async function capturar(page: Page, nombre: string) {
  if (!process.env.CAPTURAS_048) return
  const { width, height } = page.viewportSize()!
  if (width !== 1920) await page.setViewportSize({ width, height: Math.min(4_000, height + await page.evaluate(() => { const m = document.querySelector('main')!; return Math.max(0, m.scrollHeight - m.clientHeight, document.documentElement.scrollHeight - innerHeight) })) })
  await page.screenshot({ path: `${process.env.CAPTURAS_048}/${nombre}-${width}.png` })
  await page.setViewportSize({ width, height })
}
const caja = async (page: Page, id: string) => { const b = (await page.locator(`section[aria-labelledby="${id}"]`).boundingBox())!; return { izq: Math.round(b.x), der: Math.round(b.x + b.width), arriba: Math.round(b.y), abajo: Math.round(b.y + b.height), ancho: Math.round(b.width) } }
/** Hasta dónde llega el contenido: el borde derecho de la página, sin su relleno. */
const borde = (page: Page) => page.evaluate(() => { const m = document.querySelector('main')!; return Math.round(m.getBoundingClientRect().left + m.clientWidth - parseFloat(getComputedStyle(m).paddingRight)) })

for (const [caso, { id = 'maria', usuario = 'super.norte', documentos, preparar, orden }] of Object.entries(CASOS)) {
  test(`${caso}: columnas, orden y sin desborde a cada ancho`, async ({ page }) => {
    test.slow()
    await entrar(page, usuario, `/titular/${id}`, preparar)
    for (const [width, height] of ANCHOS) {
      await page.setViewportSize({ width, height })
      await expect(page.locator('#sec-tickets')).toBeVisible()
      if (documentos) await expect(page.locator('#sec-documentos')).toBeVisible()
      // El orden de lectura es el del documento, en todos los anchos.
      expect((await page.locator('main h2').allTextContents()).map((t) => t.replace(/ \(\d+\)$/, '')).filter((t) => CON.includes(t) || t === 'Datos fiscales'), `${width}`).toEqual(orden)
      await revisar(page, `${caso} a ${width}`, 'section[aria-labelledby="sec-documentos"]')
      await capturar(page, caso)
      const [tags, datos, vehiculos, tk, fin] = [await caja(page, 'sec-tags'), await caja(page, 'sec-datos'), await caja(page, 'sec-vehiculos'), await caja(page, 'sec-tickets'), await borde(page)]
      expect(tags.der, `${width}: llega hasta la derecha`).toBe(fin)
      const d = documentos ? await caja(page, 'sec-documentos') : null
      if (width === 360) { expect([datos.izq, vehiculos.izq, tk.izq, ...(d ? [d.izq] : [])].every((x) => x === datos.izq)).toBe(true); continue }
      // La segunda columna empieza a la altura de Datos: Documentos o, sin él, Vehículos. Nunca queda vacía.
      const segunda = d ?? vehiculos
      expect([segunda.arriba, segunda.izq > datos.der], `${width}: segunda columna`).toEqual([datos.arriba, true])
      if (width >= 1280) {
        const tercera = d ? vehiculos : tk
        expect([tercera.arriba, tercera.izq > segunda.der, Math.abs(tercera.der - fin) <= 1], `${width}: tercera columna`).toEqual([datos.arriba, true, true])
        if (d) expect([tk.izq, tk.arriba > vehiculos.abajo]).toEqual([vehiculos.izq, true])
      } else {
        expect(Math.abs(segunda.der - fin) <= 1).toBe(true)
        // Con Documentos, Vehículos y Tickets son la segunda fila; sin él, van juntos en la segunda columna.
        expect(d ? [vehiculos.izq, tk.izq, tk.arriba] : [vehiculos.izq, tk.izq, tk.arriba > vehiculos.abajo]).toEqual(d ? [datos.izq, d.izq, vehiculos.arriba] : [segunda.izq, segunda.izq, true])
      }
      if (width === 1920 && d) expect(d.abajo, 'Documentos se ve completo sin bajar').toBeLessThanOrEqual(950)
    }
  })
}

test('los botones de un documento van a su derecha si la tarjeta mide 480 px o más; si no, debajo', async ({ page }) => {
  await entrar(page, 'admin.demo', '/titular/maria', CASOS['06-completos']!.preparar)
  const ine = page.getByRole('region', { name: 'Documentos' }).getByRole('group').first()
  // Leer la tarjeta y sus botones por separado mezclaba el acomodo de antes y el de después; y bajo 1024 px el menú lateral sale un momento más tarde.
  // Por eso se lee todo de una vez y se espera el valor final.
  // El resultado se alterna de un ancho al siguiente, así que lo que quedó del ancho anterior nunca pasa.
  for (const [width, derecha] of [[1920, true], [1366, false], [1279, true], [1180, false], [700, true], [360, false]] as const) {
    await page.setViewportSize({ width, height: 900 })
    await expect.poll(() => ine.evaluate((e) => {
      const t = e.querySelector('strong')!.getBoundingClientRect(), b = e.querySelector('button')!.getBoundingClientRect()
      return { ventana: innerWidth, ancha: e.closest('section')!.getBoundingClientRect().width >= 480, alLado: b.top < t.bottom }
    }), `${width}`).toEqual({ ventana: width, ancha: derecha, alLado: derecha })
  }
})

test('mientras se leen los documentos, Vehículos no salta de columna', async ({ page }) => {
  await page.setViewportSize({ width: 1366, height: 768 })
  let soltar = () => {}
  const espera = new Promise<void>((ok) => { soltar = ok })
  await entrar(page, 'super.norte', '/')
  await page.route('**/api/v1/titulares/maria/documentos', async (r) => { await espera; await r.fallback() })
  await page.goto('/titular/maria')
  const antes = await caja(page, 'sec-vehiculos')
  soltar()
  await expect(page.locator('#sec-vehiculos')).toBeVisible()
  await expect.poll(async () => (await caja(page, 'sec-vehiculos')).izq).toBe(antes.izq)
})

test('la pestaña Historial mide lo mismo que la ficha', async ({ page }) => {
  await page.setViewportSize({ width: 1920, height: 950 })
  await entrar(page, 'super.norte', '/titular/maria', CASOS['01-ficha']!.preparar)
  const ancho = async () => Math.round((await page.getByRole('tabpanel').boundingBox())!.width)
  const ficha = await ancho()
  await page.getByRole('tab', { name: 'Historial' }).click()
  await expect(page.locator('#panel-historial')).toBeVisible()
  expect(await ancho()).toBe(ficha)
  await revisar(page, 'historial a 1920', '#nada')
  await capturar(page, '07-historial')
})

// --- las otras tres: solo el ancho ---

const LARGO = 'El portón del estacionamiento no reconoció el TAG durante dos semanas y la persona pidió que se le devolviera lo que pagó de más, porque ya había avisado en la administración y nadie le contestó.'
/** Ningún texto corrido pasa de 100 letras por renglón: en ancho completo se perdería el renglón al leer. */
async function renglonesLegibles(page: Page, nombre: string) {
  const malos = await page.evaluate(() => {
    const lienzo = document.createElement('canvas').getContext('2d')!
    return Array.from(document.querySelectorAll<HTMLElement>('main p, main [role=note], main li, main [role=option] *')).filter((e) => e.getClientRects().length > 0 && Array.from(e.childNodes).some((n) => n.nodeType === 3 && n.textContent!.trim().length > 60)).flatMap((e) => {
      const r = document.createRange(); r.selectNodeContents(e)
      const ancho = Math.max(...Array.from(r.getClientRects(), (x) => x.right)) - r.getBoundingClientRect().left
      const c = getComputedStyle(e); lienzo.font = `${c.fontSize} ${c.fontFamily}`
      const letras = Math.round(ancho / (lienzo.measureText(e.textContent!).width / e.textContent!.length))
      return letras > 100 ? [`${letras}: ${e.textContent!.slice(0, 50)}`] : []
    })
  })
  expect(malos, nombre).toEqual([])
}
const mias = { items: [1, 2].map((n): Partial<components['schemas']['SolicitudDto']> => ({ id: `m${n}`, tipo: 'anulacion', estado: n === 1 ? 'pendiente' : 'rechazada', ticketId: 't0', ticketFolio: 100 + n, motivo: LARGO, solicitadaPor: { id: 'u1', nombre: 'caja.norte' }, regresos: [], motivoRechazo: n === 1 ? null : LARGO, resueltaPor: n === 1 ? null : { id: 'u2', nombre: 'super.norte' }, creadaEn: '2026-11-28T15:00:00.000Z' })), pendientes: 1 }
const cambio = (n: number, motivo: string) => ({ tagId: `c${n}`, numero: String(20_000_000 + n), titular: `Titular Prueba ${n}`, motivo, reemplazadoPor: null })
const OTRAS: Record<string, { usuario: string; ruta: string; anchos?: readonly (readonly [number, number])[]; preparar?: (d: DocumentosFalsos, api: ApiFalsa) => void; despues?: (page: Page) => Promise<void>; ultima: (page: Page) => ReturnType<Page['locator']> }> = {
  '10-casa': { usuario: 'super.norte', ruta: '/unidad/u101', preparar: (_, api) => { api.modalidad = 'por_unidad' }, ultima: (p) => p.locator('main section').last() },
  '11-solicitudes': { usuario: 'super.norte', ruta: '/solicitudes', preparar: (_, api) => { api.solicitudesPendientes = 3; api.tipoSolicitud = 'descuento_libre'; api.solicitudDescuento.motivo = LARGO }, ultima: (p) => p.getByRole('region', { name: 'Detalle de la solicitud' }) },
  '12-anulacion': { usuario: 'super.norte', ruta: '/solicitudes', preparar: (_, api) => { api.solicitudesPendientes = 2 }, ultima: (p) => p.getByRole('region', { name: 'Detalle de la solicitud' }) },
  '13-mis-solicitudes': { usuario: 'caja.norte', ruta: '/solicitudes', despues: async (p) => { await p.route(/\/api\/v1\/solicitudes\?.*mias=true/, (r) => r.fulfill({ json: mias })); await p.reload() }, ultima: (p) => p.getByRole('list', { name: 'Mis solicitudes' }) },
  '14-carga': {
    usuario: 'super.norte', ruta: '/carga', anchos: ANCHOS.filter(([w]) => w >= 600), ultima: (p) => p.getByRole('region', { name: 'Historial de cargas' }),
    preparar: (_, api) => { api.entranCarga = Array.from({ length: 12 }, (_x, i) => cambio(i, i < 8 ? 'nuevo' : 'acceso de padres reabierto')); api.salenCarga = Array.from({ length: 6 }, (_x, i) => cambio(20 + i, i < 3 ? 'CANCELADO' : 'ACCESO_PADRES')); api.cargas = [] },
  },
}
for (const [nombre, { usuario, ruta, anchos = ANCHOS, preparar, despues, ultima }] of Object.entries(OTRAS)) {
  test(`${nombre}: llega hasta la derecha, y los textos largos se leen`, async ({ page }) => {
    test.slow()
    await entrar(page, usuario, ruta, preparar)
    await despues?.(page)
    for (const [width, height] of anchos) {
      await page.setViewportSize({ width, height })
      await expect(ultima(page)).toBeVisible()
      await revisar(page, `${nombre} a ${width}`, '#nada')
      await capturar(page, nombre)
      const b = (await ultima(page).boundingBox())!
      expect(Math.abs(b.x + b.width - await borde(page)), `${width}`).toBeLessThan(2)
      await renglonesLegibles(page, `${width}`)
    }
  })
}

test('Configuración, Privadas: ya no se captura nada para los reglamentos (llevan el nombre de la privada)', async ({ page }) => {
  await entrar(page, 'admin.demo', '/configuracion/privadas')
  await expect(page.getByRole('heading', { name: /^Privadas/ })).toBeVisible()
  await expect(page.getByRole('region', { name: /^Datos para los reglamentos/ })).toHaveCount(0)
  await expect(page.getByText(/fraccionamiento/i)).toHaveCount(0)
})

test('con una API que todavía espera el fraccionamiento o las casetas, el reglamento no manda a capturarlos', async ({ page }) => {
  await entrar(page, 'admin.demo', '/titular/maria/documentos', (d, api) => { faltan(d, api); d.faltanDatos = ['fraccionamientoNombre', 'casetaVisitas', 'asociacionColonos']; d.firmas = [firma('aviso_privacidad')] })
  const r = page.getByRole('group', { name: 'Reglamento', exact: true })
  for (const [width, height] of ANCHOS) {
    await page.setViewportSize({ width, height })
    await expect(r).toContainText('Falta actualizar el sistema. No es un dato que se capture aquí.')
    await expect(r.getByRole('link')).toHaveCount(0)
    await revisar(page, `api anterior a ${width}`)
    await capturar(page, '21-api-anterior')
  }
})
