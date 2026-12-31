import type { Page, Route } from '@playwright/test'
import { DomiciliosFalsos } from './domicilios-falsos'
import { InventarioFalso } from './inventario-falso'
import type { components } from '../src/api/tipos'
import { filasDeCorrida, historialF1, proyeccionNorte, proyeccionTodas } from './proyeccion-f1'
import { reporteF1 } from './reporte-f1'

// API simulada para las E2E del shell: responde con la forma del contrato de keyloop-api (T-5),
// con las personas del escenario ficticio F1. No toca una API real ni una base de datos.

const EMPRESA = { id: 'e1', nombre: 'Accesos Demo' }
/** Logo de prueba de 2:1 (no 5:1) para comprobar que el riel no lo deforma. */
const LOGO_2A1 = '<svg xmlns="http://www.w3.org/2000/svg" width="200" height="100" viewBox="0 0 200 100"><rect width="200" height="100" fill="#385890"/></svg>'

export const PRIVADAS = {
  norte: { id: '11111111-1111-4111-8111-111111111111', nombre: 'Demo Norte' },
  sur: { id: '22222222-2222-4222-8222-222222222222', nombre: 'Demo Sur' },
  poniente: { id: '33333333-3333-4333-8333-333333333333', nombre: 'Demo Poniente' },
}

type Rol = 'cajero' | 'supervisor' | 'administrador'
interface Persona {
  id: string
  nombre: string
  rol: Rol
  privadas: (keyof typeof PRIVADAS)[]
}

export const PERSONAS: Record<string, Persona> = {
  'caja.norte': { id: 'u1', nombre: 'caja.norte', rol: 'cajero', privadas: ['norte'] },
  'caja.ambas': { id: 'u2', nombre: 'caja.ambas', rol: 'cajero', privadas: ['norte', 'sur'] },
  'super.norte': { id: 'u3', nombre: 'super.norte', rol: 'supervisor', privadas: ['norte'] },
  'admin.demo': { id: 'u4', nombre: 'admin.demo', rol: 'administrador', privadas: ['norte', 'sur', 'poniente'] },
  'caja.vacia': { id: 'u5', nombre: 'caja.vacia', rol: 'cajero', privadas: [] },
}

export const CONTRASENA = 'Clave-demo-1'

// Campos opcionales (REQ-129): los datos que /completar acepta y su validación, como en keyloop-api.
const OPCIONALES_TITULAR = ['celular', 'correo', 'tenencia', 'razonSocial', 'escuela', 'puesto', 'alumno', 'nivel', 'dependenciaMotivo'] as const
const OPCIONALES_VEHICULO = ['marcaModelo', 'placas'] as const
type Ficha = Record<string, unknown> & { id: string; vehiculos: { id: string; marcaModelo: string | null; placas: string | null; marbete: null }[] }

/** Titular residente sin datos opcionales, sin TAGs y con un vehículo sin placas (Rosa Pendiente, AC-120). */
export function fichaDeRosa(): Ficha {
  return {
    id: 'rosa', tipo: 'residente', nombre: 'Rosa Pendiente', celular: null, telefonoProvisional: false, correo: null, estado: 'activo', motivoBaja: null,
    tenencia: null, razonSocial: null, conFactura: false, escuela: null, puesto: null, alumno: null, nivel: null,
    dependenciaMotivo: null, comentarios: null, nota: null, unidad: { id: 'u102', clave: 'UNO-A-102' },
    vehiculos: [{ id: 'v1', marcaModelo: 'Auto Demo', placas: null, marbete: null }],
    tags: [], ultimosTickets: [], datosFiscales: [],
    // Spec 021: sin aceptar avisos por WhatsApp.
    avisosWhatsapp: { acepta: false, actualizadoEn: null, origen: null },
  }
}

/** José Muestra (003, AC-13): residente con teléfono provisional; la API lo entrega como `celular: null` y `telefonoProvisional: true`. */
export function fichaDeJose(): Ficha {
  return { ...fichaDeRosa(), id: 'jose', nombre: 'José Muestra', telefonoProvisional: true }
}

/** Spec 017 (D-3), regla simulada del dato `suspension` de la API (la web muestra "Moroso" en los dos): 3 meses de atraso o más es MOROSO; con menos, SUSPENDIDO. */
export const suspensionDe = (estado: string, mesesAtraso: number) => (estado !== 'SUSPENDER' ? null : mesesAtraso >= 3 ? 'MOROSO' : 'SUSPENDIDO')

/** María Ejemplo (escenario F1): residente con 2 TAGs que deben, celular sin capturar y 2 vehículos. */
export function fichaDeMaria(): Ficha {
  const tag = (id: string, numero: string, pagadoHasta: string, estadoCobranza: string, mesesAtraso: number, vehiculo: { id: string; descripcion: string; placas: string }) => ({
    id, numero, pagadoHasta, estadoCobranza, suspension: suspensionDe(estadoCobranza, mesesAtraso), mesesAtraso, estadoAdmin: 'activo', noReactivable: null, sinCobro: false, vehiculo,
    motivoEstado: null, bajaEn: null, reemplazaA: null, reemplazadoPor: null, adeudoPrevio: null,
  })
  return {
    id: 'maria', tipo: 'residente', nombre: 'María Ejemplo', celular: null, telefonoProvisional: false, correo: 'maria@ejemplo.test', estado: 'activo', motivoBaja: null,
    tenencia: 'propietario', razonSocial: null, conFactura: false, escuela: null, puesto: null, alumno: null, nivel: null,
    dependenciaMotivo: null, comentarios: null, nota: null, unidad: { id: 'u101', clave: 'UNO-A-101' },
    vehiculos: [
      { id: 'vm1', marcaModelo: 'Versa gris', placas: 'ABC-123', marbete: null },
      { id: 'vm2', marcaModelo: 'Aveo rojo', placas: 'XYZ-456', marbete: null },
    ],
    tags: [
      tag('tm1', '10000001', '2026-10', 'MOROSO', 1, { id: 'vm1', descripcion: 'Versa gris', placas: 'ABC-123' }),
      tag('tm2', '10000002', '2026-08', 'SUSPENDER', 3, { id: 'vm2', descripcion: 'Aveo rojo', placas: 'XYZ-456' }),
    ],
    ultimosTickets: [{ id: 't0', folio: 100, estado: 'vigente', totalCentavos: 9000, creadoEn: '2026-10-05T16:00:00.000Z' }],
    datosFiscales: [],
    avisosWhatsapp: { acepta: false, actualizadoEn: null, origen: null },
  }
}

/** Sofía Cantú (spec 028): escolar al corriente con un TAG; `puesto` null es «falta el dato». Datos ficticios. */
export function fichaDeSofia(puesto: string | null = 'padre de familia', cambios: Partial<Ficha> = {}): Ficha {
  return {
    ...fichaDeRosa(), id: 'sofia', tipo: 'escolar', nombre: 'Sofía Cantú Rivas', celular: '8100000000', escuela: 'Colegio Demo', puesto, alumno: 'Mateo Luna Cantú', nivel: 'primaria', unidad: null,
    vehiculos: [{ id: 'vs1', marcaModelo: 'Kia Rio', placas: 'RVC-118', marbete: null }],
    tags: [tagEscolar('ts1', '00061187', '2027-07', { vehiculo: { id: 'vs1', descripcion: 'Kia Rio', placas: 'RVC-118' } })],
    ultimosTickets: [{ id: 't0', folio: 1187, estado: 'vigente', totalCentavos: 120000, creadoEn: '2026-08-24T16:20:00.000Z' }],
    ...cambios,
  }
}

export const tagEscolar = (id: string, numero: string, pagadoHasta: string | null, cambios: Record<string, unknown> = {}) => ({
  id, numero, pagadoHasta, estadoCobranza: 'OK', suspension: null, mesesAtraso: 0, estadoAdmin: 'activo', noReactivable: null, sinCobro: false, vehiculo: null,
  motivoEstado: null, bajaEn: null, reemplazaA: null, reemplazadoPor: null, adeudoPrevio: null, suspendido: null, ...cambios,
})

type Movimiento = components['schemas']['MovimientoDto']

/**
 * Bitácora de María (spec 016): 30 movimientos de los cuatro tipos, del más reciente al más antiguo (como `historial.service.ts`),
 * con uno de la app del residente, motivos y un autorizó. Personas y números ficticios.
 */
export function historialDeMaria(): Movimiento[] {
  const ana = { id: 'u1', nombre: 'caja.norte' }
  const luis = { id: 'u3', nombre: 'super.norte' }
  const base = (id: number, en: string, tipo: Movimiento['tipo'], accion: string, frase: string, extra: Partial<Movimiento> = {}): Movimiento =>
    ({ id, en, tipo, accion, frase, autor: 'usuario', usuario: ana, autorizo: null, antes: {}, despues: {}, motivo: null, ...extra })
  const fijos: Movimiento[] = [
    base(130, '2026-12-14T23:43:00.000Z', 'tickets', 'emitir', 'Se emitió el ticket 1342 por $350.00: reposición de TAG.'),
    base(129, '2026-12-14T23:42:30.000Z', 'tags', 'reponer', 'Se repuso el TAG 10000002 con el TAG 10000009.', { autorizo: luis }),
    base(128, '2026-12-14T23:42:00.000Z', 'tags', 'cancelar', 'Se canceló el TAG 10000002 por reposición.', { autorizo: luis, motivo: 'TAG dañado, la pluma no lo lee' }),
    base(127, '2026-12-10T15:15:00.000Z', 'tickets', 'anular', 'Se anuló el ticket 1318.', { usuario: luis, motivo: 'Se cobró diciembre dos veces' }),
    base(126, '2026-12-10T15:05:00.000Z', 'tickets', 'emitir', 'Se emitió el ticket 1318 por $600.00: diciembre 2026.'),
    base(125, '2026-12-03T01:20:00.000Z', 'titular', 'editar', 'Se cambió el teléfono de 5555550100 a 5555550101.', { autor: 'residente', usuario: null }),
    base(124, '2026-11-28T17:02:00.000Z', 'documentos', 'adjuntar', 'Se adjuntó el documento «Comprobante de domicilio».'),
    base(123, '2026-11-20T22:30:00.000Z', 'tags', 'sacar', 'Se sacó el TAG 10000003.', { usuario: luis, motivo: 'Vendió el vehículo' }),
  ]
  // Relleno para la segunda página: tickets de meses anteriores.
  const relleno = Array.from({ length: 22 }, (_, i) =>
    base(122 - i, new Date(Date.UTC(2026, 10, 19 - i, 16, 0)).toISOString(), 'tickets', 'emitir', `Se emitió el ticket ${1300 - i} por $300.00: cuota mensual.`))
  return [...fijos, ...relleno]
}

type Resumen = components['schemas']['ResumenImportacionDto']
type HistorialResumen = components['schemas']['HistorialResumenDto']

/** Hoja Historial de la spec 015 (frame 01): agregados por celda con los 7 motivos de omisión, sin filas ni datos personales. */
export function historialDemo(cambios: Partial<HistorialResumen> = {}): HistorialResumen {
  return {
    rango: { desde: '2022-03', hasta: '2026-11' },
    arranque: { mes: '2026-10', tickets: 37 },
    hastaGuardado: '2026-09',
    diaInicio: 1,
    zonaHoraria: 'America/Monterrey',
    nuevas: 1284,
    actualizadas: 37,
    aCero: 5,
    sinCambios: 912,
    omitidas: { traslape: 74, tagInexistente: 4, valorInvalido: 1, anteriorA2022: 2, tagRepetido: 3, tagInvalido: 1, mesInvalido: 1 },
    tagsInexistentes: ['90004417'],
    tagsInexistentesTotal: 1,
    ...cambios,
  }
}

/** Vista previa (POST /importaciones) con la forma de ResumenImportacionDto; sin `historial` si no se pasa. */
export function vistaPreviaImportacion(cambios: Partial<Resumen> = {}): Resumen {
  return {
    id: 'imp-015',
    conteos: { nuevas: 0, actualizadas: 0, sinCambios: 0, conError: 0, conAdvertencia: 0, conservados: 0 },
    errores: [],
    advertencias: [],
    unidadesNuevas: [],
    noNormalizadas: [],
    tags: [],
    titularesNuevos: 0,
    titularesQueCambian: { total: 0, otraPersona: 0, lista: [] },
    diferenciasEstatus: { porTag: 0, totales: { excel: {}, keyloop: {} } },
    ...cambios,
  }
}

/** Como `periodoDe` de keyloop-api@dbf4083 (core/meses.ts): el mes de `hoy − (D − 1)` días. */
export function periodoDe(hoy: string, diaInicio: number): string {
  const f = new Date(`${hoy}T00:00:00Z`)
  f.setUTCDate(f.getUTCDate() + 1 - diaInicio)
  return f.toISOString().slice(0, 7)
}

/** Como `corteDelPeriodo` de keyloop-api PR #59 (spec 017, D-10): el día 1 del periodo en curso + D + N. */
export function corteDe(hoy: string, diaInicio: number, diasParaPagar: number): string {
  return new Date(Date.parse(`${periodoDe(hoy, diaInicio)}-01T00:00:00Z`) + (diaInicio + diasParaPagar) * 86_400_000).toISOString().slice(0, 10)
}

/** El día siguiente de una fecha AAAA-MM-DD (aritmética en UTC). */
const siguiente = (f: string) => new Date(Date.parse(`${f}T00:00:00Z`) + 86_400_000).toISOString().slice(0, 10)

const IVA_BP = 1600
const aIndice = (mes: string) => Number(mes.slice(0, 4)) * 12 + Number(mes.slice(5, 7)) - 1
const deIndice = (i: number) => `${Math.floor(i / 12)}-${String((i % 12) + 1).padStart(2, '0')}`
const PRECIO_MES = 9000
const PRECIO_CICLO = 120000

/** Un gasto de la API simulada: el `GastoDto` más el día local, la llave de idempotencia y la solicitud de cancelación abierta. */
export interface GastoFalso {
  id: string
  folio: number
  montoCentavos: number
  concepto: string
  autorizo: string | null
  estado: 'registrado' | 'cancelado'
  registradoPor: { id: string; nombre: string }
  creadoEn: string
  cancelacion: { en: string; solicitadaPor: { id: string; nombre: string }; autorizoPor: { id: string; nombre: string }; motivo: string } | null
  dia: string
  llave?: string
  solicitud?: { por: { id: string; nombre: string }; motivo: string; en: string }
}

type PersonaRef = { id: string; nombre: string }
type DiaSinCerrarFalso = { fecha: string; efectivoCentavos: number; gastosCentavos: number; netoCentavos: number }

type PiezasFalsas = { denominacionCentavos: number; cantidad: number }[]
const sumaDePiezas = (xs: PiezasFalsas = []) => xs.reduce((t, x) => t + x.denominacionCentavos * x.cantidad, 0)
const piezasPor = (d: number, xs: PiezasFalsas = []) => xs.find((x) => x.denominacionCentavos === d)?.cantidad ?? 0

/** Spec 011: un cierre de la API simulada, con su snapshot (las cifras de `CierreDiaDto` de un día cerrado). */
export interface CierreFalso {
  id: string
  fecha: string
  saldoInicial: { centavos: number; origen: 'captura' | 'arrastre' | 'configuracion'; desdeCierre: string | null; diasSinCerrar: DiaSinCerrarFalso[] }
  efectivoCobradoCentavos: number
  gastosEfectivoCentavos: number
  /** Spec 019: reembolsos en efectivo del día, del snapshot. */
  reembolsosEfectivoCentavos?: number
  ticketsEfectivo: number
  gastosRegistrados: number
  gastosCancelados: number
  contadoCentavos: number
  retiroBancoCentavos: number
  ajusteSaldoCentavos: number
  /** Spec 053: con ellas el saldo parte de lo contado; sin ellas (los cierres de antes), del esperado. */
  contadoDesglose?: PiezasFalsas
  retiroDesglose?: PiezasFalsas
  retiroRecibe?: string
  ajusteDesglose?: PiezasFalsas
  observaciones: string | null
  cerradoPor: PersonaRef
  cerradoEn: string
  ajuste: { motivo: string; solicitadoPor: PersonaRef; autorizoPor: PersonaRef; en: string; movimientoCentavos?: number | null; movimientoDesglose?: PiezasFalsas | null } | null
  /** Spec 057, de la más nueva a la más vieja. */
  correcciones?: { id: string; montoCentavos: number; desglose: PiezasFalsas; motivo: string; corrigio: PersonaRef; en: string }[]
  /** Lo que las correcciones del corte anterior, hechas ya cerrado este, le cambiaron a `saldoInicial.centavos`. */
  inicialCorregido?: { montoCentavos: number; cierreFecha: string }
  version?: number
}

/** D-12: un movimiento posterior al cierre, como `MovimientoPosteriorDto`. */
export type PagoFalso = components['schemas']['PagoPanelDto']

export interface MovimientoFalso {
  tipo: 'ticket_anulado' | 'ticket_cobrado' | 'gasto_cancelado'
  folio: number
  metodo: 'efectivo' | 'tarjeta' | 'transferencia' | 'en_linea' | null
  montoCentavos: number
  en: string
  hora: string
  efectoCentavos: number
}

/** Spec 019: una solicitud de suspensión de TAG de la API simulada. */
export interface SuspensionFalsa {
  id: string
  tagId: string
  tagNumero: string
  titularId: string
  titularNombre: string
  pagadoHasta: string | null
  motivo: string
  por: PersonaRef
  en: string
  estado: 'pendiente' | 'aprobada' | 'rechazada'
  resueltaPor: PersonaRef | null
  motivoRechazo: string | null
  reembolso: components['schemas']['ReembolsoSolicitudDto'] | null
  /** T-0 019: las devoluciones a la tarjeta que creó la aprobación (o que un spec siembra ya resueltas). */
  devolucionesEnLinea?: components['schemas']['DevolucionEnLineaSolicitudDto'][]
}

type DecisionFalsa = { montoCentavos: number; metodo?: 'efectivo' | 'transferencia'; sugeridoCentavos: number; enLineaCentavos?: number }

const celularDelAlta = (cuerpo: unknown) => (cuerpo as { alta?: { titular?: { celular?: string } } }).alta?.titular?.celular

export class ApiFalsa {
  persona: Persona | null = null
  activa: keyof typeof PRIVADAS | null = null
  /** Cada llamada a /api/v1/sesion/privada que llegó, en orden. */
  cambios: string[] = []
  /** Si es true, toda llamada autenticada responde 409 ELEGIR_PRIVADA. */
  exigirElegir = false
  /** Si es true, toda llamada autenticada responde 401 (la sesión venció). */
  vencida = false
  /** Contraseña vigente; la cambia PUT /sesion/contrasena. */
  contrasena = CONTRASENA
  /** Cuerpos recibidos por PUT /sesion/contrasena y su cabecera Origin, en orden. */
  cambiosContrasena: { actual: string; nueva: string; origin: string | undefined }[] = []
  /** Fichas de titular que responde GET /titulares/:id. */
  titulares = new Map<string, Ficha>([['maria', fichaDeMaria()]])
  /** Cuerpos recibidos por POST /titulares y por los /completar, en orden. */
  altas: unknown[] = []
  completados: { ruta: string; cuerpo: unknown }[] = []
  editados: unknown[] = []
  /** Lo que responde POST /importaciones (la vista previa). */
  importacion: unknown = null
  /** Ids recibidos por POST /importaciones/:id/confirmar, en orden. */
  importacionesConfirmadas: string[] = []
  /** Spec 041: lo que cambió después de la vista previa y no se escribió. */
  omitidos: components['schemas']['TagOmitidoDto'][] = []
  inventario = new InventarioFalso()
  /** Cada petición a la API, como "GET /api/v1/...", para comprobar que una pantalla no pidió nada. */
  peticiones: string[] = []
  /** Cuerpos recibidos por POST /tickets. */
  tickets: unknown[] = []
  /** Si es true, POST /tickets falla como una red caída. */
  redCaida = false
  /** POST /tickets guarda el ticket, pero la respuesta se pierde. */
  pierdeTicket = false
  /** Lo que ya pagó cada TAG (`tm1`…) en otra caja: con un `desde` de esos meses, 409 MES_YA_PAGADO. La casa usa `pagadoCasa`. */
  pagadoEnOtraCaja: Record<string, string> = {}
  /** Se llama al guardar un ticket (p. ej., para cambiar la propuesta). */
  alCobrar: () => void = () => undefined
  /** La API de la spec 036 (T1): POST /tickets exige `desde` (422 DESDE_REQUERIDO) y lo compara con el mes que toca (409 MESES_CAMBIARON). */
  api036 = false
  /** `Idempotency-Key` ya usadas: la misma llave devuelve el mismo ticket, sin volver a validar. */
  private llavesUsadas = new Set<string>()
  /** `Idempotency-Key` de cada alta guardada con `POST /titulares` y el id de su ficha (spec 038). */
  private llavesDeAlta = new Map<string, string>()
  /** La lista de Caja (spec 056, E1). Por omisión, sin titulares: nadie de la lista se confunde con lo que buscan las demás pruebas. */
  titularesDeLista: components['schemas']['TitularFilaDto'][] = []
  /** Consultas de `GET /titulares`, en orden. */
  listados: string[] = []
  /** `GET /tickets/mi-resumen` (spec 056, E3): lo de quien está en sesión. */
  miResumen: components['schemas']['MiResumenDto'] = { hoy: { tickets: 0, entroCentavos: 0, metodos: [], sinCobro: 0 }, mes: { tickets: 0, entroCentavos: 0, metodos: [], sinCobro: 0 }, ritmo: { hoy: 0, dias: [], promedio: null, diasDelPromedio: 0 } }
  /** Solicitudes pendientes que ve la bandeja. */
  solicitudesPendientes = 1
  /** Cuándo se pidieron (spec 056: «La más antigua es de hace 2 h»). */
  creadaEnDePendientes = '2026-11-28T15:00:00.000Z'
  /** Tipo de la solicitud pendiente: `activacion_reposicion` es de legado (la API ya no la aprueba). */
  tipoSolicitud = 'anulacion'
  /** Logo propio de cada privada (SVG): el que se sube en Configuración. */
  logos: Partial<Record<keyof typeof PRIVADAS, string>> = {}
  /** `autorizable` de cada solicitud pendiente (la API lo decide por usuario). */
  autorizable = true
  /** Nombre del titular en la propuesta de cobro; `null` es María Ejemplo. */
  nombreDeCobro: string | null = null
  /** Estados de cobranza de los TAGs de la propuesta (tm1, tm2, tm3); `null` es MOROSO y SUSPENDER. Los OK traen el mes siguiente. */
  estadosDePropuesta: string[] | null = null
  /** Spec 044: el catálogo del SAT. `null`, como una API anterior, que no tiene la ruta: la facturación no se ofrece. */
  catalogoFiscal: { regimenes: { clave: string; nombre: string; fisica: boolean; moral: boolean }[]; usos: { clave: string; nombre: string; regimenes: string[] }[] } | null = null
  /** Cuerpos de `PUT /titulares/:id/datos-fiscales`. */
  readonly fiscalesGuardados: Record<string, unknown>[] = []
  /** Su `visto` (SCRUM-85): lo que la persona tenía en pantalla. */
  readonly fiscalesVistos: unknown[] = []
  /** SCRUM-85: los datos de la factura de t1 ya no son los del cobro. */
  fiscalesCambiaron = false
  fallaFiscal: { estado: number; cuerpo: unknown } | null = null
  /** Los renglones de la propuesta tal cual (tm1, tm2, tm3), con su primer mes sin pagar; manda sobre `estadosDePropuesta`. */
  deudaDePropuesta: { tagId: string; estado: string; desde: string; meses: number }[] | null = null
  /**
   * Spec 024 (keyloop-api PR #99, cb4e7a1): la promo del mes de regalo de la privada. Por omisión activa y sin fechas (Q1: las privadas
   * que cobraban 11 arrancan así), y con ella la anualidad de la vista previa cobra 11. `aplicaHoy` se calcula con `hoyPrivada`.
   */
  promo: { activa: boolean; inicio: string | null; fin: string | null } = { activa: true, inicio: null, fin: null }
  /** Cuerpos recibidos por PUT /promos/mes_regalo, en orden. */
  promosGuardadas: unknown[] = []
  /** Spec 033 (keyloop-api PR #127, 674b13d): «Porta TAG gratis». Nace apagada (R5); `regaladosMes` es el conteo de su tarjeta. */
  promoPorta: { activa: boolean; inicio: string | null; fin: string | null } = { activa: false, inicio: null, fin: null }
  regaladosMes = 0
  /** Métodos de la caja de la privada (GET /configuracion). */
  metodosPago: { activos: string[]; porOmision: string } = { activos: ['efectivo', 'tarjeta'], porOmision: 'efectivo' }
  /** Si es true, POST /tickets compara `totalEsperadoCentavos` y responde 409 TOTAL_CAMBIO, como la API. */
  revisaTotal = false
  /** Cuerpos recibidos por PUT /promos/porta_tag_gratis, en orden. */
  promosPortaGuardadas: unknown[] = []
  /** Fija `portaTagGratis` de GET /configuracion (una configuración vieja); `null` = lo que diga `promoPorta`. */
  portaEnConfiguracion: boolean | null = null
  /** Titular que no es residente: la API real manda `anualidad: null` en cada renglón de la propuesta (cobro.service.ts). */
  sinAnualidad = false
  /** Ticket 't0' anulado, con quién lo pidió y quién lo autorizó. */
  t0Anulado = false
  /** Lo que responde GET /titulares/sin-telefono (003, REQ-16). */
  sinTelefono: { id: string; nombre: string; tipo: string; unidad: { id: string; clave: string } | null }[] = []
  /** `regresos` de la solicitud de anulación pendiente (003, REQ-29). */
  regresos: unknown[] = []
  /** Salidas de la vista previa de la carga al panel (003, REQ-27). */
  salenCarga: unknown[] = []
  /** Spec 017 (UX-W2-4): resultados de `/busqueda` para cualquier consulta; `null` = los de María y la unidad del escenario. */
  resultadosBusqueda: components['schemas']['ResultadoBusquedaDto'][] | null = null
  /** Los `estado` con que se pidió `/busqueda` (filtro del servidor). */
  estadosBuscados: (string | null)[] = []
  /** Entradas de la vista previa de la carga al panel. */
  entranCarga: unknown[] = []
  /** Cuerpos recibidos por POST /tags/:id/estado, con el id. */
  estadosDeTag: { id: string; cuerpo: unknown }[] = []
  /** Spec 017 (W-3): error con que responde POST /tags/:id/estado (p. ej. 409 TITULAR_EN_BAJA); `null` = éxito. */
  errorEstadoTag: { status: number; codigo: string; mensaje: string } | null = null
  /** `avisos` de la propuesta de cobro (TAGs que no se cobran, p. ej. un cancelado). */
  avisosDePropuesta: components['schemas']['AvisoPropuestaDto'][] = []
  /** Cuerpos recibidos por POST /privadas (alta por el administrador, spec 003 T-13). */
  altasPrivada: unknown[] = []
  private privadasNuevas: { id: string; nombre: string }[] = []
  private fallidos = 0
  /** Ticket de la privada (REQ-34): lo que guarda PATCH /configuracion, lo que pide la vista previa y si esta falla. */
  ticketConfig: { textoPublicitario: string | null; telefonoEmergencia: string | null } = { textoPublicitario: '¡¡ ANÚNCIATE AQUÍ (DEMO) !!', telefonoEmergencia: '8710000099' }
  parchesConfig: Record<string, unknown>[] = []
  /** Spec 021: avisos por WhatsApp de la privada (lo que guarda PATCH /configuracion) y si el servidor tiene WhatsApp. */
  recordatorios = { recordatoriosActivos: false, recordatoriosHora: 9, avisoVenceDias: 3, avisoPlazoActivo: false, avisoPlazoDias: 2 }
  recordatoriosDisponibles = true
  /** Spec 021: cuerpos de PUT /titulares/:id/avisos-whatsapp, con el id; `fallaAvisos` responde ese error en vez de guardar. */
  avisosCambiados: { id: string; cuerpo: unknown }[] = []
  fallaAvisos: { estado: number; cuerpo: Record<string, unknown> } | null = null
  /** Spec 031: ids de POST /titulares/:id/portal/restablecer; `fallaPortal` responde ese error en vez de restablecer. */
  portalesRestablecidos: string[] = []
  fallaPortal: { estado: number; cuerpo: Record<string, unknown> } | null = null
  /** Spec 021 (keyloop-api PR #80): lo que responde GET /recordatorios/resumen; `null` = sin corrida hoy. */
  resumenAvisos: Record<string, unknown> | null = null
  /** Cobranza de la privada (spec 007): lo que guarda PATCH /configuracion y devuelve GET. */
  cobranza: { mesesGracia: number; diasAviso: number; diaInicioPeriodo: number; /** Spec 017 (W-1); por omisión 0, como la API. */ diasParaPagar?: number } = { mesesGracia: 1, diasAviso: 5, diaInicioPeriodo: 1 }
  /**
   * Spec 017 (W-4): lo que responde GET /cargas. `null` = una carga generada hoy a mediodía, así el aviso del corte no sale en los
   * specs ajenos; `[]` = todavía no hay cargas. Con `fallaCargas`, GET /cargas responde 500.
   */
  cargas: components['schemas']['CargaDto'][] | null = null
  fallaCargas = false
  /** El "hoy" de la privada (KEYLOOP_HOY en la API real, 2026-12-05 en su arnés); de él y del día de inicio salen `periodoEnCurso` y el de la conversión de tipo. */
  hoyPrivada = '2026-12-05'
  /** Si es true, PATCH /configuracion rechaza el día con el 400 de la API (la web ya valida 1 a 28; así se prueba el camino del error). */
  rechazarDia = false
  vistasPrevias: Record<string, unknown>[] = []
  vistaPreviaFalla = false
  /** Cuerpo del último POST /tickets: el ticket t1 se arma con lo que de verdad se cobró (renglones, descuento y total). */
  cobrado: CuerpoCobro | null = null
  /** Monto, justificación y TAGs de la solicitud `descuento_libre` pendiente. */
  solicitudDescuento = { montoCentavos: 5000, motivo: 'Convenio de pago puntual', alcance: 'tags', tags: [{ tagId: 'tm1', numero: '10000001', montoCentavos: 5000 }] }
  /** Ids de las solicitudes aprobadas con POST /solicitudes/:id/aprobar. */
  aprobadas: string[] = []
  /** Calles activas (SPEC 004): GET /calles solo devuelve estas; la baja las quita. */
  calles: { id: string; nombre: string; claveCorta: string; /** Fija el conteo de GET /calles (lista vieja). */ unidades?: number }[] = [{ id: 'c1', nombre: 'Calle Uno', claveCorta: 'UNO' }]
  /** Spec 058: las listas del domicilio y `POST /unidades`; `null`, una API de antes (404). */
  domicilios: DomiciliosFalsos | null = new DomiciliosFalsos()
  /** Unidades activas por calle: con alguna, la baja y el cambio de clave corta dan 409 CALLE_CON_UNIDADES. */
  unidadesPorCalle: Record<string, number> = {}
  /** Si es true, el 409 CALLE_CON_UNIDADES llega sin `detalles.unidades` (la web usa el `mensaje`). */
  sinDetalleUnidades = false
  /** SCRUM-84: qué pasa con la cuenta al conservarla en `PATCH /titulares/:id`; `fallaEditar` responde ese error en vez de guardar. */
  cambioDePortal: 'movida' | 'separada' | 'ya_tenia' | 'retirada' = 'movida'
  fallaEditar: { estado: number; cuerpo: unknown } | null = null
  /** SCRUM-84: celulares que ya tiene otro titular activo. Salen en la búsqueda (salvo `busquedaCaida`) y se rechazan en todo lo que escribe uno. */
  celularesEnUso: Record<string, { titularId: string; titular: string }> = {}
  busquedaCaida = false
  /** Cuerpos recibidos por PATCH /calles/:id y los ids de POST /calles/:id/baja, en orden. */
  callesEditadas: { id: string; cuerpo: Record<string, unknown> }[] = []
  callesDeBaja: string[] = []
  /** SPEC 009: cuerpos de POST /calles/:id/transferir y, si se fija, el 409 UNIDADES_EN_CONFLICTO con esa lista (vacía = D-1). */
  transferencias: { id: string; cuerpo: Record<string, unknown> }[] = []
  conflictosAlTransferir: { unidadId: string; clave: string; claveDestino: string; existente: { id: string; clave: string } }[] | null = null
  /** Spec 016: movimientos de GET /titulares/:id/historial (cualquier titular) y su primer registro; `fallaHistorial` responde 500. */
  historial: Movimiento[] = historialDeMaria()
  primerRegistro: string | null = '2026-10-01T15:00:00.000Z'
  fallaHistorial = false
  /** Cuerpos recibidos por PUT /titulares/:id/nota, con el id. */
  notas: { id: string; cuerpo: unknown }[] = []
  /** Cuerpos recibidos por POST /titulares/:id/tipo (SPEC 005), con el id. */
  conversiones: { id: string; cuerpo: Record<string, unknown> }[] = []
  /** Si no es null, la siguiente conversión responde este error (403, red caída) en vez de convertir. */
  fallaConversion: { estado: number; cuerpo: Record<string, unknown> } | 'red' | null = null
  /**
   * Spec 008 (contrato keyloop-api@cff8a1e): modalidad de cobro de la privada. En `por_unidad` la casa UNO-A-101 (María Ejemplo y
   * Jorge Muestra) paga una cuota que cubre sus TAGs: la propuesta trae `cuotaCasa`, la vista previa `casa` y las fichas el estado de la casa.
   */
  modalidad: 'por_tag' | 'por_unidad' = 'por_tag'
  /** Lo que responde GET /configuracion/modalidad/impacto (P-13); `null` responde 500. */
  impacto: { casas: number; casasDisparejas: number } | null = { casas: 40, casasDisparejas: 12 }
  /** `tarifas.mensual_unidad` (centavos). */
  cuotaCasa = 60000
  /** `unidades.pagado_hasta` de UNO-A-101 ("AAAA-MM"); `null` = la casa nunca ha pagado (P-6). */
  pagadoCasa: string | null = '2026-11'
  /** Cuerpos recibidos por POST /cobro/vista-previa, en orden. */
  borradores: Record<string, unknown>[] = []
  /**
   * Spec 010 (contrato keyloop-api@395fa03): gastos en efectivo. `dia` es el día local de la privada (por omisión `hoyPrivada`);
   * `solicitud` es la cancelación pendiente (D-1: siempre por solicitud), con quién la pidió y su motivo.
   */
  gastos: GastoFalso[] = []
  /** SCRUM-79: lo que hay en la caja, para rechazar con 422 `EFECTIVO_INSUFICIENTE` lo que pida más en efectivo. Nulo: no se revisa. */
  enCaja: { centavos: number; cierreFecha: string | null } | null = null
  /** SCRUM-82: el dinero con el que empezó la caja; nulo, sin configurar. De entrada, contada antes de todos los datos de prueba. */
  cajaInicial: { fecha: string; montoCentavos: number; desglose: PiezasFalsas; saldoInicialCentavos: number; version: number; por: PersonaRef; en: string } | null = {
    fecha: '2026-10-01', montoCentavos: 500000, desglose: [{ denominacionCentavos: 50000, cantidad: 10 }], saldoInicialCentavos: 500000, version: 1, por: { id: 'u4', nombre: 'Rosa Garza' }, en: '2026-10-01T15:00:00.000Z',
  }
  /** Cuerpos de PUT /configuracion/caja-inicial, en orden. */
  cajasRecibidas: components['schemas']['GuardarCajaInicialDto'][] = []
  /** Si es true, POST /gastos responde 409 DIA_CERRADO (D-6). */
  diaCerrado = false
  /** Cuerpos y llaves de POST /gastos, y cuerpos de POST /gastos/:id/solicitar-cancelacion, en orden. */
  altasGasto: { cuerpo: Record<string, unknown>; llave: string | undefined }[] = []
  cancelacionesGasto: { id: string; cuerpo: Record<string, unknown> }[] = []
  /**
   * Spec 012 (contrato keyloop-api@fe4360f): lo que responde GET /reportes/cierre para cualquier día válido. Por omisión, el
   * reporte F1 del frame 14; `reporteF1Vacio()` es el del frame 15. `null` responde 500.
   */
  reporteCierre: Record<string, unknown> | null = reporteF1()
  /** Si no es null, GET /reportes/cierre/pdf responde este error en vez del PDF. */
  fallaPdfReporte: { estado: number; cuerpo: Record<string, unknown> } | null = null
  /** Fechas pedidas a GET /reportes/cierre/pdf, en orden. */
  pdfsReporte: string[] = []
  /**
   * Spec 014 (contrato keyloop-api@1e624b1, `proyecciones.service.ts`): `POST /proyecciones` responde las cifras F1 (frames 01 y 02)
   * y agrega la corrida de la privada activa al histórico. `sinTarifaProyeccion` hace que la privada activa no tenga tarifa (422
   * `SIN_TARIFA`); en "Todas", Demo Poniente siempre se omite (DV-7).
   */
  historialProyeccion = historialF1()
  sinTarifaProyeccion = false
  /** Si no es null, POST /proyecciones responde este error (después de las reglas de permiso). */
  fallaProyeccion: { estado: number; cuerpo: Record<string, unknown> } | null = null
  /** Cuerpos de POST /proyecciones y corridas pedidas a GET /proyecciones/:id/pdf, en orden. */
  corridasProyeccion: Record<string, unknown>[] = []
  pdfsProyeccion: string[] = []
  /**
   * Spec 011 (contrato keyloop-api@fe4360f, `cierres.service.ts`): cierres de caja de la privada activa. `cobrosEfectivo` es el
   * efectivo cobrado (tickets vigentes) por día local; los gastos salen de `gastos`. `movimientos` son los posteriores al cierre de
   * cada fecha. `ajustePendiente` es la solicitud `cierre_ajuste` abierta (siempre del último cierre).
   */
  /**
   * Spec 020 F2 (T-7, contrato keyloop-api #95): la lista «Pagos en línea». `pagosEnLinea` son los pagos de la privada activa con sus
   * alertas; `consultasPagos`, la query de cada `GET /pagos-en-linea`; `resolverPago`, la respuesta forzada de resolver (404/409).
   * `ticketEnLinea`: `GET /tickets` agrega el folio 102 cobrado en línea (sin cajero) y `GET /tickets/tl` es su detalle.
   */
  pagosEnLinea: PagoFalso[] = []
  barridoPagos: { ultimaCorridaEn: string | null; atrasado: boolean; umbralMin: number } = { ultimaCorridaEn: '2026-12-18T15:00:00.000Z', atrasado: false, umbralMin: 45 }
  pagarDisponible = true
  pagosActivo = true
  consultasPagos: Record<string, string>[] = []
  resoluciones: { id: string; motivo: string }[] = []
  /** Spec 025 (T-3): cada `POST /pagos-en-linea/:id/devolucion-manual` (pago y cuerpo). */
  devolucionesManuales: { pagoId: string; cuerpo: unknown }[] = []
  activaciones: { activo: boolean; motivo?: string }[] = []
  resolverPago: { estado: number; codigo: string; mensaje: string } | null = null
  ticketEnLinea = false
  cierres: CierreFalso[] = []
  cobrosEfectivo: Record<string, { centavos: number; tickets: number }> = {}
  movimientos: Record<string, MovimientoFalso[]> = {}
  ajustePendiente: { cierreId: string; ajusteCentavos: number; ajusteDesglose?: PiezasFalsas; motivo: string; por: PersonaRef; en: string } | null = null
  /** Como la API anterior a la spec 053: no conoce los billetes y las monedas y el cajero no ve ni cierra el corte. */
  apiSinDesglose = false
  /** Cuerpos de POST /cierres y de POST /cierres/:id/ajuste, en orden. */
  cierresRecibidos: Record<string, unknown>[] = []
  /** Spec 057: la API anterior, que no conoce las correcciones. */
  apiSin057 = false
  correccionesRecibidas: { id: string; llave: string | undefined; cuerpo: Record<string, unknown> }[] = []
  vistasPedidas: { id: string; cuerpo: Record<string, unknown> }[] = []
  private llavesDeCorreccion = new Map<string, string>()
  ajustesRecibidos: { id: string; cuerpo: Record<string, unknown> }[] = []

