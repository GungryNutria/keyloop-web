import type { Page, Route } from '@playwright/test'
import type { components } from '../src/api/tipos'

// API simulada del portal del residente (spec 020, F1) con la forma del contrato de keyloop-api. Datos 100 % ficticios
// (Demo Norte, cobra por TAG; corte el 25). La "cookie" de sesión es el estado `sesion` de esta clase: el navegador no la ve.

type S = components['schemas']
type Titular = S['TitularBreveDto']

export const CONTRASENA_R = 'Clave-demo-1'
export const CELULARES = {
  ana: '5512345678', // ya tiene contraseña
  nuevo: '5511112222', // primera vez: código por WhatsApp
  dos: '5533334444', // está en dos fichas: elige titular
  ajeno: '5587654321', // no registrado
} as const
export const CODIGO = '482193'

const NORTE = { id: 'p1', nombre: 'Demo Norte' }
const T_ANA: Titular = { id: '0b8f1a52-1111-4111-8111-111111111111', nombre: 'Ana López Ruiz', privada: NORTE, unidad: 'CN-031' }
const T_ANA_SUR: Titular = { id: '0b8f1a52-2222-4222-8222-222222222222', nombre: 'Ana López Ruiz', privada: { id: 'p2', nombre: 'Demo Sur' }, unidad: 'SR-210' }

const tag = (id: string, numero: string, estadoCobranza: S['TagResidenteDto']['estadoCobranza'], extra: Partial<S['TagResidenteDto']> = {}): S['TagResidenteDto'] => ({
  id, numero, estadoCobranza, suspension: null, estadoAdmin: 'activo', pagadoHasta: null, venceEl: null, suspendeEl: null, suspendido: null, sinCobro: false, vehiculo: null, ...extra,
})

export const TAGS: S['TagResidenteDto'][] = [
  tag('a1111111-0000-4000-8000-000000000001', '00027781', 'SUSPENDER', { suspension: 'SUSPENDIDO', pagadoHasta: '2026-09', vehiculo: { id: 'v1', marcaModelo: 'Honda Fit', placas: 'HFT-005' } }),
  tag('a1111111-0000-4000-8000-000000000002', '00042210', 'MOROSO', { pagadoHasta: '2026-11', suspendeEl: '2026-12-26', vehiculo: { id: 'v2', marcaModelo: 'Chevrolet Aveo', placas: 'XYZ-456' } }),
  tag('a1111111-0000-4000-8000-000000000003', '00051290', 'OK', { pagadoHasta: '2027-04', vehiculo: { id: 'v3', marcaModelo: 'Nissan Versa', placas: 'ABC-123' } }),
  tag('a1111111-0000-4000-8000-000000000004', '00031102', 'SUSPENDER', { pagadoHasta: '2026-09', suspendido: { desde: '2026-10', vigente: true, adeudoPrevio: null, pagadoHasta: '2026-09' }, vehiculo: { id: 'v4', marcaModelo: 'Mazda 3', placas: 'MZD-221' } }),
]

const concepto = (t: S['TagResidenteDto'], desdeMes: string, hastaMes: string, meses: number, estadoCobranza: S['ConceptoAdeudoDto']['estadoCobranza'], ultimoDiaPago: string | null): S['ConceptoAdeudoDto'] => ({
  tipo: 'mensual', tagId: t.id, numero: t.numero, unidad: null, desdeMes, hastaMes, meses, estadoCobranza, ultimoDiaPago, precioUnitarioCentavos: 30000, importeCentavos: 30000 * meses,
})

export const ADEUDO: S['AdeudoResidenteDto'] = {
  conceptos: [concepto(TAGS[0]!, '2026-10', '2026-12', 3, 'SUSPENDER', null), concepto(TAGS[1]!, '2026-12', '2026-12', 1, 'MOROSO', '2026-12-25')],
  subtotalCentavos: 120000, ivaCentavos: 0, totalCentavos: 120000,
}

const METODOS = ['efectivo', 'tarjeta', 'transferencia'] as const
export const TICKETS: S['TicketResidenteDto'][] = Array.from({ length: 23 }, (_, i) => ({
  id: `c2222222-0000-4000-8000-${String(i + 1).padStart(12, '0')}`,
  folio: 1342 - i * 7,
  estado: i === 3 ? 'anulado' : 'vigente',
  fecha: new Date(Date.UTC(2026, 10, 15 - (i % 15), 17, 30) - Math.floor(i / 15) * 30 * 86_400_000).toISOString(),
  // Spec 025 (frame 17): el primero es un pago SPEI, con su cargo por servicio aparte.
  metodo: i === 0 ? 'en_linea' : METODOS[i % 3]!,
  medio: i === 0 ? 'spei' : null,
  totalCentavos: i === 1 ? 330000 : 30000,
  cargoServicioCentavos: i === 0 ? 600 : 0,
}))

const VEHICULOS: S['VehiculoResidenteDto'][] = [
  { id: 'd3333333-0000-4000-8000-000000000001', marcaModelo: 'Honda Fit', placas: 'HFT-005', marbete: { folio: 'M-20931' }, tags: [{ id: TAGS[0]!.id, numero: TAGS[0]!.numero }] },
  { id: 'd3333333-0000-4000-8000-000000000002', marcaModelo: 'Chevrolet Aveo', placas: null, marbete: { folio: 'M-20932' }, tags: [{ id: TAGS[1]!.id, numero: TAGS[1]!.numero }] },
  { id: 'd3333333-0000-4000-8000-000000000003', marcaModelo: 'Nissan Versa', placas: 'ABC-123', marbete: { folio: 'M-20118' }, tags: [{ id: TAGS[2]!.id, numero: TAGS[2]!.numero }] },
]

const PDF = '%PDF-1.4\n1 0 obj<<>>endobj\ntrailer<<>>\n%%EOF'

