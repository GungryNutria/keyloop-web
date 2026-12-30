import type { components } from '../../api/tipos'
import { ErrorDeApi } from '../../api/errores'
import { formatoFecha, formatoFechaConDia, formatoMoneda } from '../../lib/formato'
import { calcularPiezas, cara, enLista, filasDe, mismasPiezas, piezasDe, piezasEscritas, sumaDe, TODAS, type Captura, type Denominacion, type Piezas } from './denominaciones'

// Spec 011 (diseño 010-012/spec/02): lógica pura del panel Cierre del día, sin DOM. Las fórmulas son las de `core/cierre.ts` de la
// API (D-1) y solo sirven de vista previa: la cifra que vale es la que devuelve la API.

export type CierreDia = components['schemas']['CierreDiaDto']
export type CierreHecho = NonNullable<CierreDia['cierre']>
export type CuerpoCierre = components['schemas']['CerrarDiaDto']
/** Al cajero la API no le dice quién aprobó ni de quién era (spec 053). */
export type ReembolsoDelDia = components['schemas']['ReembolsoDelCorteDto']
export type Movimiento = components['schemas']['MovimientoPosteriorDto']

export const LARGO_OBSERVACIONES = 300
export const LARGO_MOTIVO_AJUSTE = 300

/**
 * El esperado que se ve y que se manda como `esperadoCentavos` (D-11). La API lo da nulo en el primer cierre (D-14): ahí sale del
 * saldo inicial capturado más el efectivo menos los gastos; `null` mientras no haya saldo inicial.
 */
export function esperadoDe(d: CierreDia, saldoCapturado: number | null): number | null {
  if (d.esperadoCentavos !== null) return d.esperadoCentavos
  if (!d.requiereSaldoInicial || saldoCapturado === null) return null
  // Spec 019: los reembolsos en efectivo también salen de la caja.
  return saldoCapturado + d.efectivoCobradoCentavos - d.gastosEfectivoCentavos - d.reembolsosEfectivoCentavos
}

/**
 * Spec 053 (D5): el día siguiente arranca con lo que de verdad queda, contado − retiro. Es la vista previa de un cierre con desglose; el saldo de uno ya
 * hecho (también los de antes, que parten del esperado) se lee de la API y no se recalcula.
 */
export const saldoAContinuarDe = (c: { contado: number; retiro: number }) => c.contado - c.retiro

/** D8: la moneda más chica es de 50¢; una diferencia menor no se puede contar, así que se ve pero no pide observaciones. */
export const pideObservaciones = (contado: number, esperado: number) => Math.abs(contado - esperado) >= 50

export type Diferencia = { tipo: 'vacia' } | { tipo: 'cuadra' } | { tipo: 'faltan' | 'sobran'; texto: string }

/** UX-D14: "Cuadra", "Faltan $X" o "Sobran $X" (texto, sin rojo); sin contado todavía, nada que comparar. */
export function diferenciaDe(contado: number | null, esperado: number | null): Diferencia {
  if (contado === null || esperado === null) return { tipo: 'vacia' }
  const d = contado - esperado
  if (d === 0) return { tipo: 'cuadra' }
  return d < 0 ? { tipo: 'faltan', texto: `Faltan ${formatoMoneda(-d)}` } : { tipo: 'sobran', texto: `Sobran ${formatoMoneda(d)}` }
}

/** Spec 043: el ticket que usó el saldo de un anulado cuenta solo lo que entró; se dice cuál, porque su total es otro. */
export function textoDeTickets(n: number, conSaldo: readonly Pick<CierreDia['ticketsConSaldo'][number], 'folio' | 'metodo' | 'entroCentavos'>[] = []): string {
  if (n === 0) return 'Sin tickets en efectivo'
  const parciales = conSaldo.filter((t) => t.metodo === 'efectivo' && t.entroCentavos > 0)
  const base = `${n} ${n === 1 ? 'ticket' : 'tickets'} en efectivo`
  if (parciales.length === 0) return base
  if (parciales.length === 1) return `${base} · el ${parciales[0]!.folio} cuenta solo lo que entró: ${formatoMoneda(parciales[0]!.entroCentavos)}`
  return `${base} · cuentan solo lo que entró: ${parciales.map((t) => `el ${t.folio}, ${formatoMoneda(t.entroCentavos)}`).join('; ')}`
}