  /**
   * Spec 019 (contrato keyloop-api #72 y #73): solicitudes de suspensión de TAG y reembolsos aprobados. El sugerido de cada TAG
   * sale de `sugeridos` (por id); sin entrada, 0 sin desglose. La regla del adeudo es la de la API (P null, SUSPENDER o P < H − 1).
   */
  suspensiones: SuspensionFalsa[] = []
  /** Spec 019: `suspendido` de la casa UNO-A-101 (en por casa); `null` = no está suspendida. */
  suspendidoCasa: components['schemas']['SuspendidoDto'] | null = null
  sugeridos: Record<string, components['schemas']['SugeridoReembolsoDto']> = {}
  reembolsos: (components['schemas']['ReembolsoDelDiaDto'] & { dia: string })[] = []
  /** Cuerpos de POST /tags/:id/solicitar-suspension y de POST /solicitudes/ss-:id/aprobar, en orden. */
  solicitudesSuspension: { id: string; cuerpo: Record<string, unknown> }[] = []
  aprobacionesSuspension: { id: string; cuerpo: Record<string, unknown> }[] = []

  /**
   * Spec 035 (T-0 de la 035): lo que pide un administrador nace aprobado. `ticketsAnulados` son los que se anularon en la sesión;
   * `efectoDeAnular` fija los `regresos` de la vista previa y `falloDeAnular`, el rechazo de la anulación. `resueltas` son las
   * solicitudes ya resueltas (Historial y Mis solicitudes); las que nacen aprobadas se agregan solas.
   */
  ticketsAnulados: Record<string, { motivo: string; por: PersonaRef; autorizo: PersonaRef; devolucion?: { montoCentavos: number; metodo?: 'efectivo' | 'transferencia' } }> = {}
  anulaciones: { id: string; cuerpo: Record<string, unknown> }[] = []
  /**
   * Spec 043: tickets que no son t0 ni t1, tal como los daría `GET /tickets/:id` (p. ej. el 120, anulado y con saldo). El que se cobra con
   * `sustituyeTicketId` es siempre t1, folio 101. `precioMes` cambia la mensualidad para los ejemplos de la spec.
   */
  detalles: Record<string, components['schemas']['TicketDetalleDto']> = {}
  precioMes = PRECIO_MES
  /** Cuerpos de POST /solicitudes/:id/aprobar de las anulaciones de `solicitudesPendientes`, y lo que pidieron. */
  aprobadasCon: unknown[] = []
  devolucionPedida: components['schemas']['DevolucionVistaDto'] | null = null
  /** Lo que suma a la propuesta un ticket con su anulación por autorizar en una casa. */
  casaPorAutorizar: components['schemas']['PropuestaDto']['casaPorAutorizar'] = undefined
  dineroRetenido: components['schemas']['DineroRetenidoDto'][] = []
  /**
   * Spec 052: «Anulados y cobrados de nuevo sin autorización» de `GET /cierres/dia` y de `GET /reportes/cierre` (si no es null, manda sobre el
   * de `reporteCierre`). El ticket de `anulaTicketId` es uno de `detalles`, vigente; al cobrar queda anulado y lo sustituye t1, folio 101.
   */
  anuladosSinAutorizacion: components['schemas']['AnuladosSinAutorizacionDto'] = { filas: [], porUsuario: [], total: { veces: 0, devueltoCentavos: 0, cobradoCentavos: 0 } }
  ticketsConSaldo: components['schemas']['TicketConSaldoDto'][] = []
  /** Filas de `GET /tickets` en lugar de las de siempre. */
  filasDeTickets: components['schemas']['TicketFilaDto'][] | null = null
  efectoDeAnular: components['schemas']['RegresoDto'][] | null = null
  falloDeAnular: { estado: number; cuerpo: { codigo: string; mensaje: string } } | null = null
  resueltas: components['schemas']['SolicitudDto'][] = []
  /** Spec 036: el ticket t1 tal como quedó al cobrar y lo que había antes (para anularlo). */
  private vistaCobrada: ReturnType<ApiFalsa['vistaPrevia']> | null = null
  private antesDeCobrar: { tags: { t: Record<string, unknown>; antes: Record<string, unknown> }[]; casa: components['schemas']['SuspendidoDto'] | null; pagadoCasa: string | null } | null = null
  /** Spec 036: fuerza 422 `REANUDAR_SIN_MES` (la web no baja del mínimo, así que no lo provoca). */
  exigeMasMeses = false
  /** Precios que cambian respecto a los de siempre (GET /tarifas/vigente). */
  tarifa: Record<string, number> = {}
  /** Spec 036, mes ya pagado: cuerpos de POST /tags/:id/reanudar y /unidades/:id/reanudar, en orden. */
  reanudados: { id: string; cuerpo: unknown }[] = []
  /** Cuerpos de POST /unidades/:id/estado, en orden. */
  estadosDeCasa: { id: string; cuerpo: unknown }[] = []
  /** Las consultas de GET /solicitudes/historial, en orden. */
  consultasHistorial: Record<string, string>[] = []
  /** "MÉTODO ruta" cuya petición no llega a la API (red caída). */
  sinRed: RegExp | null = null
  /** "MÉTODO ruta" que la API sí procesa, pero cuya respuesta se pierde. */
  pierdeRespuesta: RegExp | null = null

  /**
   * Spec 028 (contrato keyloop-api #112): acceso de padres y ciclo único de la privada. `afecta` sale nulo para el cajero, como en la
   * API. `sinApi028` simula la API anterior: 404 en las rutas nuevas y sin los campos nuevos. `fallaAcceso` responde ese error al PUT.
   */
  accesoPadres: components['schemas']['AccesoPadresDto'] = { suspendido: false, cambiadoEn: null, cambiadoPor: null, cargaPendiente: false, afecta: { titulares: 62, tags: 71, sinPuesto: 4 } }
  ciclo: components['schemas']['CicloDto'] | null = null
  sinApi028 = false
  fallaAcceso: { estado: number; cuerpo: Record<string, unknown> } | null = null
  /** El PUT del acceso guarda, pero la respuesta se pierde (red cortada). */
  cortaRespuestaAcceso = false
  /** Cuerpos de PUT /configuracion/acceso-padres y de PUT /ciclos/actual, en orden. */
  accesosGuardados: unknown[] = []
  ciclosGuardados: unknown[] = []
  /** El titular del ticket `t1`; `null` es María. */
  titularDelTicket: { id: string; nombre: string } | null = null
  /** `cargaAnteriorId` de la vista previa de la carga; `null` = primera carga. */
  cargaAnterior: string | null = null
  totalesCarga = { filas: 3, tags: 5 }

  private acceso028(ruta: Route, url: URL, metodo: string): Promise<void> | undefined {
    const esAcceso = url.pathname === '/api/v1/configuracion/acceso-padres'
    if ((!esAcceso && url.pathname !== '/api/v1/ciclos/actual') || this.sinApi028) return undefined
    const rol = this.persona!.rol
    if (metodo === 'PUT') {
      const b = ruta.request().postDataJSON() as Record<string, unknown>
      ;(esAcceso ? this.accesosGuardados : this.ciclosGuardados).push(b)
      if (rol !== 'administrador') return this.json(ruta, 403, { codigo: 'SIN_PERMISO', mensaje: 'No tienes permiso para esta acción.' })
      if (esAcceso) {
        if (this.fallaAcceso) return this.json(ruta, this.fallaAcceso.estado, this.fallaAcceso.cuerpo)
        if (b.suspendido !== this.accesoPadres.suspendido) {
          this.accesoPadres = { ...this.accesoPadres, suspendido: b.suspendido as boolean, cambiadoEn: `${this.hoyPrivada}T15:10:00.000Z`, cambiadoPor: { id: 'u4', nombre: 'Rosa Garza' }, cargaPendiente: !this.accesoPadres.cargaPendiente }
        }
        if (this.cortaRespuestaAcceso) return ruta.abort('failed')
      } else {
        const [inicio, fin] = [String(b.inicio), String(b.fin)]
        if (fin <= inicio) return this.error400(ruta, 'fin', 'El fin debe ser después del inicio.')
        // Como la API: cada guardado es otra versión, con otro `id`.
        this.ciclo = { id: `ciclo-${this.ciclosGuardados.length}`, nombre: `${inicio.slice(0, 4)}-${fin.slice(0, 4)}`, inicio, fin }
      }
    }
    return this.json(ruta, 200, esAcceso ? { ...this.accesoPadres, afecta: rol === 'cajero' ? null : this.accesoPadres.afecta } : { ciclo: this.ciclo })
  }

  /** `accesoPadresSuspendido` como la API: solo en TAGs que entrarían con el acceso abierto. */
  private conAcceso(f: Ficha): Ficha {
    if (this.sinApi028) return f
    const padre = this.accesoPadres.suspendido && f.tipo === 'escolar' && f.puesto !== 'docente'
    const tags = (f.tags as Record<string, unknown>[]).map((t) => ({
      ...t, accesoPadresSuspendido: padre && t.estadoAdmin === 'activo' && ['OK', 'AVISAR', 'MOROSO'].includes(String(t.estadoCobranza)) && !(t.suspendido as { vigente?: boolean } | null)?.vigente,
    }))
    return { ...f, tags, accesoPadresSuspendido: tags.some((t) => t.accesoPadresSuspendido) }
  }

  /** `sin_cobro_desde` de cada TAG convertido (la vista no lo expone; sirve para el adeudo anterior). */
  private sinCobroDesde = new Map<string, string>()

  // --- Spec 008: la casa UNO-A-101 en una privada por casa, como keyloop-api@cff8a1e (modulos/unidades/casa.ts) ---

  private periodo() {
    return periodoDe(this.hoyPrivada, this.cobranza.diaInicioPeriodo)
  }

  /** Estado de cobranza de un pagado hasta, con la gracia de la privada (sin AVISAR: el escenario no lo usa). */
  private estadoDe(pagado: string | null) {
    if (pagado === null) return 'SIN_PAGO'
    const atraso = aIndice(this.periodo()) - aIndice(pagado)
    return atraso <= 0 ? 'OK' : atraso <= this.cobranza.mesesGracia ? 'MOROSO' : 'SUSPENDER'
  }

  private casaVista() {
    const p = this.pagadoCasa
    const estado = this.estadoDe(p)
    const mesesAtraso = p && (estado === 'MOROSO' || estado === 'SUSPENDER') ? aIndice(this.periodo()) - aIndice(p) : 0
    return { unidadId: 'u101', clave: 'UNO-A-101', pagadoHasta: p, estadoCobranza: estado, suspension: suspensionDe(estado, mesesAtraso), mesesAtraso, suspendido: this.suspendidoCasa }
  }

  /** Los TAGs que cubre la casa: los 2 de María y el de Jorge Muestra (otro residente de la misma casa, P-9). */
  private tagsCubiertos() {
    return [
      { tagId: 'tm1', numero: '10000001', titularId: 'maria', titular: 'María Ejemplo', vehiculo: { id: 'vm1', descripcion: 'Versa gris', placas: 'ABC-123' } },
      { tagId: 'tm2', numero: '10000002', titularId: 'maria', titular: 'María Ejemplo', vehiculo: { id: 'vm2', descripcion: 'Aveo rojo', placas: 'XYZ-456' } },
      { tagId: 'tj1', numero: '10000789', titularId: 'jorge', titular: 'Jorge Muestra', vehiculo: { id: 'vj1', descripcion: 'Kia Rio', placas: 'JMR-552' } },
    ]
  }

  /** En por casa, la ficha de María trae su casa y sus TAGs con el pagado de la casa (espejo, R-2). */
  private conCasa(f: Ficha): Ficha {
    if (this.modalidad !== 'por_unidad' || f.id !== 'maria') return f
    const c = this.casaVista()
    return { ...f, casa: c, tags: (f.tags as Record<string, unknown>[]).map((t) => ({ ...t, cubiertoPorCasa: true, pagadoHasta: c.pagadoHasta, estadoCobranza: c.estadoCobranza, suspension: c.suspension, mesesAtraso: c.mesesAtraso, ...(c.suspendido ? { suspendido: c.suspendido } : {}) })) }
  }

  /** Cómo queda la casa con la cuota del borrador (`casa` de la vista previa y del ticket). */
  private casaResultado(cuota: { meses: number; reanudar?: unknown } | undefined) {
    const x = cuota?.reanudar ? this.reactivacionDeCasa() : null
    const p = x ? x.recalculado : this.pagadoCasa
    const desde = p ? deIndice(aIndice(p) + 1) : this.periodo()
    const nuevo = cuota ? deIndice(aIndice(desde) + cuota.meses - 1) : p
    const suspension = (m: string | null) => suspensionDe(this.estadoDe(m), m === null ? 0 : aIndice(this.periodo()) - aIndice(m))
    return { unidadId: 'u101', clave: 'UNO-A-101', estadoActual: this.estadoDe(p), estadoNuevo: this.estadoDe(nuevo), suspensionActual: suspension(p), suspensionNueva: suspension(nuevo), pagadoHastaAnterior: p, pagadoHastaNuevo: nuevo, tagsCubiertos: this.tagsCubiertos(), reanuda: x?.reanuda ?? null }
  }

  /** 422 de la API en por casa: un TAG cubierto no paga mensualidad propia (R-4) y una casa sin pagos no compra TAGs sin cuota (P-6). */
  private errorDeCasa(b: CuerpoCobro) {
    if (this.modalidad !== 'por_unidad' || b.titularId !== 'maria') return null
    const cubierto = (b.renglones ?? []).find((r) => r.tagIndiceAlta !== undefined || ['tm1', 'tm2'].includes(r.tagId ?? ''))
    if (cubierto) return { codigo: 'TAG_CUBIERTO_POR_CASA', mensaje: 'Ese TAG lo cubre la cuota de su casa: se cobra la cuota de la casa, no el TAG.', detalles: cubierto.tagId ? { tagId: cubierto.tagId } : { tagIndiceAlta: cubierto.tagIndiceAlta } }
    if (this.pagadoCasa === null && (b.alta?.tags?.length ?? 0) > 0 && !b.cuotaCasa) return { codigo: 'CUOTA_CASA_REQUERIDA', mensaje: 'La casa no tiene pagos: la venta del TAG lleva al menos un mes de cuota de la casa.', detalles: { unidadId: 'u101' } }
    return null
  }

  private vista() {
    const p = this.persona!
    return {
      usuario: { id: p.id, nombre: p.nombre, rol: p.rol },
      empresa: EMPRESA,
      privadas: [...p.privadas.map((k) => PRIVADAS[k]), ...(p.rol === 'administrador' ? this.privadasNuevas : [])],
      privadaActiva: this.activa ? { ...PRIVADAS[this.activa], tieneLogo: !!this.logos[this.activa] } : null,
      requiereElegirPrivada: p.privadas.length > 1 && this.activa === null,
    }
  }

  private json(ruta: Route, estado: number, cuerpo?: unknown) {
    if (this.pierdeRespuesta?.test(`${ruta.request().method()} ${new URL(ruta.request().url()).pathname}`)) return ruta.abort('connectionreset')
    return ruta.fulfill({
      status: estado,
      contentType: 'application/json',
      body: cuerpo === undefined ? '' : JSON.stringify(cuerpo),
    })
  }

  private noAutenticado(ruta: Route) {
    return this.json(ruta, 401, { codigo: 'NO_AUTENTICADO', mensaje: 'Entra con tu usuario y contraseña.' })
  }

  async instalar(page: Page) {
    await page.route('**/api/v1/**', async (ruta) => {
      const req = ruta.request()
      const url = new URL(req.url())
      const metodo = req.method()
      this.peticiones.push(`${metodo} ${url.pathname}`)
      if (this.sinRed?.test(`${metodo} ${url.pathname}`)) return ruta.abort('internetdisconnected')

      if (url.pathname === '/api/v1/sesion' && metodo === 'POST') {
        const { usuario, contrasena } = req.postDataJSON() as { usuario: string; contrasena: string }
        const p = PERSONAS[usuario]
        if (!p || contrasena !== this.contrasena) {
          return this.json(ruta, 401, { codigo: 'NO_AUTENTICADO', mensaje: 'Usuario o contraseña incorrectos.' })
        }
        this.persona = p
        this.vencida = false
        this.activa = p.privadas.length === 1 ? p.privadas[0]! : null
        return this.json(ruta, 200, this.vista())
      }

      if (url.pathname === '/api/v1/configuracion/logo' && metodo === 'GET') {
        const propio = this.activa ? this.logos[this.activa] : undefined
        if (!propio) return this.json(ruta, 404, { codigo: 'NO_ENCONTRADO', mensaje: 'Sin logo.' })
        return ruta.fulfill({ status: 200, contentType: 'image/svg+xml', body: propio })
      }
      if (url.pathname === '/api/v1/configuracion/logo') {
        if (!this.activa) return this.json(ruta, 404, { codigo: 'NO_ENCONTRADO', mensaje: 'Sin logo.' })
        // Subir guarda un logo de 2:1 (no 5:1) para la privada activa; quitar lo borra.
        if (metodo === 'PUT') this.logos[this.activa] = LOGO_2A1
        else delete this.logos[this.activa]
        return ruta.fulfill({ status: 204 })
      }

      if (!this.persona || this.vencida) return this.noAutenticado(ruta)
      if (this.exigirElegir && url.pathname !== '/api/v1/sesion') {
        return this.json(ruta, 409, { codigo: 'ELEGIR_PRIVADA', mensaje: 'Elige una privada para continuar.' })
      }

      if (url.pathname === '/api/v1/sesion' && metodo === 'GET') return this.json(ruta, 200, this.vista())
      if (url.pathname === '/api/v1/sesion' && metodo === 'DELETE') {
        this.persona = null
        this.activa = null
        return this.json(ruta, 204)
      }
      if (url.pathname === '/api/v1/sesion/contrasena' && metodo === 'PUT') {
        // Misma lógica que keyloop-api: 429 tras 5 fallos, 422 si la actual no coincide, 400 si no cambia.
        const { actual, nueva } = req.postDataJSON() as { actual: string; nueva: string }
        this.cambiosContrasena.push({ actual, nueva, origin: req.headers()['origin'] })
        if (this.fallidos >= 5) return this.json(ruta, 429, { codigo: 'DEMASIADOS_INTENTOS', mensaje: 'Demasiados intentos fallidos; espera 15 minutos.' })
        if (actual !== this.contrasena) {
          this.fallidos++
          return this.json(ruta, 422, { codigo: 'CONTRASENA_INCORRECTA', mensaje: 'La contraseña actual no es correcta.' })
        }
        this.fallidos = 0
        this.contrasena = nueva
        return this.json(ruta, 200, { sesionesCerradas: 1 })
      }
      if (url.pathname === '/api/v1/sesion/privada' && metodo === 'PUT') {
        const { privadaId } = req.postDataJSON() as { privadaId: string }
        const clave = this.persona.privadas.find((k) => PRIVADAS[k].id === privadaId)
        if (!clave) return this.json(ruta, 404, { codigo: 'NO_ENCONTRADO', mensaje: 'No se encontró.' })
        this.activa = clave
        this.exigirElegir = false
        this.cambios.push(PRIVADAS[clave].nombre)
        return this.json(ruta, 200, this.vista())
      }
      if (url.pathname === '/api/v1/privadas' && metodo === 'GET') {
        return this.json(ruta, 200, [...Object.values(PRIVADAS), ...this.privadasNuevas])
      }
      if (url.pathname === '/api/v1/privadas' && metodo === 'POST') {
        if (this.persona.rol !== 'administrador') return this.json(ruta, 403, { codigo: 'SIN_PERMISO', mensaje: 'No tienes permiso para esta acción.' })
        const cuerpo = req.postDataJSON() as { nombre: string }
        this.altasPrivada.push(cuerpo)
        const id = `44444444-4444-4444-8444-44444444444${this.privadasNuevas.length}`
        this.privadasNuevas.push({ id, nombre: cuerpo.nombre })
        return this.json(ruta, 201, { id })
      }
      // Spec 056 (E4): sin avisos al equipo. Los de verdad, en `AvisosFalsos` (`avisos-056.ts`).
      if (url.pathname === '/api/v1/avisos-equipo/mios') return this.json(ruta, 200, { privadaId: PRIVADAS[this.activa!].id, avisos: [] })
      if (url.pathname === '/api/v1/avisos-equipo' && metodo === 'GET') return this.json(ruta, 200, [])
      const inventario = this.inventarioApi(ruta, url, metodo)
      if (inventario) return inventario
      const acceso = this.acceso028(ruta, url, metodo)
      if (acceso) return acceso
      const domicilio = await this.domicilios?.responder(metodo, url, () => req.postDataJSON())
      if (domicilio) return this.json(ruta, domicilio.estado, domicilio.cuerpo)
      const titulares = this.titularesApi(ruta, url.pathname, metodo)
      if (titulares) return titulares
      const autoaprobacion = this.autoaprobacionApi(ruta, url, metodo)
      if (autoaprobacion) return autoaprobacion
      const suspension = this.suspensionApi(ruta, url, metodo)
      if (suspension) return suspension
      const cajaInicial = this.cajaInicialApi(ruta, url, metodo)
      if (cajaInicial) return cajaInicial
      const cierres = this.cierresApi(ruta, url, metodo)
      if (cierres) return cierres
      const gastos = this.gastosApi(ruta, url, metodo)
      if (gastos) return gastos
      const reporte = this.reporteApi(ruta, url, metodo)
      if (reporte) return reporte
      const proyeccion = this.proyeccionApi(ruta, url, metodo)
      if (proyeccion) return proyeccion
      const caja = this.cajaApi(ruta, url, metodo)
      if (caja) return caja
      const pagos = this.pagosApi(ruta, url, metodo, req.postDataJSON.bind(req))
      if (pagos) return pagos
      if (url.pathname === '/api/v1/importaciones' && metodo === 'POST' && this.importacion) return this.json(ruta, 200, this.importacion)
      const confirmada = /^\/api\/v1\/importaciones\/([^/]+)\/confirmar$/.exec(url.pathname)
      if (confirmada && metodo === 'POST' && this.importacion) {
        // Como keyloop-api: ConfirmadaDto trae solo los conteos de filas; el historial no viene (D-11 de la spec 015).
        this.importacionesConfirmadas.push(confirmada[1])
        return this.json(ruta, 201, { id: confirmada[1], estado: 'confirmada', conteos: (this.importacion as Resumen).conteos, omitidos: this.omitidos })
      }
      return this.json(ruta, 404, { codigo: 'NO_ENCONTRADO', mensaje: 'No se encontró.' })
    })
  }

