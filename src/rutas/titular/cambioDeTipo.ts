import { esPadreDeFamilia } from '../../lib/accesoPadres'
import type { Suspension } from '../../lib/estadoCobranza'
import { formatoMes } from '../../lib/formato'
import { aIndice, sumarMeses } from '../../lib/meses'
import { textoDe } from './campos'
import { PIERDE_EL_PORTAL, usaElPortal } from './cuentaPortal'
import { TIPO_TITULAR, type Ficha } from './datos'

// SPEC 005 (R-9, D5-9): reglas del diálogo "Cambiar tipo" sin DOM, para probarlas aparte.

export type TipoTitular = Ficha['tipo']

/** Residente, proveedor y escolar exigen teléfono real (003/REQ-10); visita y personal especial no. */
export const exigeTelefono = (tipo: TipoTitular) => tipo === 'residente' || tipo === 'proveedor' || tipo === 'escolar'

/** El campo Teléfono aparece si el destino lo exige y el titular no tiene uno real (vacío o provisional). */
export const pideTelefono = (f: Pick<Ficha, 'celular' | 'telefonoProvisional'>, destino: TipoTitular) =>
  exigeTelefono(destino) && (f.celular === null || f.telefonoProvisional)

/**
 * Si los TAGs de ese tipo se cobran. Como `sinCobroDeTipo` de keyloop-api: la visita nunca; el personal especial
 * solo si su mensualidad no es $0; `null` si no se sabe (personal especial sin tarifa leída).
 */
export function cobraComo(tipo: TipoTitular, mensualPersonalEspecial: number | null): boolean | null {
  if (tipo === 'visita_programada') return false
  if (tipo === 'personal_especial') return mensualPersonalEspecial === null ? null : mensualPersonalEspecial !== 0
  return true
}

type FichaParaEfectos = Pick<Ficha, 'tipo' | 'tenencia' | 'telefonoProvisional' | 'tags'> & Partial<Pick<Ficha, 'puesto' | 'portal'>>

/** Una casa en una privada por casa (spec 008, P-15): su clave, lo pagado y su estado de cobranza. */
/** `suspension` llega de la API, pero ya no cambia el texto: toda casa en SUSPENDER está "en Moroso" (spec 017, decisión del Chief del 2026-12-18). */
export interface CasaDelCambio { clave: string; pagadoHasta: string | null; estado: string; suspension?: Suspension | null }

/**
 * Spec 008 (pantalla 7): en una privada por casa. `destino`: la casa de la unidad elegida al volverse residente (`null` si aún no
 * se elige o no se pudo leer). `actual`: la casa que hoy cubre al residente y si cubre a otros residentes. Sin este argumento,
 * la privada cobra por TAG y las líneas son las de siempre.
 */
export interface CambioEnCasa {
  destino: CasaDelCambio | null
  actual: (CasaDelCambio & { otrosResidentes: boolean }) | null
}

/**
 * Las líneas de "Qué cambia" (spec UX de T-2): efectos en el cobro y en la carga al panel, y lo que se quita. `accesoSuspendido`
 * (spec 028): quien pasa a Escolar como padre, o sin el dato, no entra en la carga hasta que se reabra el acceso.
 */