/** "1 devolución · ticket 120, cobrado el 26 dic", "1 devolución · suspensión del TAG 10000001" o "3 devoluciones" (specs 019 y 043). */
export function textoDeDevoluciones(filas: readonly Pick<ReembolsoDelDia, 'tipo' | 'concepto' | 'ticketFolios' | 'ticketFecha'>[]): string {
  if (filas.length === 0) return 'Sin devoluciones'
  if (filas.length > 1) return `${filas.length} devoluciones`
  const r = filas[0]!
  const cobrado = r.tipo === 'anulacion' && r.ticketFecha ? `, cobrado el ${formatoFecha(r.ticketFecha).replace(/ \d{4}$/, '')}` : ''
  return `1 devolución · ${r.tipo === 'anulacion' && r.ticketFolios.length === 1 ? `ticket ${r.ticketFolios[0]}` : `${r.concepto.charAt(0).toLowerCase()}${r.concepto.slice(1)}`}${cobrado}`
}

export function textoDeGastosDelCierre(registrados: number, cancelados: number): string {
  if (registrados === 0 && cancelados === 0) return 'Sin gastos'
  const base = `${registrados} ${registrados === 1 ? 'gasto' : 'gastos'}`
  return cancelados ? `${base} (sin ${cancelados} ${cancelados === 1 ? 'cancelado' : 'cancelados'})` : base
}

const textoDeDias = (n: number) => `${n} ${n === 1 ? 'día' : 'días'} sin cerrar`

/** Sublínea del saldo inicial según su origen (UX-D8). `cerrado` usa la forma corta del frame 08. */
export function origenDelSaldo(d: CierreDia, cerrado = false): string | null {
  const s = d.saldoInicial
  if (d.requiereSaldoInicial) return 'Se captura al contar.'
  if (!s) return null
  if (s.origen === 'captura') return 'Capturado en el primer cierre.'
  if (s.diasSinCerrar.length) return `Arrastrado: último cierre más ${textoDeDias(s.diasSinCerrar.length)}.`
  if (!s.desdeCierre) return null
  return cerrado ? `Del cierre del ${formatoFechaConDia(s.desdeCierre)}.` : `Saldo a continuar del cierre del ${formatoFechaConDia(s.desdeCierre)}.`
}

/** "Cómo se calculó" (D-2): una fila por día sin cerrar, con su neto. */
export const textoDeDiaSinCerrar = (x: { fecha: string; efectivoCentavos: number; gastosCentavos: number }) =>
  `${formatoFechaConDia(x.fecha)} sin cerrar: efectivo ${formatoMoneda(x.efectivoCentavos)} − gastos ${formatoMoneda(x.gastosCentavos)}`

const METODO = { efectivo: 'efectivo', tarjeta: 'tarjeta', transferencia: 'transferencia', en_linea: 'en línea' } as const

/** D-12: la fila de un movimiento posterior al cierre. */
export function textoDeMovimiento(m: Movimiento): string {
  const metodo = m.metodo ? METODO[m.metodo] : ''
  switch (m.tipo) {
    case 'ticket_anulado': return `Ticket ${m.folio ?? ''} anulado · ${metodo} · ${m.hora}`
    case 'ticket_cobrado': return `Ticket ${m.folio ?? ''} cobrado después del cierre · ${metodo} · ${m.hora}`
    case 'gasto_cancelado': return `Gasto ${m.folio ?? ''} cancelado · ${m.hora}`
  }
}

