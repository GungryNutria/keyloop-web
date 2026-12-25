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
  metodo: METODOS[i % 3]!,
  totalCentavos: i === 1 ? 330000 : 30000,
}))

const VEHICULOS: S['VehiculoResidenteDto'][] = [
  { id: 'd3333333-0000-4000-8000-000000000001', marcaModelo: 'Honda Fit', placas: 'HFT-005', marbete: { folio: 'M-20931' }, tags: [{ id: TAGS[0]!.id, numero: TAGS[0]!.numero }] },
  { id: 'd3333333-0000-4000-8000-000000000002', marcaModelo: 'Chevrolet Aveo', placas: null, marbete: { folio: 'M-20932' }, tags: [{ id: TAGS[1]!.id, numero: TAGS[1]!.numero }] },
  { id: 'd3333333-0000-4000-8000-000000000003', marcaModelo: 'Nissan Versa', placas: 'ABC-123', marbete: { folio: 'M-20118' }, tags: [{ id: TAGS[2]!.id, numero: TAGS[2]!.numero }] },
]

const PDF = '%PDF-1.4\n1 0 obj<<>>endobj\ntrailer<<>>\n%%EOF'

/**
 * Spec 020 F2 (T-2b): la vista previa del Pagar, como el frame 02. El 0002 7781 debe oct y nov y además le vence dic; el 0004 2210 solo
 * vence dic (a más tardar el 25 dic). Mismo total que `ADEUDO` a propósito: el desglose cambia, el monto no.
 */
const renglon = (t: S['TagResidenteDto'], situacion: 'debe' | 'por_vencer', desdeMes: string, hastaMes: string, meses: number, estadoCobranza: S['RenglonAPagarDto']['estadoCobranza'], fechaLimite: string | null): S['RenglonAPagarDto'] => ({
  tipo: 'mensual', situacion, estadoCobranza, tagId: t.id, numero: t.numero, unidad: null, desdeMes, hastaMes, meses, precioUnitarioCentavos: 30000, importeCentavos: 30000 * meses, fechaLimite,
})
export const A_PAGAR: S['APagarDto'] = {
  variante: 'debe', periodo: '2026-12',
  renglones: [
    renglon(TAGS[0]!, 'debe', '2026-10', '2026-11', 2, 'SUSPENDER', null),
    renglon(TAGS[0]!, 'por_vencer', '2026-12', '2026-12', 1, 'SUSPENDER', '2026-12-25'),
    renglon(TAGS[1]!, 'por_vencer', '2026-12', '2026-12', 1, 'MOROSO', '2026-12-25'),
  ],
  subtotalCentavos: 120000, ivaCentavos: 0, totalCentavos: 120000, pagoEnCurso: null,
}