/**
 * Spec 025 (T-2, como keyloop-api@2e58ee8): la vista previa del Pagar por SPEI. El 0002 7781 debe oct y nov y le toca dic; el 0004 2210
 * solo dic. Cada TAG trae en su último renglón la oferta de anualidad (`opcionAnual`, 12 meses sin promo; con las vencidas, «vencidas +
 * anualidad»). Los totales son del primer pago de `division`; el cargo por servicio es de $6.00 por pago.
 */
type Renglon = S['RenglonAPagarDto']
const PRECIO = 30000
const CARGO = 600
const renglon = (t: S['TagResidenteDto'], situacion: 'debe' | 'por_vencer', desdeMes: string, hastaMes: string, meses: number, estadoCobranza: Renglon['estadoCobranza'], fechaLimite: string | null, extra: Partial<Renglon> = {}): Renglon => ({
  tipo: 'mensual', situacion, estadoCobranza, tagId: t.id, numero: t.numero, unidad: null, desdeMes, hastaMes, meses, precioUnitarioCentavos: PRECIO, importeCentavos: PRECIO * meses, fechaLimite,
  tagsIncluidos: null, pago: 1, opcionAnual: null, ...extra,
})
const oferta = (elegida: boolean, vencidas: { desde: string; meses: number } | null): NonNullable<Renglon['opcionAnual']> => ({
  elegida, vencidas, desde: '2026-12', hasta: '2027-11', importeCentavos: 12 * PRECIO + (vencidas ? vencidas.meses * PRECIO : 0), vencidasCentavos: vencidas ? vencidas.meses * PRECIO : 0,
})
const VENCIDAS_1 = { desde: '2026-10', meses: 2 }

/** Los renglones de un TAG según vaya en mensualidad o en anualidad. */
function renglonesDe(t: S['TagResidenteDto'], anual: boolean): Renglon[] {
  const debe = t === TAGS[0]
  const estado = debe ? 'SUSPENDER' : 'MOROSO'
  const vencidas = debe ? [renglon(t, 'debe', '2026-10', '2026-11', 2, estado, null)] : []
  if (!anual) return [...vencidas, renglon(t, 'por_vencer', '2026-12', '2026-12', 1, estado, '2026-12-25', { opcionAnual: oferta(false, debe ? VENCIDAS_1 : null) })]
  return [...vencidas, renglon(t, 'por_vencer', '2026-12', '2027-11', 12, estado, null, { tipo: 'anual', opcionAnual: oferta(true, debe ? VENCIDAS_1 : null) })]
}

/** La vista previa para una selección de anualidades (sin tope: todo va en un pago). */
export function vistaPara(anual: readonly string[]): S['APagarDto'] {
  const renglones = [TAGS[0]!, TAGS[1]!].flatMap((t) => renglonesDe(t, anual.includes(t.id)))
  const total = renglones.reduce((n, r) => n + r.importeCentavos, 0)
  return {
    variante: 'debe', medio: 'spei', periodo: '2026-12', renglones, subtotalCentavos: total, ivaCentavos: 0, totalCentavos: total, cargoServicioCentavos: CARGO,
    importeCentavos: total + CARGO, pagoEnCurso: null,
    division: [{ numero: 1, tagIds: [TAGS[0]!.id, TAGS[1]!.id], anual: [...anual], cuotaCasa: false, totalCentavos: total, cargoServicioCentavos: CARGO, importeCentavos: total + CARGO }],
  }
}

/**
 * Pago dividido (frame 06, Q1-A): con los dos TAGs en anualidad y precio alto la selección pasa de $30,000. El pago 1 lleva al 0002 7781
 * (vencidas + anualidad) y el 2 al 0004 2210; `numeroInicial` 2 es la división ya empezada (Q-3 B: el servidor guarda la elección).
 */
export function vistaDividida(numeroInicial: 1 | 2 = 1): S['APagarDto'] {
  const caro = (r: Renglon, pago: number): Renglon => ({ ...r, precioUnitarioCentavos: r.precioUnitarioCentavos * 6, importeCentavos: r.importeCentavos * 6, pago,
    opcionAnual: r.opcionAnual && { ...r.opcionAnual, importeCentavos: r.opcionAnual.importeCentavos * 6, vencidasCentavos: r.opcionAnual.vencidasCentavos * 6 } })
  const uno = renglonesDe(TAGS[0]!, true).map((r) => caro(r, 1))
  const dos = renglonesDe(TAGS[1]!, true).map((r) => caro(r, 2))
  const suma = (rs: Renglon[]) => rs.reduce((n, r) => n + r.importeCentavos, 0)
  const grupo = (numero: number, t: S['TagResidenteDto'], rs: Renglon[]) => ({ numero, tagIds: [t.id], anual: [t.id], cuotaCasa: false, totalCentavos: suma(rs), cargoServicioCentavos: CARGO, importeCentavos: suma(rs) + CARGO })
  const division = numeroInicial === 1 ? [grupo(1, TAGS[0]!, uno), grupo(2, TAGS[1]!, dos)] : [grupo(2, TAGS[1]!, dos)]
  const renglones = numeroInicial === 1 ? [...uno, ...dos] : dos
  const primero = division[0]!
  return {
    variante: 'debe', medio: 'spei', periodo: '2026-12', renglones, subtotalCentavos: primero.totalCentavos, ivaCentavos: 0, totalCentavos: primero.totalCentavos,
    cargoServicioCentavos: CARGO, importeCentavos: primero.importeCentavos, pagoEnCurso: null, division,
  }
}