  /** Spec 041: `/inventario` (supervisor y administrador), y la disponibilidad de un número y la lupa de libres (los tres roles). */
  private inventarioApi(ruta: Route, url: URL, metodo: string): Promise<void> | undefined {
    const gestiona = this.persona!.rol !== 'cajero'
    const responder = (r: { estado: number; cuerpo: unknown } | undefined) => r && this.json(ruta, r.estado, r.cuerpo)
    if (url.pathname === '/api/v1/tags/disponibilidad') {
      const numero = url.searchParams.get('numero')!
      const hallado = [...this.titulares.values()].find((f) => (f.tags as { numero: string }[] | undefined)?.some((t) => t.numero === numero))
      // Sin fichas cargadas, el 10000001 es de María, como en `/busqueda`.
      const dueno = hallado ? { titularId: String(hallado.id), nombre: String(hallado.nombre) } : numero === '10000001' ? { titularId: 'maria', nombre: 'María Ejemplo' } : null
      const reutilizable = !!this.detalles[url.searchParams.get('sustituyeTicketId') ?? url.searchParams.get('anulaTicketId') ?? '']?.tagsReutilizables.some((t) => t.numero === numero)
      return responder(this.inventario.disponibilidad(numero, gestiona, dueno, reutilizable))
    }
    if (url.pathname === '/api/v1/tags/libres') return responder(this.inventario.libres(url.searchParams))
    if (!url.pathname.startsWith('/api/v1/inventario/')) return undefined
    if (!gestiona) return this.json(ruta, 403, { codigo: 'SIN_PERMISO', mensaje: 'No tienes permiso para esta acción.' })
    const req = ruta.request()
    return responder(this.inventario.atender(metodo, url, () => req.postDataJSON() as unknown, req.headers()['idempotency-key'] ?? '', this.persona!.nombre, `${this.hoyPrivada}T18:00:00.000Z`))
  }

  /** GET y PATCH /configuracion responden la configuración completa, como keyloop-api. */
  /** Spec 045: los cuatro datos de la privada que llevan los reglamentos. */
  reglamentos: Record<string, string | null> = { fraccionamientoNombre: 'Fraccionamiento Demo Norte', casetaResidentes: 'Caseta Norte', casetaVisitas: 'Caseta Sur', asociacionColonos: 'Asociación de Colonos Demo Norte' }
  private configuracion() {
    return {
      ...this.reglamentos,
      privadaId: PRIVADAS.norte.id, nombre: 'Demo Norte', ...this.cobranza, formatoTicket: 'carta', textoAgradecimiento: null, textoPublicitario: this.ticketConfig.textoPublicitario, telefonoEmergencia: this.ticketConfig.telefonoEmergencia,
      categoriasCarga: {}, topeVigenciaEscolarMeses: 12, metodosPago: this.metodosPago,
      logo: { origen: 'ninguno' }, zonaHoraria: 'America/Monterrey', hoy: this.hoyPrivada, periodoEnCurso: periodoDe(this.hoyPrivada, this.cobranza.diaInicioPeriodo),
      diasParaPagar: this.cobranza.diasParaPagar ?? 0, corteDelPeriodo: corteDe(this.hoyPrivada, this.cobranza.diaInicioPeriodo, this.cobranza.diasParaPagar ?? 0),
      modalidadCobro: this.modalidad, ...this.recordatorios, recordatoriosDisponibles: this.recordatoriosDisponibles,
      portaTagGratis: this.portaEnConfiguracion ?? this.promoVigente(this.promoPorta),
    }
  }

  private error400(ruta: Route, campo: string, mensaje: string) {
    return this.json(ruta, 400, { codigo: 'VALIDACION', mensaje, campos: [{ campo, codigo: 'INVALIDO', mensaje }] })
  }

  /** Como keyloop-api (003/T-19): obligatorio salvo visita y personal especial; 10 dígitos; el provisional no se acepta. */
  private errorDeTelefono(valor: unknown, tipo: string): string | null {
    const v = valor === null || valor === undefined ? '' : String(valor).trim()
    if (!v) return ['visita_programada', 'personal_especial'].includes(tipo) ? null : 'Escriba un teléfono de 10 dígitos'
    if (/^0{10}$/.test(v)) return 'Escriba el teléfono real del titular'
    return /^\d{10}$/.test(v) ? null : 'Escriba un teléfono de 10 dígitos'
  }

  private calleDto(c: ApiFalsa['calles'][number]) {
    return { id: c.id, nombre: c.nombre, claveCorta: c.claveCorta, unidades: c.unidades ?? this.unidadesPorCalle[c.id] ?? 0 }
  }

  /** Como keyloop-api (SPEC 009, R-1): solo el admin; 400 si destino = origen; 404 si alguna no está activa; todo o nada. */
  private transferirCalle(ruta: Route, id: string, b: Record<string, unknown>) {
    this.transferencias.push({ id, cuerpo: b })
    if (this.persona!.rol !== 'administrador') return this.json(ruta, 403, { codigo: 'SIN_PERMISO', mensaje: 'No tienes permiso para esta acción.' })
    if (b.calleDestinoId === id) return this.error400(ruta, 'calleDestinoId', 'La calle destino debe ser otra.')
    const origen = this.calles.find((x) => x.id === id)
    const destino = this.calles.find((x) => x.id === b.calleDestinoId)
    if (!origen || !destino) return this.json(ruta, 404, { codigo: 'NO_ENCONTRADO', mensaje: 'No se encontró lo que buscas.' })
    if (this.conflictosAlTransferir) {
      return this.json(ruta, 409, { codigo: 'UNIDADES_EN_CONFLICTO', mensaje: 'Algunas unidades chocan con claves que ya existen: no se movió nada.', detalles: { conflictos: this.conflictosAlTransferir } })
    }
    const n = this.unidadesPorCalle[id] ?? 0
    const unidades = Array.from({ length: n }, (_, i) => ({ id: `u-${id}-${i}`, claveAntes: `${origen.claveCorta}-A-${101 + i}`, claveDespues: `${destino.claveCorta}-A-${101 + i}` }))
    this.unidadesPorCalle[destino.id] = (this.unidadesPorCalle[destino.id] ?? 0) + n
    this.unidadesPorCalle[id] = 0
    delete origen.unidades
    const vistaOrigen = this.calleDto(origen)
    if (b.darDeBaja === true) this.calles = this.calles.filter((x) => x !== origen)
    return this.json(ruta, 200, { origen: vistaOrigen, destino: this.calleDto(destino), unidades, origenEnBaja: b.darDeBaja === true })
  }

  /** SCRUM-84: el 409 `CELULAR_EN_USO` de la API; `null` si nadie lo tiene. */
  private enUso(celular: unknown) {
    const detalles = this.celularesEnUso[String(celular)]
    const mensaje = 'Ese número ya está en uso.'
    return detalles ? { codigo: 'CELULAR_EN_USO', mensaje, campos: [{ campo: 'celular', codigo: 'en_uso', mensaje }], detalles } : null
  }

  /** Titulares y su "completar" (REQ-129): solo escribe lo vacío; un dato ya capturado da 409 y no se escribe nada. */
  private titularesApi(ruta: Route, ruta_: string, metodo: string): Promise<void> | undefined {
    const req = ruta.request()
    if (ruta_ === '/api/v1/calles' && metodo === 'GET') return this.json(ruta, 200, this.calles.map((c) => this.calleDto(c)))
    const transferir = /^\/api\/v1\/calles\/([^/]+)\/transferir$/.exec(ruta_)
    if (transferir && metodo === 'POST') return this.transferirCalle(ruta, transferir[1]!, (req.postDataJSON() ?? {}) as Record<string, unknown>)
    const calle = /^\/api\/v1\/calles\/([^/]+)(\/baja)?$/.exec(ruta_)
    if (calle && ((metodo === 'PATCH' && !calle[2]) || (metodo === 'POST' && calle[2]))) {
      // Como keyloop-api (SPEC 004, R-1 y R-2): solo el administrador; con unidades activas, ni baja ni cambio de clave.
      if (this.persona!.rol !== 'administrador') return this.json(ruta, 403, { codigo: 'SIN_PERMISO', mensaje: 'No tienes permiso para esta acción.' })
      const c = this.calles.find((x) => x.id === calle[1])
      if (!c) return this.json(ruta, 404, { codigo: 'NO_ENCONTRADO', mensaje: 'No se encontró.' })
      const unidades = this.unidadesPorCalle[c.id] ?? 0
      const conUnidades = (mensaje: string) => this.json(ruta, 409, { codigo: 'CALLE_CON_UNIDADES', mensaje, ...(this.sinDetalleUnidades ? {} : { detalles: { unidades } }) })
      if (calle[2]) {
        this.callesDeBaja.push(c.id)
        // Una lista vieja (`unidades` fijo) se pone al día con el 409, como al releer la API.
        if (unidades > 0) { delete c.unidades; return conUnidades(`La calle tiene ${unidades} unidades: no se puede eliminar.`) }
        this.calles = this.calles.filter((x) => x !== c)
        return this.json(ruta, 200, this.calleDto(c))
      }
      const b = (req.postDataJSON() ?? {}) as Record<string, unknown>
      this.callesEditadas.push({ id: c.id, cuerpo: b })
      if (typeof b.claveCorta === 'string' && b.claveCorta !== c.claveCorta && unidades > 0) return conUnidades(`La calle tiene ${unidades} unidades: no se puede cambiar su clave corta.`)
      Object.assign(c, b)
      return this.json(ruta, 200, this.calleDto(c))
    }
    if (/^\/api\/v1\/titulares\/[^/]+\/historial$/.test(ruta_) && metodo === 'GET') {
      // Como keyloop-api (spec 016): `bitacora.ver` (el cajero recibe 403), filtro por tipo y página; `primerRegistro` sin filtro.
      if (this.persona!.rol === 'cajero') return this.json(ruta, 403, { codigo: 'SIN_PERMISO', mensaje: 'No tienes permiso para esta acción.' })
      if (this.fallaHistorial) return this.json(ruta, 500, { codigo: 'ERROR_INTERNO', mensaje: 'No se pudo cargar el historial. Revisa la conexión y reintenta.' })
      const q = new URL(req.url()).searchParams
      const tipo = q.get('tipo') ?? 'todos'
      const pagina = Number(q.get('pagina') ?? 1)
      const tamano = Number(q.get('tamano') ?? 50)
      const filtrados = this.historial.filter((m) => tipo === 'todos' || m.tipo === tipo)
      return this.json(ruta, 200, { items: filtrados.slice((pagina - 1) * tamano, pagina * tamano), cantidad: filtrados.length, primerRegistro: this.historial.length ? this.primerRegistro : null })
    }
    const nota = /^\/api\/v1\/titulares\/([^/]+)\/nota$/.exec(ruta_)
    if (nota && metodo === 'PUT') {
      // Como keyloop-api (R-6): los tres roles; vacío es null; más de 300 es 400; titular en baja, 409.
      const f = this.titulares.get(nota[1]!)
      if (!f) return this.json(ruta, 404, { codigo: 'NO_ENCONTRADO', mensaje: 'No se encontró.' })
      const b = (req.postDataJSON() ?? {}) as { nota?: string | null }
      this.notas.push({ id: nota[1]!, cuerpo: b })
      if (f.estado === 'baja') return this.json(ruta, 409, { codigo: 'TITULAR_EN_BAJA', mensaje: 'El titular está dado de baja: no se puede cambiar su nota.' })
      const texto = (b.nota ?? '').trim()
      if ([...texto].length > 300) return this.error400(ruta, 'nota', 'La nota admite hasta 300 caracteres.')
      f.nota = texto || null
      return this.json(ruta, 200, f)
    }
    if (ruta_ === '/api/v1/recordatorios/resumen' && metodo === 'GET') {
      // Permiso `recordatorios.ver`: supervisor y administrador.
      if (this.persona!.rol === 'cajero') return this.json(ruta, 403, { codigo: 'SIN_PERMISO', mensaje: 'No tienes permiso para esta acción.' })
      return this.json(ruta, 200, this.resumenAvisos ?? { fecha: this.hoyPrivada, corrida: null, enviados: 0, fallidos: 0, inciertos: 0, sinCelular: 0, noAceptan: 0, pendientes: [] })
    }
    const avisos = /^\/api\/v1\/titulares\/([^/]+)\/avisos-whatsapp$/.exec(ruta_)
    if (avisos && metodo === 'PUT') {
      // Como keyloop-api@5ca2e5b (spec 021, AC-13): los 3 roles; 409 TITULAR_EN_BAJA; 422 SIN_CELULAR al aceptar sin celular real.
      const f = this.titulares.get(avisos[1]!)
      if (!f) return this.json(ruta, 404, { codigo: 'NO_ENCONTRADO', mensaje: 'No se encontró.' })
      const b = (req.postDataJSON() ?? {}) as { acepta: boolean }
      this.avisosCambiados.push({ id: avisos[1]!, cuerpo: b })
      if (this.fallaAvisos) return this.json(ruta, this.fallaAvisos.estado, this.fallaAvisos.cuerpo)
      if (f.estado === 'baja') return this.json(ruta, 409, { codigo: 'TITULAR_EN_BAJA', mensaje: 'El titular está dado de baja: no se pueden cambiar sus avisos.' })
      if (b.acepta && !f.celular) return this.json(ruta, 422, { codigo: 'SIN_CELULAR', mensaje: 'El titular no tiene celular: captúralo antes de activar los avisos por WhatsApp.' })
      f.avisosWhatsapp = { acepta: b.acepta, actualizadoEn: '2026-12-03T01:21:00.000Z', origen: 'caja' }
      return this.json(ruta, 200, f)
    }
    const restablecer = /^\/api\/v1\/titulares\/([^/]+)\/portal\/restablecer$/.exec(ruta_)
    if (restablecer && metodo === 'POST') {
      // Como keyloop-api PR #125 (spec 031, AC-8 a AC-10): los 3 roles; sin cuerpo; 409 PORTAL_SIN_ACTIVAR si no hay cuenta que borrar.
      const f = this.titulares.get(restablecer[1]!)
      if (!f) return this.json(ruta, 404, { codigo: 'NO_ENCONTRADO', mensaje: 'No se encontró.' })
      this.portalesRestablecidos.push(restablecer[1]!)
      if (this.fallaPortal) return this.json(ruta, this.fallaPortal.estado, this.fallaPortal.cuerpo)
      if (!(f.portal as { activadoEn: string | null } | undefined)?.activadoEn) return this.json(ruta, 409, { codigo: 'PORTAL_SIN_ACTIVAR', mensaje: 'El residente no tiene contraseña del portal que restablecer.' })
      f.portal = { activadoEn: null }
      return this.json(ruta, 200, f)
    }
    const tipo = /^\/api\/v1\/titulares\/([^/]+)\/tipo$/.exec(ruta_)
    if (tipo && metodo === 'POST') return this.convertirTipo(ruta, tipo[1]!, (req.postDataJSON() ?? {}) as Record<string, unknown>)
    if (ruta_ === '/api/v1/busqueda' && metodo === 'GET') {
      // Solo la unidad del escenario: lo que el alta necesita para elegir el domicilio del residente.
      const params = new URL(req.url()).searchParams
      const q = (params.get('q') ?? '').toLowerCase()
      // Spec 017 (P-A): el filtro se aplica en el servidor; aquí, por los conteos del resultado. Como keyloop-api #69: `moroso`
      // es cualquier TAG en SUSPENDER y `suspendido` (alias deprecado que la web ya no manda) solo los del primer corte.
      const estado = params.get('estado')
      this.estadosBuscados.push(estado)
      if (this.busquedaCaida) return ruta.abort('failed')
      const dueno = this.celularesEnUso[q]
      if (dueno) return this.json(ruta, 200, { resultados: [{ tipo: 'titular', id: dueno.titularId, titulo: dueno.titular, coincide: 'celular', exacta: false, titularId: dueno.titularId, titularNombre: dueno.titular, tipoTitular: 'residente', domicilio: null, numeroDeTags: 0, tagsEnSuspender: 0, tagsMorosos: 0 }] })
      const conEstado = (r: { tagsEnSuspender: number; tagsMorosos: number }) =>
        estado === 'moroso' ? r.tagsEnSuspender > 0 : estado === 'suspendido' ? r.tagsEnSuspender - r.tagsMorosos > 0 : true
      if (this.resultadosBusqueda) return this.json(ruta, 200, { resultados: this.resultadosBusqueda.filter(conEstado) })
      const titulares = [
        { tipo: 'tag', id: 'tm1', titulo: '10000001', coincide: 'número de TAG', exacta: q === '10000001', titularId: 'maria', titularNombre: 'María Ejemplo', tipoTitular: 'residente', domicilio: 'Calle Uno · Torre A · 101', numeroDeTags: 2, tagsEnSuspender: 0, tagsMorosos: 0 },
        { tipo: 'titular', id: 'maria', titulo: 'María Ejemplo', coincide: 'nombre', exacta: false, titularId: 'maria', titularNombre: 'María Ejemplo', tipoTitular: 'residente', domicilio: 'Calle Uno · Torre A · 101', numeroDeTags: 2, tagsEnSuspender: 1, tagsMorosos: 1 },
      ]
      const unidad = { tipo: 'unidad', id: 'u102', titulo: 'UNO-A-102', coincide: 'clave', exacta: false, titularId: null, titularNombre: null, tipoTitular: null, domicilio: 'Calle Uno · Torre A · 102', numeroDeTags: 0, tagsEnSuspender: 0, tagsMorosos: 0 }
      const resultados = [...(q.includes('ejemplo') || q.includes('1000000') ? titulares : []), ...(q.includes('uno') && !estado ? [unidad] : [])]
      return this.json(ruta, 200, { resultados: resultados.filter(conEstado) })
    }
    if (ruta_ === '/api/v1/titulares/sin-telefono' && metodo === 'GET') {
      if (this.persona!.rol === 'cajero') return this.json(ruta, 403, { codigo: 'SIN_PERMISO', mensaje: 'No tienes permiso para esta acción.' })
      return this.json(ruta, 200, this.sinTelefono)
    }
    const cuerpo = () => (req.postDataJSON() ?? {}) as Record<string, unknown>
    if (ruta_ === '/api/v1/catalogos/fiscales' && metodo === 'GET') {
      return this.catalogoFiscal ? this.json(ruta, 200, this.catalogoFiscal) : this.json(ruta, 404, { codigo: 'NO_ENCONTRADO', mensaje: 'No se encontró.' })
    }
    const fiscales = /^\/api\/v1\/titulares\/([^/]+)\/datos-fiscales$/.exec(ruta_)
    if (fiscales && metodo === 'PUT') {
      const f = this.titulares.get(fiscales[1]!)
      if (!f) return this.json(ruta, 404, { codigo: 'NO_ENCONTRADO', mensaje: 'No se encontró.' })
      const { visto, ...datos } = cuerpo()
      this.fiscalesGuardados.push(datos)
      this.fiscalesVistos.push(visto)
      if (this.fallaFiscal) return this.json(ruta, this.fallaFiscal.estado, this.fallaFiscal.cuerpo)
      f.datosFiscales = [{ id: 'df1', ...datos }]
      return this.json(ruta, 200, this.conAcceso(f))
    }
    if (ruta_ === '/api/v1/titulares' && metodo === 'GET') return this.json(ruta, 200, this.paginaDeTitulares(new URL(req.url())))
    if (ruta_ === '/api/v1/titulares' && metodo === 'POST') {
      const b = cuerpo()
      // Como la API: la llave es opcional; una ya usada devuelve su ficha sin mirar el cuerpo ni guardar otra, y un rechazo no la gasta.
      const llave = req.headers()['idempotency-key']
      if (llave !== undefined && (llave.length < 1 || llave.length > 100)) return this.error400(ruta, 'Idempotency-Key', 'La llave va de 1 a 100 caracteres.')
      const previa = llave && this.llavesDeAlta.get(llave)
      if (previa) return this.json(ruta, 201, this.titulares.get(previa)!)
      this.altas.push(b)
      const vehiculos = (b.vehiculos ?? []) as { marcaModelo?: string; placas?: string }[]
      const falla = this.errorDeTelefono(b.celular, String(b.tipo))
      if (falla) return this.error400(ruta, 'celular', falla)
      if (this.enUso(b.celular)) return this.json(ruta, 409, this.enUso(b.celular))
      const malo = vehiculos.findIndex((v) => !v.marcaModelo && !v.placas)
      if (malo >= 0) return this.error400(ruta, `vehiculos.${malo}`, 'Escriba la marca o las placas, o quite este vehículo.')
      const f: Ficha = {
        ...fichaDeRosa(), id: `nuevo-${this.altas.length}`, nombre: String(b.nombre), tipo: String(b.tipo), celular: (b.celular as string) ?? null, telefonoProvisional: false,
        correo: (b.correo as string) ?? null, tenencia: (b.tenencia as string) ?? null, puesto: (b.puesto as string) ?? null, escuela: (b.escuela as string) ?? null, unidad: { id: String(b.unidadId ?? 'u102'), clave: 'UNO-A-102' },
        vehiculos: vehiculos.map((v, i) => ({ id: `nv${i}`, marcaModelo: v.marcaModelo ?? null, placas: v.placas ?? null, marbete: null })),
        datosFiscales: b.datosFiscales ? [{ id: 'df1', ...(b.datosFiscales as object) }] : [],
      }
      this.titulares.set(f.id, f)
      if (llave) this.llavesDeAlta.set(llave, f.id)
      return this.json(ruta, 201, f)
    }
    const titular = /^\/api\/v1\/titulares\/([^/]+)(\/completar)?$/.exec(ruta_)
    if (titular && metodo === 'GET' && !titular[2]) {
      const f = this.titulares.get(titular[1]!)
      return f ? this.json(ruta, 200, this.conAcceso(this.conCasa(f))) : this.json(ruta, 404, { codigo: 'NO_ENCONTRADO', mensaje: 'No se encontró.' })
    }
    const vehiculo = /^\/api\/v1\/vehiculos\/([^/]+)\/completar$/.exec(ruta_)
    if ((titular?.[2] || vehiculo) && metodo === 'POST') {
      const b = cuerpo()
      this.completados.push({ ruta: ruta_, cuerpo: b })
      const f = titular ? this.titulares.get(titular[1]!) : [...this.titulares.values()].find((t) => t.vehiculos.some((v) => v.id === vehiculo![1]))
      if (!f) return this.json(ruta, 404, { codigo: 'NO_ENCONTRADO', mensaje: 'No se encontró.' })
      const destino: Record<string, unknown> = titular ? f : f.vehiculos.find((v) => v.id === vehiculo![1])!
      const campos = Object.keys(b).filter((k) => (titular ? OPCIONALES_TITULAR : OPCIONALES_VEHICULO).includes(k as never))
      const ocupados = campos.filter((k) => destino[k] !== null && destino[k] !== '')
      if (ocupados.length) return this.json(ruta, 409, { codigo: 'DATO_YA_CAPTURADO', mensaje: 'Ese dato ya está capturado: cambiarlo lo hace un supervisor.', detalles: { campos: ocupados } })
      if (this.enUso(b.celular)) return this.json(ruta, 409, this.enUso(b.celular))
      for (const k of campos) {
        if (k === 'celular' && this.errorDeTelefono(b[k], 'residente')) return this.error400(ruta, k, this.errorDeTelefono(b[k], 'residente')!)
        if (k === 'correo' && !/^[^@\s]+@[^@\s]+\.[a-z]{2,}$/.test(String(b[k]))) return this.error400(ruta, k, 'El correo no tiene formato válido.')
      }
      for (const k of campos) destino[k] = b[k]
      if (titular && campos.includes('celular')) f.telefonoProvisional = false
      return this.json(ruta, 200, this.conAcceso(f))
    }
    // Editar (PATCH): con teléfono provisional, la API exige `celular` aunque solo se cambie el nombre.
    if (titular && !titular[2] && metodo === 'PATCH') {
      const f = this.titulares.get(titular[1]!)
      if (!f) return this.json(ruta, 404, { codigo: 'NO_ENCONTRADO', mensaje: 'No se encontró.' })
      const b = cuerpo()
      this.editados.push(b)
      if (this.fallaEditar) return this.json(ruta, this.fallaEditar.estado, this.fallaEditar.cuerpo)
      // Como la API (003/REQ-14): sin `celular` en el cuerpo se valida el que ya tiene; el provisional cuenta como ausente.
      const falla = this.errorDeTelefono('celular' in b ? b.celular : f.celular, String(f.tipo))
      if (falla) return this.error400(ruta, 'celular', falla)
      if ('celular' in b && b.celular !== f.celular && this.enUso(b.celular)) return this.json(ruta, 409, this.enUso(b.celular))
      const { cuentaPortal, ...datos } = b
      const cambiaPortal = f.tipo === 'residente' && 'celular' in b && b.celular !== f.celular
      const activado = !!(f.portal as { activadoEn: string | null } | undefined)?.activadoEn
      // SCRUM-84: quien ya usa el portal no cambia de número sin decir si es la misma persona; no se guarda nada.
      if (cambiaPortal && activado && !cuentaPortal) {
        const mensaje = 'Indica si es la misma persona.'
        return this.json(ruta, 422, { codigo: 'CUENTA_PORTAL_SIN_DECIDIR', mensaje, campos: [{ campo: 'cuentaPortal', codigo: 'requerido', mensaje }] })
      }
      // Spec 021 (AC-14): la aceptación vale para el celular con que se dio; con otro, ya no cuenta.
      if ('celular' in b && b.celular !== f.celular) f.avisosWhatsapp = { acepta: false, actualizadoEn: null, origen: null }
      if (cambiaPortal && cuentaPortal === 'retirar') f.portal = { activadoEn: null }
      Object.assign(f, datos, { telefonoProvisional: false })
      const portalCambio = !activado ? 'sin_cuenta' : cuentaPortal === 'retirar' ? 'retirada' : this.cambioDePortal
      return this.json(ruta, 200, { ...this.conAcceso(f), ...(cambiaPortal ? { portalCambio } : {}) })
    }
    return undefined
  }

  /**
   * Como `convertirTipo` de keyloop-api (SPEC 005, R-1 a R-7) con el periodo en curso de la privada (spec 007): solo el administrador; 404, 409 en baja,
   * 422 sin cambio o sin motivo, 400 VALIDACION (teléfono exigido o provisional, tenencia, residente sin unidad). Recalcula
   * `sinCobro` de los TAGs no cancelados; al dejar de cobrarse queda OK con su adeudo anterior y al volver salta el tramo especial.
   */
  private convertirTipo(ruta: Route, id: string, b: Record<string, unknown>) {
    this.conversiones.push({ id, cuerpo: b })
    const falla = this.fallaConversion
    this.fallaConversion = null
    if (falla === 'red') return ruta.abort('failed')
    if (falla) return this.json(ruta, falla.estado, falla.cuerpo)
    if (this.persona!.rol !== 'administrador') return this.json(ruta, 403, { codigo: 'SIN_PERMISO', mensaje: 'No tienes permiso para esta acción.' })
    const f = this.titulares.get(id)
    if (!f) return this.json(ruta, 404, { codigo: 'NO_ENCONTRADO', mensaje: 'No se encontró.' })
    if (f.estado === 'baja') return this.json(ruta, 409, { codigo: 'TITULAR_EN_BAJA', mensaje: 'El titular está dado de baja: no se puede cambiar su tipo.' })
    const destino = String(b.tipo)
    if (destino === f.tipo) return this.json(ruta, 422, { codigo: 'TIPO_SIN_CAMBIO', mensaje: 'El titular ya es de ese tipo.' })
    const lleno = (x: unknown) => typeof x === 'string' && x.trim() !== ''
    if (!lleno(b.motivo)) return this.json(ruta, 422, { codigo: 'MOTIVO_REQUERIDO', mensaje: 'El cambio de tipo necesita un motivo.' })
    // Sin celular en el cuerpo se valida el que tiene: el provisional cuenta como ausente.
    const campos: { campo: string; codigo: string; mensaje: string }[] = []
    const telefono = this.errorDeTelefono(lleno(b.celular) ? b.celular : f.telefonoProvisional ? null : f.celular, destino)
    if (telefono) campos.push({ campo: 'celular', codigo: 'invalido', mensaje: telefono })
    if (lleno(b.tenencia) && !['propietario', 'inquilino'].includes(String(b.tenencia))) campos.push({ campo: 'tenencia', codigo: 'invalido', mensaje: 'La tenencia es propietario o inquilino.' })
    if (destino === 'residente' && !b.unidadId && !f.unidad) campos.push({ campo: 'unidadId', codigo: 'invalido', mensaje: 'Un residente necesita su unidad.' })
    if (campos.length) return this.json(ruta, 400, { codigo: 'VALIDACION', mensaje: 'Hay datos inválidos en la solicitud.', campos })
    const queda = lleno(b.celular) ? b.celular : destino === 'residente' ? f.celular : null
    if (this.enUso(queda)) return this.json(ruta, 409, this.enUso(queda))
    const exige = ['residente', 'proveedor', 'escolar'].includes(destino)
    if (lleno(b.celular)) Object.assign(f, { celular: b.celular, telefonoProvisional: false })
    else if (f.telefonoProvisional && !exige) f.telefonoProvisional = false
    f.tenencia = destino !== 'residente' ? null : b.tenencia !== undefined ? (b.tenencia as string) || null : f.tenencia
    if (b.unidadId) f.unidad = { id: String(b.unidadId), clave: b.unidadId === 'u102' ? 'UNO-A-102' : 'UNO-A-101' }
    f.tipo = destino
    // Tarifa simulada: personal especial a $0, así que no se cobra; la visita nunca.
    const sinCobro = destino === 'visita_programada' || destino === 'personal_especial'
    const periodo = periodoDe(this.hoyPrivada, this.cobranza.diaInicioPeriodo)
    const hoy = aIndice(periodo)
    for (const t of f.tags as Record<string, unknown>[]) {
      if (t.estadoAdmin === 'cancelado' || t.sinCobro === sinCobro) continue
      const p = t.pagadoHasta as string | null
      if (sinCobro) {
        this.sinCobroDesde.set(String(t.id), periodo)
        const meses = p === null ? 0 : hoy - 1 - aIndice(p)
        Object.assign(t, { sinCobro, estadoCobranza: 'OK', mesesAtraso: 0, adeudoPrevio: meses > 0 ? { desde: deIndice(aIndice(p!) + 1), hasta: deIndice(hoy - 1), meses } : null })
        continue
      }
      // pagadoHastaAlReconvertir: se salta el tramo sin cobro no pagado; la deuda previa conserva sus meses.
      // Un TAG que ya venía sin cobro en la ficha: su conversión fue el mes siguiente al fin de su adeudo anterior.
      const previo = t.adeudoPrevio as { hasta: string } | null
      const desde = this.sinCobroDesde.get(String(t.id)) ?? (previo ? deIndice(aIndice(previo.hasta) + 1) : undefined)
      this.sinCobroDesde.delete(String(t.id))
      const nuevo = p === null ? null : deIndice(aIndice(p) + Math.max(0, hoy - (desde ? Math.max(aIndice(desde), aIndice(p) + 1) : aIndice(p) + 1)))
      const atraso = nuevo === null ? 0 : Math.max(0, hoy - aIndice(nuevo))
      const estado = nuevo === null ? 'SIN_PAGO' : atraso === 0 ? 'OK' : atraso === 1 ? 'MOROSO' : 'SUSPENDER'
      Object.assign(t, { sinCobro, pagadoHasta: nuevo, adeudoPrevio: null, mesesAtraso: atraso, estadoCobranza: estado, suspension: suspensionDe(estado, atraso) })
    }
    return this.json(ruta, 200, f)
  }