/**
 * Spec 020 F2 (frame 11): si todo lo que pasó después del cierre fueron tickets en línea (cobrados o anulados: la anulación se devuelve a
 * la tarjeta), el efectivo no cambió y no hay ajuste que pedir. Con cualquier otro movimiento, la frase de siempre (D-12).
 */
export const soloPagosEnLinea = (movimientos: readonly Pick<Movimiento, 'metodo'>[]): boolean =>
  movimientos.length > 0 && movimientos.every((m) => m.metodo === 'en_linea')

export const NOTA_SOLO_EN_LINEA = 'El cierre no cambia. Un pago en línea no toca el efectivo, así que no hace falta ajustar el saldo.'

/** El retiro para corte, mientras se captura. */
export interface RetiroEscrito { nombre: string; piezas: Captura }
/** Todo lo que se escribe al contar la caja. */
export interface Conteo {
  /** Solo en el primer cierre. */
  inicial: number | null
  piezas: Captura
  /** `null`: no se abrió. */
  retiro: RetiroEscrito | null
  observaciones: string
}

export const rutaDelCorte = (dia: string) => `/corte?dia=${dia}`
export const rutaDeContar = (dia: string) => `/corte/contar?dia=${dia}`

/**
 * El `state` con el que se regresa a `/corte` después de contar. Lleva de quién es: el historial sobrevive al cambio de usuario en la misma
 * pestaña, y otra persona llegaría a él con Atrás.
 */
export type TrasContar = { usuarioId: string; privadaId: string | undefined; dia: string } & (
  | { paso: 'cerrado' }
  /** El día lo cerró otro conteo: lo que se contó aquí. */
  | { paso: 'otroConteo'; contado: Piezas; retiro: Piezas }
  /** Al cajero le pasó la medianoche contando. `enDuda`: se había mandado el cierre y no llegó la respuesta. */
  | { paso: 'cambioElDia'; enDuda: boolean }
)

/** El aviso de que el conteo de quien mira no es el del cierre, y en qué no coinciden. */
export function textosDeOtroConteo(t: Extract<TrasContar, { paso: 'otroConteo' }>, c: CierreHecho): { titulo: string; detalle: string } {
  const contado = sumaDe(t.contado)
  const retiro = sumaDe(t.retiro)
  const mismoContado = contado === c.contadoCentavos
  const mismoRetiro = retiro === c.retiroBancoCentavos
  const deRetiro = (centavos: number) => (centavos ? formatoMoneda(centavos) : 'sin retiro')
  const partes = ['Tu conteo no se guardó.']
  if (!mismoContado) partes.push(`Contaste ${formatoMoneda(contado)} y el cierre dice ${formatoMoneda(c.contadoCentavos)}.`)
  if (!mismoRetiro) partes.push(`${mismoContado ? 'El total contado es el mismo, pero cambia el retiro' : 'También cambia el retiro'}: tú, ${deRetiro(retiro)}; el cierre, ${deRetiro(c.retiroBancoCentavos)}.`)
  if (mismoContado && mismoRetiro) {
    const mismas = !c.contadoDesglose || (mismasPiezas(piezasDe(c.contadoDesglose), t.contado) && mismasPiezas(piezasDe(c.retiroDesglose), t.retiro))
    partes.push(mismas ? 'Las cifras del cierre son las mismas.' : 'Los totales son los mismos, pero cambian los billetes y las monedas.')
  }
  return {
    titulo: c.cerradoPor.id === t.usuarioId ? 'Este día ya se había cerrado con tu usuario.' : `${c.cerradoPor.nombre} cerró este día mientras contabas.`,
    detalle: partes.join(' '),
  }
}