/** Spec 020 F2: el pago en línea de la API simulada y el formulario de Openpay del sandbox (lo intercepta el e2e). */
export const PAGO_ID = 'e4444444-0000-4000-8000-000000000001'
export const URL_OPENPAY = 'https://sandbox-api.openpay.mx/v1/mdemo/charges/trdemo/card_capture'
type EstadoPago = S['PagoEnLineaDto']['estado']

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
  avisoVigente = { version: '2026-12-20', sha256: '8b05a679e9c484a43130d79422af9e58e3f42bc2a24d808f9836e7070b9d6e55' }
  avisoAceptado = new Set<string>([CELULARES.ana, CELULARES.dos])
  /** Lo que pidió cada llamada, para revisar el contrato (credenciales y cuerpos). */
  llamadas: { metodo: string; ruta: string; cuerpo: unknown }[] = []
  /** Spec 020 F2 (T-2b): `privada.pagosEnLinea` de `GET /inicio` (apagado por omisión, como la F1). */
  pagosEnLinea = false
  /** `GET /pagos/a-pagar`: la vista previa, o [estado, código, mensaje] para sus 422. */
  aPagar: S['APagarDto'] | [number, string, string] = structuredClone(A_PAGAR)
  /**
   * Versión vigente de los términos y reembolsos en la API (copia de `TERMINOS_PAGO_VIGENTES` de keyloop-api, igual a
   * src/residente/pagos/legal/terminos.ts): otra en el POST es 409 `TERMINOS_DESACTUALIZADOS`; sin ella, 400.
   */
  terminosVigentes = '2026-12-19'
  /**
   * Spec 020 F2 (como keyloop-api@4ba31bc): cómo responde `POST /residente/pagos`. Por omisión crea el pago por el total de la vista
   * previa y con la URL de Openpay del sandbox; `error` = [estado, código, mensaje]; `motivo`: el de `GET /pagos/:id` al devolverlo.
   */
  pagar: { error?: [number, string, string]; totalCentavos?: number; url?: string | null; motivo?: string | null } = {}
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
      // Spec 031 (como keyloop-api PR #125): contraseña y aviso → celular sin titulares o con cuenta → crea y entra.
      const { celular, contrasena, avisoPrivacidad: aviso, aceptaAvisos, ...sobra } = cuerpo as unknown as S['CrearCuentaDto']
      if (Object.keys(sobra).length > 0) {
        this.cuerposDeMas.push(`${ruta}: ${Object.keys(sobra).join(', ')}`)
        return error(400, 'VALIDACION', 'Campos no permitidos.')
      }
      if (contrasena.length < 8 || !/\d/.test(contrasena)) return error(400, 'VALIDACION', 'Hay datos inválidos en la solicitud.', { campos: [{ campo: 'contrasena', codigo: 'corta', mensaje: 'Usa 8 caracteres o más.' }] })
      if (!aviso) return error(400, 'VALIDACION', 'Hay datos inválidos en la solicitud.', { campos: [{ campo: 'avisoPrivacidad', codigo: 'requerido', mensaje: 'Acepta el aviso de privacidad.' }] })
      if (aviso.version !== this.avisoVigente.version || aviso.sha256 !== this.avisoVigente.sha256) return error(409, 'AVISO_DESACTUALIZADO', 'Actualizamos el aviso de privacidad. Recarga la página.')
      if (celular === CELULARES.ajeno) return error(401, 'SIN_TITULARES', 'Este celular no está registrado. Acércate a la caja para darlo de alta.')
      if (this.conContrasena.has(celular)) return error(409, 'CUENTA_YA_EXISTE', 'Este celular ya tiene contraseña. Entra con ella; si la olvidaste, pide en la caja que la restablezcan.')
      this.conContrasena.add(celular)
      this.contrasenas.set(celular, contrasena)
      this.avisoAceptado.add(celular)
      this.aceptaAvisos = aceptaAvisos === true
      return json(200, this.abrir(celular))
    }
    if (metodo === 'POST' && ruta === '/acceso/contrasena') {
      // Spec 023 (como keyloop-api PR #87): al activar, el aviso es obligatorio y debe ser el vigente; se valida antes de la verificación.
      const aviso = (cuerpo as unknown as { avisoPrivacidad?: { version: string; sha256: string } }).avisoPrivacidad
      if (cuerpo.proposito === 'activar') {
        if (!aviso) return error(400, 'VALIDACION', 'Hay datos inválidos en la solicitud.', { campos: [{ campo: 'avisoPrivacidad', codigo: 'requerido', mensaje: 'Acepta el aviso de privacidad.' }] })
        if (aviso.version !== this.avisoVigente.version || aviso.sha256 !== this.avisoVigente.sha256) return error(409, 'AVISO_DESACTUALIZADO', 'Actualizamos el aviso de privacidad. Recarga la página.')
      }
      if (cuerpo.verificacion !== 'verif-demo') return error(422, 'VERIFICACION_INVALIDA', 'La verificación venció. Pide un código nuevo.')
      if (cuerpo.proposito === 'activar') this.avisoAceptado.add(cuerpo.celular!)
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
    const permitidos = ruta === '/completar' ? ['tenencia'] : /^\/vehiculos\/[^/]+\/completar$/.test(ruta) ? ['marcaModelo', 'placas'] : metodo === 'POST' && ruta === '/pagos' ? ['terminos'] : ruta === '/cuenta/contrasena' ? ['actual', 'nueva'] : null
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

    if (metodo === 'GET' && ruta === '/inicio') return json(200, { nombre: t.nombre, privada: { nombre: t.privada.nombre, tieneLogo: false, pagosEnLinea: this.pagosEnLinea }, faltantes: [], tags: TAGS } satisfies S['InicioDto'])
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
      return json(200, { items: TICKETS.slice((pagina - 1) * tamano, pagina * tamano), cantidad: TICKETS.length, pagina, tamano } satisfies S['PaginaTicketsResidenteDto'])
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
    // Spec 020 F2: Pagar y el regreso (`url` solo en `pendiente`; ticket y folio en `aplicado`; motivo y reembolso al devolverlo).
    const vista = Array.isArray(this.aPagar) ? null : this.aPagar
    const pago = (estado: EstadoPago): S['PagoEnLineaDto'] => ({
      id: PAGO_ID, estado, totalCentavos: this.pagar.totalCentavos ?? vista?.totalCentavos ?? ADEUDO.totalCentavos,
      url: estado === 'pendiente' ? ('url' in this.pagar ? this.pagar.url! : URL_OPENPAY) : null,
      expiraEn: new Date(Date.now() + 30 * 60_000).toISOString(),
      ticketId: estado === 'aplicado' ? TICKETS[0]!.id : null, folio: estado === 'aplicado' ? TICKETS[0]!.folio : null,
      periodo: '2026-12',
      conceptos: [
        { tipo: 'mensual', tagId: TAGS[0]!.id, numero: TAGS[0]!.numero, unidad: null, desdeMes: '2026-10', hastaMes: '2026-12', meses: 3 },
        { tipo: 'mensual', tagId: TAGS[1]!.id, numero: TAGS[1]!.numero, unidad: null, desdeMes: '2026-12', hastaMes: '2026-12', meses: 1 },
      ],
      motivo: ['por_reembolsar', 'reembolsado', 'rechazado'].includes(estado) ? (this.pagar.motivo ?? null) : null,
      creadoEn: '2026-12-19T00:40:00.000Z',
      aplicadoEn: estado === 'aplicado' ? '2026-12-19T00:42:00.000Z' : null,
      reembolsadoEn: estado === 'reembolsado' ? '2026-12-19T00:42:00.000Z' : null,
    })
    if (metodo === 'GET' && ruta === '/pagos/a-pagar') return Array.isArray(this.aPagar) ? error(...this.aPagar) : json(200, this.aPagar)
    if (metodo === 'POST' && ruta === '/pagos') {
      this.llavesDePago.push(req.headers()['idempotency-key'])
      if (this.cortarPagos > 0) {
        this.cortarPagos -= 1
        return route.abort('connectionreset')
      }
      const version = (cuerpo as unknown as { terminos?: { version?: unknown } }).terminos?.version
      if (typeof version !== 'string') return error(400, 'VALIDACION', 'Hay datos inválidos en la solicitud.')
      if (version !== this.terminosVigentes) return error(409, 'TERMINOS_DESACTUALIZADOS', 'Actualizamos los términos y condiciones del pago en línea. Recarga la página.')
      if (this.pagar.error) return error(...this.pagar.error)
      return json(201, pago('pendiente'))
    }
    const pagoId = /^\/pagos\/([^/]+)$/.exec(ruta)?.[1]
    if (metodo === 'GET' && pagoId) {
      if (pagoId !== PAGO_ID) return error(404, 'NO_ENCONTRADO', 'No se encontró lo que buscas.')
      const estado = this.estadosDelPago.length > 1 ? this.estadosDelPago.shift()! : this.estadosDelPago[0]!
      return json(200, pago(estado))
    }
    return error(404, 'NO_ENCONTRADO', `Ruta simulada sin respuesta: ${metodo} ${ruta}`)
  }
}