  private gastoDto(g: GastoFalso) {
    const { id, folio, montoCentavos, concepto, autorizo, estado, registradoPor, creadoEn, cancelacion, solicitud } = g
    return { id, folio, montoCentavos, concepto, autorizo, estado, registradoPor, creadoEn, cancelacion, solicitudCancelacionId: estado === 'registrado' && solicitud ? `sg-${id}` : null }
  }

  /** Como `solicitudes.service` (D-1): `dos_personas` y lo que registró un supervisor lo autoriza un administrador. */
  private solicitudesDeGasto(soloPendientes: boolean, mias: boolean) {
    const p = this.persona!
    return this.gastos
      .filter((g) => g.solicitud && (!soloPendientes || g.estado === 'registrado') && (!mias || g.solicitud.por.id === p.id))
      .map((g) => {
        const sol = g.solicitud!
        const registro = Object.values(PERSONAS).find((x) => x.id === g.registradoPor.id)
        const autorizable = p.rol === 'administrador' || (p.rol === 'supervisor' && p.id !== sol.por.id && p.id !== g.registradoPor.id && registro?.rol !== 'supervisor')
        return {
          id: `sg-${g.id}`, tipo: 'gasto_cancelacion', estado: g.estado === 'cancelado' ? 'aprobada' : 'pendiente', ticketId: null, ticketFolio: null, tagId: null, tagNumero: null, ticketEstado: null,
          montoCentavos: null, motivo: sol.motivo, descuento: null, gasto: { id: g.id, folio: g.folio, montoCentavos: g.montoCentavos, concepto: g.concepto, estado: g.estado },
          solicitadaPor: sol.por, regresos: [], autorizable: autorizable && g.estado !== 'cancelado', resueltaPor: g.cancelacion?.autorizoPor ?? null, resueltaEn: g.cancelacion?.en ?? null, motivoRechazo: null, creadaEn: sol.en,
          suspension: null, reembolso: null, devolucionesEnLinea: [], autoaprobada: g.estado === 'cancelado' && g.cancelacion?.autorizoPor.id === sol.por.id, ticketTotalCentavos: null,
        }
      })
  }

  /**
   * Spec 012: GET /reportes/cierre y /reportes/cierre/pdf con las reglas de keyloop-api@fe4360f (reportes.service.ts): permiso
   * `reporte.cierre` (el cajero recibe 403, D-14), 400 si la fecha no es AAAA-MM-DD y 422 FECHA_FUTURA después de hoy.
   */
  private reporteApi(ruta: Route, url: URL, metodo: string): Promise<void> | undefined {
    if (metodo !== 'GET' || (url.pathname !== '/api/v1/reportes/cierre' && url.pathname !== '/api/v1/reportes/cierre/pdf')) return undefined
    if (this.persona!.rol === 'cajero') return this.json(ruta, 403, { codigo: 'SIN_PERMISO', mensaje: 'No tienes permiso para esta acción.' })
    const fecha = url.searchParams.get('fecha') ?? this.hoyPrivada
    if (!/^\d{4}-\d{2}-\d{2}$/.test(fecha)) {
      return this.json(ruta, 400, { codigo: 'VALIDACION', mensaje: 'Hay datos inválidos en la solicitud.', campos: [{ campo: 'fecha', codigo: 'matches', mensaje: 'La fecha va como AAAA-MM-DD.' }] })
    }
    if (fecha > this.hoyPrivada) return this.json(ruta, 422, { codigo: 'FECHA_FUTURA', mensaje: 'No se puede consultar un día futuro.', detalles: { fecha, hoy: this.hoyPrivada } })
    if (url.pathname.endsWith('/pdf')) {
      this.pdfsReporte.push(fecha)
      if (this.fallaPdfReporte) return this.json(ruta, this.fallaPdfReporte.estado, this.fallaPdfReporte.cuerpo)
      return ruta.fulfill({ status: 200, contentType: 'application/pdf', headers: { 'Content-Disposition': `attachment; filename="reporte-cierre-demo-norte-${fecha}.pdf"` }, body: '%PDF-1.4\n%%EOF' })
    }
    if (!this.reporteCierre) return this.json(ruta, 500, { codigo: 'ERROR_INTERNO', mensaje: 'Algo salió mal.' })
    return this.json(ruta, 200, { ...this.reporteCierre, ...(this.anuladosSinAutorizacion.filas.length ? { anuladosSinAutorizacion: this.anuladosSinAutorizacion } : {}), fecha, hoy: this.hoyPrivada })
  }

  /** Spec 014: POST /proyecciones, GET /proyecciones/historial y GET /proyecciones/:id/pdf. El cajero recibe 403 (D-11). */
  private proyeccionApi(ruta: Route, url: URL, metodo: string): Promise<void> | undefined {
    if (!url.pathname.startsWith('/api/v1/proyecciones')) return undefined
    const sinPermiso = () => this.json(ruta, 403, { codigo: 'SIN_PERMISO', mensaje: 'No tienes permiso para esta acción.' })
    if (this.persona!.rol === 'cajero') return sinPermiso()
    if (url.pathname === '/api/v1/proyecciones' && metodo === 'POST') {
      const cuerpo = (ruta.request().postDataJSON() ?? {}) as { alcance?: string }
      this.corridasProyeccion.push(cuerpo)
      const todas = cuerpo.alcance === 'todas'
      if (todas && this.persona!.rol !== 'administrador') return sinPermiso()
      if (this.fallaProyeccion) return this.json(ruta, this.fallaProyeccion.estado, this.fallaProyeccion.cuerpo)
      if (!todas && this.sinTarifaProyeccion) return this.json(ruta, 422, { codigo: 'SIN_TARIFA', mensaje: 'La privada Demo Norte no tiene una tarifa vigente.', detalles: {} })
      const n = this.corridasProyeccion.length
      const id = `00000000-0000-4000-8000-${String(n).padStart(12, '0')}`
      const dto = todas ? proyeccionTodas(id) : proyeccionNorte(id)
      // Corridas a las 10:00, 10:42, … del 15 dic (hora de Monterrey).
      const en = new Date(Date.UTC(2026, 11, 15, 16, 0) + (n - 1) * 42 * 60_000).toISOString()
      this.historialProyeccion = [...filasDeCorrida(dto, en), ...this.historialProyeccion]
      return this.json(ruta, 201, dto)
    }
    if (url.pathname === '/api/v1/proyecciones/historial' && metodo === 'GET') {
      const desde = url.searchParams.get('desde') ?? '2026-01'
      const hasta = url.searchParams.get('hasta') ?? '2027-02'
      if (desde > hasta) return this.json(ruta, 422, { codigo: 'RANGO_INVALIDO', mensaje: 'El rango va de un mes a otro posterior, con 36 meses como máximo.', detalles: { desde, hasta } })
      return this.json(ruta, 200, { desde, hasta, filas: this.historialProyeccion.filter((f) => f.mesObjetivo >= desde && f.mesObjetivo <= hasta) })
    }
    const pdf = /^\/api\/v1\/proyecciones\/([^/]+)\/pdf$/.exec(url.pathname)
    if (pdf && metodo === 'GET') {
      this.pdfsProyeccion.push(pdf[1]!)
      return ruta.fulfill({ status: 200, contentType: 'application/pdf', headers: { 'Content-Disposition': `attachment; filename="proyeccion-demo-norte-2026-12-15.pdf"` }, body: '%PDF-1.4\n%%EOF' })
    }
    return undefined
  }

  /** Spec 010: POST/GET /gastos y POST /gastos/:id/solicitar-cancelacion, con las reglas de keyloop-api@395fa03 (gastos.service.ts). */
  private gastosApi(ruta: Route, url: URL, metodo: string): Promise<void> | undefined {
    const req = ruta.request()
    const p = this.persona!
    if (url.pathname === '/api/v1/gastos' && metodo === 'GET') {
      const dia = url.searchParams.get('dia') ?? this.hoyPrivada
      const items = this.gastos.filter((g) => g.dia === dia && (p.rol !== 'cajero' || g.registradoPor.id === p.id)).sort((a, b) => a.folio - b.folio)
      return this.json(ruta, 200, { dia, totalCentavos: items.filter((g) => g.estado === 'registrado').reduce((t, g) => t + g.montoCentavos, 0), items: items.map((g) => this.gastoDto(g)) })
    }
    if (url.pathname === '/api/v1/gastos' && metodo === 'POST') {
      const cuerpo = req.postDataJSON() as { montoCentavos: number; concepto: string; autorizo?: string }
      const llave = req.headers()['idempotency-key']
      this.altasGasto.push({ cuerpo, llave })
      if (!llave) return this.error400(ruta, 'Idempotency-Key', 'Falta la cabecera Idempotency-Key (hasta 100 caracteres).')
      const previo = this.gastos.find((g) => g.llave === llave)
      if (previo) return this.json(ruta, 201, this.gastoDto(previo))
      if (!(cuerpo.montoCentavos > 0)) return this.json(ruta, 422, { codigo: 'MONTO_INVALIDO', mensaje: 'El monto del gasto debe ser mayor que cero.' })
      if (!cuerpo.concepto?.trim()) return this.json(ruta, 422, { codigo: 'CONCEPTO_REQUERIDO', mensaje: 'El gasto necesita un concepto.' })
      if (this.diaCerrado || this.cierres.some((c) => c.fecha === this.hoyPrivada)) return this.json(ruta, 409, { codigo: 'DIA_CERRADO', mensaje: 'La caja de este día ya se cerró: no se pueden capturar más gastos.', detalles: { dia: this.hoyPrivada } })
      const sinFondos = this.rechazoDeEfectivo('gasto', cuerpo.montoCentavos)
      if (sinFondos) return this.json(ruta, sinFondos.estado, sinFondos.cuerpo)
      const g: GastoFalso = {
        id: `g${this.gastos.length + 1}`, folio: Math.max(0, ...this.gastos.map((x) => x.folio)) + 1, montoCentavos: cuerpo.montoCentavos, concepto: cuerpo.concepto.trim(),
        autorizo: cuerpo.autorizo?.trim() || null, estado: 'registrado', registradoPor: { id: p.id, nombre: p.nombre }, creadoEn: `${this.hoyPrivada}T23:00:00.000Z`,
        cancelacion: null, dia: this.hoyPrivada, llave,
      }
      this.gastos.push(g)
      return this.json(ruta, 201, this.gastoDto(g))
    }
    const cancelar = /^\/api\/v1\/gastos\/([^/]+)\/solicitar-cancelacion$/.exec(url.pathname)
    if (cancelar && metodo === 'POST') {
      const cuerpo = req.postDataJSON() as { motivo?: string }
      this.cancelacionesGasto.push({ id: cancelar[1]!, cuerpo })
      const g = this.gastos.find((x) => x.id === cancelar[1] && (p.rol !== 'cajero' || x.registradoPor.id === p.id))
      if (!g) return this.json(ruta, 404, { codigo: 'NO_ENCONTRADO', mensaje: 'No se encontró lo que buscas.' })
      if (!cuerpo.motivo?.trim()) return this.json(ruta, 422, { codigo: 'MOTIVO_REQUERIDO', mensaje: 'La cancelación necesita un motivo.' })
      if (g.estado !== 'registrado') return this.json(ruta, 422, { codigo: 'GASTO_NO_CANCELABLE', mensaje: 'Ese gasto ya está cancelado.' })
      if (g.solicitud) return this.json(ruta, 409, { codigo: 'SOLICITUD_PENDIENTE', mensaje: 'Ese gasto ya tiene una solicitud de cancelación pendiente.' })
      g.solicitud = { por: { id: p.id, nombre: p.nombre }, motivo: cuerpo.motivo.trim(), en: `${this.hoyPrivada}T23:30:00.000Z` }
      if (p.rol === 'administrador') {
        g.estado = 'cancelado'
        g.cancelacion = { en: g.solicitud.en, solicitadaPor: g.solicitud.por, autorizoPor: g.solicitud.por, motivo: g.solicitud.motivo }
      }
      return this.json(ruta, 200, { solicitudId: `sg-${g.id}`, estado: p.rol === 'administrador' ? 'aprobada' : 'pendiente' })
    }
    const aprobar = /^\/api\/v1\/solicitudes\/sg-([^/]+)\/aprobar$/.exec(url.pathname)
    if (aprobar && metodo === 'POST') {
      const g = this.gastos.find((x) => x.id === aprobar[1])
      const sol = this.solicitudesDeGasto(true, false).find((x) => x.id === `sg-${aprobar[1]}`)
      if (!g || !sol) return this.json(ruta, 404, { codigo: 'NO_ENCONTRADO', mensaje: 'No se encontró lo que buscas.' })
      if (!sol.autorizable) return this.json(ruta, 403, { codigo: 'SIN_PERMISO', mensaje: 'No tienes permiso para esta acción.' })
      this.aprobadas.push(sol.id)
      g.estado = 'cancelado'
      g.cancelacion = { en: `${this.hoyPrivada}T23:45:00.000Z`, solicitadaPor: g.solicitud!.por, autorizoPor: { id: p.id, nombre: p.nombre }, motivo: g.solicitud!.motivo }
      return this.json(ruta, 200, {})
    }
    return undefined
  }

  // --- Spec 035: lo que pide un administrador nace aprobado, y el Historial (keyloop-api, rama feat/035-autoaprobacion) ---

  /** Una solicitud que nació aprobada por quien está en la sesión. */
  private autoaprobada(x: Partial<components['schemas']['SolicitudDto']> & Pick<components['schemas']['SolicitudDto'], 'id' | 'tipo' | 'motivo'>): components['schemas']['SolicitudDto'] {
    const yo = { id: this.persona!.id, nombre: this.persona!.nombre }
    const en = `${this.hoyPrivada}T18:00:00.000Z`
    return {
      estado: 'aprobada', ticketId: null, ticketFolio: null, ticketEstado: null, tagId: null, tagNumero: null, montoCentavos: null, descuento: null, gasto: null, cierreAjuste: null, suspension: null,
      reembolso: null, devolucionPedida: null, devolucionAprobada: null, devolucionesEnLinea: [], solicitadaPor: yo, resueltaPor: yo, resueltaEn: en, motivoRechazo: null, creadaEn: en, regresos: [], regresoCasa: null, autorizable: false, autoaprobada: true,
      ticketTotalCentavos: null, ...x,
    }
  }

  /** Spec 043: la devolución que exige anular un ticket cobrado en la caja (keyloop-api, `leerDevolucion`). */
  private errorDeDevolucion(d: { montoCentavos: number; metodo?: string } | undefined, t: { totalCentavos: number; metodo: string }): { estado: number; cuerpo: object } | null {
    const no = (estado: number, codigo: string, mensaje: string) => ({ estado, cuerpo: { codigo, mensaje } })
    if (t.metodo === 'en_linea') return d ? no(422, 'DEVOLUCION_NO_APLICA', 'Un pago en línea se devuelve completo a la tarjeta.') : null
    if (!d) return no(422, 'DEVOLUCION_REQUERIDA', 'Elige si se devuelve dinero.')
    if (d.montoCentavos > t.totalCentavos) return no(422, 'DEVOLUCION_EXCEDE', 'No se puede devolver más de lo que se cobró.')
    if (d.montoCentavos > 0 && !d.metodo) return no(422, 'METODO_REQUERIDO', 'Elige cómo se devuelve: efectivo o transferencia.')
    if (d.montoCentavos > 0 && this.hoyCerrado()) return no(409, 'DIA_CERRADO', 'La caja de este día ya se cerró: no se puede registrar la devolución.')
    return d.metodo === 'efectivo' ? this.rechazoDeEfectivo('devolucion', d.montoCentavos) : null
  }

  /** keyloop-api, `exigirEfectivoEnCaja`: dejarla en $0 sí se puede, y la cifra nunca va al cajero. */
  private rechazoDeEfectivo(tipo: 'gasto' | 'devolucion', centavos: number): { estado: number; cuerpo: object } | null {
    if (!this.cajaInicial && this.cierres.length === 0) {
      return { estado: 422, cuerpo: { codigo: 'CAJA_SIN_CONFIGURAR', mensaje: tipo === 'gasto'
        ? 'Antes de registrar gastos, un administrador tiene que configurar con cuánto dinero empieza la caja, en Configuración › Caja.'
        : 'Para devolver en efectivo, un administrador tiene que configurar antes con cuánto dinero empieza la caja, en Configuración › Caja. También puedes devolver por transferencia.' } }
    }
    const hay = this.enCaja
    if (!hay || centavos <= hay.centavos) return null
    const que = tipo === 'gasto' ? 'No hay suficiente efectivo en la caja para este gasto.' : 'No hay suficiente efectivo en la caja para devolver esta cantidad.'
    const como = hay.cierreFecha ? ['puede meter dinero con «Meter o quitar dinero hoy»', 'meta dinero con «Meter o quitar dinero hoy»'] : ['puede volver a contar la caja en Configuración › Caja', 'vuelva a contar la caja en Configuración › Caja']
    return { estado: 422, cuerpo: {
      codigo: 'EFECTIVO_INSUFICIENTE', mensaje: `${que} ${tipo === 'gasto' ? `Un administrador ${como[0]}.` : `Devuélvela por transferencia o pide a un administrador que ${como[1]}.`}`,
      ...(this.persona!.rol === 'cajero' ? {} : { detalles: { maximoCentavos: Math.max(0, hay.centavos), cierreFecha: hay.cierreFecha } }),
    } }
  }

  private hoyCerrado() {
    return this.cierres.some((c) => c.fecha === this.hoyPrivada)
  }

  /** Lo que el ticket anulado dice de la 043: lo devuelto, lo que quedó y hasta cuándo se cobra de nuevo. */
  private trasAnular(t: { totalCentavos: number; metodo: string }, d: { montoCentavos: number; metodo?: 'efectivo' | 'transferencia' } | undefined) {
    if (!d) return {}
    const hasta = '2026-12-31T16:52:00.000Z'
    return {
      devolucion: d.montoCentavos > 0 ? { montoCentavos: d.montoCentavos, metodo: d.metodo!, en: `${this.hoyPrivada}T18:00:00.000Z`, autorizo: { id: 'u3', nombre: 'super.norte' } } : null,
      saldoSinDevolver: { centavos: t.totalCentavos - d.montoCentavos, venceEn: hasta, estado: 'disponible' }, plazoCobrarDeNuevo: { hasta, vencido: false },
    }
  }

  /** El saldo del anulado al que sustituye el cobro (keyloop-api, `saldoDe`); los tres en 0 en uno normal. */
  private conSaldo(b: CuerpoCobro, total: number) {
    // Spec 052: al anular y cobrar, todo lo que pagó queda a favor.
    const aFavor = b.anulaTicketId ? this.detalles[b.anulaTicketId]?.totalCentavos ?? 0 : b.sustituyeTicketId ? this.detalles[b.sustituyeTicketId]?.saldoSinDevolver?.centavos ?? 0 : 0
    return { saldoAFavorCentavos: aFavor, saldoAplicadoCentavos: Math.min(aFavor, total), porCobrarCentavos: Math.max(0, total - aFavor), porDevolverCentavos: Math.max(0, aFavor - total), saldoVenceEn: null }
  }

  /** Por qué no se puede sustituir ese ticket, o devolver lo que sobra. */
  private errorDeSustituir(b: CuerpoCobro, real = false): { estado: number; cuerpo: object } | null {
    const no = (estado: number, codigo: string, mensaje: string, detalles?: object) => ({ estado, cuerpo: { codigo, mensaje, ...(detalles ? { detalles } : {}) } })
    if (b.anulaTicketId) {
      // Spec 052 (keyloop-api `anularParaCobrar`): solo un vigente, en plazo y sin anulación por autorizar; el motivo, solo al crear el ticket.
      const t = this.detalles[b.anulaTicketId]
      if (real && !b.motivoAnulacion?.trim()) return no(422, 'MOTIVO_REQUERIDO', 'Anular y cobrar de nuevo necesita un motivo.')
      if (t?.sustituidoPor) return no(409, 'TICKET_YA_SUSTITUIDO', `El ticket ${t.folio} ya lo sustituyó el ticket ${t.sustituidoPor.folio}.`, { sustituidoPor: t.sustituidoPor })
      if (!t || t.estado !== 'vigente') return no(422, 'TICKET_NO_ANULABLE', 'Solo se anulan tickets vigentes.')
      if (t.plazoAnular?.vencido) return no(422, 'ANULACION_FUERA_DE_PLAZO', `Ya no se puede anular el ticket ${t.folio}.`, { folio: t.folio, hasta: t.plazoAnular.hasta })
      if (t.anulacionPendiente) return no(409, 'SOLICITUD_PENDIENTE', `El ticket ${t.folio} tiene una anulación por autorizar: resuélvela en Solicitudes.`)
      return null
    }
    if (!b.sustituyeTicketId) return null
    const t = this.detalles[b.sustituyeTicketId]
    if (!t || t.estado !== 'anulado') return no(422, 'TICKET_NO_SUSTITUIBLE', 'Ese ticket no se puede sustituir.')
    if (t.sustituidoPor) return no(409, 'TICKET_YA_SUSTITUIDO', `El ticket ${t.folio} ya se cobró de nuevo en el ${t.sustituidoPor.folio}.`)
    if (t.plazoCobrarDeNuevo?.vencido) return no(422, 'SUSTITUCION_FUERA_DE_PLAZO', `El ticket ${t.folio} ya no se puede cobrar de nuevo.`)
    return null
  }

  private regresosDe(id: string): components['schemas']['RegresoDto'][] {
    const casa = this.detalleDeTicket(id, 0).casa
    // Con la cuota que reactivó la casa, la API manda también los TAGs que cubre.
    if (!this.efectoDeAnular && casa?.reanuda) return casa.tagsCubiertos.map((t) => ({ tagId: t.tagId, numero: t.numero, efecto: 'regresa_pagado', pagadoHasta: casa.reanuda!.pagadoHasta, estadoAdminNuevo: null, suspendidoDesde: casa.reanuda!.desde }))
    if (this.efectoDeAnular) return this.efectoDeAnular
    // Lo que el ticket dio de alta se cancela y lo que repuso vuelve a activo, como `calcularRegresos` de la API.
    const b = id === 't1' ? this.cobrado : null
    const repuestos = b?.extras?.reposicion ?? []
    const numeroDe = (tagId: string) => (tagId === 'tm2' ? '10000002' : '10000001')
    const cancela = [...(b?.alta?.tags ?? []).map((t) => t.numero), ...repuestos.map((r) => r.numeroNuevo)]
    return [
      ...cancela.map((numero) => ({ tagId: `c-${numero}`, numero, efecto: 'se_cancela' as const, pagadoHasta: null, estadoAdminNuevo: 'cancelado' as const, suspendidoDesde: null })),
      ...repuestos.map((r) => ({ tagId: r.tagAnteriorId, numero: numeroDe(r.tagAnteriorId), efecto: 'vuelve_a_estado' as const, pagadoHasta: '2026-10', estadoAdminNuevo: 'activo' as const, suspendidoDesde: null })),
      ...this.detalleDeTicket(id, 0).tags.filter((t) => !cancela.includes(t.numero) && !repuestos.some((r) => r.tagAnteriorId === t.tagId)).map((t) => ({
        tagId: t.tagId ?? t.numero, numero: t.numero, efecto: 'regresa_pagado' as const, pagadoHasta: t.reanuda ? t.reanuda.pagadoHasta : '2026-10', estadoAdminNuevo: null, suspendidoDesde: t.reanuda?.desde ?? null,
      })),
    ]
  }

  /** `regresoCasa` (spec 036, T3): cómo queda la casa si se anula el ticket que pagó su cuota; nulo sin cuota. */
  private regresoCasaDe(id: string): components['schemas']['RegresoCasaDto'] | null {
    const c = this.detalleDeTicket(id, 0).casa
    return c ? { unidadId: c.unidadId, clave: c.clave, pagadoHasta: c.reanuda ? c.reanuda.pagadoHasta : c.pagadoHastaAnterior, suspendidoDesde: c.reanuda?.desde ?? null } : null
  }

  // --- Spec 036 (analisis/2026-12-24-contrato-036.md): el ticket que paga un TAG o una casa suspendidos los reactiva ---

  /** Lo que se reactivaría: lo guardado al suspender y el pagado hasta recalculado (`pagadoHastaAlReanudar`); nulo si ya no está suspendido. */
  private reactivacion(pagado: string | null, suspendido: unknown) {
    const s = suspendido as components['schemas']['SuspendidoDto'] | null | undefined
    if (!s?.vigente) return null
    const anterior = aIndice(this.periodo()) - 1
    return {
      reanuda: { desde: s.desde, pagadoHasta: pagado, adeudoPrevio: s.adeudoPrevio ?? null },
      recalculado: deIndice(pagado === null || pagado >= s.desde ? anterior : aIndice(pagado) + aIndice(this.periodo()) - aIndice(s.desde)),
    }
  }

  private reactivacionDeTag(tagId: string | undefined) {
    const t = tagId ? this.tagDeFicha(tagId)?.t : undefined
    return t ? this.reactivacion(t.pagadoHasta as string | null, t.suspendido) : null
  }

  private reactivacionDeCasa() {
    return this.reactivacion(this.pagadoCasa, this.suspendidoCasa)
  }

  /** Los errores de la 036 en el orden de la API. */
  private errorDeReanudar(b: CuerpoCobro): { estado: number; cuerpo: object } | null {
    const no = (estado: number, codigo: string, mensaje: string, detalles: object) => ({ estado, cuerpo: { codigo, mensaje, detalles } })
    const pedidos = [
      ...(b.renglones ?? []).filter((r) => r.reanudar).map((r) => {
        const numero = String(this.tagDeFicha(r.tagId!)?.t.numero)
        const suyos = (b.renglones ?? []).filter((x) => x.tagId === r.tagId)
        return { motivo: r.reanudar!.motivo, que: `El TAG ${numero}`, para: `el TAG ${numero}`, mes: `${r.esquema === 'ciclo' ? 'el ciclo' : 'el mes'} del TAG ${numero}`, id: { tagId: r.tagId }, x: this.reactivacionDeTag(r.tagId), desde: suyos[0]!.desde, meses: r.esquema === 'mensual' ? r.meses ?? 1 : 99 }
      }),
      ...(b.cuotaCasa?.reanudar ? [{ motivo: b.cuotaCasa.reanudar.motivo, que: 'La casa UNO-A-101', para: 'la casa UNO-A-101', mes: 'la cuota de la casa UNO-A-101', id: { unidadId: 'u101' }, x: this.reactivacionDeCasa(), desde: b.cuotaCasa.desde, meses: b.cuotaCasa.meses }] : []),
    ]
    for (const p of pedidos) {
      if (!p.motivo?.trim()) return no(422, 'MOTIVO_REQUERIDO', 'Reanudar necesita un motivo.', {})
      if (!p.x) return no(409, 'YA_REANUDADO', `${p.que} ya se había reactivado. Este cobro no se hizo.`, p.id)
      const esperado = deIndice(aIndice(p.x.recalculado) + 1)
      if (p.desde && p.desde !== esperado) return no(409, 'MESES_CAMBIARON', 'Los meses por cobrar cambiaron. Este cobro no se hizo.', { esperado, recibido: p.desde })
      const servicio = this.vistaPrevia({ ...b, descuento: undefined }).renglones.filter((r) => ['mensual', 'anual', 'ciclo', 'cuota_unidad'].includes(r.tipo))
      const [pagado, tope] = b.descuento?.alcance === 'tags'
        ? [(b.descuento.tags ?? []).filter((t) => 'tagId' in p.id && t.tagId === p.id.tagId).reduce((a, t) => a + t.montoCentavos, 0), servicio.filter((r) => 'tagId' in p.id && r.tagId === p.id.tagId).reduce((a, r) => a + r.importeCentavos, 0)]
        : [b.descuento?.montoCentavos ?? 0, servicio.reduce((a, r) => a + r.importeCentavos, 0)]
      if (pagado > 0 && pagado >= tope) return no(422, 'REANUDAR_EN_CERO', `El descuento deja en $0.00 ${p.mes} y así no se puede reactivar. Baja el descuento.`, { ...p.id, maximoCentavos: tope - 1 })
      if (this.exigeMasMeses || aIndice(esperado) + p.meses - 1 < aIndice(this.periodo())) return no(422, 'REANUDAR_SIN_MES', `Para reactivar ${p.para}, el ticket tiene que pagar hasta dic 2026.`, { ...p.id, periodo: this.periodo() })
    }
    return null
  }