/** Al cajero le cambió el día contando. Con la respuesta del cierre perdida, solo se afirma que se cerró si ese día ya es el último cierre. */
export function textosDelCambioDeDia(t: Extract<TrasContar, { paso: 'cambioElDia' }>, ultimoCierreFecha: string | null): { titulo: string; detalle: string } {
  const dia = formatoFechaConDia(t.dia)
  if (!t.enDuda) return { titulo: 'Cambió el día mientras contabas.', detalle: `Tu conteo del ${dia} no se guardó. Un día atrasado lo cierra un supervisor o un administrador.` }
  if (ultimoCierreFecha === t.dia) return { titulo: `El ${dia} ya quedó cerrado.`, detalle: 'Se perdió la conexión al cerrarlo y cambió el día, pero ese día ya tiene su cierre.' }
  return { titulo: `No sabemos si el ${dia} quedó cerrado.`, detalle: 'Se perdió la conexión al cerrarlo y cambió el día. Pide a un supervisor o a un administrador que lo revise.' }
}

/** Se cuenta un día que ya pasó: lo que quede no es para mañana. */
export const esAtrasado = (d: Pick<CierreDia, 'fecha' | 'hoy'>) => d.fecha < d.hoy

/**
 * Al contar un día atrasado, en la caja también está (o ya falta) el efectivo que se movió después, y el desglose lo tomaría como de ese día.
 * La API solo da el neto, así que siempre se dice que lo que salió ya está restado. `null` si no hay nada que decir; tampoco si la API todavía no
 * manda el campo.
 */
export function textoDeEfectivoPosterior(d: Pick<CierreDia, 'efectivoPosteriorCentavos'>): { que: string; hacer: string } | null {
  const x = d.efectivoPosteriorCentavos
  if (!x) return null
  return x > 0
    ? { que: `Después de este día entraron ${formatoMoneda(x)} en efectivo, ya restado lo que salió.`, hacer: 'Sepáralos: no van en este conteo.' }
    : {
        que: `Después de este día salieron ${formatoMoneda(-x)} en efectivo.`,
        hacer: 'Ya no están en la caja, pero ese día sí estaban: súmalos a este conteo. Anótalos en los billetes y monedas con que se pagó; si no lo sabes, en los que sumen esa cantidad.',
      }
}

/** Lo que quedaría sin ningún ajuste: lo contado, menos el retiro, más las correcciones (spec 057). */
const quedaSinAjuste = (c: CierreHecho): Piezas => {
  const contado = piezasDe(c.contadoDesglose)
  const retiro = piezasDe(c.retiroDesglose)
  const correccion = piezasDe(c.correccionDesglose)
  return calcularPiezas((d) => contado[d] - retiro[d] + correccion[d])
}

/**
 * ¿El cierre tiene un ajuste? Cuenta también el que cambió piezas sin mover el saldo. Al cajero la API no le manda nada del ajuste (spec 053, D6):
 * se nota en que lo que queda no es contado − retiro. Si además se corrigió (spec 057), tampoco le manda lo que queda: ahí solo se sabe `corregido`.
 */
export function estaAjustado(c: CierreHecho): boolean {
  if (c.ajuste || c.ajusteSaldoCentavos || c.ajusteDesglose?.length) return true
  if (!c.contadoDesglose || c.saldoAContinuarCentavos === null) return false
  return c.saldoDesglose ? !mismasPiezas(piezasDe(c.saldoDesglose), quedaSinAjuste(c)) : c.saldoAContinuarCentavos !== c.contadoCentavos - c.retiroBancoCentavos + (c.correccionCentavos ?? 0)
}

/** Lo que se guarda en la pestaña mientras se cuenta. */
export interface ConteoGuardado extends Conteo {
  hora: string
  /** Falta en un conteo guardado por la web anterior: entonces no se sabe si el esperado cambió. */
  visto?: CifrasVistas | null
}

