import { aIndice, sumarMeses } from '../../lib/meses'
import { textoDe } from './campos'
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

type FichaParaEfectos = Pick<Ficha, 'tipo' | 'tenencia' | 'telefonoProvisional' | 'tags'>

/** Las líneas de "Qué cambia" (spec UX de T-2): efectos en el cobro y en la carga al panel, y lo que se quita. */
export function efectosDelCambio(f: FichaParaEfectos, destino: TipoTitular, mensualPersonalEspecial: number | null, hoy: string): string[] {
  const vigentes = f.tags.filter((t) => t.estadoAdmin !== 'cancelado')
  const n = vigentes.length
  const T = TIPO_TITULAR[destino]
  const A = TIPO_TITULAR[f.tipo]
  const v = (uno: string, varios: string) => (n === 1 ? uno : varios)
  const sus = v('Su TAG', `Sus ${n} TAGs`)
  const lineas: string[] = []
  const antes = vigentes.some((t) => !t.sinCobro)
  const despues = cobraComo(destino, mensualPersonalEspecial)
  if (n === 0) {
    lineas.push('No tiene TAGs: solo cambia su tipo.')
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
    lineas.push(vigentes.some((t) => t.pagadoHasta === null)
      ? `Como nunca ha pagado, ${v('queda', 'quedan')} SIN PAGO y ${v('sale', 'salen')} de la siguiente carga al panel hasta que pague. ${carga}`
      : `Con atraso, ${v('su TAG sale', 'sus TAGs salen')} de la siguiente carga al panel hasta que pague. ${carga}`)
  } else if (antes && despues) {
    lineas.push(`${sus} se ${v('sigue', 'siguen')} cobrando, ahora como ${T}. Lo pagado no cambia.`)
    lineas.push(`En la carga al panel ${v('pasa', 'pasan')} al grupo de ${T}.`)
  } else {
    lineas.push(`${sus} ${v('sigue', 'siguen')} sin cobro.`)
    lineas.push(`En la carga al panel ${v('pasa', 'pasan')} al grupo de ${T}.`)
  }
  if (destino !== 'residente' && f.tenencia) lineas.push(`Se quita el tipo de residente (${textoDe('tenencia', f.tenencia)}).`)
  if (f.telefonoProvisional && !exigeTelefono(destino)) lineas.push('Se quita el teléfono provisional.')
  if (n > 0 && antes && despues === false) lineas.push('Lo pagado y los tickets emitidos no cambian.')
  return lineas
}