export function efectosDelCambio(f: FichaParaEfectos, destino: TipoTitular, mensualPersonalEspecial: number | null, hoy: string, casa?: CambioEnCasa, accesoSuspendido = false): string[] {
  const vigentes = f.tags.filter((t) => t.estadoAdmin !== 'cancelado')
  const n = vigentes.length
  const T = TIPO_TITULAR[destino]
  const A = TIPO_TITULAR[f.tipo]
  const v = (uno: string, varios: string) => (n === 1 ? uno : varios)
  const sus = v('Su TAG', `Sus ${n} TAGs`)
  const lineas: string[] = []
  const antes = vigentes.some((t) => !t.sinCobro)
  const despues = cobraComo(destino, mensualPersonalEspecial)
  if (n > 0 && casa && destino === 'residente') return [...efectosHaciaLaCasa(f, casa.destino, n), ...quitados(f, destino)]
  const sale = n > 0 && casa?.actual && f.tipo === 'residente' ? casa.actual : null
  if (sale) {
    lineas.push(`${sus} ${v('deja', 'dejan')} de estar ${v('cubierto', 'cubiertos')} por la casa ${sale.clave} y ${sale.pagadoHasta ? `${v('conserva', 'conservan')} su pagado hasta: ${formatoMes(sale.pagadoHasta)}` : `${v('queda', 'quedan')} sin pagos`}.`)
  }
  const grupo = `En la carga al panel ${v('pasa', 'pasan')} al grupo de ${T}.`
  const sinAcceso = accesoSuspendido && esPadreDeFamilia({ tipo: destino, puesto: f.puesto })
    ? `${f.puesto ? '' : 'Falta saber si es padre o personal: se trata como padre. '}Mientras el acceso de padres siga suspendido, ${v('su TAG no entra', 'sus TAGs no entran')} en la carga al panel. Al reabrirlo, ${v('entra si está', 'entran si están')} al corriente.`
    : null
  if (sale && despues) {
    lineas.push(`Desde este mes ${v('su TAG', 'cada TAG')} se cobra como ${T}, con su propia mensualidad.`)
    if (sale.otrosResidentes) lineas.push(`La cuota de la casa sigue cubriendo a los demás residentes de ${sale.clave}.`)
    lineas.push(sinAcceso ?? grupo)
  } else if (n === 0) {
    lineas.push(pierdePortal(f, destino) ? 'No tiene TAGs: nada cambia en el cobro ni en la carga al panel.' : 'No tiene TAGs: solo cambia su tipo.')
  } else if (despues === null) {
    lineas.push(`Si la mensualidad de Personal especial está en $0, ${v('deja', 'dejan')} de cobrarse desde hoy; si no, se ${v('cobra', 'cobran')} a ese precio.`)
    lineas.push(`En la carga al panel ${v('pasa', 'pasan')} al grupo de ${T}.`)
  } else if (antes && !despues) {
    lineas.push(`${sus} ${v('deja', 'dejan')} de cobrarse desde hoy.`)
    const mesPasado = aIndice(sumarMeses(hoy, -1))
    if (vigentes.some((t) => t.pagadoHasta !== null && aIndice(t.pagadoHasta) < mesPasado)) {
      lineas.push(`Lo que debía antes de hoy queda visible en su ficha como adeudo anterior. No se cobra mientras sea ${T}.`)
    }
    lineas.push(`${v('Su TAG entra', 'Sus TAGs entran')} en la siguiente carga al panel aunque ${v('deba', 'deban')} meses, ahora como ${T}.`)
  } else if (!antes && despues) {
    lineas.push(f.tipo === 'visita_programada'
      ? `${sus} ${v('empieza', 'empiezan')} a cobrarse como ${T} desde este mes.`
      : `${sus} se ${v('vuelve', 'vuelven')} a cobrar como ${T} desde este mes.`)
    if (vigentes.some((t) => t.adeudoPrevio !== null)) {
      lineas.push(`Se cobra solo lo que debía antes de ser ${A}: el adeudo anterior de cada TAG. Los meses como ${A} no se cobran.`)
    }
    const carga = `En la carga ${v('pasa', 'pasan')} al grupo de ${T}.`
    lineas.push(sinAcceso ?? (vigentes.some((t) => t.pagadoHasta === null)
      ? `Como nunca ha pagado, ${v('sale', 'salen')} de la siguiente carga al panel hasta que pague. ${carga}`
      : `Con atraso, ${v('su TAG sale', 'sus TAGs salen')} de la siguiente carga al panel hasta que pague. ${carga}`))
  } else if (antes && despues) {
    lineas.push(`${sus} se ${v('sigue', 'siguen')} cobrando, ahora como ${T}. Lo pagado no cambia.`)
    lineas.push(sinAcceso ?? grupo)
  } else {
    lineas.push(`${sus} ${v('sigue', 'siguen')} sin cobro.`)
    lineas.push(`En la carga al panel ${v('pasa', 'pasan')} al grupo de ${T}.`)
  }
  if (sale && !despues && sale.otrosResidentes) lineas.push(`La cuota de la casa sigue cubriendo a los demás residentes de ${sale.clave}.`)
  lineas.push(...quitados(f, destino))
  if (n > 0 && antes && despues === false) lineas.push('Lo pagado y los tickets emitidos no cambian.')
  return lineas
}

const pierdePortal = (f: FichaParaEfectos, destino: TipoTitular) => destino !== 'residente' && usaElPortal(f)

/** Lo que se le quita al titular con el cambio: el acceso al portal, el tipo de residente y el teléfono provisional. */
function quitados(f: FichaParaEfectos, destino: TipoTitular): string[] {
  return [
    ...(pierdePortal(f, destino) ? [`${PIERDE_EL_PORTAL} Si vuelve a ser residente, es posible que tenga que crear su contraseña otra vez.`] : []),
    ...(destino !== 'residente' && f.tenencia ? [`Se quita el tipo de residente (${textoDe('tenencia', f.tenencia)}).`] : []),
    ...(f.telefonoProvisional && !exigeTelefono(destino) ? ['Se quita el teléfono provisional.'] : []),
  ]
}

/** P-15: los TAGs que vuelven a residente quedan cubiertos por la casa elegida y toman su pagado; sin adeudo anterior por TAG. */
function efectosHaciaLaCasa(f: FichaParaEfectos, casa: CasaDelCambio | null, n: number): string[] {
  if (!casa) return ['Al elegir la unidad verás cómo queda con la cuota de su casa.']
  const v = (uno: string, varios: string) => (n === 1 ? uno : varios)
  const sus = v('Su TAG', `Sus ${n} TAGs`)
  const grupo = `En la carga ${v('pasa', 'pasan')} al grupo de ${TIPO_TITULAR.residente}.`
  const vigentes = f.tags.filter((t) => t.estadoAdmin !== 'cancelado')
  const lineas = [casa.pagadoHasta
    ? `${sus} ${v('queda cubierto', 'quedan cubiertos')} por la casa ${casa.clave} y ${v('toma', 'toman')} su pagado hasta: ${formatoMes(casa.pagadoHasta)}.`
    : `${sus} ${v('queda cubierto', 'quedan cubiertos')} por la casa ${casa.clave}, que todavía no tiene pagos.`]
  if (vigentes.some((t) => t.adeudoPrevio !== null || t.mesesAtraso > 0)) lineas.push('No se cobra adeudo anterior por TAG: desde hoy se paga solo la cuota de la casa.')
  if (!casa.pagadoHasta) lineas.push(`Como nunca ha pagado, ${v('sale', 'salen')} de la siguiente carga al panel hasta que se pague la cuota de la casa. ${grupo}`)
  else if (casa.estado === 'SUSPENDER') lineas.push(`La casa está en Moroso: ${v('su TAG sale', 'sus TAGs salen')} de la siguiente carga al panel hasta que se pague la cuota de la casa. ${grupo}`)
  else if (casa.estado === 'MOROSO') lineas.push(`La casa tiene la cuota por pagar: ${v('su TAG queda igual y sigue', 'sus TAGs quedan igual y siguen')} en la siguiente carga al panel. ${grupo}`)
  else lineas.push(`La casa está al corriente: ${v('su TAG entra', 'sus TAGs entran')} en la siguiente carga al panel. ${grupo}`)
  return lineas
}