  /** Al crear el ticket: quita la suspensión y deja pagado lo del ticket. La vista queda guardada, porque después ya no se puede recalcular. */
  private reactivarCon(b: CuerpoCobro) {
    if (!b.renglones?.some((r) => r.reanudar) && !b.cuotaCasa?.reanudar) return
    const v = this.vistaPrevia(b)
    this.vistaCobrada = v
    this.antesDeCobrar = { tags: v.tags.filter((t) => t.reanuda).map((t) => ({ t: this.tagDeFicha(t.tagId!)!.t, antes: { ...this.tagDeFicha(t.tagId!)!.t } })), casa: this.suspendidoCasa, pagadoCasa: this.pagadoCasa }
    for (const t of v.tags.filter((x) => x.reanuda)) Object.assign(this.tagDeFicha(t.tagId!)!.t, { suspendido: null, pagadoHasta: t.pagadoHastaNuevo, estadoCobranza: 'OK', suspension: null, mesesAtraso: 0 })
    if (b.cuotaCasa?.reanudar) { this.suspendidoCasa = null; this.pagadoCasa = v.casa!.pagadoHastaNuevo }
  }

  /** Al anular el ticket que lo reactivó: vuelve a quedar suspendido, con el pagado hasta que tenía. */
  private deshacerReactivacion() {
    if (!this.antesDeCobrar) return
    for (const { t, antes } of this.antesDeCobrar.tags) Object.assign(t, antes)
    this.suspendidoCasa = this.antesDeCobrar.casa
    this.pagadoCasa = this.antesDeCobrar.pagadoCasa
    this.antesDeCobrar = null
  }

  private autoaprobacionApi(ruta: Route, url: URL, metodo: string): Promise<void> | undefined {
    const p = this.persona!
    const yo = { id: p.id, nombre: p.nombre }
    const previa = /^\/api\/v1\/tickets\/([^/]+)\/regresos$/.exec(url.pathname)
    if (previa && metodo === 'GET') return this.json(ruta, 200, { regresos: this.regresosDe(previa[1]!), regresoCasa: this.regresoCasaDe(previa[1]!) })
    const anular = /^\/api\/v1\/tickets\/([^/]+)\/solicitar-anulacion$/.exec(url.pathname)
    if (anular && metodo === 'POST') {
      const id = anular[1]!
      const b = (ruta.request().postDataJSON() ?? {}) as { motivo?: string; devolucion?: { montoCentavos: number; metodo?: 'efectivo' | 'transferencia' } }
      this.anulaciones.push({ id, cuerpo: b })
      if (!b.motivo?.trim()) return this.json(ruta, 422, { codigo: 'MOTIVO_REQUERIDO', mensaje: 'La anulación necesita un motivo.' })
      if (this.falloDeAnular) return this.json(ruta, this.falloDeAnular.estado, this.falloDeAnular.cuerpo)
      if (this.ticketsAnulados[id]) return this.json(ruta, 422, { codigo: 'TICKET_NO_ANULABLE', mensaje: 'Solo se anulan tickets vigentes.' })
      const errorDevolucion = this.errorDeDevolucion(b.devolucion, this.detalleDeTicket(id, 0))
      if (errorDevolucion) return this.json(ruta, errorDevolucion.estado, errorDevolucion.cuerpo)
      const [regresos, regresoCasa] = [this.regresosDe(id), this.regresoCasaDe(id)]
      if (p.rol !== 'administrador') return this.json(ruta, 201, { solicitudId: 'sn-1', regresos, regresoCasa, estado: 'pendiente' })
      this.ticketsAnulados[id] = { motivo: b.motivo.trim(), por: yo, autorizo: yo, devolucion: b.devolucion }
      const folio = id === 't0' ? 100 : 101
      if (id === 't1') this.deshacerReactivacion()
      this.resueltas.unshift(this.autoaprobada({ id: `sn-${id}`, tipo: 'anulacion', motivo: b.motivo.trim(), ticketId: id, ticketFolio: folio, ticketEstado: 'anulado', ticketTotalCentavos: this.detalleDeTicket(id, folio).totalCentavos }))
      return this.json(ruta, 201, { solicitudId: `sn-${id}`, regresos, regresoCasa, estado: 'aprobada' })
    }
    const sugerido = /^\/api\/v1\/(?:tags|unidades)\/([^/]+)\/reembolso-sugerido$/.exec(url.pathname)
    if (sugerido && metodo === 'GET') {
      if (p.rol === 'cajero') return this.json(ruta, 403, { codigo: 'SIN_PERMISO', mensaje: 'No tienes permiso para esta acción.' })
      return this.json(ruta, 200, this.sugeridos[sugerido[1]!] ?? { desde: null, hasta: null, meses: 0, mesesSinTicket: 0, centavos: 0, cajaCentavos: 0, enLineaCentavos: 0, desglose: [] })
    }
    const casa = /^\/api\/v1\/unidades\/([^/]+)\/solicitar-suspension$/.exec(url.pathname)
    if (casa && metodo === 'POST' && p.rol === 'administrador') {
      const b = ruta.request().postDataJSON() as { motivo: string; reembolso?: DecisionFalsa }
      this.solicitudesSuspension.push({ id: casa[1]!, cuerpo: b })
      if (this.suspendidoCasa?.vigente) return this.json(ruta, 422, { codigo: 'TRANSICION_INVALIDA', mensaje: 'Ya está suspendido.' })
      const rechazo = this.rechazoDeReembolso(casa[1]!, b.reembolso)
      if (rechazo) return this.json(ruta, rechazo.estado, rechazo.cuerpo)
      this.suspendidoCasa = { desde: this.periodo(), vigente: true, adeudoPrevio: null, pagadoHasta: this.pagadoCasa }
      return this.json(ruta, 201, { solicitudId: 'sc-1', sugerido: this.sugeridos[casa[1]!] ?? null, estado: 'aprobada' })
    }
    if (url.pathname === '/api/v1/solicitudes/historial' && metodo === 'GET') {
      if (p.rol === 'cajero') return this.json(ruta, 403, { codigo: 'SIN_PERMISO', mensaje: 'No tienes permiso para esta acción.' })
      const q = Object.fromEntries(url.searchParams)
      this.consultasHistorial.push(q)
      const dia = (iso: string) => new Date(iso).toLocaleDateString('sv-SE', { timeZone: 'America/Monterrey' })
      const todas = [...this.resueltas, ...this.solicitudesDeSuspension(false, false), ...this.solicitudesDeGasto(false, false)] as components['schemas']['SolicitudDto'][]
      const filas = todas.filter((x) => x.estado !== 'pendiente' && (!q.tipo || x.tipo === q.tipo) && (!q.resultado || x.estado === q.resultado) && (!q.autoaprobada || String(x.autoaprobada) === q.autoaprobada)
        && (!q.desde || dia(x.resueltaEn!) >= q.desde) && (!q.hasta || dia(x.resueltaEn!) <= q.hasta)).sort((a, b) => b.resueltaEn!.localeCompare(a.resueltaEn!))
      const pagina = Number(q.pagina ?? 1)
      const tamano = Number(q.tamano ?? 25)
      return this.json(ruta, 200, { items: filas.slice((pagina - 1) * tamano, pagina * tamano), total: filas.length, pagina, tamano })
    }
    return undefined
  }

  // --- Spec 019: suspensión con solicitud y reembolso (keyloop-api #72: solicitudes.service.ts, core/reembolso.ts) ---

  private tagDeFicha(id: string) {
    for (const f of this.titulares.values()) {
      const t = (f.tags as Record<string, unknown>[] | undefined)?.find((x) => x.id === id)
      if (t) return { f, t }
    }
    return null
  }

  private solicitudDeSuspension(x: SuspensionFalsa) {
    const p = this.persona!
    const sugerido = x.estado === 'pendiente' ? this.sugeridos[x.tagId] ?? { desde: null, hasta: null, meses: 0, mesesSinTicket: 0, centavos: 0, cajaCentavos: 0, enLineaCentavos: 0, desglose: [] } : null
    return {
      id: x.id, tipo: 'suspension', estado: x.estado, ticketId: null, ticketFolio: null, ticketEstado: null, tagId: x.tagId, tagNumero: x.tagNumero, montoCentavos: null,
      descuento: null, gasto: null, cierreAjuste: null, reembolso: x.reembolso, devolucionesEnLinea: x.devolucionesEnLinea ?? [], motivo: x.motivo, solicitadaPor: x.por, resueltaPor: x.resueltaPor,
      resueltaEn: x.resueltaPor ? `${this.hoyPrivada}T22:10:00.000Z` : null, motivoRechazo: x.motivoRechazo, creadaEn: x.en, regresos: [],
      autorizable: x.estado === 'pendiente' && (p.rol === 'administrador' || (p.rol === 'supervisor' && p.id !== x.por.id)),
      autoaprobada: x.estado === 'aprobada' && x.resueltaPor?.id === x.por.id, ticketTotalCentavos: null,
      suspension: {
        objetivo: 'tag', tagId: x.tagId, tagNumero: x.tagNumero, unidadId: null, unidadClave: null, titularId: x.titularId, titularNombre: x.titularNombre,
        pagadoHasta: x.pagadoHasta, periodoEnCurso: this.periodo(), sugerido,
      },
    }
  }

  /** GET /solicitudes: las de suspensión (el cajero solo ve las suyas, como `mias`). */
  solicitudesDeSuspension(soloPendientes: boolean, mias: boolean) {
    const p = this.persona!
    return this.suspensiones
      .filter((x) => (!soloPendientes || x.estado === 'pendiente') && (!(mias || p.rol === 'cajero') || x.por.id === p.id))
      .map((x) => this.solicitudDeSuspension(x))
  }

  /** Como `decidirReembolso` y el candado del cierre: por qué no vale la decisión, o `null`. La usan aprobar y la suspensión directa (035). */
  private rechazoDeReembolso(tagId: string, r: DecisionFalsa | undefined): { estado: number; cuerpo: unknown } | null {
    const no = (estado: number, cuerpo: unknown) => ({ estado, cuerpo })
    const sug = this.sugeridos[tagId] ?? null
    const sugerido = sug?.centavos ?? 0
    // Como `decidirReembolso` (core/reembolso.ts): sin decisión con sugerido > 0 es 422; el sugerido declarado debe coincidir.
    if (!r) { if (sugerido > 0) return no(422, { codigo: 'REEMBOLSO_REQUERIDO', mensaje: 'Decide el reembolso: el monto a devolver, o 0 para aprobar sin reembolso.' }) }
    else {
      // T-0 019: `montoCentavos` es la parte de caja; `enLineaCentavos`, la que vuelve a la tarjeta (obligatoria si hay sugerido en línea).
      const caja = sug?.cajaCentavos ?? 0
      const enLinea = sug?.enLineaCentavos ?? 0
      if (r.sugeridoCentavos !== sugerido) return no(409, { codigo: 'SUGERIDO_CAMBIO', mensaje: 'El reembolso sugerido cambió mientras revisabas. Revisa el nuevo antes de aprobar.', detalles: { sugeridoCentavos: sugerido } })
      if (r.enLineaCentavos === undefined && enLinea > 0) return no(422, { codigo: 'REEMBOLSO_REQUERIDO', mensaje: 'Decide la parte pagada en línea: el monto que vuelve a la tarjeta, o 0 para no devolverla.' })
      if (r.montoCentavos > caja) return no(422, { codigo: 'REEMBOLSO_EXCEDE', mensaje: 'El reembolso no puede pasar del sugerido.', detalles: { maximoCentavos: caja } })
      if ((r.enLineaCentavos ?? 0) > enLinea) return no(422, { codigo: 'REEMBOLSO_EXCEDE', mensaje: 'La devolución a la tarjeta no puede pasar de lo sugerido en línea.', detalles: { parte: 'en_linea', maximoCentavos: enLinea } })
      if (r.montoCentavos > 0 && !r.metodo) return no(422, { codigo: 'METODO_REQUERIDO', mensaje: 'Elige cómo se devuelve: efectivo o transferencia.' })
      if (r.montoCentavos > 0 && this.cierres.some((c) => c.fecha === this.hoyPrivada)) return no(409, { codigo: 'DIA_CERRADO', mensaje: 'La caja de este día ya se cerró: no se puede registrar el reembolso.' })
      if (r.metodo === 'efectivo') return this.rechazoDeEfectivo('devolucion', r.montoCentavos)
    }
    return null
  }

  private aplicarSuspension(x: SuspensionFalsa, r: DecisionFalsa | undefined, yo: PersonaRef) {
    const sug = this.sugeridos[x.tagId] ?? null
    const sugerido = sug?.centavos ?? 0
    const hallado = this.tagDeFicha(x.tagId)
    if (hallado) hallado.t.suspendido = { desde: this.periodo(), vigente: true, adeudoPrevio: null }
    Object.assign(x, { estado: 'aprobada', resueltaPor: yo })
    if (r && r.montoCentavos > 0 && sug) {
      const en = `${this.hoyPrivada}T22:10:00.000Z`
      x.reembolso = { id: `re-${x.id}`, montoCentavos: r.montoCentavos, sugeridoCentavos: sugerido, metodo: r.metodo!, ticketIds: sug.desglose.filter((d) => d.metodo !== 'en_linea').map((d) => d.ticketId), desde: sug.desde!, hasta: sug.hasta!, meses: sug.meses, en }
      this.reembolsos.push({
        id: `re-${x.id}`, tipo: 'suspension', ticketFecha: null, dia: this.hoyPrivada, en, hora: '16:10', concepto: `Suspensión del TAG ${x.tagNumero}`, titularNombre: x.titularNombre, autorizoPor: yo,
        metodo: r.metodo!, montoCentavos: r.montoCentavos, ticketFolios: sug.desglose.filter((d) => d.metodo !== 'en_linea').map((d) => d.folio).filter((n): n is number => n !== null),
      })
    }
    // T-0 019: la parte en línea se reparte LIFO por mes entre los cargos, cada uno hasta lo suyo; queda `pendiente`.
    let falta = r?.enLineaCentavos ?? 0
    const porTicket = new Map<string, { folio: number | null; monto: number }>()
    for (const d of [...(sug?.desglose ?? [])].filter((d) => d.metodo === 'en_linea' && !d.retenido).sort((a, b) => b.hasta.localeCompare(a.hasta))) {
      const toma = Math.min(d.subtotalCentavos, falta)
      if (toma <= 0) break
      falta -= toma
      const t = porTicket.get(d.ticketId) ?? { folio: d.folio, monto: 0 }
      t.monto += toma
      porTicket.set(d.ticketId, t)
    }
    x.devolucionesEnLinea = [...porTicket].map(([ticketId, t], i) => ({
      id: `dev-${x.id}-${i + 1}`, pagoId: `pago-${ticketId}`, ticketId, ticketFolio: t.folio, montoCentavos: t.monto, sugeridoCentavos: t.monto, estado: 'pendiente', motivo: null,
      en: `${this.hoyPrivada}T22:10:00.000Z`, hechaEn: null,
    }))
  }

  private suspensionApi(ruta: Route, url: URL, metodo: string): Promise<void> | undefined {
    const req = ruta.request()
    const p = this.persona!
    const yo = { id: p.id, nombre: p.nombre }
    const solicitar = /^\/api\/v1\/tags\/([^/]+)\/solicitar-suspension$/.exec(url.pathname)
    if (solicitar && metodo === 'POST') {
      const b = (req.postDataJSON() ?? {}) as { motivo?: string; reembolso?: DecisionFalsa }
      this.solicitudesSuspension.push({ id: solicitar[1]!, cuerpo: b })
      const hallado = this.tagDeFicha(solicitar[1]!)
      if (!hallado) return this.json(ruta, 404, { codigo: 'NO_ENCONTRADO', mensaje: 'No se encontró.' })
      const { f, t } = hallado
      if (!b.motivo?.trim()) return this.json(ruta, 422, { codigo: 'MOTIVO_REQUERIDO', mensaje: 'Escribe la justificación.' })
      if (b.reembolso && p.rol !== 'administrador') return this.error400(ruta, 'reembolso', 'El reembolso lo decide quien aprueba la suspensión.')
      if ((t.suspendido as { vigente?: boolean } | null)?.vigente) return this.json(ruta, 422, { codigo: 'TRANSICION_INVALIDA', mensaje: 'Ya está suspendido.' })
      if (this.suspensiones.some((x) => x.tagId === t.id && x.estado === 'pendiente')) return this.json(ruta, 409, { codigo: 'SOLICITUD_PENDIENTE', mensaje: 'Ese TAG ya tiene una solicitud de suspensión pendiente.' })
      const pagado = t.pagadoHasta as string | null
      if (pagado === null || t.estadoCobranza === 'SUSPENDER' || aIndice(pagado) < aIndice(this.periodo()) - 1) {
        return this.json(ruta, 422, { codigo: 'TIENE_ADEUDO', mensaje: 'Tiene adeudo vencido: se suspende cuando esté al corriente.' })
      }
      const x: SuspensionFalsa = {
        id: `ss-${this.suspensiones.length + 1}`, tagId: String(t.id), tagNumero: String(t.numero), titularId: f.id, titularNombre: String(f.nombre), pagadoHasta: pagado,
        motivo: b.motivo.trim(), por: yo, en: `${this.hoyPrivada}T21:40:00.000Z`, estado: 'pendiente', resueltaPor: null, motivoRechazo: null, reembolso: null,
      }
      const sugerido = this.solicitudDeSuspension(x).suspension.sugerido
      if (p.rol === 'administrador') {
        const rechazo = this.rechazoDeReembolso(x.tagId, b.reembolso)
        if (rechazo) return this.json(ruta, rechazo.estado, rechazo.cuerpo)
        this.suspensiones.push(x)
        this.aplicarSuspension(x, b.reembolso, yo)
        return this.json(ruta, 201, { solicitudId: x.id, sugerido, estado: 'aprobada' })
      }
      this.suspensiones.push(x)
      return this.json(ruta, 201, { solicitudId: x.id, sugerido, estado: 'pendiente' })
    }
    const resolver = /^\/api\/v1\/solicitudes\/(ss-[^/]+)\/(aprobar|rechazar)$/.exec(url.pathname)
    if (resolver && metodo === 'POST') {
      const x = this.suspensiones.find((s) => s.id === resolver[1])
      if (!x) return this.json(ruta, 404, { codigo: 'NO_ENCONTRADO', mensaje: 'No se encontró lo que buscas.' })
      if (x.estado !== 'pendiente') return this.json(ruta, 409, { codigo: 'SOLICITUD_RESUELTA', mensaje: 'La solicitud ya se resolvió.', detalles: { estado: x.estado } })
      if (p.rol === 'cajero' || (p.rol !== 'administrador' && p.id === x.por.id)) return this.json(ruta, 403, { codigo: 'SIN_PERMISO', mensaje: 'No tienes permiso para esta acción.' })
      const b = (req.postDataJSON() ?? {}) as { motivo?: string; reembolso?: DecisionFalsa }
      if (resolver[2] === 'rechazar') {
        if (!b.motivo?.trim()) return this.json(ruta, 422, { codigo: 'MOTIVO_REQUERIDO', mensaje: 'Escribe el motivo del rechazo.' })
        Object.assign(x, { estado: 'rechazada', resueltaPor: yo, motivoRechazo: b.motivo.trim() })
        return this.json(ruta, 200, this.solicitudDeSuspension(x))
      }
      this.aprobacionesSuspension.push({ id: x.id, cuerpo: b })
      const rechazo = this.rechazoDeReembolso(x.tagId, b.reembolso)
      if (rechazo) return this.json(ruta, rechazo.estado, rechazo.cuerpo)
      this.aplicarSuspension(x, b.reembolso, yo)
      return this.json(ruta, 200, this.solicitudDeSuspension(x))
    }
    return undefined
  }

  /** Spec 019: reembolsos del día y su suma en efectivo (restan del esperado). */
  private reembolsosDe(dia: string) {
    const del = this.reembolsos.filter((r) => r.dia === dia)
    return { reembolsos: del.map((r) => { const { dia, ...resto } = r; void dia; return resto }), efectivo: del.filter((r) => r.metodo === 'efectivo').reduce((t, r) => t + r.montoCentavos, 0) }
  }

  // --- Spec 011: cierres de caja, con las reglas de keyloop-api@fe4360f (cierres.service.ts y core/cierre.ts) ---

  private ordenados() {
    return [...this.cierres].sort((a, b) => a.fecha.localeCompare(b.fecha))
  }

  /** `GET /titulares` (keyloop-api, `lista-titulares.service.ts`): los conteos llevan `q` y `tipo`, no el `estado`; empates por id y sin unidad al final. */
  private paginaDeTitulares(url: URL): components['schemas']['PaginaTitularesDto'] {
    this.listados.push(url.search)
    const p = url.searchParams
    const q = (p.get('q') ?? '').toLowerCase()
    const [pagina, tamano] = [Number(p.get('pagina') ?? 1), Number(p.get('tamano') ?? 25)]
    const base = this.titularesDeLista.filter((t) => (q.length < 2 || [t.nombre, t.unidad ?? '', ...t.tags].some((x) => x.toLowerCase().includes(q))) && (!p.get('tipo') || t.tipo === p.get('tipo')))
    const [morosos, suspendidos] = [base.filter((t) => t.tagsMorosos > 0), base.filter((t) => t.tagsSuspendidos > 0)]
    const elegidos = p.get('estado') === 'moroso' ? morosos : p.get('estado') === 'suspendido' ? suspendidos : base
    const rango = ['moroso', 'suspendido', 'sin_pagos', 'al_corriente', 'sin_tag']
    const clave = (t: (typeof base)[number]) => (p.get('orden') === 'unidad' ? t.unidad : p.get('orden') === 'estado' ? String(rango.indexOf(t.estado)) : t.nombre)
    const sentido = p.get('direccion') === 'desc' ? -1 : 1
    const items = [...elegidos].sort((a, b) => {
      const [x, y] = [clave(a), clave(b)]
      return (x === null || y === null ? Number(x === null) - Number(y === null) : sentido * x.localeCompare(y, 'es')) || a.id.localeCompare(b.id)
    }).slice((pagina - 1) * tamano, pagina * tamano)
    return { items, total: elegidos.length, morosos: morosos.length, suspendidos: suspendidos.length, pagina, tamano }
  }

  private gastosDelDia(dia: string) {
    const del = this.gastos.filter((g) => g.dia === dia)
    const registrados = del.filter((g) => g.estado === 'registrado')
    return { centavos: registrados.reduce((t, g) => t + g.montoCentavos, 0), registrados: registrados.length, cancelados: del.length - registrados.length }
  }

  private corregidoDe(c: CierreFalso) {
    return (c.correcciones ?? []).reduce((t, x) => t + x.montoCentavos, 0)
  }

  /** Spec 057: las piezas con signo de todas las correcciones. */
  private piezasCorregidas(c: CierreFalso): PiezasFalsas {
    const todas = (c.correcciones ?? []).flatMap((x) => x.desglose)
    return [...new Set(todas.map((x) => x.denominacionCentavos))].map((d) => ({ denominacionCentavos: d, cantidad: todas.filter((x) => x.denominacionCentavos === d).reduce((t, x) => t + x.cantidad, 0) })).filter((x) => x.cantidad)
  }

  /** Lo que quedó en la caja: contado − retiro + ajuste + correcciones. */
  private saldoPorPiezas(c: CierreFalso, ajuste = c.ajusteDesglose): PiezasFalsas {
    const corregidas = this.piezasCorregidas(c)
    const caras = [...new Set([c.contadoDesglose, ajuste, corregidas].flatMap((xs) => (xs ?? []).map((x) => x.denominacionCentavos)))].sort((a, b) => b - a)
    return caras.map((d) => ({ denominacionCentavos: d, cantidad: piezasPor(d, c.contadoDesglose) - piezasPor(d, c.retiroDesglose) + piezasPor(d, ajuste) + piezasPor(d, corregidas) })).filter((x) => x.cantidad)
  }

  private cifrasDe(c: CierreFalso) {
    const esperado = c.saldoInicial.centavos + c.efectivoCobradoCentavos - c.gastosEfectivoCentavos - (c.reembolsosEfectivoCentavos ?? 0)
    // Spec 053 (D5): la fórmula depende de cómo se cerró.
    const saldoCalculado = (c.contadoDesglose ? c.contadoCentavos : esperado) - c.retiroBancoCentavos
    return { esperado, diferencia: c.contadoCentavos - esperado, saldoCalculado, correccion: this.corregidoDe(c), saldoAContinuar: saldoCalculado + c.ajusteSaldoCentavos + this.corregidoDe(c) }
  }

  /** D-2: saldo a continuar del cierre más el neto de cada día sin cerrar con movimientos entre ese cierre y `dia`. */
  private arrastre(desde: CierreFalso | null, dia: string): CierreFalso['saldoInicial'] {
    const caja = this.cajaInicial
    const fechas = new Set([...Object.keys(this.cobrosEfectivo), ...this.gastos.map((g) => g.dia)])
    const dias = [...fechas].filter((f) => (desde ? f > desde.fecha : f >= caja!.fecha) && f < dia).sort().map((fecha) => {
      const efectivoCentavos = this.cobrosEfectivo[fecha]?.centavos ?? 0
      const gastosCentavos = this.gastosDelDia(fecha).centavos
      return { fecha, efectivoCentavos, gastosCentavos, netoCentavos: efectivoCentavos - gastosCentavos }
    }).filter((x) => x.efectivoCentavos || x.gastosCentavos)
    const neto = dias.reduce((t, x) => t + x.netoCentavos, 0)
    if (!desde) return { centavos: caja!.saldoInicialCentavos + neto, origen: 'configuracion', desdeCierre: null, diasSinCerrar: dias }
    return { centavos: this.cifrasDe(desde).saldoAContinuar + neto, origen: 'arrastre', desdeCierre: desde.fecha, diasSinCerrar: dias }
  }

  /** Al cajero solo le llega la fecha del cierre (spec 053, D6). */
  private pendienteDto() {
    const a = this.ajustePendiente
    const c = a && this.cierres.find((x) => x.id === a.cierreId)
    if (a && c && this.persona!.rol === 'cajero') return { cierreFecha: c.fecha }
    return a && c ? { solicitudId: `sa-${c.id}`, cierreId: c.id, cierreFecha: c.fecha, ajusteCentavos: a.ajusteCentavos, ajusteDesglose: a.ajusteDesglose ?? null } : null
  }

  /** Spec 053: el neto en efectivo de los días que siguen a `dia`, hasta hoy. */
  private efectivoPosterior(dia: string) {
    const fechas = [...new Set([...Object.keys(this.cobrosEfectivo), ...this.gastos.map((g) => g.dia)])].filter((f) => f > dia && f <= this.hoyPrivada)
    return fechas.reduce((t, f) => t + (this.cobrosEfectivo[f]?.centavos ?? 0) - this.gastosDelDia(f).centavos - this.reembolsosDe(f).efectivo, 0)
  }

  /** SCRUM-82: `GET` y `PUT /configuracion/caja-inicial` (keyloop-api, `CajaInicialService`). */
  private cajaInicialDto(): components['schemas']['CajaInicialDto'] {
    const c = this.cajaInicial
    const fecha = c?.fecha ?? this.hoyPrivada
    const dias = [...new Set([...Object.keys(this.cobrosEfectivo), ...this.gastos.map((g) => g.dia), this.hoyPrivada])].filter((f) => f >= fecha && f <= this.hoyPrivada)
    return {
      estado: this.cierres.length ? 'enUso' : c ? 'configurada' : 'sinConfigurar', fecha, montoCentavos: c?.montoCentavos ?? null, desglose: (c?.desglose ?? null) as components['schemas']['PiezasDto'][] | null,
      saldoInicialCentavos: c?.saldoInicialCentavos ?? null, version: c?.version ?? 0, guardadoPor: c?.por ?? null, guardadoEn: c?.en ?? null,
      netoCentavos: dias.reduce((t, f) => t + (this.cobrosEfectivo[f]?.centavos ?? 0) - this.gastosDelDia(f).centavos - this.reembolsosDe(f).efectivo, 0),
    }
  }

  private cajaInicialApi(ruta: Route, url: URL, metodo: string): Promise<void> | undefined {
    if (url.pathname !== '/api/v1/configuracion/caja-inicial') return undefined
    const p = this.persona!
    if (p.rol !== 'administrador') return this.json(ruta, 403, { codigo: 'SIN_PERMISO', mensaje: 'No tienes permiso para esta acción.' })
    if (metodo === 'GET') return this.json(ruta, 200, this.cajaInicialDto())
    const b = ruta.request().postDataJSON() as components['schemas']['GuardarCajaInicialDto']
    this.cajasRecibidas.push(b)
    if (this.cierres.length) return this.json(ruta, 409, { codigo: 'CAJA_EN_USO', mensaje: 'La caja ya tiene cortes. Usa «Meter o quitar dinero hoy» o corrige el corte.' })
    const c = this.cajaInicialDto()
    if (this.cajaInicial && b.versionVista === c.version - 1 && c.guardadoPor?.id === p.id && JSON.stringify(c.desglose) === JSON.stringify(b.desglose)) return this.json(ruta, 200, c)
    if (b.versionVista !== c.version || b.fechaVista !== c.fecha || b.netoVistoCentavos !== c.netoCentavos) return this.json(ruta, 409, { codigo: 'CIFRAS_CAMBIARON', mensaje: 'Entraron movimientos mientras contabas. Revisa y guarda otra vez.' })
    if (sumaDePiezas(b.desglose) !== b.totalCentavos) return this.json(ruta, 422, { codigo: 'DESGLOSE_NO_COINCIDE', mensaje: 'La suma de billetes y monedas no coincide con el total.' })
    this.cajaInicial = { fecha: c.fecha, montoCentavos: b.totalCentavos, desglose: b.desglose, saldoInicialCentavos: b.totalCentavos - c.netoCentavos, version: c.version + 1, por: { id: p.id, nombre: p.nombre }, en: `${this.hoyPrivada}T17:40:00.000Z` }
    return this.json(ruta, 200, this.cajaInicialDto())
  }