/** De dónde salía el esperado que la persona vio al empezar a contar. */
export interface CifrasVistas {
  esperado: number | null
  saldoInicial: number | null
  efectivo: number
  gastos: number
  cuantosGastos: number
  cancelados: number
  devoluciones: number
  /** El último gasto que ella misma agregó con el conteo a medias. */
  agregado?: { folio: number; centavos: number }
}

export const cifrasVistas = (d: CierreDia): CifrasVistas => ({
  esperado: d.esperadoCentavos, saldoInicial: d.saldoInicial?.centavos ?? null, efectivo: d.efectivoCobradoCentavos, gastos: d.gastosEfectivoCentavos,
  cuantosGastos: d.gastosRegistrados, cancelados: d.gastosCancelados, devoluciones: d.reembolsosEfectivoCentavos,
})

/** `gasto`: el folio, solo si ese gasto explica todo el cambio. */
export interface CambioDelEsperado { cifras: { antes: number; ahora: number } | null; gasto: number | null }

export const ESPERADO_CAMBIO = 'El esperado cambió desde que empezaste a contar.'
export const REVISA_TU_CONTEO = 'Revisa tu conteo.'

/**
 * Cuánto cambió el esperado desde que se empezó a contar; `null` si es el mismo o no se sabe. Con un cobro, una devolución u otro gasto de por
 * medio no se nombra ninguno. Si cambió el saldo inicial fue por un ajuste o una corrección, y al cajero no se le dan cifras con las que los deduzca (spec 057).
 */
export function cambioDelEsperado(visto: CifrasVistas | null | undefined, d: CierreDia, cajero: boolean): CambioDelEsperado | null {
  const ahora = cifrasVistas(d)
  if (!visto || visto.esperado === null || ahora.esperado === null || visto.esperado === ahora.esperado) return null
  if (cajero && visto.saldoInicial !== ahora.saldoInicial) return { cifras: null, gasto: null }
  const g = visto.agregado
  const soloEse = !!g && ahora.cuantosGastos === visto.cuantosGastos + 1 && ahora.gastos === visto.gastos + g.centavos && ahora.cancelados === visto.cancelados
    && ahora.efectivo === visto.efectivo && ahora.devoluciones === visto.devoluciones && ahora.esperado === visto.esperado - g.centavos
  return { cifras: { antes: visto.esperado, ahora: ahora.esperado }, gasto: soloEse ? g.folio : null }
}

/** Si desde `/corte` se puede ir a contar este día. */
export const sePuedeContar = (d: CierreDia, admin: boolean) => d.estado === 'abierto' && !d.ajustePendiente && (!d.requiereSaldoInicial || admin)

export const LARGO_RECIBE = 80
export const sinContar = (c: Captura): Denominacion[] => TODAS.filter((d) => c[d] === '')
/** Las denominaciones de las que se quiere sacar más de lo contado. */
export const retiroDeMas = (c: Conteo): Denominacion[] => TODAS.filter((d) => Number(c.retiro?.piezas[d] || 0) > Number(c.piezas[d] || 0))

/** Las cifras de lo escrito. Un retiro abierto sin piezas es no retirar. */
export function cuentaDe(c: Conteo) {
  const contado = sumaDe(piezasEscritas(c.piezas))
  const retiro = c.retiro ? sumaDe(piezasEscritas(c.retiro.piezas)) : 0
  return { contado, retiro, saldo: saldoAContinuarDe({ contado, retiro }) }
}

export type CampoCierre = 'saldoInicial' | 'contado' | 'retiro' | 'recibe' | 'observaciones'
export type ErroresCierre = Partial<Record<CampoCierre, string>>

export const MSG_OBSERVACIONES = 'Escribe observaciones: el efectivo contado no coincide con el esperado.'

export const ID_CAMPO = { saldoInicial: 'cierre-saldo-inicial', recibe: 'retiro-recibe', observaciones: 'cierre-observaciones' } as const
export const idContado = (d: Denominacion) => `contado-${d}`
export const idRetiro = (d: Denominacion) => `retiro-${d}`