/** La vista sin anualidad de la dividida (`?sinAnual=true`): los mismos TAGs, en mensualidad y con el precio alto. */
export function vistaDivididaSinAnual(): S['APagarDto'] {
  const v = vistaPara([])
  const renglones = v.renglones.map((r) => ({ ...r, precioUnitarioCentavos: r.precioUnitarioCentavos * 6, importeCentavos: r.importeCentavos * 6,
    opcionAnual: r.opcionAnual && { ...r.opcionAnual, importeCentavos: r.opcionAnual.importeCentavos * 6, vencidasCentavos: r.opcionAnual.vencidasCentavos * 6 } }))
  const total = renglones.reduce((n, r) => n + r.importeCentavos, 0)
  return { ...v, renglones, subtotalCentavos: total, totalCentavos: total, importeCentavos: total + 600, division: [{ ...v.division[0]!, totalCentavos: total, importeCentavos: total + 600 }] }
}

/** Frame 04 (Q3-A): al corriente, adelanta el mes o paga el año del 0004 2210 (variante `al_corriente`, sin vencidas). */
export function vistaAdelanto(anual: readonly string[]): S['APagarDto'] {
  const t = TAGS[1]!
  const enAnual = anual.includes(t.id)
  const r = enAnual
    ? renglon(t, 'por_vencer', '2026-12', '2027-11', 12, 'OK', null, { tipo: 'anual', opcionAnual: oferta(true, null) })
    : renglon(t, 'por_vencer', '2026-12', '2026-12', 1, 'OK', null, { opcionAnual: oferta(false, null) })
  const total = r.importeCentavos
  return {
    variante: 'al_corriente', medio: 'spei', periodo: '2026-12', renglones: [r], subtotalCentavos: total, ivaCentavos: 0, totalCentavos: total, cargoServicioCentavos: CARGO,
    importeCentavos: total + CARGO, pagoEnCurso: null,
    division: [{ numero: 1, tagIds: [t.id], anual: [...anual], cuotaCasa: false, totalCentavos: total, cargoServicioCentavos: CARGO, importeCentavos: total + CARGO }],
  }
}

/** Frame 05: privada que cobra por casa. Un renglón `cuota_unidad`, sin oferta de anualidad. */
export function vistaPorCasa(): S['APagarDto'] {
  const r: Renglon = {
    tipo: 'cuota_unidad', situacion: 'por_vencer', estadoCobranza: 'OK', tagId: null, numero: null, unidad: 'CN-031', desdeMes: '2026-12', hastaMes: '2026-12', meses: 1,
    precioUnitarioCentavos: 60000, importeCentavos: 60000, fechaLimite: '2026-12-25', tagsIncluidos: 2, pago: 1, opcionAnual: null,
  }
  return {
    variante: 'por_vencer', medio: 'spei', periodo: '2026-12', renglones: [r], subtotalCentavos: 60000, ivaCentavos: 0, totalCentavos: 60000, cargoServicioCentavos: CARGO,
    importeCentavos: 60600, pagoEnCurso: null,
    division: [{ numero: 1, tagIds: [], anual: [], cuotaCasa: true, totalCentavos: 60000, cargoServicioCentavos: CARGO, importeCentavos: 60600 }],
  }
}

export const A_PAGAR: S['APagarDto'] = vistaPara([])

/** Spec 025: el pago SPEI de la API simulada (CLABE de InnovAccess, referencia y convenio de BBVA de ejemplo). */
export const PAGO_ID = 'e4444444-0000-4000-8000-000000000001'
export const CLABE = '012180001234567897'
export const REFERENCIA = '00001234567890123456'
export const CONVENIO = '1234567'
type EstadoPago = S['PagoEnLineaDto']['estado']
const ABIERTOS: readonly EstadoPago[] = ['creando', 'pendiente']