  /** API-1: `GET /cierres/dia`. */
  private cierreDia(dia: string) {
    const orden = this.ordenados()
    const ultimo = orden.at(-1) ?? null
    const base = { fecha: dia, hoy: this.hoyPrivada, cajaConfigurada: ultimo !== null || this.cajaInicial !== null, ultimoCierreFecha: ultimo?.fecha ?? null, primerCierreFecha: orden[0]?.fecha ?? null }
    const c = orden.find((x) => x.fecha === dia)
    if (c) {
      const k = this.cifrasDe(c)
      const movimientos = this.movimientos[dia] ?? []
      const efecto = movimientos.reduce((t, m) => t + m.efectoCentavos, 0)
      const cajero = this.persona!.rol === 'cajero'
      const saldoDesglose = c.contadoDesglose ? this.saldoPorPiezas(c) : null
      // Spec 057: al cajero no le llega nada con lo que se deduzca la corrección; ve lo que se cerró, y sin saldo si se corrigió el suyo.
      const corregido = !!c.correcciones?.length
      const tapado = cajero && corregido
      const deAntes = c.inicialCorregido?.montoCentavos ?? 0
      const visto = cajero ? deAntes : 0
      const siguienteCorte = orden[orden.indexOf(c) + 1]
      const porQueNo = !c.contadoDesglose ? 'sin_desglose' : siguienteCorte && !siguienteCorte.contadoDesglose ? 'siguiente_sin_desglose' : this.ajustePendiente?.cierreId === c.id ? 'ajuste_pendiente' : null
      const de057 = this.apiSin057 ? {} : {
        saldoInicialCorregido: c.inicialCorregido ? { cierreFecha: c.inicialCorregido.cierreFecha, ...(cajero ? {} : { montoCentavos: deAntes }) } : null,
        ...(cajero ? {} : { original: corregido || c.inicialCorregido ? { saldoInicialCentavos: c.saldoInicial.centavos - deAntes, diferenciaCentavos: k.diferencia + deAntes, saldoAContinuarCentavos: k.saldoAContinuar - k.correccion } : null }),
        ...(this.persona!.rol === 'administrador' ? { corregible: { puede: !porQueNo, motivo: porQueNo } } : {}),
      }
      const cierre057 = this.apiSin057 ? {} : { corregido, ...(cajero ? {} : { version: c.version ?? 1, correccionCentavos: k.correccion, correccionDesglose: this.piezasCorregidas(c), correcciones: c.correcciones ?? [] }) }
      return {
        ...base, ...de057, estado: 'cerrado', saldoInicial: { ...c.saldoInicial, centavos: c.saldoInicial.centavos - visto }, efectivoCobradoCentavos: c.efectivoCobradoCentavos,
        gastosEfectivoCentavos: c.gastosEfectivoCentavos, reembolsosEfectivoCentavos: c.reembolsosEfectivoCentavos ?? 0, reembolsos: this.reembolsosDe(dia).reembolsos, ticketsConSaldo: this.ticketsConSaldo, dineroRetenido: this.persona!.rol === 'cajero' ? [] : this.dineroRetenido, anuladosSinAutorizacion: this.anuladosSinAutorizacion, esperadoCentavos: k.esperado - visto, ticketsEfectivo: c.ticketsEfectivo, gastosRegistrados: c.gastosRegistrados,
        gastosCancelados: c.gastosCancelados,
        cierre: {
          ...cierre057, id: c.id, fecha: c.fecha, contadoCentavos: c.contadoCentavos, diferenciaCentavos: k.diferencia + visto, retiroBancoCentavos: c.retiroBancoCentavos,
          saldoCalculadoCentavos: k.saldoCalculado, ajusteSaldoCentavos: cajero ? null : c.ajusteSaldoCentavos, saldoAContinuarCentavos: tapado ? null : k.saldoAContinuar,
          observaciones: c.observaciones, cerradoPor: c.cerradoPor, cerradoEn: c.cerradoEn, ajuste: cajero ? null : c.ajuste,
          ...(this.apiSinDesglose ? {} : { contadoDesglose: c.contadoDesglose ?? null, retiroDesglose: c.retiroDesglose ?? null, retiroRecibe: c.retiroRecibe ?? null, ajusteDesglose: cajero ? null : c.ajusteDesglose ?? null, saldoDesglose: tapado ? null : saldoDesglose }),
        },
        movimientosPosteriores: movimientos, efectoPosteriorCentavos: efecto, saldoConMovimientosCentavos: tapado ? null : c.contadoDesglose ? k.saldoAContinuar : k.saldoCalculado + efecto,
        ...(this.apiSinDesglose ? {} : { efectivoPosteriorCentavos: null }), ajustePendiente: this.ajustePendiente?.cierreId === c.id ? this.pendienteDto() : null, esUltimoCierre: ultimo?.id === c.id,
      }
    }
    const cobros = this.cobrosEfectivo[dia] ?? { centavos: 0, tickets: 0 }
    const g = this.gastosDelDia(dia)
    const fueraDeOrden = ultimo ? ultimo.fecha > dia : !!this.cajaInicial && dia < this.cajaInicial.fecha
    const desde = fueraDeOrden ? orden.filter((x) => x.fecha < dia).at(-1) ?? null : ultimo
    const saldoInicial = desde || (this.cajaInicial && dia >= this.cajaInicial.fecha) ? this.arrastre(desde, dia) : null
    return {
      ...base, estado: fueraDeOrden ? 'fueraDeOrden' : 'abierto', saldoInicial,
      efectivoCobradoCentavos: cobros.centavos, gastosEfectivoCentavos: g.centavos,
      reembolsosEfectivoCentavos: this.reembolsosDe(dia).efectivo, reembolsos: this.reembolsosDe(dia).reembolsos, ticketsConSaldo: this.ticketsConSaldo, dineroRetenido: this.persona!.rol === 'cajero' ? [] : this.dineroRetenido, anuladosSinAutorizacion: this.anuladosSinAutorizacion,
      esperadoCentavos: saldoInicial ? saldoInicial.centavos + cobros.centavos - g.centavos - this.reembolsosDe(dia).efectivo : null,
      ticketsEfectivo: cobros.tickets, gastosRegistrados: g.registrados, gastosCancelados: g.cancelados, cierre: null, movimientosPosteriores: [],
      efectoPosteriorCentavos: 0, saldoConMovimientosCentavos: null, ...(this.apiSinDesglose ? {} : { efectivoPosteriorCentavos: fueraDeOrden || this.persona!.rol === 'cajero' ? null : this.efectivoPosterior(dia) }),
      ajustePendiente: !fueraDeOrden && ultimo ? this.pendienteDto() : null, esUltimoCierre: false,
    }
  }

  /** `cierre_ajuste` (API-4): lo autoriza solo un administrador distinto de quien lo pidió (D-T5). */
  private solicitudesDeCierre(mias: boolean) {
    const p = this.persona!
    const a = this.ajustePendiente
    const c = a && this.cierres.find((x) => x.id === a.cierreId)
    if (!a || !c || (mias && a.por.id !== p.id)) return []
    return [{
      id: `sa-${c.id}`, tipo: 'cierre_ajuste', estado: 'pendiente', ticketId: null, ticketFolio: null, tagId: null, tagNumero: null, ticketEstado: null,
      montoCentavos: a.ajusteCentavos, motivo: a.motivo, descuento: null, gasto: null,
      cierreAjuste: { cierreId: c.id, cierreFecha: c.fecha, saldoCalculadoCentavos: this.cifrasDe(c).saldoCalculado, ajusteCentavos: a.ajusteCentavos, ...(this.apiSin057 ? {} : { correccionCentavos: this.corregidoDe(c) }), ...(a.ajusteDesglose ? { ajusteDesglose: a.ajusteDesglose } : {}), ...this.movimientoDe(c, a.ajusteCentavos, a.ajusteDesglose) },
      solicitadaPor: a.por, regresos: [], autorizable: p.rol === 'administrador' && p.id !== a.por.id, resueltaPor: null, resueltaEn: null, motivoRechazo: null, creadaEn: a.en,
    }]
  }

  /** SCRUM-91: lo que mete o quita un ajuste: el acumulado nuevo menos el que tiene el corte. */
  private movimientoDe(c: CierreFalso, ajusteCentavos: number, ajusteDesglose: PiezasFalsas | undefined) {
    const caras = [...new Set([...(ajusteDesglose ?? []), ...(c.ajusteDesglose ?? [])].map((x) => x.denominacionCentavos))].sort((a, b) => b - a)
    const piezas = caras.map((d) => ({ denominacionCentavos: d, cantidad: piezasPor(d, ajusteDesglose) - piezasPor(d, c.ajusteDesglose) })).filter((x) => x.cantidad)
    return { movimientoCentavos: ajusteCentavos - c.ajusteSaldoCentavos, movimientoDesglose: c.contadoDesglose ? piezas : null }
  }

  private aplicarAjuste(c: CierreFalso, ajusteCentavos: number, ajusteDesglose: PiezasFalsas | undefined, motivo: string, por: PersonaRef, autorizo: PersonaRef) {
    const movimiento = this.movimientoDe(c, ajusteCentavos, ajusteDesglose)
    c.version = (c.version ?? 1) + 1
    c.ajusteDesglose = ajusteDesglose
    c.ajusteSaldoCentavos = ajusteCentavos
    c.ajuste = { motivo, solicitadoPor: por, autorizoPor: autorizo, en: `${this.hoyPrivada}T23:50:00.000Z`, ...movimiento }
  }

  /** Spec 011: GET /cierres/dia, POST /cierres (201), POST /cierres/:id/ajuste (201) y la aprobación del `cierre_ajuste`. */
  private cierresApi(ruta: Route, url: URL, metodo: string): Promise<void> | undefined {
    const req = ruta.request()
    const p = this.persona!
    const yo = { id: p.id, nombre: p.nombre }
    const sinPermiso = () => this.json(ruta, 403, { codigo: 'SIN_PERMISO', mensaje: 'No tienes permiso para esta acción.' })
    const soloHoy = () => this.json(ruta, 403, { codigo: 'SOLO_DIA_DE_HOY', mensaje: 'Solo puedes ver y cerrar el corte de hoy. Un día atrasado lo cierra un supervisor o un administrador.' })
    if (url.pathname === '/api/v1/cierres/dia' && metodo === 'GET') {
      const dia = url.searchParams.get('fecha') ?? this.hoyPrivada
      if (p.rol === 'cajero' && (this.apiSinDesglose || dia !== this.hoyPrivada)) return this.apiSinDesglose ? sinPermiso() : soloHoy()
      if (dia > this.hoyPrivada) return this.json(ruta, 422, { codigo: 'FECHA_FUTURA', mensaje: 'No se puede consultar ni cerrar un día futuro.' })
      return this.json(ruta, 200, this.cierreDia(dia))
    }
    if (url.pathname === '/api/v1/cierres' && metodo === 'POST') {
      const b = req.postDataJSON() as { fecha: string; esperadoCentavos: number; contadoCentavos: number; retiroBancoCentavos: number; contadoDesglose?: PiezasFalsas; retiroDesglose?: PiezasFalsas; retiroRecibe?: string; observaciones?: string }
      this.cierresRecibidos.push(b)
      if (this.apiSinDesglose) {
        const sobra = ['contadoDesglose', 'retiroDesglose', 'retiroRecibe'].filter((campo) => campo in b)
        if (sobra.length) return this.json(ruta, 400, { codigo: 'VALIDACION', mensaje: 'Hay datos inválidos.', campos: sobra.map((campo) => ({ campo, codigo: 'whitelistValidation', mensaje: `property ${campo} should not exist` })) })
        if (p.rol === 'cajero') return sinPermiso()
      } else if (p.rol === 'cajero' && b.fecha !== this.hoyPrivada) return soloHoy()
      if (this.cierres.some((c) => c.fecha === b.fecha)) return this.json(ruta, 409, { codigo: 'DIA_CERRADO', mensaje: 'Ese día ya está cerrado.' })
      const ultimo = this.ordenados().at(-1) ?? null
      if (b.fecha > this.hoyPrivada) return this.json(ruta, 422, { codigo: 'FECHA_FUTURA', mensaje: 'No se puede cerrar un día futuro.' })
      if (ultimo && b.fecha < ultimo.fecha) return this.json(ruta, 409, { codigo: 'CIERRE_FUERA_DE_ORDEN', mensaje: 'Los cierres van en orden: ya hay un cierre posterior a ese día.' })
      if (this.ajustePendiente) return this.json(ruta, 409, { codigo: 'AJUSTE_PENDIENTE', mensaje: 'El ajuste de saldo del último cierre espera la autorización de un administrador; no se puede cerrar este día todavía.' })
      if ('saldoInicialCentavos' in b) return this.json(ruta, 400, { codigo: 'VALIDACION', mensaje: 'Hay datos inválidos.', campos: [{ campo: 'saldoInicialCentavos', codigo: 'whitelistValidation', mensaje: 'property saldoInicialCentavos should not exist' }] })
      if (!ultimo && !this.cajaInicial) return this.json(ruta, 422, { codigo: 'CAJA_SIN_CONFIGURAR', mensaje: 'Antes del primer corte, un administrador tiene que configurar con cuánto dinero empieza la caja, en Configuración › Caja.' })
      if (!ultimo && b.fecha < this.cajaInicial!.fecha) return this.json(ruta, 409, { codigo: 'CIERRE_FUERA_DE_ORDEN', mensaje: 'Ese día es anterior al dinero con el que empezó la caja.' })
      const saldoInicial = this.arrastre(ultimo, b.fecha)
      const cobros = this.cobrosEfectivo[b.fecha] ?? { centavos: 0, tickets: 0 }
      const g = this.gastosDelDia(b.fecha)
      const reembolsosEfectivo = this.reembolsosDe(b.fecha).efectivo
      const esperado = saldoInicial.centavos + cobros.centavos - g.centavos - reembolsosEfectivo
      if (esperado !== b.esperadoCentavos) {
        return this.json(ruta, 409, { codigo: 'CIFRAS_CAMBIARON', mensaje: 'Entraron movimientos mientras revisabas. Revisa las cifras nuevas antes de cerrar.', detalles: { esperadoCentavos: esperado, declaradoCentavos: b.esperadoCentavos } })
      }
      if (b.retiroBancoCentavos > b.contadoCentavos) return this.json(ruta, 422, { codigo: 'RETIRO_MAYOR_QUE_CONTADO', mensaje: 'El retiro para corte no puede ser mayor que el efectivo contado.' })
      if (b.contadoDesglose) {
        if (sumaDePiezas(b.contadoDesglose) !== b.contadoCentavos || sumaDePiezas(b.retiroDesglose) !== b.retiroBancoCentavos) return this.json(ruta, 422, { codigo: 'DESGLOSE_NO_COINCIDE', mensaje: 'La suma de billetes y monedas no coincide con el total.' })
        if (b.retiroDesglose?.some((x) => x.cantidad > piezasPor(x.denominacionCentavos, b.contadoDesglose))) return this.json(ruta, 422, { codigo: 'RETIRO_MAYOR_QUE_CONTADO', mensaje: 'El retiro para corte lleva más billetes o monedas de los que contaste.' })
        if (b.retiroBancoCentavos > 0 && !b.retiroRecibe?.trim()) return this.json(ruta, 422, { codigo: 'RETIRO_SIN_RECIBE', mensaje: 'Escribe el nombre de quien recibe el retiro para corte.' })
      }
      const observaciones = b.observaciones?.trim() || null
      const exige = b.contadoDesglose ? Math.abs(b.contadoCentavos - esperado) >= 50 : b.contadoCentavos !== esperado
      if (exige && !observaciones) return this.json(ruta, 422, { codigo: 'OBSERVACIONES_REQUERIDAS', mensaje: 'Escribe observaciones: el efectivo contado no coincide con el esperado.' })
      this.cierres.push({
        id: `c-${b.fecha}`, fecha: b.fecha, saldoInicial, efectivoCobradoCentavos: cobros.centavos, gastosEfectivoCentavos: g.centavos, reembolsosEfectivoCentavos: reembolsosEfectivo, ticketsEfectivo: cobros.tickets,
        gastosRegistrados: g.registrados, gastosCancelados: g.cancelados, contadoCentavos: b.contadoCentavos, retiroBancoCentavos: b.retiroBancoCentavos,
        ajusteSaldoCentavos: 0, contadoDesglose: b.contadoDesglose, retiroDesglose: b.retiroDesglose, retiroRecibe: b.retiroRecibe, observaciones, cerradoPor: yo, cerradoEn: `${siguiente(b.fecha)}T03:03:00.000Z`, ajuste: null,
      })
      return this.json(ruta, 201, this.cierreDia(b.fecha))
    }
    const ajuste = /^\/api\/v1\/cierres\/([^/]+)\/ajuste$/.exec(url.pathname)
    if (ajuste && metodo === 'POST') {
      const b = req.postDataJSON() as { ajusteCentavos: number; ajusteDesglose?: PiezasFalsas; motivo?: string; versionVista?: number }
      this.ajustesRecibidos.push({ id: ajuste[1]!, cuerpo: b })
      if (p.rol === 'cajero') return sinPermiso()
      const c = this.cierres.find((x) => x.id === ajuste[1])
      if (!c) return this.json(ruta, 404, { codigo: 'NO_ENCONTRADO', mensaje: 'No se encontró lo que buscas.' })
      if (!b.motivo?.trim()) return this.json(ruta, 422, { codigo: 'MOTIVO_REQUERIDO', mensaje: 'Escribe el motivo del ajuste de saldo.' })
      if (this.ordenados().at(-1)?.id !== c.id) return this.json(ruta, 409, { codigo: 'NO_ES_ULTIMO_CIERRE', mensaje: 'Solo se ajusta el último cierre.' })
      if ((b.versionVista ?? 1) !== (c.version ?? 1)) return this.json(ruta, 409, { codigo: 'CIFRAS_CAMBIARON', mensaje: 'Las cifras del corte cambiaron. Revísalas y vuelve a intentar.' })
      if (c.contadoDesglose) {
        if (!b.ajusteDesglose) return this.json(ruta, 422, { codigo: 'DESGLOSE_REQUERIDO', mensaje: 'Escribe el ajuste por billetes y monedas.' })
        if (sumaDePiezas(b.ajusteDesglose) !== b.ajusteCentavos) return this.json(ruta, 422, { codigo: 'DESGLOSE_NO_COINCIDE', mensaje: 'La suma de billetes y monedas no coincide con el total.' })
        if (this.saldoPorPiezas(c, b.ajusteDesglose).some((x) => x.cantidad < 0)) {
          return this.json(ruta, 422, { codigo: 'AJUSTE_MAYOR_QUE_SALDO', mensaje: 'El ajuste quita más billetes o monedas de los que quedaron en la caja.' })
        }
      } else if (b.ajusteDesglose) return this.json(ruta, 422, { codigo: 'DESGLOSE_NO_APLICA', mensaje: 'Este corte se cerró sin contar billetes y monedas: el ajuste va solo en pesos.' })
      if (!c.contadoDesglose && b.ajusteCentavos === c.ajusteSaldoCentavos) return this.json(ruta, 422, { codigo: 'AJUSTE_SIN_CAMBIO', mensaje: 'Es igual al saldo a continuar actual: no hay nada que cambiar.' })
      if (this.ajustePendiente) return this.json(ruta, 409, { codigo: 'SOLICITUD_PENDIENTE', mensaje: 'Este cierre ya tiene un ajuste de saldo pendiente de autorizar.' })
      const disponible = this.cifrasDe(c).saldoAContinuar + this.efectivoPosterior(c.fecha)
      const quita = c.ajusteSaldoCentavos - b.ajusteCentavos
      if (quita > 0 && quita > disponible) return this.json(ruta, 422, { codigo: 'EFECTIVO_INSUFICIENTE', mensaje: 'No se puede quitar tanto dinero: una parte ya se usó después.', detalles: { maximoCentavos: Math.max(0, disponible) } })
      if (p.rol === 'administrador') {
        const movimiento = this.movimientoDe(c, b.ajusteCentavos, b.ajusteDesglose)
        this.aplicarAjuste(c, b.ajusteCentavos, b.ajusteDesglose, b.motivo.trim(), yo, yo)
        this.resueltas.unshift(this.autoaprobada({
          id: `sa-${this.resueltas.length + 1}`, tipo: 'cierre_ajuste', montoCentavos: b.ajusteCentavos, motivo: b.motivo.trim(),
          cierreAjuste: { cierreId: c.id, cierreFecha: c.fecha, saldoCalculadoCentavos: this.cifrasDe(c).saldoCalculado, ajusteCentavos: b.ajusteCentavos, correccionCentavos: this.corregidoDe(c), ...(b.ajusteDesglose ? { ajusteDesglose: b.ajusteDesglose } : {}), ...movimiento },
        }))
      }
      else this.ajustePendiente = { cierreId: c.id, ajusteCentavos: b.ajusteCentavos, ajusteDesglose: b.ajusteDesglose, motivo: b.motivo.trim(), por: yo, en: `${this.hoyPrivada}T23:40:00.000Z` }
      return this.json(ruta, 201, this.cierreDia(c.fecha))
    }
    const corregir = /^\/api\/v1\/cierres\/([^/]+)\/correcciones(\/vista-previa)?$/.exec(url.pathname)
    if (corregir && metodo === 'POST') return this.corregirApi(ruta, corregir[1]!, !!corregir[2], sinPermiso)
    const aprobar = /^\/api\/v1\/solicitudes\/sa-([^/]+)\/aprobar$/.exec(url.pathname)
    if (aprobar && metodo === 'POST') {
      const sol = this.solicitudesDeCierre(false)[0]
      const c = this.cierres.find((x) => x.id === aprobar[1])
      if (!sol || !c || !this.ajustePendiente) return this.json(ruta, 404, { codigo: 'NO_ENCONTRADO', mensaje: 'No se encontró lo que buscas.' })
      if (!sol.autorizable) return sinPermiso()
      this.aprobadas.push(sol.id)
      this.aplicarAjuste(c, this.ajustePendiente.ajusteCentavos, this.ajustePendiente.ajusteDesglose, this.ajustePendiente.motivo, this.ajustePendiente.por, yo)
      this.ajustePendiente = null
      return this.json(ruta, 200, {})
    }
    return undefined
  }

  /** Spec 057: `POST /cierres/:id/correcciones` y su vista previa, con las reglas de keyloop-api (`core/cierre.ts`). */
  private corregirApi(ruta: Route, id: string, previa: boolean, sinPermiso: () => Promise<void>): Promise<void> {
    const falla = (estado: number, codigo: string, mensaje: string, detalles?: Record<string, unknown>) => this.json(ruta, estado, { codigo, mensaje, ...(detalles ? { detalles } : {}) })
    const p = this.persona!
    const b = ruta.request().postDataJSON() as { correccionCentavos: number; desglose: PiezasFalsas; motivo?: string; versionVista?: number; siguienteVista?: { cierreId: string; version: number } | null }
    const llave = ruta.request().headers()['idempotency-key']
    if (previa) this.vistasPedidas.push({ id, cuerpo: b })
    else this.correccionesRecibidas.push({ id, llave, cuerpo: b })
    if (p.rol !== 'administrador') return sinPermiso()
    const orden = this.ordenados()
    const c = orden.find((x) => x.id === id)
    if (!c) return falla(404, 'NO_ENCONTRADO', 'No se encontró lo que buscas.')
    if (!previa) {
      if (!llave) return falla(400, 'VALIDACION', 'Falta la cabecera Idempotency-Key.')
      const antes = this.llavesDeCorreccion.get(llave)
      if (antes !== undefined) return antes === JSON.stringify([id, b]) ? this.json(ruta, 201, this.cierreDia(c.fecha)) : falla(400, 'VALIDACION', 'Esa llave ya se usó con otros datos.')
    }
    const s = orden[orden.indexOf(c) + 1] ?? null
    if (!previa && !b.motivo?.trim()) return falla(422, 'MOTIVO_REQUERIDO', 'Escribe el motivo de la corrección.')
    if (this.ajustePendiente?.cierreId === c.id) return falla(409, 'SOLICITUD_PENDIENTE', 'Este corte tiene un ajuste pendiente de autorizar.', { solicitudId: `sa-${c.id}` })
    if (!c.contadoDesglose) return falla(422, 'CORTE_SIN_DESGLOSE', 'Este corte se hizo antes de contar por billetes y monedas.')
    if (s && !s.contadoDesglose) return falla(422, 'SIGUIENTE_SIN_DESGLOSE', 'El corte siguiente se hizo antes de contar por billetes y monedas.')
    const version = c.version ?? 1
    const siguienteVista = s ? { cierreId: s.id, version: s.version ?? 1 } : null
    if (!previa && (b.versionVista !== version || JSON.stringify(b.siguienteVista) !== JSON.stringify(siguienteVista))) return falla(409, 'CIFRAS_CAMBIARON', 'Las cifras del corte cambiaron. Revísalas y vuelve a intentar.')
    const x = b.correccionCentavos
    if (sumaDePiezas(b.desglose) !== x) return falla(422, 'DESGLOSE_NO_COINCIDE', 'La suma de billetes y monedas no coincide con el total.')
    const hay = this.saldoPorPiezas(c)
    const faltan = b.desglose.filter((y) => piezasPor(y.denominacionCentavos, hay) + y.cantidad < 0).map((y) => y.denominacionCentavos)
    if (faltan.length) return falla(422, 'CORRECCION_MAYOR_QUE_SALDO', 'La corrección quita más billetes o monedas de los que quedaron en la caja.', { denominaciones: faltan })
    const k = this.cifrasDe(c)
    const maximoCentavos = Math.max(0, s ? this.cifrasDe(s).esperado : k.saldoAContinuar + this.efectivoPosterior(c.fecha))
    if (-x > maximoCentavos) return falla(422, 'EFECTIVO_INSUFICIENTE', 'No hay tanto efectivo en la caja.', { maximoCentavos })
    if (previa) {
      const este = (mas: number) => ({ contadoCentavos: c.contadoCentavos, retiroBancoCentavos: c.retiroBancoCentavos, saldoAContinuarCentavos: k.saldoAContinuar + mas, saldoDesglose: hay.map((y) => ({ ...y, cantidad: y.cantidad + (mas ? piezasPor(y.denominacionCentavos, b.desglose) : 0) })) })
      const deS = (mas: number) => { const ks = this.cifrasDe(s!); return { saldoInicialCentavos: s!.saldoInicial.centavos + mas, esperadoCentavos: ks.esperado + mas, contadoCentavos: s!.contadoCentavos, diferenciaCentavos: ks.diferencia - mas, saldoAContinuarCentavos: ks.saldoAContinuar } }
      const hoy = !s && c.fecha < this.hoyPrivada ? this.cierreDia(this.hoyPrivada) : null
      const deHoy = (mas: number) => ({ saldoInicialCentavos: hoy!.saldoInicial!.centavos + mas, esperadoCentavos: hoy!.esperadoCentavos! + mas })
      return this.json(ruta, 200, {
        version, siguienteVista, este: { antes: este(0), despues: este(x) },
        siguiente: s ? { fecha: s.fecha, antes: deS(0), despues: deS(x) } : null, diaAbierto: hoy ? { fecha: this.hoyPrivada, antes: deHoy(0), despues: deHoy(x) } : null,
      })
    }
    c.correcciones = [{ id: `k-${(c.correcciones?.length ?? 0) + 1}`, montoCentavos: x, desglose: b.desglose, motivo: b.motivo!.trim(), corrigio: { id: p.id, nombre: p.nombre }, en: `${this.hoyPrivada}T18:12:00.000Z` }, ...(c.correcciones ?? [])]
    c.version = version + 1
    if (s) {
      s.saldoInicial = { ...s.saldoInicial, centavos: s.saldoInicial.centavos + x }
      s.inicialCorregido = { cierreFecha: c.fecha, montoCentavos: (s.inicialCorregido?.montoCentavos ?? 0) + x }
      s.version = (s.version ?? 1) + 1
    }
    this.llavesDeCorreccion.set(llave!, JSON.stringify([id, b]))
    return this.json(ruta, 201, this.cierreDia(c.fecha))
  }

  /** Caja: configuración, propuesta y vista previa del cobro, tickets, solicitudes y unidad (lo que usa el responsivo). */
  /** Spec 020 F2 (T-7): `GET /pagos-en-linea` (`pago.ver`), resolver una alerta (motivo de 3 a 500) y el interruptor (solo admin). */
  private pagosApi(ruta: Route, url: URL, metodo: string, cuerpo: () => unknown): Promise<void> | undefined {
    if (!url.pathname.startsWith('/api/v1/pagos-en-linea')) return undefined
    const sinPermiso = () => this.json(ruta, 403, { codigo: 'SIN_PERMISO', mensaje: 'No tienes permiso para esta acción.' })
    if (this.persona!.rol === 'cajero') return sinPermiso()
    const abierta = (p: PagoFalso) => p.alertas.some((a) => a.resolucion === null)
    if (url.pathname === '/api/v1/pagos-en-linea' && metodo === 'GET') {
      const q = Object.fromEntries(url.searchParams)
      this.consultasPagos.push(q)
      let items = this.pagosEnLinea
      if (q.conAlerta === 'true') items = items.filter(abierta)
      if (q.estado) items = items.filter((p) => p.estado === q.estado)
      const tamano = Number(q.tamano ?? 50)
      const pagina = Number(q.pagina ?? 1)
      const activa = PRIVADAS[this.activa ?? 'norte']
      return this.json(ruta, 200, {
        barrido: this.barridoPagos, pagarDisponible: this.pagarDisponible, privadas: [{ privadaId: activa.id, nombre: activa.nombre, activo: this.pagosActivo }],
        alertasAbiertas: this.pagosEnLinea.flatMap((p) => p.alertas).filter((a) => a.resolucion === null).length,
        items: items.slice((pagina - 1) * tamano, pagina * tamano), total: items.length, pagina, tamano,
      })
    }
    const resolver = /^\/api\/v1\/pagos-en-linea\/alertas\/([^/]+)\/resolver$/.exec(url.pathname)
    if (resolver && metodo === 'POST') {
      const motivo = String((cuerpo() as { motivo?: string }).motivo ?? '').trim()
      if (motivo.length < 3) return this.error400(ruta, 'motivo', 'Escribe qué se hizo (al menos 3 caracteres).')
      if (this.resolverPago) return this.json(ruta, this.resolverPago.estado, { codigo: this.resolverPago.codigo, mensaje: this.resolverPago.mensaje })
      const alerta = this.pagosEnLinea.flatMap((p) => p.alertas).find((a) => a.id === resolver[1])
      if (!alerta) return this.json(ruta, 404, { codigo: 'NO_ENCONTRADO', mensaje: 'No se encontró la alerta.' })
      if (alerta.resolucion) return this.json(ruta, 409, { codigo: 'ALERTA_RESUELTA', mensaje: 'La alerta ya se resolvió.' })
      // Spec 025 (T-3): la alerta de devolución manual solo se cierra registrando la devolución.
      if (alerta.tipo === 'DEVOLUCION_MANUAL') return this.json(ruta, 409, { codigo: 'USAR_DEVOLUCION_MANUAL', mensaje: 'Esta alerta se cierra registrando la devolución manual con su clave de rastreo.' })
      this.resoluciones.push({ id: alerta.id, motivo })
      alerta.resolucion = { en: '2026-12-18T17:00:00.000Z', usuarioId: this.persona!.id, usuarioNombre: this.persona!.nombre, motivo }
      return this.json(ruta, 200, alerta)
    }
    // Spec 025 (T-3, keyloop-api@2e58ee8): la devolución SPEI hecha a mano. Cierra la alerta (la del pago o la de su devolución) y el pago
    // pasa a `reembolsado` (o la devolución a `hecha`).
    const manual = /^\/api\/v1\/pagos-en-linea\/([^/]+)\/devolucion-manual$/.exec(url.pathname)
    if (manual && metodo === 'POST') {
      const b = cuerpo() as { claveRastreo?: string; devolucionId?: string }
      if (!/^[A-Za-z0-9]{1,30}$/.test(b.claveRastreo ?? '')) return this.error400(ruta, 'claveRastreo', 'La clave de rastreo es de 1 a 30 letras o números, sin espacios ni signos.')
      const p = this.pagosEnLinea.find((x) => x.id === manual[1])
      if (!p) return this.json(ruta, 404, { codigo: 'NO_ENCONTRADO', mensaje: 'No se encontró el pago.' })
      this.devolucionesManuales.push({ pagoId: p.id, cuerpo: b })
      const variante = b.devolucionId ? `devolucion:${b.devolucionId}` : null
      const cerradas = p.alertas.filter((a) => a.tipo === 'DEVOLUCION_MANUAL' && a.resolucion === null && a.variante === variante)
      for (const a of cerradas) a.resolucion = { en: '2026-12-21T19:00:00.000Z', usuarioId: this.persona!.id, usuarioNombre: this.persona!.nombre, motivo: `Devolución manual, clave de rastreo ${b.claveRastreo}` }
      const d = b.devolucionId ? p.devoluciones.find((x) => x.id === b.devolucionId) : undefined
      if (d) Object.assign(d, { estado: 'hecha', claveRastreo: b.claveRastreo, hechaEn: '2026-12-21T19:00:00.000Z' })
      else Object.assign(p, { estado: 'reembolsado', claveRastreo: b.claveRastreo, titularCelular: null })
      return this.json(ruta, 200, {
        pagoId: p.id, devolucionId: b.devolucionId ?? null, montoCentavos: d?.montoCentavos ?? p.aDevolverCentavos, claveRastreo: b.claveRastreo,
        registradaEn: '2026-12-21T19:00:00.000Z', usuarioId: this.persona!.id, alertasResueltas: cerradas.map((a) => a.id),
      })
    }
    if (url.pathname === '/api/v1/pagos-en-linea/activacion' && metodo === 'PUT') {
      if (this.persona!.rol !== 'administrador') return sinPermiso()
      const b = cuerpo() as { activo: boolean; motivo?: string }
      this.activaciones.push(b)
      this.pagosActivo = b.activo
      return this.json(ruta, 200, { privadaId: PRIVADAS[this.activa ?? 'norte'].id, activo: b.activo, pagarDisponible: this.pagarDisponible })
    }
    return undefined
  }