/** Qué falta al pulsar «Revisar cierre», todo junto, y el campo al que va el foco (el primero de la pantalla). `foco` nulo: se puede revisar. */
export function validarConteo(c: Conteo, d: { requiereSaldoInicial: boolean; esperado: number | null }): { errores: ErroresCierre; foco: string | null } {
  const errores: ErroresCierre = {}
  const focos: string[] = []
  const falta = sinContar(c.piezas)
  const { contado, retiro } = cuentaDe(c)
  if (d.requiereSaldoInicial && c.inicial === null) {
    errores.saldoInicial = 'Escribe el saldo inicial de la caja.'
    focos.push(ID_CAMPO.saldoInicial)
  }
  if (falta[0]) {
    errores.contado = textoSinContar(falta)
    focos.push(idContado(falta[0]))
  }
  if (c.retiro) {
    const deMas = retiroDeMas(c)[0]
    const nombre = c.retiro.nombre.trim()
    // Su texto, «Solo hay N», ya está en el renglón.
    if (deMas) focos.push(idRetiro(deMas))
    if (nombre && retiro === 0) {
      errores.retiro = 'Escribe cuántas piezas salen o quita el retiro.'
      const primera = TODAS.find((x) => Number(c.piezas[x]) > 0)
      focos.push(primera ? idRetiro(primera) : ID_CAMPO.recibe)
    }
    if (!nombre && retiro > 0) {
      errores.recibe = 'Escribe el nombre de quien lo recibe.'
      focos.push(ID_CAMPO.recibe)
    }
  }
  if (!falta.length && d.esperado !== null && pideObservaciones(contado, d.esperado) && !c.observaciones.trim()) {
    errores.observaciones = MSG_OBSERVACIONES
    focos.push(ID_CAMPO.observaciones)
  }
  return { errores, foco: focos[0] ?? null }
}

/** «Faltan por contar: $5, $2 y 50¢.», o que no se ha contado nada. */
export function textoSinContar(falta: readonly Denominacion[]): string {
  if (falta.length === TODAS.length) return 'Cuenta los billetes y las monedas de la caja.'
  return `${falta.length === 1 ? 'Falta' : 'Faltan'} por contar: ${enLista(falta.map(cara))}.`
}

/** Lo que se manda a `POST /cierres`: los totales salen de las piezas, así que siempre coinciden con ellas. */
export function cuerpoDelCierre(c: Conteo, d: { fecha: string; requiereSaldoInicial: boolean; esperado: number }): CuerpoCierre {
  const { contado, retiro } = cuentaDe(c)
  const observaciones = c.observaciones.trim()
  return {
    fecha: d.fecha, esperadoCentavos: d.esperado, contadoCentavos: contado, retiroBancoCentavos: retiro, contadoDesglose: filasDe(piezasEscritas(c.piezas)),
    ...(c.retiro && retiro > 0 ? { retiroDesglose: filasDe(piezasEscritas(c.retiro.piezas)), retiroRecibe: c.retiro.nombre.trim() } : {}),
    ...(observaciones ? { observaciones } : {}),
    ...(d.requiereSaldoInicial ? { saldoInicialCentavos: c.inicial ?? 0 } : {}),
  }
}

/**
 * ¿El día quedó cerrado con este conteo y por esta persona? Entonces se perdió la respuesta, no el cierre. Compara también las piezas: la misma
 * persona pudo cerrar en otro equipo con otro conteo.
 */
export function esMiCierre(hecho: CierreHecho, usuarioId: string, c: Conteo): boolean {
  const { retiro } = cuentaDe(c)
  return hecho.cerradoPor.id === usuarioId && !!hecho.contadoDesglose
    && mismasPiezas(piezasDe(hecho.contadoDesglose), piezasEscritas(c.piezas))
    && hecho.retiroBancoCentavos === retiro
    && (retiro === 0 || mismasPiezas(piezasDe(hecho.retiroDesglose), piezasEscritas(c.retiro!.piezas)))
}