export class ResidenteFalso {
  /** Celular con sesión abierta (la cookie HttpOnly del residente), o null. */
  sesion: string | null = null
  titularActivo: string | null = null
  conContrasena = new Set<string>([CELULARES.ana, CELULARES.dos])
  intentos = 3
  tenencia: 'propietario' | 'inquilino' | null = null
  vehiculos = structuredClone(VEHICULOS)
  /** Para probar el error por bloque: el adeudo responde 500 una vez. */
  fallarAdeudo = false
  /**
   * Spec 031: `ninguno` = `CODIGO_MODO=ninguno` de keyloop-api (primera vez con `crear`, `recuperacion: 'caja'` y 404 en las rutas con
   * código). Por omisión, con código, como siempre: ahí `acceso/crear` es 404 y `acceso/celular` no agrega `recuperacion`.
   */
  modo: 'whatsapp' | 'ninguno' = 'whatsapp'
  /** Spec 031: la contraseña de cada cuenta si no es `CONTRASENA_R` (la que creó o cambió en la prueba). */
  contrasenas = new Map<string, string>()
  /** Spec 031: el error de la siguiente llamada a `METODO /ruta` (una vez): [estado, código, mensaje, extra]. */
  fallas = new Map<string, [number, string, string, object?]>()
  /** Cuándo se mandó el último código a cada celular: la API pide 60 s entre uno y otro. */
  enviados = new Map<string, number>()
  /** Cuerpos con campos de más (la API los rechaza con forbidNonWhitelisted). Las pruebas exigen que quede vacío. */
  cuerposDeMas: string[] = []
  /** Spec 021: si acepta avisos por WhatsApp (GET/PUT /residente/avisos). */
  aceptaAvisos = true
  /**
   * Spec 023: versión vigente del aviso en la API (copia de `AVISO_PRIVACIDAD_VIGENTE` de keyloop-api, igual a la última línea de
   * src/residente/aviso-privacidad/versiones.ts) y quién la aceptó (las cuentas de siempre ya la aceptaron).
   */
  avisoVigente = { version: '2026-12-29', sha256: 'befd0db79bc6455b4b85a7323ec482d478ba4ef05cafa30c4d2595fda364160e' }
  avisoAceptado = new Set<string>([CELULARES.ana, CELULARES.dos])
  /**
   * Spec 025 (T-5, como keyloop-api #104): los términos y condiciones vigentes (copia de `TERMINOS_VIGENTES` de keyloop-api, igual a la
   * última línea de src/residente/terminos/versiones.ts) y quién los aceptó.
   */
  terminosCondiciones = { version: '2026-12-29', sha256: '4a77726db7ca5e47bece4befcba7f955d1aa217676452b31e6ca716c3e603b3c' }
  terminosAceptados = new Set<string>([CELULARES.ana, CELULARES.dos])
  /** Lo que pidió cada llamada, para revisar el contrato (credenciales y cuerpos). */
  llamadas: { metodo: string; ruta: string; cuerpo: unknown }[] = []
  /** Spec 020 F2 (T-2b): `privada.pagosEnLinea` de `GET /inicio` (apagado por omisión, como la F1). */
  pagosEnLinea = false
  /** Spec 055: nadie ha pagado en línea; todos los tickets son de la caja. */
  soloPagosEnCaja = false
  /**
   * `GET /pagos/a-pagar`: la vista previa por selección (`vistaPara`), una fija (p. ej. la dividida) o [estado, código, mensaje] para
   * sus 422. Con un pago abierto (`enCurso`) la API manda `pagoEnCurso` y nada que elegir.
   */
  aPagar: S['APagarDto'] | [number, string, string] | null = null
  /** Si se pide con alguna anualidad, la vista previa responde este error (p. ej. 422 `ANUALIDAD_NO_DISPONIBLE`). */
  rechazarAnual: [number, string, string] | null = null
  /** Otra vista por selección en lugar de `vistaPara` (p. ej. `vistaAdelanto`). */
  vistaPor: ((anual: readonly string[]) => S['APagarDto']) | null = null
  /** La respuesta a `?sinAnual=true` cuando `aPagar` es fija (por omisión, `vistaPara([])`). */
  aPagarSinAnual: S['APagarDto'] | null = null
  /** Si hay una referencia abierta (tras el POST, hasta cancelarla o que cambie de estado). */
  enCurso = false
  /** Cada `anual` de `GET a-pagar` (null: sin `anual` ni `sinAnual`; []: `sinAnual`). */
  selecciones: (string[] | null)[] = []
  /** El cuerpo de cada `POST /residente/pagos`. */
  cuerposDePago: unknown[] = []
  /** Los TAGs de un pago que ya se vio `aplicado`: Inicio los da al corriente, como la API tras aplicarlo. */
  pagados = new Set<string>()
  /**
   * Como la API, cada POST tras una referencia cerrada crea otro pago, con otro id y pendiente; los cerrados conservan el suyo. `pagoId`
   * es el del último pago y `ultimoVisto`, lo último que se respondió de él.
   */
  pagoId: string = PAGO_ID
  private cerrados = new Map<string, S['PagoEnLineaDto']>()
  private ultimoVisto: S['PagoEnLineaDto'] | null = null
  /** Lo que creó el último POST: importe, división y conceptos. */
  private creado: { vista: S['APagarDto']; anual: string[] } | null = null
  /**
   * Spec 020 F2 (como keyloop-api@4ba31bc): cómo responde `POST /residente/pagos`. Por omisión crea el pago por el total de la vista
   * previa y con la URL de Openpay del sandbox; `error` = [estado, código, mensaje]; `motivo`: el de `GET /pagos/:id` al devolverlo.
   */
  pagar: { error?: [number, string, string]; motivo?: string | null; recibidoCentavos?: number; recibidoEn?: string; aDevolverCentavos?: number; claveRastreo?: string | null; convenio?: string | null; medio?: 'spei' | 'tarjeta' } = {}
  /** Los estados que va devolviendo `GET /residente/pagos/:id`, uno por consulta; el último se queda. */
  estadosDelPago: EstadoPago[] = ['pendiente']
  /** Cuántos `POST /residente/pagos` se cortan por la red (sin respuesta) antes de responder: R2, la llave se reutiliza. */
  cortarPagos = 0
  /** La `Idempotency-Key` de cada `POST /residente/pagos`. */
  llavesDePago: (string | undefined)[] = []

  private contrasenaDe(celular: string): string {
    return this.contrasenas.get(celular) ?? CONTRASENA_R
  }

  private titularesDe(celular: string): Titular[] {
    return celular === CELULARES.dos ? [T_ANA, T_ANA_SUR] : [T_ANA]
  }

  private yo(): S['YoDto'] {
    return {
      celular: this.sesion!, titulares: this.titularesDe(this.sesion!), titularActivoId: this.titularActivo,
      avisoPrivacidad: { vigente: this.avisoVigente.version, aceptado: this.avisoAceptado.has(this.sesion!) },
      terminos: { vigente: this.terminosCondiciones.version, aceptado: this.terminosAceptados.has(this.sesion!) },
    }
  }

  private abrir(celular: string): S['SesionResidenteDto'] {
    this.sesion = celular
    const ts = this.titularesDe(celular)
    this.titularActivo = ts.length === 1 ? ts[0]!.id : null
    // Canal web: sin token en el cuerpo (va en la cookie).
    return { ...this.yo(), requiereElegirTitular: this.titularActivo === null }
  }

  async instalar(page: Page) {
    await page.route('**/api/v1/residente/**', (route) => this.responder(route))
  }