  private cajaApi(ruta: Route, url: URL, metodo: string): Promise<void> | undefined {
    const req = ruta.request()
    const camino = url.pathname
    if (camino === '/api/v1/configuracion' && metodo === 'PATCH') {
      const b = req.postDataJSON() as Record<string, unknown>
      this.parchesConfig.push(b)
      if (this.persona!.rol !== 'administrador') return this.json(ruta, 403, { codigo: 'SIN_PERMISO', mensaje: 'No tienes permiso para esta acción.' })
      // Como el ValidationPipe de keyloop-api@dbf4083: 400 VALIDACION con `campos`; el día trae su propio mensaje.
      const invalido = (campo: 'mesesGracia' | 'diasAviso' | 'diaInicioPeriodo' | 'diasParaPagar', min: number, max: number, mensaje = `El campo "${campo}" no es válido.`) => {
        if (!(campo in b)) return []
        const v = b[campo]
        const codigo = !Number.isInteger(v) ? 'isInt' : (v as number) < min ? 'min' : (v as number) > max || (campo === 'diaInicioPeriodo' && this.rechazarDia) ? 'max' : null
        return codigo ? [{ campo, codigo, mensaje }] : []
      }
      // Spec 017 (D-2): como keyloop-api@a7a4585 (configuracion.dto.ts y configuracion.service.ts), el rango 0..27 y D + N > 28
      // responden el mismo MENSAJE_DIAS_PARA_PAGAR; el combinado, con código 'invalido'.
      const MENSAJE_DIAS_PARA_PAGAR = 'Los días para pagar más el día de inicio del periodo no pueden pasar del día 28.'
      const campos: { campo: string; codigo: string; mensaje: string }[] = [...invalido('mesesGracia', 0, 12), ...invalido('diasAviso', 0, 60), ...invalido('diaInicioPeriodo', 1, 28, 'El día de inicio del periodo va del 1 al 28.'), ...invalido('diasParaPagar', 0, 27, MENSAJE_DIAS_PARA_PAGAR)]
      const d = (b.diaInicioPeriodo ?? this.cobranza.diaInicioPeriodo) as number
      const n = (b.diasParaPagar ?? this.cobranza.diasParaPagar ?? 0) as number
      if (!campos.length && d + n > 28) campos.push({ campo: 'diasParaPagar', codigo: 'invalido', mensaje: MENSAJE_DIAS_PARA_PAGAR })
      if (campos.length) return this.json(ruta, 400, { codigo: 'VALIDACION', mensaje: 'Hay datos inválidos en la solicitud.', campos })
      if (typeof b.telefonoEmergencia === 'string' && b.telefonoEmergencia !== '' && !/^\d{10}$/.test(b.telefonoEmergencia)) return this.error400(ruta, 'telefonoEmergencia', 'telefonoEmergencia debe tener 10 dígitos')
      for (const k of ['mesesGracia', 'diasAviso', 'diaInicioPeriodo', 'diasParaPagar'] as const) if (k in b) this.cobranza[k] = b[k] as number
      for (const k of Object.keys(this.recordatorios) as (keyof typeof this.recordatorios)[]) if (k in b) Object.assign(this.recordatorios, { [k]: b[k] })
      for (const k of Object.keys(this.reglamentos)) if (k in b) this.reglamentos[k] = (b[k] as string | null)?.trim() || null
      if ('textoPublicitario' in b) this.ticketConfig.textoPublicitario = (b.textoPublicitario as string) || null
      if ('telefonoEmergencia' in b) this.ticketConfig.telefonoEmergencia = (b.telefonoEmergencia as string) || null
      if (b.modalidadCobro === 'por_tag' || b.modalidadCobro === 'por_unidad') {
        const activa = b.modalidadCobro === 'por_unidad' && this.modalidad === 'por_tag'
        this.modalidad = b.modalidadCobro
        if (activa) return this.json(ruta, 200, { ...this.configuracion(), inicializacionCasas: this.impacto ?? { casas: 0, casasDisparejas: 0 } })
      }
      return this.json(ruta, 200, this.configuracion())
    }
    if (camino === '/api/v1/configuracion/ticket/vista-previa' && metodo === 'POST') {
      this.vistasPrevias.push(req.postDataJSON() as Record<string, unknown>)
      if (this.vistaPreviaFalla) return this.json(ruta, 500, { codigo: 'ERROR_INTERNO', mensaje: 'Algo salió mal.' })
      return ruta.fulfill({ status: 200, contentType: 'application/pdf', body: '%PDF-1.4\n%%EOF' })
    }
    if (camino === '/api/v1/configuracion/modalidad/impacto' && metodo === 'GET') {
      if (this.persona!.rol !== 'administrador') return this.json(ruta, 403, { codigo: 'SIN_PERMISO', mensaje: 'No tienes permiso para esta acción.' })
      return this.impacto ? this.json(ruta, 200, this.impacto) : this.json(ruta, 500, { codigo: 'ERROR_INTERNO', mensaje: 'Algo salió mal.' })
    }
    if (camino === '/api/v1/configuracion' && metodo === 'GET') {
      return this.json(ruta, 200, this.configuracion())
    }
    if (camino === '/api/v1/promos' && metodo === 'GET') {
      if (this.persona!.rol !== 'administrador') return this.json(ruta, 403, { codigo: 'SIN_PERMISO', mensaje: 'No tienes permiso para esta acción.' })
      return this.json(ruta, 200, { hoy: this.hoyPrivada, promos: [{ tipo: 'mes_regalo', ...this.promo, aplicaHoy: this.promoVigente() }, this.promoPortaDto()] })
    }
    if (camino === '/api/v1/promos/mes_regalo' && metodo === 'PUT') {
      if (this.persona!.rol !== 'administrador') return this.json(ruta, 403, { codigo: 'SIN_PERMISO', mensaje: 'No tienes permiso para esta acción.' })
      const cuerpo = req.postDataJSON() as { activa: boolean; inicio?: string | null; fin?: string | null }
      this.promosGuardadas.push(cuerpo)
      this.promo = { activa: cuerpo.activa, inicio: cuerpo.inicio ?? null, fin: cuerpo.fin ?? null }
      return this.json(ruta, 200, { tipo: 'mes_regalo', ...this.promo, aplicaHoy: this.promoVigente() })
    }
    if (camino === '/api/v1/promos/porta_tag_gratis' && metodo === 'PUT') {
      if (this.persona!.rol !== 'administrador') return this.json(ruta, 403, { codigo: 'SIN_PERMISO', mensaje: 'No tienes permiso para esta acción.' })
      const cuerpo = req.postDataJSON() as { activa: boolean; inicio?: string | null; fin?: string | null }
      this.promosPortaGuardadas.push(cuerpo)
      this.promoPorta = { activa: cuerpo.activa, inicio: cuerpo.inicio ?? null, fin: cuerpo.fin ?? null }
      return this.json(ruta, 200, this.promoPortaDto())
    }
    if (camino === '/api/v1/tarifas/vigente') {
      return this.json(ruta, 200, { id: 'tf', vigenteDesde: '2026-01-01', mensualResidente: PRECIO_MES, mensualProveedor: PRECIO_MES, mensualPersonalEspecial: 0, cicloEscolar: PRECIO_CICLO, nuevoTag: 20000, reposicion: 15000, portaTag: 3000, anualidadMesesCobrados: 12, ivaBp: IVA_BP, mensualUnidad: this.cuotaCasa, ...this.tarifa })
    }
    const estadoDeTag = /^\/api\/v1\/tags\/([^/]+)\/estado$/.exec(camino)
    if (estadoDeTag && metodo === 'POST') {
      const cuerpo = req.postDataJSON() as { accion: string }
      this.estadosDeTag.push({ id: estadoDeTag[1]!, cuerpo })
      if (this.errorEstadoTag) return this.json(ruta, this.errorEstadoTag.status, { codigo: this.errorEstadoTag.codigo, mensaje: this.errorEstadoTag.mensaje })
      // Spec 019: reanudar quita la suspensión vigente.
      if (cuerpo.accion === 'reanudar') {
        const hallado = this.tagDeFicha(estadoDeTag[1]!)
        if (hallado) hallado.t.suspendido = hallado.t.suspendido ? { ...(hallado.t.suspendido as object), vigente: false } : null
      }
      // Reactivar (spec 017, S-4): el TAG vuelve a activo con su pagado; la ficha guardada lo refleja al releerla.
      if (cuerpo.accion === 'reactivar') {
        for (const f of this.titulares.values()) {
          const t = (f.tags as Record<string, unknown>[] | undefined)?.find((x) => x.id === estadoDeTag[1])
          if (t) Object.assign(t, { estadoAdmin: 'activo', motivoEstado: null, bajaEn: null, noReactivable: null })
        }
      }
      return this.json(ruta, 200, fichaDeMaria())
    }
    // Como la API: con `pagadoAlReanudar` se reactiva sin ticket y queda pagado hasta ese mes; lo pagado por adelantado se pierde.
    const reanudar = /^\/api\/v1\/(tags|unidades)\/([^/]+)\/reanudar$/.exec(camino)
    if (reanudar && metodo === 'POST') {
      const [, que, id] = reanudar
      const cuerpo = req.postDataJSON() as { motivo?: string }
      this.reanudados.push({ id: id!, cuerpo })
      if (!cuerpo.motivo?.trim()) return this.json(ruta, 422, { codigo: 'MOTIVO_REQUERIDO', mensaje: 'El cambio de estado necesita un motivo.' })
      const t = que === 'tags' ? this.tagDeFicha(id!)!.t : null
      const s = (t ? t.suspendido : this.suspendidoCasa) as components['schemas']['SuspendidoDto'] | null
      if (!s) return this.json(ruta, 409, { codigo: 'YA_REANUDADO', mensaje: `${t ? `El TAG ${String(t.numero)}` : 'La casa UNO-A-101'} ya se había reactivado.` })
      if (!s.pagadoAlReanudar) return this.json(ruta, 422, { codigo: 'REANUDAR_AL_COBRAR', mensaje: 'Se reactiva al cobrar.' })
      if (t) Object.assign(t, { suspendido: null, pagadoHasta: s.pagadoAlReanudar })
      else { this.suspendidoCasa = null; this.pagadoCasa = s.pagadoAlReanudar }
      return this.json(ruta, 200, t ?? { casa: this.casaVista() })
    }
    const estadoDeCasa = /^\/api\/v1\/unidades\/([^/]+)\/estado$/.exec(camino)
    if (estadoDeCasa && metodo === 'POST') {
      this.estadosDeCasa.push({ id: estadoDeCasa[1]!, cuerpo: req.postDataJSON() })
      this.suspendidoCasa = null
      return this.json(ruta, 200, this.casaVista())
    }
    if (camino === '/api/v1/solicitudes') {
      const gastos = this.solicitudesDeGasto(url.searchParams.get('estado') === 'pendiente', url.searchParams.get('mias') === 'true')
      const pendientes = url.searchParams.get('estado') === 'pendiente' ? this.solicitudesPendientes : 0
      const items = Array.from({ length: pendientes }, (_, i) => ({
        id: `s${i}`, tipo: this.tipoSolicitud, estado: 'pendiente', ticketId: 't0', ticketFolio: 100, tagId: null, tagNumero: this.tipoSolicitud === 'activacion_reposicion' ? '10000777' : null,
        ticketEstado: this.t0Anulado ? 'anulado' : 'vigente',
        ...(this.tipoSolicitud === 'descuento_libre'
          ? { montoCentavos: this.solicitudDescuento.montoCentavos, motivo: this.solicitudDescuento.motivo, descuento: { alcance: this.solicitudDescuento.alcance, tags: this.solicitudDescuento.tags } }
          : { montoCentavos: null, motivo: 'Cobro duplicado', descuento: null }),
        ...(this.tipoSolicitud === 'anulacion' ? { devolucionPedida: this.devolucionPedida, devolucionAprobada: null, ticketTotalCentavos: this.detalleDeTicket('t0', 100).totalCentavos } : {}),
        solicitadaPor: { id: 'u1', nombre: 'caja.norte' }, regresos: this.regresos, autorizable: this.autorizable, resueltaPor: null, resueltaEn: null, motivoRechazo: null, creadaEn: this.creadaEnDePendientes,
      }))
      // Las de gastos solo existen si el escenario registró gastos: los specs anteriores no las ven.
      const ajustes = this.solicitudesDeCierre(url.searchParams.get('mias') === 'true')
      const suspensiones = this.solicitudesDeSuspension(url.searchParams.get('estado') === 'pendiente', url.searchParams.get('mias') === 'true')
      const p = this.persona!
      const resueltas = url.searchParams.has('estado') ? [] : this.resueltas.filter((x) => (url.searchParams.get('mias') !== 'true' && p.rol !== 'cajero') || x.solicitadaPor.id === p.id)
      return this.json(ruta, 200, {
        items: [...resueltas, ...suspensiones, ...ajustes, ...gastos, ...items],
        pendientes: pendientes + ajustes.length + gastos.filter((g) => g.estado === 'pendiente').length + suspensiones.filter((x) => x.estado === 'pendiente').length,
      })
    }
    const aprobar = /^\/api\/v1\/solicitudes\/([^/]+)\/aprobar$/.exec(camino)
    if (aprobar && metodo === 'POST') {
      if (this.solicitudesPendientes > 0 && this.tipoSolicitud === 'anulacion') {
        const d = (req.postDataJSON() ?? {}) as { devolucion?: { montoCentavos: number; metodo?: string } }
        this.aprobadasCon.push(d)
        const mal = this.errorDeDevolucion(d.devolucion ?? this.devolucionPedida as { montoCentavos: number } | null ?? undefined, this.detalleDeTicket('t0', 100))
        if (mal) return this.json(ruta, mal.estado, mal.cuerpo)
      }
      this.aprobadas.push(aprobar[1]!)
      this.solicitudesPendientes = 0
      return this.json(ruta, 200, {})
    }
    if (camino === '/api/v1/tickets/mi-resumen' && metodo === 'GET') return this.json(ruta, 200, this.miResumen)
    if (camino === '/api/v1/tickets' && metodo === 'GET') {
      const fila = (id: string, folio: number, total: number) => ({ id, folio, estado: 'vigente', fecha: '2026-11-28T16:00:00.000Z', titular: 'María Ejemplo', cajeroId: 'u1', cajeroNombre: 'caja.norte', autor: 'usuario', metodo: 'efectivo', totalCentavos: total, entroCentavos: total, privada: PRIVADAS.norte })
      // Spec 020 F2: un ticket cobrado en línea no tiene cajero (la API manda `cajeroNombre` = «En línea» y `autor` = «sistema»).
      const enLinea = { ...fila('tl', 102, 120000), fecha: '2026-11-29T00:42:00.000Z', cajeroId: null, cajeroNombre: 'En línea', autor: 'sistema', metodo: 'en_linea' }
      const tarjeta = { ...fila('tt', 103, 30000), metodo: 'tarjeta' }
      const items = this.filasDeTickets ?? (this.ticketEnLinea ? [enLinea, tarjeta, fila('t0', 100, 9000), fila('t1', 101, 18000)] : [fila('t0', 100, 9000), fila('t1', 101, 18000)])
      return this.json(ruta, 200, { items, cantidad: items.length, pagina: 1, tamano: 50, totalCentavos: items.reduce((t, x) => t + x.entroCentavos, 0), totalesPorPrivada: null })
    }
    if (camino === '/api/v1/tickets' && metodo === 'POST') {
      if (this.redCaida) return ruta.abort('failed')
      const llave = req.headers()['idempotency-key'] ?? ''
      if (this.llavesUsadas.has(llave)) return this.json(ruta, 201, { ...this.detalleDeTicket('t1', 101), tagsCreados: [], descuento: null, solicitudDescuentoId: null, solicitudDescuentoEstado: null })
      const enUso = this.enUso(celularDelAlta(req.postDataJSON()))
      if (enUso) return this.json(ruta, 409, enUso)
      const error036 = this.api036 ? this.errorDeDesde(req.postDataJSON() as CuerpoCobro) : null
      if (error036) return this.json(ruta, error036.estado, error036.cuerpo)
      const errorReanudar = this.errorDeReanudar(req.postDataJSON() as CuerpoCobro)
      if (errorReanudar) return this.json(ruta, errorReanudar.estado, errorReanudar.cuerpo)
      const errorPagado = this.errorDeYaPagado(req.postDataJSON() as CuerpoCobro)
      if (errorPagado) return this.json(ruta, 409, errorPagado)
      const errorVehiculos = this.errorDeVehiculos(req.postDataJSON() as CuerpoCobro)
      if (errorVehiculos) return this.json(ruta, 400, errorVehiculos)
      const errorPorta = this.errorDePortaTag(req.postDataJSON() as CuerpoCobro)
      if (errorPorta) return this.json(ruta, 400, errorPorta)
      const borrador = req.postDataJSON() as CuerpoCobro
      const errorServicio = this.errorDeEsquema(borrador) ?? this.errorDeAdeudo(borrador) ?? this.errorSinServicio(borrador)
      if (errorServicio) return this.json(ruta, 422, errorServicio)
      this.tickets.push(req.postDataJSON())
      const cuerpo = req.postDataJSON() as CuerpoCobro
      // Spec 033: la promo pudo apagarse desde la vista previa; el total que vio la caja ya no es el del cobro.
      const vigente = this.vistaPrevia(cuerpo)
      if (this.revisaTotal && cuerpo.totalEsperadoCentavos !== vigente.totalCentavos) {
        return this.json(ruta, 409, { codigo: 'TOTAL_CAMBIO', mensaje: 'El total cambió. Revisa el cobro antes de confirmar.', detalles: { vistaPrevia: vigente } })
      }
      const errorDescuento = this.errorDeDescuento(cuerpo)
      if (errorDescuento) return this.json(ruta, 422, errorDescuento)
      const errorSustituir = this.errorDeSustituir(cuerpo, true)
      if (errorSustituir) return this.json(ruta, errorSustituir.estado, errorSustituir.cuerpo)
      if (vigente.porDevolverCentavos > 0 && !cuerpo.devolucionMetodo) return this.json(ruta, 422, { codigo: 'METODO_REQUERIDO', mensaje: 'Elige cómo se devuelve: efectivo o transferencia.' })
      if (vigente.porDevolverCentavos > 0 && this.hoyCerrado()) return this.json(ruta, 409, { codigo: 'DIA_CERRADO', mensaje: 'La caja de este día ya se cerró: no se puede registrar la devolución.' })
      const sinFondos = cuerpo.devolucionMetodo === 'efectivo' ? this.rechazoDeEfectivo('devolucion', vigente.porDevolverCentavos) : null
      if (sinFondos) return this.json(ruta, sinFondos.estado, sinFondos.cuerpo)
      if (cuerpo.sustituyeTicketId) {
        const t = this.detalles[cuerpo.sustituyeTicketId]!
        t.sustituidoPor = { id: 't1', folio: 101, estado: 'vigente', puedeVerlo: true }
      }
      if (cuerpo.anulaTicketId) {
        // Spec 052: se anula en la misma operación, sin solicitud ni autorización y sin devolver nada al anular.
        const t = this.detalles[cuerpo.anulaTicketId]!
        Object.assign(t, {
          estado: 'anulado', anulacionSinAutorizacion: true, anuladoPor: { id: this.persona!.id, nombre: this.persona!.nombre }, anuladoAutorizoPor: null,
          anuladoEn: `${this.hoyPrivada}T17:20:00.000Z`, anuladoMotivo: cuerpo.motivoAnulacion!.trim(), plazoAnular: null, devolucion: null, saldoSinDevolver: null,
          sustituidoPor: { id: 't1', folio: 101, estado: 'vigente', puedeVerlo: true },
        })
      }
      this.cobrado = cuerpo
      this.llavesUsadas.add(llave)
      this.reactivarCon(cuerpo)
      this.alCobrar()
      if (this.pierdeTicket) return ruta.abort('failed')
      const tagsCreados = [
        ...(cuerpo.alta?.tags ?? []).map((t, i) => ({ tagId: `n${i}`, numero: t.numero, origen: 'nuevo', reemplazaA: null, pagadoHasta: '2026-11' })),
        ...(cuerpo.extras?.reposicion ?? []).map((r, i) => ({ tagId: `r${i}`, numero: r.numeroNuevo, origen: 'reposicion', reemplazaA: { tagId: r.tagAnteriorId, numero: r.tagAnteriorId === 'tm2' ? '10000002' : '10000001' }, pagadoHasta: '2026-10' })),
      ]
      return this.json(ruta, 201, {
        ...this.detalleDeTicket('t1', 101), tagsCreados,
        descuento: cuerpo.descuento ? { alcance: cuerpo.descuento.alcance, motivo: cuerpo.descuento.motivo, tags: [] } : null,
        solicitudDescuentoId: cuerpo.descuento ? 'sd1' : null,
        solicitudDescuentoEstado: cuerpo.descuento ? (this.persona!.rol === 'administrador' ? 'aprobada' : 'pendiente') : null,
      })
    }
    if (camino === '/api/v1/cargas/vista-previa' && metodo === 'POST') {
      return this.json(ruta, 200, {
        cargaAnteriorId: this.cargaAnterior, ...this.totalesCarga,
        porOrganizacion: [{ tipo: 'residente', organizacion: 'Residentes Norte', filas: 2, tags: 3 }, { tipo: 'proveedor', organizacion: 'Proveedores Norte', filas: 1, tags: 2 }],
        entran: this.entranCarga, salen: this.salenCarga,
      })
    }
    if (camino === '/api/v1/cargas' && metodo === 'GET') {
      if (this.fallaCargas) return this.json(ruta, 500, { codigo: 'ERROR_INTERNO', mensaje: 'Ocurrió un error inesperado.' })
      return this.json(ruta, 200, this.cargas ?? [{ id: 'cg-hoy', generadaEn: `${this.hoyPrivada}T18:00:00.000Z`, generadaPor: { id: 'u3', nombre: 'super.norte' }, filas: 3, tags: 5 }])
    }
    const ticket = /^\/api\/v1\/tickets\/([^/]+)(\/pdf)?$/.exec(camino)
    if (ticket && metodo === 'GET') {
      if (ticket[2]) return ruta.fulfill({ status: 200, contentType: 'application/pdf', body: '%PDF-1.4\n%%EOF' })
      if (this.detalles[ticket[1]!]) return this.json(ruta, 200, this.detalles[ticket[1]!])
      const detalle = this.detalleDeTicket(ticket[1]!, ticket[1] === 't0' ? 100 : 101)
      if (ticket[1] === 'tl') return this.json(ruta, 200, { ...detalle, folio: 102, fecha: '2026-11-29T00:42:00.000Z', cajero: null, autor: 'sistema', metodo: 'en_linea' })
      const anulado = this.ticketsAnulados[ticket[1]!]
      if (anulado) {
        return this.json(ruta, 200, { ...detalle, ...this.trasAnular(detalle, anulado.devolucion), estado: 'anulado', anuladoEn: `${this.hoyPrivada}T18:00:00.000Z`, anuladoMotivo: anulado.motivo, anuladoPor: anulado.por, anuladoAutorizoPor: anulado.autorizo })
      }
      if (ticket[1] === 't0' && this.t0Anulado) {
        return this.json(ruta, 200, { ...detalle, estado: 'anulado', anuladoEn: '2026-11-28T17:00:00.000Z', anuladoMotivo: 'Cobro duplicado', anuladoPor: { id: 'u1', nombre: 'caja.norte' }, anuladoAutorizoPor: { id: 'u3', nombre: 'super.norte' } })
      }
      return this.json(ruta, 200, detalle)
    }
    const unidad = /^\/api\/v1\/unidades\/([^/]+)$/.exec(camino)
    if (unidad && metodo === 'GET') {
      const maria = this.conCasa(fichaDeMaria())
      const base = { id: unidad[1], clave: 'UNO-A-101', calle: 'Calle Uno', edificio: 'Torre A', interior: '101', titulares: [{ id: 'maria', nombre: 'María Ejemplo', tipo: 'residente', estado: 'activo', tags: maria.tags }] }
      if (this.modalidad !== 'por_unidad') return this.json(ruta, 200, base)
      // Spec 008: la casa y otro residente con un TAG cubierto y uno sin cobro (P-1: ese no lo cubre la casa).
      const c = this.casaVista()
      const tagDeJorge = (id: string, numero: string, sinCobro: boolean) => ({
        id, numero, pagadoHasta: sinCobro ? null : c.pagadoHasta, estadoCobranza: sinCobro ? 'OK' : c.estadoCobranza, suspension: sinCobro ? null : c.suspension, mesesAtraso: sinCobro ? 0 : c.mesesAtraso, estadoAdmin: 'activo', sinCobro,
        vehiculo: sinCobro ? null : { id: 'vj1', descripcion: 'Kia Rio', placas: 'JMR-552' }, motivoEstado: null, bajaEn: null, reemplazaA: null, reemplazadoPor: null, adeudoPrevio: null, cubiertoPorCasa: !sinCobro,
      })
      return this.json(ruta, 200, { ...base, casa: c, titulares: [...base.titulares, { id: 'jorge', nombre: 'Jorge Muestra', tipo: 'residente', estado: 'activo', tags: [tagDeJorge('tj1', '10000789', false), tagDeJorge('tj2', '10000790', true)] }] })
    }
    if (camino === '/api/v1/cobro/propuesta' && this.modalidad === 'por_unidad') {
      // Spec 008 (R-5): los TAGs cubiertos no se proponen por TAG; se propone la cuota de la casa.
      const c = this.casaVista()
      const x = url.searchParams.get('reanudarCasa') === 'true' ? this.reactivacionDeCasa() : null
      const p = x ? x.recalculado : c.pagadoHasta
      // Spec 019: la casa suspendida no se propone, salvo que este cobro la reactive (036).
      if (c.suspendido?.vigente && !x) {
        return this.json(ruta, 200, { titularId: 'maria', nombre: this.nombreDeCobro ?? 'María Ejemplo', renglones: [], avisos: [{ tagId: 'tm1', numero: '10000001', motivo: 'SUSPENDIDO' }, { tagId: 'tm2', numero: '10000002', motivo: 'SUSPENDIDO' }] })
      }
      return this.json(ruta, 200, {
        titularId: 'maria', nombre: this.nombreDeCobro ?? 'María Ejemplo', renglones: [],
        avisos: [{ tagId: 'tm1', numero: '10000001', motivo: 'CUBIERTO_POR_CASA' }, { tagId: 'tm2', numero: '10000002', motivo: 'CUBIERTO_POR_CASA' }],
        cuotaCasa: {
          unidadId: 'u101', clave: c.clave, pagadoHasta: p, estadoActual: x ? this.estadoDe(p) : c.estadoCobranza, suspensionActual: c.suspension, desdeMes: p ? deIndice(aIndice(p) + 1) : this.periodo(),
          meses: p ? Math.max(1, aIndice(this.periodo()) - aIndice(p)) : 1, precioUnitarioCentavos: this.cuotaCasa, tagsCubiertos: this.tagsCubiertos(), reanuda: x?.reanuda ?? null,
        },
      })
    }
    if (camino === '/api/v1/cobro/propuesta' && this.titulares.get(url.searchParams.get('titularId') ?? '')?.tipo === 'escolar') {
      const f = this.titulares.get(url.searchParams.get('titularId')!)!
      return this.json(ruta, 200, { titularId: f.id, nombre: f.nombre, ...this.conReanudar(url, this.renglonesEscolares(f), []) })
    }
    if (camino === '/api/v1/cobro/propuesta') {
      // Spec 052: como si el ticket ya estuviera anulado; los TAGs que cancelaría, los del ticket de `detalles`.
      const anula = this.detalles[url.searchParams.get('anulaTicketId') ?? '']
      return this.json(ruta, 200, { titularId: 'maria', nombre: this.nombreDeCobro ?? 'María Ejemplo', casaPorAutorizar: this.casaPorAutorizar, ...this.conReanudar(url, this.renglonesDePropuesta(), this.avisosDePropuesta), ...(anula ? { tagsReutilizables: anula.tagsReutilizables } : {}) })
    }
    // Spec 050: privada sin almacén de documentos, como la API real (el alta va en 4 pasos). `AnclasFalsas` lo enciende.
    if (camino.startsWith('/api/v1/altas-en-espera/')) {
      if (metodo === 'GET' && !camino.includes('/documentos')) return this.json(ruta, 200, { habilitado: false, acepta: [], requeridos: [], faltan: [], documentos: [], firmas: [], firmasPendientes: [], enlaceFirma: null, venceEn: null, vencida: false, vencidos: [] })
      return this.json(ruta, 409, { codigo: 'DOCUMENTOS_APAGADOS', mensaje: 'Esta privada no guarda documentos.' })
    }
    if (camino === '/api/v1/cobro/vista-previa' && metodo === 'POST') {
      const cuerpo = req.postDataJSON() as CuerpoCobro
      this.borradores.push(cuerpo as Record<string, unknown>)
      const enUso = this.enUso(celularDelAlta(cuerpo))
      if (enUso) return this.json(ruta, 409, enUso)
      const errorReanudar = this.errorDeReanudar(cuerpo)
      if (errorReanudar) return this.json(ruta, errorReanudar.estado, errorReanudar.cuerpo)
      const errorSustituir = this.errorDeSustituir(cuerpo)
      if (errorSustituir) return this.json(ruta, errorSustituir.estado, errorSustituir.cuerpo)
      const errorPagado = this.errorDeYaPagado(cuerpo)
      if (errorPagado) return this.json(ruta, 409, errorPagado)
      const errorVehiculos = this.errorDeVehiculos(cuerpo)
      if (errorVehiculos) return this.json(ruta, 400, errorVehiculos)
      const errorPorta = this.errorDePortaTag(cuerpo)
      if (errorPorta) return this.json(ruta, 400, errorPorta)
      const errorCasa = this.errorDeCasa(cuerpo)
      if (errorCasa) return this.json(ruta, 422, errorCasa)
      const errorServicio = this.errorDeEsquema(cuerpo) ?? this.errorDeAdeudo(cuerpo) ?? this.errorSinServicio(cuerpo)
      if (errorServicio) return this.json(ruta, 422, errorServicio)
      const errorDescuento = this.errorDeDescuento(cuerpo)
      return errorDescuento ? this.json(ruta, 422, errorDescuento) : this.json(ruta, 200, { ...this.vistaPrevia(cuerpo), portaTagGratis: this.promoVigente(this.promoPorta) })
    }
    return undefined
  }