const CAMPO_DEL_CODIGO: Record<string, CampoCierre> = {
  RETIRO_MAYOR_QUE_CONTADO: 'retiro', RETIRO_SIN_MONTO: 'retiro', RETIRO_SIN_RECIBE: 'recibe', OBSERVACIONES_REQUERIDAS: 'observaciones', SALDO_INICIAL_REQUERIDO: 'saldoInicial',
}
const CAMPO_DE_LA_API: Record<string, CampoCierre> = { saldoInicialCentavos: 'saldoInicial', retiroRecibe: 'recibe', observaciones: 'observaciones' }

/** La API anterior a la spec 053 no conoce el desglose y rechaza el cierre entero (400). */
export const MSG_API_SIN_DESGLOSE = 'El sistema se está actualizando y todavía no puede guardar los billetes y las monedas. Reintenta en unos minutos.'

export type ErrorAlCerrar =
  | { tipo: 'cifras'; mensaje: string }
  | { tipo: 'campos'; errores: ErroresCierre }
  | { tipo: 'refrescar'; mensaje: string }
  | { tipo: 'general'; mensaje: string }

/**
 * Dónde va un error de `POST /cierres` (spec/02, Confirmación): `CIFRAS_CAMBIARON` (D-11) regresa a la captura con las cifras nuevas; los
 * 422 de campo van al campo; fuera de orden, fecha futura y ajuste pendiente se quedan en el diálogo y refrescan. `DIA_CERRADO` no llega aquí:
 * se relee el día y se resuelve con `esMiCierre`.
 */
export function errorAlCerrar(e: unknown): ErrorAlCerrar {
  if (!(e instanceof ErrorDeApi)) return { tipo: 'general', mensaje: 'Algo salió mal. Reintenta.' }
  const codigo = e.error.codigo
  if (codigo === 'CIFRAS_CAMBIARON') return { tipo: 'cifras', mensaje: e.message }
  const porCodigo = CAMPO_DEL_CODIGO[codigo]
  if (porCodigo) return { tipo: 'campos', errores: { [porCodigo]: e.message } }
  if (e.error.campos?.some((c) => c.campo === 'contadoDesglose' && c.codigo === 'whitelistValidation')) return { tipo: 'general', mensaje: MSG_API_SIN_DESGLOSE }
  const errores: ErroresCierre = {}
  for (const c of e.error.campos ?? []) {
    const campo = CAMPO_DE_LA_API[c.campo]
    if (campo && !errores[campo]) errores[campo] = c.mensaje
  }
  if (Object.keys(errores).length) return { tipo: 'campos', errores }
  if (['CIERRE_FUERA_DE_ORDEN', 'FECHA_FUTURA', 'AJUSTE_PENDIENTE', 'SIN_PERMISO', 'SALDO_INICIAL_NO_APLICA', 'SOLO_DIA_DE_HOY'].includes(codigo)) return { tipo: 'refrescar', mensaje: e.message }
  return { tipo: 'general', mensaje: e.message }
}

/**
 * UX-D6: se captura el saldo a continuar correcto y el ajuste es el total del cierre (`correcto − saldoCalculado`, lo que fija
 * `ajustarSaldo`), no un incremento sobre un ajuste anterior. `sinCambio`: igual al saldo a continuar actual (la API daría
 * `AJUSTE_SIN_CAMBIO`); un ajuste total de 0 sí es un cambio si había uno previo.
 */
export function ajusteDe(correcto: number | null, cierre: { saldoCalculadoCentavos: number; saldoAContinuarCentavos: number | null }) {
  if (correcto === null) return null
  return { ajusteCentavos: correcto - cierre.saldoCalculadoCentavos, sinCambio: correcto === cierre.saldoAContinuarCentavos }
}