  private async responder(route: Route) {
    const req = route.request()
    const url = new URL(req.url())
    const ruta = url.pathname.replace('/api/v1/residente', '')
    const metodo = req.method()
    const cuerpo = (req.postDataJSON() ?? {}) as Record<string, string>
    this.llamadas.push({ metodo, ruta, cuerpo })
    const json = (status: number, body: unknown) => route.fulfill({ status, contentType: 'application/json', body: JSON.stringify(body) })
    const error = (status: number, codigo: string, mensaje: string, extra: object = {}) => json(status, { codigo, mensaje, ...extra })
    const NO_AUT = () => error(401, 'NO_AUTENTICADO', 'Inicia sesión para continuar.')

    const falla = this.fallas.get(`${metodo} ${ruta}`)
    if (falla) {
      this.fallas.delete(`${metodo} ${ruta}`)
      return error(...falla)
    }

    // Entrada (públicas)
    const conCodigo = ['/acceso/codigo', '/acceso/verificar', '/acceso/contrasena']
    if (metodo === 'POST' && (this.modo === 'ninguno' ? conCodigo.includes(ruta) : ruta === '/acceso/crear')) return error(404, 'NO_ENCONTRADO', 'No se encontró lo que buscas.')
    if (metodo === 'POST' && ruta === '/acceso/celular') {
      const c = cuerpo.celular!
      if (!/^\d{10}$/.test(c)) return error(400, 'VALIDACION', 'Hay datos inválidos en la solicitud.', { campos: [{ campo: 'celular', codigo: 'invalido', mensaje: 'Escribe tu celular a 10 dígitos.' }] })
      if (c === CELULARES.ajeno) return json(200, { siguiente: 'no_registrado' })
      if (this.conContrasena.has(c)) return json(200, this.modo === 'ninguno' ? { siguiente: 'contrasena', recuperacion: 'caja' } : { siguiente: 'contrasena' })
      if (this.modo === 'ninguno') return json(200, { siguiente: 'crear' })
      this.enviados.set(c, Date.now())
      return json(200, { siguiente: 'codigo', celularEnmascarado: '••• ••• 2222', reenviarEnSegundos: 60, venceEnSegundos: 600 })
    }
    if (metodo === 'POST' && ruta === '/acceso/codigo') {
      const antes = this.enviados.get(cuerpo.celular!)
      const espera = antes === undefined ? 0 : Math.ceil(60 - (Date.now() - antes) / 1000)
      if (espera > 0) return error(429, 'DEMASIADOS_ENVIOS', `Espera ${espera} segundos para pedir otro código.`, { detalles: { reintentarEnSegundos: espera } })
      this.enviados.set(cuerpo.celular!, Date.now())
      return json(200, { celularEnmascarado: `••• ••• ${cuerpo.celular!.slice(-4)}`, reenviarEnSegundos: 60, venceEnSegundos: 600 })
    }
    if (metodo === 'POST' && ruta === '/acceso/verificar') {
      if (cuerpo.codigo === CODIGO) return json(200, { verificacion: 'verif-demo' })
      this.intentos -= 1
      if (this.intentos <= 0) return error(422, 'CODIGO_AGOTADO', 'Demasiados intentos. Pide un código nuevo.')
      return error(422, 'CODIGO_INCORRECTO', `El código no coincide. Te quedan ${this.intentos} ${this.intentos === 1 ? 'intento' : 'intentos'}.`, { detalles: { intentosRestantes: this.intentos } })
    }
    if (metodo === 'POST' && ruta === '/acceso/crear') {
      // Spec 031 (como keyloop-api PR #125; términos obligatorios desde #104): contraseña, aviso y términos → celular sin titulares o con cuenta → crea y entra.
      const { celular, contrasena, avisoPrivacidad: aviso, terminos, aceptaAvisos, ...sobra } = cuerpo as unknown as S['CrearCuentaDto']
      if (Object.keys(sobra).length > 0) {
        this.cuerposDeMas.push(`${ruta}: ${Object.keys(sobra).join(', ')}`)
        return error(400, 'VALIDACION', 'Campos no permitidos.')
      }
      if (contrasena.length < 8 || !/\d/.test(contrasena)) return error(400, 'VALIDACION', 'Hay datos inválidos en la solicitud.', { campos: [{ campo: 'contrasena', codigo: 'corta', mensaje: 'Usa 8 caracteres o más.' }] })
      if (!aviso) return error(400, 'VALIDACION', 'Hay datos inválidos en la solicitud.', { campos: [{ campo: 'avisoPrivacidad', codigo: 'requerido', mensaje: 'Acepta el aviso de privacidad.' }] })
      if (!terminos) return error(400, 'VALIDACION', 'Hay datos inválidos en la solicitud.', { campos: [{ campo: 'terminos', codigo: 'requerido', mensaje: 'Acepta los términos y condiciones.' }] })
      if (aviso.version !== this.avisoVigente.version || aviso.sha256 !== this.avisoVigente.sha256) return error(409, 'AVISO_DESACTUALIZADO', 'Actualizamos el aviso de privacidad. Recarga la página.')
      if (terminos.version !== this.terminosCondiciones.version || terminos.sha256 !== this.terminosCondiciones.sha256) return error(409, 'TERMINOS_DESACTUALIZADOS', 'Actualizamos los términos y condiciones. Recarga la página.')
      if (celular === CELULARES.ajeno) return error(401, 'SIN_TITULARES', 'Este celular no está registrado. Acércate a la caja para darlo de alta.')
      if (this.conContrasena.has(celular)) return error(409, 'CUENTA_YA_EXISTE', 'Este celular ya tiene contraseña. Entra con ella; si la olvidaste, pide en la caja que la restablezcan.')
      this.conContrasena.add(celular)
      this.contrasenas.set(celular, contrasena)
      this.avisoAceptado.add(celular)
      this.terminosAceptados.add(celular)
      this.aceptaAvisos = aceptaAvisos === true
      return json(200, this.abrir(celular))
    }
    if (metodo === 'POST' && ruta === '/acceso/contrasena') {
      // Spec 023 (como keyloop-api PR #87): al activar, el aviso es obligatorio y debe ser el vigente; se valida antes de la verificación.
      const aviso = (cuerpo as unknown as { avisoPrivacidad?: { version: string; sha256: string } }).avisoPrivacidad
      // Spec 025 (T-5, keyloop-api #104): también los términos y condiciones vigentes, obligatorios al activar.
      const terminos = (cuerpo as unknown as { terminos?: { version: string; sha256: string } }).terminos
      if (cuerpo.proposito === 'activar') {
        if (!aviso) return error(400, 'VALIDACION', 'Hay datos inválidos en la solicitud.', { campos: [{ campo: 'avisoPrivacidad', codigo: 'requerido', mensaje: 'Acepta el aviso de privacidad.' }] })
        if (!terminos) return error(400, 'VALIDACION', 'Hay datos inválidos en la solicitud.', { campos: [{ campo: 'terminos', codigo: 'requerido', mensaje: 'Acepta los términos y condiciones.' }] })
        if (aviso.version !== this.avisoVigente.version || aviso.sha256 !== this.avisoVigente.sha256) return error(409, 'AVISO_DESACTUALIZADO', 'Actualizamos el aviso de privacidad. Recarga la página.')
        if (terminos.version !== this.terminosCondiciones.version || terminos.sha256 !== this.terminosCondiciones.sha256) return error(409, 'TERMINOS_DESACTUALIZADOS', 'Actualizamos los términos y condiciones. Recarga la página.')
      }
      if (cuerpo.verificacion !== 'verif-demo') return error(422, 'VERIFICACION_INVALIDA', 'La verificación venció. Pide un código nuevo.')
      if (cuerpo.proposito === 'activar') {
        this.avisoAceptado.add(cuerpo.celular!)
        this.terminosAceptados.add(cuerpo.celular!)
      }
      this.conContrasena.add(cuerpo.celular!)
      // Spec 021 (cambio del Chief, 2026-12-19): la casilla al activar guarda el consentimiento con origen portal.
      if (cuerpo.proposito === 'activar') this.aceptaAvisos = (cuerpo as unknown as { aceptaAvisos?: boolean }).aceptaAvisos === true
      return json(200, this.abrir(cuerpo.celular!))
    }
    if (metodo === 'POST' && ruta === '/sesion') {
      if (!this.conContrasena.has(cuerpo.celular!) || cuerpo.contrasena !== this.contrasenaDe(cuerpo.celular!)) return error(401, 'CONTRASENA_INCORRECTA', 'La contraseña no es correcta.')
      return json(200, this.abrir(cuerpo.celular!))
    }
    if (metodo === 'DELETE' && ruta === '/sesion') {
      this.sesion = null
      return route.fulfill({ status: 204 })
    }

    // Solo los campos que acepta cada DTO de la API (el celular nunca se completa: H4).
    // El Pagar (spec 020 F2) solo manda los términos aceptados: el monto lo decide la API.
    const permitidos = ruta === '/completar' ? ['tenencia'] : /^\/vehiculos\/[^/]+\/completar$/.test(ruta) ? ['marcaModelo', 'placas'] : metodo === 'POST' && ruta === '/pagos' ? ['terminos', 'anual'] : ruta === '/cuenta/contrasena' ? ['actual', 'nueva'] : null
    const deMas = permitidos ? Object.keys(cuerpo).filter((k) => !permitidos.includes(k)) : []
    if (deMas.length > 0) {
      this.cuerposDeMas.push(`${ruta}: ${deMas.join(', ')}`)
      return error(400, 'VALIDACION', `Campos no permitidos: ${deMas.join(', ')}`)
    }

    // Con sesión
    if (!this.sesion) return NO_AUT()
    if (metodo === 'GET' && ruta === '/yo') return json(200, this.yo())
    if (metodo === 'POST' && ruta === '/aviso-privacidad') {
      const a = cuerpo as unknown as { version: string; sha256: string }
      if (a.version !== this.avisoVigente.version || a.sha256 !== this.avisoVigente.sha256) return error(409, 'AVISO_DESACTUALIZADO', 'Actualizamos el aviso de privacidad. Recarga la página.')
      this.avisoAceptado.add(this.sesion)
      return json(200, this.yo())
    }
    if (!this.avisoAceptado.has(this.sesion) && !(metodo === 'POST' && ruta === '/cuenta/eliminar')) {
      return error(409, 'ACEPTAR_AVISO', 'Acepta el aviso de privacidad para seguir.')
    }
    if (metodo === 'POST' && ruta === '/terminos') {
      const a = cuerpo as unknown as { version: string; sha256: string }
      if (a.version !== this.terminosCondiciones.version || a.sha256 !== this.terminosCondiciones.sha256) return error(409, 'TERMINOS_DESACTUALIZADOS', 'Actualizamos los términos y condiciones. Recarga la página.')
      this.terminosAceptados.add(this.sesion)
      return json(200, this.yo())
    }
    if (!this.terminosAceptados.has(this.sesion) && !(metodo === 'POST' && ruta === '/cuenta/eliminar')) {
      return error(409, 'ACEPTAR_TERMINOS', 'Acepta los términos y condiciones para seguir.')
    }
    if (metodo === 'PUT' && ruta === '/sesion/titular') {
      this.titularActivo = cuerpo.titularId!
      return json(200, this.yo())
    }
    if (metodo === 'POST' && ruta === '/cuenta/contrasena') {
      // Spec 031: en todos los modos. La nueva se valida antes de comprobar la actual.
      if (cuerpo.nueva!.length < 8 || !/\d/.test(cuerpo.nueva!)) return error(400, 'VALIDACION', 'Hay datos inválidos en la solicitud.', { campos: [{ campo: 'nueva', codigo: 'corta', mensaje: 'Usa 8 caracteres o más.' }] })
      if (cuerpo.actual !== this.contrasenaDe(this.sesion)) return error(401, 'CONTRASENA_INCORRECTA', 'La contraseña no es correcta.')
      this.contrasenas.set(this.sesion, cuerpo.nueva!)
      return route.fulfill({ status: 204 })
    }
    if (metodo === 'POST' && ruta === '/cuenta/eliminar') {
      if (cuerpo.contrasena !== this.contrasenaDe(this.sesion)) return error(401, 'CONTRASENA_INCORRECTA', 'La contraseña no es correcta.')
      this.conContrasena.delete(this.sesion)
      this.sesion = null
      return route.fulfill({ status: 204 })
    }
    if (!this.titularActivo) return error(409, 'ELEGIR_TITULAR', 'Elige qué titular quieres ver.')
    const t = this.titularesDe(this.sesion).find((x) => x.id === this.titularActivo)!

    if (metodo === 'GET' && ruta === '/inicio') {
      const tags = TAGS.map((x) => (this.pagados.has(x.id) ? { ...x, estadoCobranza: 'OK' as const, suspension: null, suspendeEl: null } : x))
      return json(200, { nombre: t.nombre, privada: { nombre: t.privada.nombre, tieneLogo: false, pagosEnLinea: this.pagosEnLinea }, faltantes: [], tags } satisfies S['InicioDto'])
    }
    if (metodo === 'GET' && ruta === '/adeudo') {
      if (this.fallarAdeudo) {
        this.fallarAdeudo = false
        return error(500, 'ERROR', 'No pudimos cargar lo que debes.')
      }
      return json(200, ADEUDO)
    }
    const tagId = /^\/tags\/([^/]+)$/.exec(ruta)?.[1]
    if (metodo === 'GET' && tagId) {
      const x = TAGS.find((y) => y.id === tagId)
      if (!x) return error(404, 'NO_ENCONTRADO', 'No se encontró lo que buscas.')
      return json(200, { ...x, unidad: t.unidad, ultimosPagos: [{ mes: '2026-09', folio: 1288, fecha: '2026-09-16' }, { mes: '2026-08', folio: 1201, fecha: '2026-08-14' }] } satisfies S['TagDetalleResidenteDto'])
    }
    if (metodo === 'GET' && ruta === '/tickets') {
      const pagina = Number(url.searchParams.get('pagina') ?? 1)
      const tamano = Number(url.searchParams.get('tamano') ?? 20)
      const tickets = this.soloPagosEnCaja ? TICKETS.map((t) => (t.medio ? { ...t, metodo: 'efectivo' as const, medio: null, cargoServicioCentavos: 0 } : t)) : TICKETS
      return json(200, { items: tickets.slice((pagina - 1) * tamano, pagina * tamano), cantidad: TICKETS.length, pagina, tamano } satisfies S['PaginaTicketsResidenteDto'])
    }
    if (metodo === 'GET' && /^\/tickets\/[^/]+\/pdf$/.test(ruta)) {
      return route.fulfill({ status: 200, contentType: 'application/pdf', headers: { 'Content-Disposition': 'inline; filename="ticket-1342.pdf"' }, body: PDF })
    }
    if (metodo === 'GET' && ruta === '/vehiculos') return json(200, this.vehiculos)
    const vehId = /^\/vehiculos\/([^/]+)\/completar$/.exec(ruta)?.[1]
    if (metodo === 'POST' && vehId) {
      const v = this.vehiculos.find((y) => y.id === vehId)!
      Object.assign(v, cuerpo)
      return json(200, v)
    }
    const perfil = (): S['PerfilResidenteDto'] => ({ nombre: t.nombre, correo: null, celular: this.sesion, unidad: t.unidad, tenencia: this.tenencia, privada: { nombre: t.privada.nombre } })
    if (metodo === 'GET' && ruta === '/perfil') return json(200, perfil())
    if (metodo === 'POST' && ruta === '/completar') {
      this.tenencia = cuerpo.tenencia as 'propietario'
      return json(200, perfil())
    }
    // Spec 021 (AC-15), como keyloop-api@5ca2e5b: la decisión vale para el celular de hoy.
    const avisos = (): S['AvisosResidenteDto'] => ({ acepta: this.aceptaAvisos, actualizadoEn: '2026-11-28T18:00:00.000Z', origen: 'portal', celular: this.sesion })
    if (metodo === 'GET' && ruta === '/avisos') return json(200, avisos())
    if (metodo === 'PUT' && ruta === '/avisos') {
      this.aceptaAvisos = (cuerpo as unknown as { acepta: boolean }).acepta
      return json(200, avisos())
    }
    // Spec 025: Pagar por SPEI y la página del pago (`spei` solo mientras está pendiente; ticket y folio en `aplicado`).
    const pago = (estado: EstadoPago): S['PagoEnLineaDto'] => {
      const v = this.creado?.vista ?? vistaPara([])
      const primero = v.division[0]!
      const de = v.division.at(-1)!.numero
      const venceEn = new Date(Date.UTC(2026, 11, 23, 0, 40)).toISOString()
      const spei = this.pagar.medio !== 'tarjeta'
      return {
        id: this.pagoId, medio: spei ? 'spei' : 'tarjeta', estado, totalCentavos: primero.totalCentavos, cargoServicioCentavos: spei ? CARGO : 0,
        importeCentavos: spei ? primero.importeCentavos : primero.totalCentavos,
        url: null, expiraEn: venceEn,
        spei: spei && estado === 'pendiente'
          ? { clabe: CLABE, banco: 'BBVA', referencia: REFERENCIA, venceEn, importeCentavos: primero.importeCentavos, convenio: 'convenio' in this.pagar ? this.pagar.convenio! : CONVENIO }
          : null,
        division: de > 1 || primero.numero > 1 ? { numero: primero.numero, de } : null,
        ticketId: estado === 'aplicado' ? TICKETS[0]!.id : null, folio: estado === 'aplicado' ? TICKETS[0]!.folio : null,
        periodo: '2026-12',
        conceptos: v.renglones.filter((r) => r.pago === primero.numero).map((r) => ({ tipo: r.tipo, tagId: r.tagId, numero: r.numero, unidad: r.unidad, desdeMes: r.desdeMes, hastaMes: r.hastaMes, meses: r.meses })),
        motivo: ['por_reembolsar', 'reembolsado', 'rechazado', 'expirado'].includes(estado) ? (this.pagar.motivo ?? null) : null,
        recibidoCentavos: this.pagar.recibidoCentavos ?? null,
        recibidoEn: this.pagar.recibidoEn ?? null,
        aDevolverCentavos: ['por_reembolsar', 'reembolsado'].includes(estado) ? (this.pagar.aDevolverCentavos ?? this.pagar.recibidoCentavos ?? null) : null,
        claveRastreo: estado === 'reembolsado' ? (this.pagar.claveRastreo ?? null) : null,
        creadoEn: '2026-12-22T00:40:00.000Z',
        aplicadoEn: estado === 'aplicado' ? '2026-12-22T01:20:00.000Z' : null,
        reembolsadoEn: estado === 'reembolsado' ? '2026-12-23T17:05:00.000Z' : null,
      }
    }
    const lista = (v: string[]) => v.flatMap((x) => x.split(',')).filter(Boolean).sort()
    if (metodo === 'GET' && ruta === '/pagos/a-pagar') {
      const anual = url.searchParams.get('sinAnual') === 'true' ? [] : url.searchParams.has('anual') ? lista(url.searchParams.getAll('anual')) : null
      this.selecciones.push(anual)
      if (Array.isArray(this.aPagar)) return error(...this.aPagar)
      if (this.rechazarAnual && anual && anual.length > 0) return error(...this.rechazarAnual)
      // `vigente` de la API: el pago sigue abierto. Sin variante ni medio, y todo en 0.
      if (this.enCurso && ABIERTOS.includes(this.estadosDelPago[0]!)) {
        const p = pago('pendiente')
        return json(200, { variante: null, periodo: p.periodo, renglones: [], division: [], medio: null, subtotalCentavos: 0, ivaCentavos: 0, totalCentavos: 0, cargoServicioCentavos: 0, importeCentavos: 0,
          pagoEnCurso: { id: p.id, medio: p.medio, totalCentavos: p.totalCentavos, cargoServicioCentavos: p.cargoServicioCentavos, importeCentavos: p.importeCentavos, expiraEn: p.expiraEn } } satisfies S['APagarDto'])
      }
      if (anual !== null && anual.length === 0 && !url.searchParams.has('anual') && this.aPagarSinAnual) return json(200, this.aPagarSinAnual)
      return json(200, (anual !== null && anual.length === 0 && this.aPagar ? null : this.aPagar) ?? (this.vistaPor ?? vistaPara)(anual ?? []))
    }
    if (metodo === 'POST' && ruta === '/pagos') {
      this.llavesDePago.push(req.headers()['idempotency-key'])
      this.cuerposDePago.push(cuerpo)
      if (this.cortarPagos > 0) {
        this.cortarPagos -= 1
        return route.abort('connectionreset')
      }
      const version = (cuerpo as unknown as { terminos?: { version?: unknown } }).terminos?.version
      if (typeof version !== 'string') return error(400, 'VALIDACION', 'Hay datos inválidos en la solicitud.')
      if (version !== this.terminosCondiciones.version) return error(409, 'TERMINOS_DESACTUALIZADOS', 'Actualizamos los términos y condiciones del pago en línea. Recarga la página.')
      if (this.pagar.error) return error(...this.pagar.error)
      const anual = (cuerpo as unknown as { anual?: string[] }).anual
      if (this.ultimoVisto && !ABIERTOS.includes(this.ultimoVisto.estado)) {
        this.cerrados.set(this.ultimoVisto.id, this.ultimoVisto)
        this.pagoId = PAGO_ID.replace(/.$/, String(this.cerrados.size + 1))
        this.ultimoVisto = null
        this.estadosDelPago = ['pendiente']
        this.pagar = {}
      }
      this.creado = { vista: this.aPagar && !Array.isArray(this.aPagar) ? this.aPagar : vistaPara(anual ?? []), anual: anual ?? [] }
      this.enCurso = true
      return json(201, pago('pendiente'))
    }
    const cancelarId = /^\/pagos\/([^/]+)\/cancelar$/.exec(ruta)?.[1]
    if (metodo === 'POST' && cancelarId) {
      if (cancelarId !== this.pagoId) return error(404, 'NO_ENCONTRADO', 'No se encontró lo que buscas.')
      if (this.estadosDelPago[0] !== 'pendiente') return error(409, 'PAGO_NO_CANCELABLE', 'Este pago ya no se puede cancelar.')
      this.estadosDelPago = ['expirado']
      this.pagar.motivo = 'CANCELADO'
      this.enCurso = false
      this.ultimoVisto = pago('expirado')
      return json(200, this.ultimoVisto)
    }
    const pagoId = /^\/pagos\/([^/]+)$/.exec(ruta)?.[1]
    if (metodo === 'GET' && pagoId) {
      const cerrado = this.cerrados.get(pagoId)
      if (cerrado) return json(200, cerrado)
      if (pagoId !== this.pagoId) return error(404, 'NO_ENCONTRADO', 'No se encontró lo que buscas.')
      const estado = this.estadosDelPago.length > 1 ? this.estadosDelPago.shift()! : this.estadosDelPago[0]!
      if (estado !== 'pendiente' && estado !== 'creando') this.enCurso = false
      const p = pago(estado)
      this.ultimoVisto = p
      if (estado === 'aplicado') for (const c of p.conceptos) if (c.tagId) this.pagados.add(c.tagId)
      return json(200, p)
    }
    return error(404, 'NO_ENCONTRADO', `Ruta simulada sin respuesta: ${metodo} ${ruta}`)
  }
}