  /** Spec 019 y 036: un TAG suspendido no se propone y sale como aviso, salvo el de `reanudarTagId`, que se propone para reactivarlo. */
  private conReanudar(url: URL, renglones: object[], avisos: components['schemas']['AvisoPropuestaDto'][]) {
    const f = this.titulares.get(url.searchParams.get('titularId') ?? 'maria')
    const suspendidos = ((f?.tags ?? []) as { id: string; numero: string; suspendido?: { vigente: boolean } | null }[]).filter((t) => t.suspendido?.vigente)
    const pedido = url.searchParams.get('reanudarTagId')
    const x = this.reactivacionDeTag(pedido ?? undefined)
    const t = x ? suspendidos.find((y) => y.id === pedido) : undefined
    const otros = (renglones as { tagId: string }[]).filter((r) => !suspendidos.some((y) => y.id === r.tagId))
    if (!x || !t) return { renglones: otros, avisos: [...avisos, ...suspendidos.filter((y) => !avisos.some((a) => a.tagId === y.id)).map((y) => ({ tagId: y.id, numero: y.numero, motivo: 'SUSPENDIDO' }))] }
    const [desde, h] = [deIndice(aIndice(x.recalculado) + 1), this.periodo()]
    const estado = this.estadoDe(x.recalculado)
    const comun = { tagId: t.id, numero: t.numero, estadoActual: estado, suspensionActual: null, reanuda: x.reanuda }
    const escolar = f!.tipo === 'escolar'
    const { min, max } = this.rangoEscolar(x.recalculado)
    const suyo = escolar
      ? { ...comun, esquema: 'ciclo', desdeMes: null, meses: 0, vigenteHastaSugerida: this.ciclo?.fin ?? null, rango: { min, max }, anualidad: null }
      : { ...comun, esquema: 'mensual', desdeMes: desde, meses: aIndice(h) - aIndice(desde) + 1, vigenteHastaSugerida: null, rango: null, anualidad: { vencidas: desde < h ? { desde, meses: aIndice(h) - aIndice(desde) } : null, desde: h, hasta: deIndice(aIndice(h) + 11) } }
    const debe = (r: { tagId: string; estadoActual?: string }) => ['MOROSO', 'SUSPENDER', 'SIN_PAGO'].includes(r.estadoActual ?? '')
    return { renglones: [suyo, ...otros.filter(debe)].sort((a, b) => a.tagId.localeCompare(b.tagId)), avisos: [...avisos, ...suspendidos.filter((y) => y.id !== t.id).map((y) => ({ tagId: y.id, numero: y.numero, motivo: 'SUSPENDIDO' }))] }
  }

  /** Los renglones de GET /cobro/propuesta de María en una privada por TAG. */
  private renglonesDePropuesta() {
    const renglon = (tagId: string, numero: string, estadoActual: string, desdeMes: string, meses: number) => ({
      tagId, numero, estadoActual, suspensionActual: suspensionDe(estadoActual, meses), esquema: 'mensual', desdeMes, meses, vigenteHastaSugerida: null, rango: { min: desdeMes, max: '2027-11' },
      // Hoy es nov 2026: la anualidad arranca este mes y, si hay atraso, lo vencido va antes (REQ-59).
      anualidad: this.sinAnualidad ? null : { vencidas: desdeMes < '2026-11' ? { desde: desdeMes, meses: 2 } : null, desde: '2026-11', hasta: '2027-10' },
    })
    return this.deudaDePropuesta ? this.deudaDePropuesta.map((r) => renglon(r.tagId, `1000000${r.tagId.slice(-1)}`, r.estado, r.desde, r.meses))
      : this.estadosDePropuesta
      ? this.estadosDePropuesta.map((e, i) => renglon(`tm${i + 1}`, `1000000${i + 1}`, e, e === 'OK' ? '2026-12' : '2026-11', 1))
      : [renglon('tm1', '10000001', 'MOROSO', '2026-11', 1), renglon('tm2', '10000002', 'SUSPENDER', '2026-09', 3)]
  }

  /** `verificarConsecutivo` (core/ticket.ts): un `desde` que ya se pagó. Sin `desde`, la API cobra los meses que siguen. */
  private errorDeYaPagado(b: CuerpoCobro) {
    const no = (mes: string, detalles: object) => ({ codigo: 'MES_YA_PAGADO', mensaje: 'Ese mes ya está pagado.', detalles: { ...detalles, mes } })
    const r = (b.renglones ?? []).find((x) => x.tagId && x.desde && x.desde <= (this.pagadoEnOtraCaja[x.tagId] ?? ''))
    if (r) return no(r.desde!, { tagId: r.tagId })
    const casa = b.cuotaCasa?.desde
    return casa && !b.cuotaCasa?.reanudar && this.pagadoCasa && casa <= this.pagadoCasa ? no(casa, { unidadId: 'u101' }) : null
  }

  /** `exigirDesde` y `verificarMesQueToca` de la spec 036. El mes que toca es el de la propuesta o, si otra caja cobró, el siguiente. */
  private errorDeDesde(b: CuerpoCobro): { estado: number; cuerpo: object } | null {
    const conMeses = (b.renglones ?? []).filter((r) => r.esquema !== 'ciclo')
    const faltan = [...conMeses.flatMap((r, i) => (r.tagId && !r.desde ? [`renglones.${i}.desde`] : [])), ...(b.cuotaCasa && !b.cuotaCasa.desde ? ['cuotaCasa.desde'] : [])]
    if (faltan.length) return { estado: 422, cuerpo: { codigo: 'DESDE_REQUERIDO', mensaje: 'Recarga la página para cobrar.', campos: faltan.map((campo) => ({ campo, codigo: 'requerido', mensaje: 'Falta el mes desde el que se cobra.' })) } }
    const cambio = (esperado: string, recibido: string) => (esperado === recibido ? null
      : { estado: 409, cuerpo: { codigo: 'MESES_CAMBIARON', mensaje: 'Los meses por cobrar cambiaron. Este cobro no se hizo.', detalles: { esperado, recibido } } })
    for (const r of conMeses.filter((x) => x.tagId && !conMeses.some((y) => y.tagId === x.tagId && y.reanudar))) {
      const pagado = this.pagadoEnOtraCaja[r.tagId!]
      const p = this.renglonesDePropuesta().find((x) => x.tagId === r.tagId)
      const e = cambio(pagado ? deIndice(aIndice(pagado) + 1) : (r.esquema === 'anual' ? p?.anualidad?.desde : p?.desdeMes) ?? r.desde!, r.desde!)
      if (e) return e
    }
    return b.cuotaCasa && !b.cuotaCasa.reanudar ? cambio(this.pagadoCasa ? deIndice(aIndice(this.pagadoCasa) + 1) : this.periodo(), b.cuotaCasa.desde!) : null
  }

  /** El tipo del titular al que se le cobra: el del alta o el de su ficha. */
  private tipoDelCobro(b: CuerpoCobro) {
    return String(b.alta?.titular?.tipo ?? this.titulares.get(b.titularId ?? '')?.tipo ?? 'residente')
  }

  /** La propuesta de un escolar (core/propuesta.ts): por ciclo, con el fin del ciclo solo si contiene el inicio de la nueva vigencia. */
  private renglonesEscolares(f: Ficha) {
    const activos = (f.tags as ReturnType<typeof tagEscolar>[]).filter((t) => t.estadoAdmin === 'activo')
    const debe = (e: string) => e === 'MOROSO' || e === 'SUSPENDER' || e === 'SIN_PAGO'
    const filas = activos.map((t) => ({ t, estado: this.estadoDe(t.pagadoHasta) }))
    return (filas.some((x) => debe(x.estado)) ? filas.filter((x) => debe(x.estado)) : filas).map(({ t, estado }) => {
      const { inicio, min, max } = this.rangoEscolar(t.pagadoHasta)
      return {
        tagId: t.id, numero: t.numero, estadoActual: estado, suspensionActual: suspensionDe(estado, 3), esquema: 'ciclo', desdeMes: null, meses: 0, rango: { min, max }, anualidad: null, pagadoHasta: t.pagadoHasta,
        vigenteHastaSugerida: this.ciclo && this.ciclo.inicio <= inicio && inicio <= this.ciclo.fin ? this.ciclo.fin : null,
      }
    })
  }

  /** `rangoVigenciaEscolar` (core/precios.ts): de mañana, o el día siguiente a lo pagado, a 12 meses del inicio. */
  private rangoEscolar(pagadoHasta: string | null) {
    const masDias = (f: string, n: number) => new Date(Date.parse(`${f}T00:00:00Z`) + n * 86_400_000).toISOString().slice(0, 10)
    // Con día de inicio 1, lo pagado vence el día 1 del mes siguiente (spec 007, D-8).
    const vence = pagadoHasta ? `${deIndice(aIndice(pagadoHasta) + 1)}-01` : null
    const inicio = vence && vence >= this.hoyPrivada ? masDias(vence, 1) : this.hoyPrivada
    return { inicio, min: masDias(vence && vence > this.hoyPrivada ? vence : this.hoyPrivada, 1), max: `${Number(inicio.slice(0, 4)) + 1}${inicio.slice(4)}` }
  }

  /** Como core/ticket.ts: un escolar se cobra por ciclo, con «Vigente hasta» en su rango; los demás, nunca por ciclo. */
  private errorDeEsquema(b: CuerpoCobro) {
    const escolar = this.tipoDelCobro(b) === 'escolar'
    for (const r of b.renglones ?? []) {
      const detalles = r.tagId ? { tagId: r.tagId } : { tagIndiceAlta: r.tagIndiceAlta }
      if (escolar && r.esquema !== 'ciclo') return { codigo: 'ESQUEMA_INVALIDO', mensaje: 'Un escolar se cobra por ciclo escolar, no por mes.', detalles }
      if (!escolar && r.esquema === 'ciclo') return { codigo: 'ESQUEMA_INVALIDO', mensaje: 'El ciclo escolar aplica solo a escolares.', detalles }
      if (r.esquema !== 'ciclo') continue
      const tag = (this.titulares.get(b.titularId ?? '')?.tags as ReturnType<typeof tagEscolar>[] | undefined)?.find((t) => t.id === r.tagId)
      const { min, max } = this.rangoEscolar(r.reanudar ? this.reactivacionDeTag(r.tagId)?.recalculado ?? null : tag?.pagadoHasta ?? null)
      if (!r.vigenteHasta || r.vigenteHasta < min || r.vigenteHasta > max) return { codigo: 'VIGENCIA_INVALIDA', mensaje: `"Vigente hasta" debe estar entre ${min} y ${max}.`, detalles: { ...detalles, min, max } }
    }
    return null
  }

  /** Spec 032 (R1): cada TAG del alta lleva su servicio, salvo el que cubre la casa y el de un tipo sin cobro. */
  private errorSinServicio(b: CuerpoCobro) {
    if (this.modalidad === 'por_unidad' || ['visita_programada', 'personal_especial'].includes(this.tipoDelCobro(b))) return null
    const faltan = (b.alta?.tags ?? []).flatMap((t, i) => ((b.renglones ?? []).some((r) => r.tagIndiceAlta === i) ? [] : [{ tagIndiceAlta: i, numero: t.numero }]))
    return faltan.length === 0 ? null : {
      codigo: 'TAG_NUEVO_SIN_MES', detalles: { tags: faltan },
      mensaje: `Un TAG nuevo se da de alta con al menos un mes de servicio: agrega a este cobro la mensualidad, la anualidad o el ciclo escolar del TAG ${faltan[0]!.numero}.`,
    }
  }

  /**
   * Spec 026 (keyloop-api, core/adeudo-vencido.ts): con altas a un titular existente, el cobro paga todo lo vencido. No cuenta quien
   * solo debe el periodo en curso dentro de su plazo ni el TAG que nunca ha pagado. Solo por TAG.
   */
  private errorDeAdeudo(b: CuerpoCobro) {
    const escolar = this.tipoDelCobro(b) === 'escolar' ? this.titulares.get(b.titularId ?? '') : undefined
    if (this.modalidad === 'por_unidad' || (b.titularId !== 'maria' && !escolar) || !b.alta?.tags?.length) return null
    const h = aIndice(this.periodo())
    const deuda = escolar
      ? this.renglonesEscolares(escolar).map((r) => ({ ...r, desdeMes: r.pagadoHasta ? deIndice(aIndice(r.pagadoHasta) + 1) : this.periodo() }))
      : this.renglonesDePropuesta()
    const adeudos = deuda.flatMap((r) => {
      const desde = aIndice(r.desdeMes)
      if (r.estadoActual === 'SIN_PAGO' || (r.estadoActual !== 'SUSPENDER' && desde >= h)) return []
      const hasta = Math.max(desde, h - 1)
      const pagado = (b.renglones ?? []).filter((x) => x.tagId === r.tagId)
      return pagado.some((x) => x.esquema === 'anual' || x.esquema === 'ciclo' || desde + (x.meses ?? 1) - 1 >= hasta) ? []
        : [{ tipo: 'tag', tagId: r.tagId, numero: r.numero, desde: deIndice(desde), hasta: deIndice(hasta), meses: hasta - desde + 1 }]
    })
    return adeudos.length === 0 ? null : {
      codigo: 'ADEUDO_VENCIDO', detalles: { adeudos },
      mensaje: `Tiene pagos vencidos: para dar de alta otro TAG, incluye en este cobro lo que debe (${adeudos.map((a) => `TAG ${a.numero} (${a.meses} ${a.meses === 1 ? 'mes' : 'meses'})`).join('; ')}).`,
    }
  }

  /** Como `promoVigente` de keyloop-api (core/promos.ts): encendida y con hoy entre inicio y fin, los dos bordes incluidos. */
  private promoVigente(promo = this.promo): boolean {
    const { activa, inicio, fin } = promo
    return activa && (!inicio || inicio <= this.hoyPrivada) && (!fin || this.hoyPrivada <= fin)
  }

  private promoPortaDto() {
    return { tipo: 'porta_tag_gratis', ...this.promoPorta, aplicaHoy: this.promoVigente(this.promoPorta), regaladosMes: this.regaladosMes }
  }

  /** Spec 033 (D-1): a lo más un porta TAG por TAG nuevo del alta. */
  private errorDePortaTag(b: CuerpoCobro) {
    const campo = 'extras.portaTagNuevo'
    return (b.extras?.portaTagNuevo ?? 0) <= (b.alta?.tags?.length ?? 0) ? null
      : { codigo: 'VALIDACION', mensaje: 'Hay datos inválidos en la solicitud.', campos: [{ campo, codigo: 'invalido', mensaje: 'Hay más porta TAGs que TAGs nuevos.' }] }
  }

  private vistaPrevia(b: CuerpoCobro) {
    const numeros: Record<string, string> = { tm1: '10000001', tm2: '10000002', tm3: '10000003' }
    const desdes: Record<string, string> = { tm1: '2026-11', tm2: '2026-09', tm3: '2026-11' }
    const sumar = (mes: string, n: number) => {
      const [a, m] = mes.split('-').map(Number) as [number, number]
      const i = a * 12 + (m - 1) + n
      return `${Math.floor(i / 12)}-${String((i % 12) + 1).padStart(2, '0')}`
    }
    const mensuales = (b.renglones ?? []).map((r) => {
      const desde = r.desde ?? desdes[r.tagId ?? ''] ?? '2026-11'
      const delAlta = b.alta?.tags?.[r.tagIndiceAlta ?? -1]?.numero
      // B-1: un TAG del alta sin los 8 dígitos se calcula igual y el renglón sale "sin número".
      const sinNumero = delAlta !== undefined && !/^\d{8}$/.test(delAlta)
      const deLaFicha = (this.titulares.get(b.titularId ?? '')?.tags as { id: string; numero: string }[] | undefined)?.find((t) => t.id === r.tagId)?.numero
      const numero = numeros[r.tagId ?? ''] ?? deLaFicha ?? (sinNumero ? null : delAlta ?? null)
      if (r.esquema === 'anual') {
        // Spec 024: con la promo vigente se cubren 12 y se cobran 11; `mesesRegalo` = cubiertos − cobrados (RenglonVistaDto).
        const cobrados = this.promoVigente() ? 11 : 12
        return {
          tipo: 'anual', tagId: r.tagId ?? null, numero, desdeMes: r.desde ?? '2026-11', hastaMes: sumar(r.desde ?? '2026-11', 11), mesesCubiertos: 12, mesesCobrados: cobrados, mesesRegalo: 12 - cobrados, cantidadRegalo: 0,
          vigenteHasta: null, cantidad: 1, precioUnitarioCentavos: this.precioMes, importeCentavos: cobrados * this.precioMes, sinNumero,
        }
      }
      if (r.esquema === 'ciclo') {
        const hasta = (r.vigenteHasta ?? this.hoyPrivada).slice(0, 7)
        return {
          tipo: 'ciclo', tagId: r.tagId ?? null, numero, desdeMes: this.periodo(), hastaMes: hasta, mesesCubiertos: aIndice(hasta) - aIndice(this.periodo()) + 1, mesesCobrados: 1, mesesRegalo: 0, cantidadRegalo: 0,
          vigenteHasta: r.vigenteHasta ?? null, cantidad: 1, precioUnitarioCentavos: PRECIO_CICLO, importeCentavos: PRECIO_CICLO, sinNumero,
        }
      }
      return {
        tipo: 'mensual', tagId: r.tagId ?? null, numero, desdeMes: desde, hastaMes: sumar(desde, (r.meses ?? 1) - 1), mesesCubiertos: r.meses ?? 1, mesesCobrados: r.meses ?? 1, mesesRegalo: 0, cantidadRegalo: 0,
        vigenteHasta: null, cantidad: r.meses ?? 1, precioUnitarioCentavos: this.precioMes, importeCentavos: (r.meses ?? 1) * this.precioMes, sinNumero,
      }
    })
    const extra = (tipo: string, unitario: number, cantidad = 1) => ({ tipo, tagId: null, numero: null, desdeMes: null, hastaMes: null, mesesCubiertos: null, mesesCobrados: null, mesesRegalo: 0, cantidadRegalo: 0, vigenteHasta: null, cantidad, precioUnitarioCentavos: unitario, importeCentavos: cantidad * unitario, sinNumero: false })
    // Spec 033 (D-1): con la promo, el de los TAGs nuevos va primero y en $0; sin ella se suma con el suelto en un renglón.
    const [conTagNuevo, sueltos] = [b.extras?.portaTagNuevo ?? 0, b.extras?.portaTag ?? 0]
    const gratis = this.promoVigente(this.promoPorta) ? conTagNuevo : 0
    const cobrados = conTagNuevo - gratis + sueltos
    const portas = [...(gratis ? [{ ...extra('porta_tag', 3000, gratis), importeCentavos: 0, cantidadRegalo: gratis }] : []), ...(cobrados ? [extra('porta_tag', 3000, cobrados)] : [])]
    const renglones = [...mensuales, ...(b.extras?.nuevoTag ? [{ ...extra('nuevo_tag', 20000, b.extras.nuevoTag), sinNumero: (b.alta?.tags ?? []).some((t) => !/^\d{8}$/.test(t.numero)) }] : []), ...portas, ...(b.extras?.reposicion ?? []).map((r) => ({ ...extra('reposicion', 15000), ...(/^\d{8}$/.test(r.numeroNuevo) ? { numero: r.numeroNuevo } : { sinNumero: true }) }))]
    const extras = (b.extras?.nuevoTag ?? 0) * 20000 + cobrados * 3000
    // Spec 008: la cuota de la casa va primero, como en keyloop-api (core/ticket.ts).
    const enCasa = this.modalidad === 'por_unidad' && b.titularId === 'maria'
    const casa = enCasa ? this.casaResultado(b.cuotaCasa) : null
    if (casa && b.cuotaCasa) {
      const desde = casa.pagadoHastaAnterior ? deIndice(aIndice(casa.pagadoHastaAnterior) + 1) : this.periodo()
      renglones.unshift({
        ...extra('cuota_unidad', this.cuotaCasa), cantidad: 1, desdeMes: desde, hastaMes: casa.pagadoHastaNuevo, mesesCubiertos: b.cuotaCasa.meses, mesesCobrados: b.cuotaCasa.meses,
        importeCentavos: this.cuotaCasa * b.cuotaCasa.meses, unidadId: 'u101', unidadClave: 'UNO-A-101', pagadoHastaAnterior: casa.pagadoHastaAnterior,
      } as unknown as (typeof renglones)[number])
    }
    const sinIva = renglones.reduce((a, r) => a + r.importeCentavos, 0)
    const d = b.descuento
    const descuento = !d ? 0 : d.alcance === 'total' ? d.montoCentavos ?? 0 : (d.tags ?? []).reduce((a, t) => a + t.montoCentavos, 0)
    // Spec 044: el IVA solo se suma con factura, una vez y sobre todo lo cobrado.
    const ivaBp = b.requiereFactura ? 1600 : 0
    const iva = Math.round(((sinIva - descuento) * ivaBp) / 10_000)
    return {
      renglones,
      ...(casa ? { casa } : {}),
      ...this.conSaldo(b, sinIva - descuento + iva),
      tags: mensuales.filter((r) => r.numero && mensuales.findLast((x) => x.numero === r.numero) === r).map((r) => {
        const x = (b.renglones ?? []).some((y) => y.reanudar && y.tagId === r.tagId) ? this.reactivacionDeTag(r.tagId ?? undefined) : null
        return x ? {
          tagId: r.tagId, numero: r.numero!, estadoActual: this.estadoDe(x.recalculado), estadoNuevo: 'OK', suspensionActual: null, suspensionNueva: null, pagadoHastaAnterior: x.recalculado, pagadoHastaNuevo: r.hastaMes, reanuda: x.reanuda,
        } : ({ tagId: r.tagId, numero: r.numero!, estadoActual: 'MOROSO', estadoNuevo: 'AVISAR', suspensionActual: null, suspensionNueva: null, pagadoHastaAnterior: '2026-10', pagadoHastaNuevo: r.tipo === 'anual' || r.tipo === 'ciclo' ? r.hastaMes : '2026-11', reanuda: null })
      }),
      subtotalCentavos: sinIva - descuento, ajusteCentavos: 0, descuentoCentavos: descuento, extrasCentavos: extras, totalSinIvaCentavos: sinIva - descuento, ivaBp, ivaCentavos: iva, totalCentavos: sinIva - descuento + iva,
    }
  }

  /**
   * Vehículos nuevos del cobro como keyloop-api: el ValidationPipe (marca hasta 80, placas hasta 20) responde con su texto
   * genérico; sin marca ni placas, `validarVehiculos` de titulares.service. Ambos 400 VALIDACION con `campos`.
   */
  private errorDeVehiculos(b: CuerpoCobro) {
    const vs = b.alta?.vehiculos ?? []
    const largos = vs.flatMap((v, i) => (['marcaModelo', 'placas'] as const)
      .filter((k) => (v[k]?.length ?? 0) > (k === 'marcaModelo' ? 80 : 20))
      .map((k) => { const campo = `alta.vehiculos.${i}.${k}`; return { campo, codigo: 'maxLength', mensaje: `El campo "${campo}" no es válido.` } }))
    const campos = largos.length ? largos
      : vs.flatMap((v, i) => (v.marcaModelo?.trim() || v.placas?.trim() ? [] : [{ campo: `vehiculos.${i}`, codigo: 'invalido', mensaje: 'Escribe la marca o las placas, o quita el vehículo.' }]))
    return campos.length ? { codigo: 'VALIDACION', mensaje: 'Hay datos inválidos en la solicitud.', campos } : null
  }

  /** Topes del descuento libre como keyloop-api (spec 006, R-3): 422 con `detalles`; un TAG del alta va por `tagIndiceAlta`. */
  private errorDeDescuento(b: CuerpoCobro) {
    const d = b.descuento
    if (!d) return null
    if (!d.motivo?.trim()) return { codigo: 'MOTIVO_REQUERIDO', mensaje: 'El descuento necesita una justificación.' }
    const base = this.vistaPrevia({ ...b, descuento: undefined })
    const porTag = base.renglones.filter((r) => r.tipo !== 'cuota_unidad')
    const lineas = (b.renglones ?? []).map((r, i) => ({ r, importe: porTag[i]!.importeCentavos }))
    if (d.alcance === 'tags') {
      for (const t of d.tags ?? []) {
        const ref = t.tagId ? { tagId: t.tagId } : { tagIndiceAlta: t.tagIndiceAlta }
        const tope = lineas.filter(({ r }) => (t.tagId ? r.tagId === t.tagId : r.tagIndiceAlta === t.tagIndiceAlta)).reduce((a, x) => a + x.importe, 0)
        if (tope === 0) return { codigo: 'DESCUENTO_TAG_INVALIDO', mensaje: 'Cada TAG con descuento debe pagar mensualidad, anualidad o ciclo en este ticket, y una sola vez.', detalles: ref }
        if (t.montoCentavos > tope) return { codigo: 'DESCUENTO_EXCEDE', mensaje: 'El descuento del TAG pasa de lo que paga ese TAG.', detalles: { ...ref, maximoCentavos: tope } }
      }
    }
    const total = d.alcance === 'total' ? d.montoCentavos ?? 0 : (d.tags ?? []).reduce((a, t) => a + t.montoCentavos, 0)
    const maximo = base.totalSinIvaCentavos - 1
    if (total > maximo) return { codigo: 'DESCUENTO_EXCEDE', mensaje: 'El descuento no puede dejar el total del ticket en cero.', detalles: { maximoCentavos: maximo } }
    return null
  }

  private detalleDeTicket(id: string, folio: number) {
    const cuerpo = id === 't1' && this.cobrado ? this.cobrado : { renglones: [{ tagId: 'tm1', meses: 1 }] }
    // Spec 008: el ticket trae `casa` solo si llevó la cuota de la casa.
    const { casa, ...vista } = (id === 't1' && this.vistaCobrada) || this.vistaPrevia(cuerpo)
    // Spec 043: lo que se guardó al cobrar, aunque el saldo del anulado ya se haya usado.
    const ligado = this.cobrado?.sustituyeTicketId ?? this.cobrado?.anulaTicketId
    const s = id === 't1' && ligado ? this.detalles[ligado] : undefined
    const de043 = {
      sustituyeA: s ? { id: s.id, folio: s.folio!, estado: s.estado, puedeVerlo: true } : null, sustituidoPor: null, devolucion: null, saldoSinDevolver: null, anulacionPendiente: null, tagsReutilizables: [],
      devolucionSobrante: s && vista.porDevolverCentavos > 0 ? { montoCentavos: vista.porDevolverCentavos, metodo: this.cobrado!.devolucionMetodo!, en: `${this.hoyPrivada}T18:00:00.000Z`, autorizo: { id: 'u1', nombre: 'caja.norte' } } : null,
      plazoAnular: { hasta: '2026-12-31T16:00:00.000Z', vencido: false }, plazoCobrarDeNuevo: null,
    }
    // Spec 044 y SCRUM-85: pendiente, los vigentes.
    const pide = id === 't1' && !!this.cobrado?.requiereFactura
    const fiscales = pide ? (this.cobrado!.alta?.titular as { datosFiscales?: object } | undefined)?.datosFiscales ?? (this.titulares.get(this.cobrado!.titularId ?? '')?.datosFiscales as object[] | undefined)?.[0] : null
    const de044 = { requiereFactura: pide, factura: pide ? { id: 'f101', estado: 'pendiente', datosFiscales: fiscales, cambiaronDespuesDelCobro: this.fiscalesCambiaron, folioFiscal: null, motivo: null } : null }
    return {
      ...vista, ...de043, ...de044, ...(casa && cuerpo.cuotaCasa ? { casa } : {}), id, folio, estado: 'vigente', fecha: id === 't1' && this.vistaCobrada ? `${this.hoyPrivada}T17:05:00.000Z` : '2026-11-28T16:00:00.000Z',
      titular: (id === 't1' && this.titularDelTicket) || { id: 'maria', nombre: 'María Ejemplo' }, cajero: { id: 'u1', nombre: 'caja.norte' }, autor: 'usuario', metodo: (id === 't1' && this.cobrado?.metodo) || 'efectivo', referencia: null, observaciones: null, anuladoEn: null, anuladoMotivo: null,
    }
  }
}

interface CuerpoCobro {
  requiereFactura?: boolean
  sustituyeTicketId?: string
  anulaTicketId?: string
  motivoAnulacion?: string
  devolucionMetodo?: 'efectivo' | 'transferencia'
  metodo?: string
  totalEsperadoCentavos?: number
  titularId?: string
  cuotaCasa?: { meses: number; desde?: string; reanudar?: { motivo: string } }
  alta?: { titular?: { tipo?: string }; vehiculos?: { marcaModelo?: string; placas?: string }[]; tags?: { numero: string; vehiculoId?: string; vehiculoIndice?: number }[] }
  renglones?: { tagId?: string; tagIndiceAlta?: number; esquema?: string; desde?: string; meses?: number; vigenteHasta?: string; reanudar?: { motivo: string } }[]
  extras?: { nuevoTag?: number; portaTag?: number; portaTagNuevo?: number; reposicion?: { tagAnteriorId: string; numeroNuevo: string }[] }
  descuento?: { alcance: 'total' | 'tags'; montoCentavos?: number; tags?: { tagId?: string; tagIndiceAlta?: number; montoCentavos: number }[]; motivo?: string }
}
