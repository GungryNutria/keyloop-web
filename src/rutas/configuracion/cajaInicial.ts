import type { components } from '../../api/tipos'
import { formatoFecha, formatoMoneda } from '../../lib/formato'
import { filasDe, mismasPiezas, piezasDe, sumaDe, type Captura, type Piezas } from '../corte/denominaciones'

// SCRUM-82: lógica de Configuración › Caja, sin DOM. Se cuenta lo que hay ahora; con cuánto empezó la caja (contado − lo que ya se movió) lo
// calcula y lo guarda la API, y aquí solo es la vista previa.

export type CajaInicial = components['schemas']['CajaInicialDto']
export type CuerpoCajaInicial = components['schemas']['GuardarCajaInicialDto']

/** Lo que decía la API al empezar a contar. Se manda tal cual: si algo cambió mientras tanto, no se guarda. */
export type VistoAlContar = Pick<CajaInicial, 'version' | 'fecha' | 'netoCentavos'>
export const loVisto = (c: CajaInicial): VistoAlContar => ({ version: c.version, fecha: c.fecha, netoCentavos: c.netoCentavos })

/** El conteo a medias, guardado como el de Corte. */
export interface ConteoDeCaja { piezas: Captura; visto: VistoAlContar }

export const cuerpoDeCaja = (piezas: Piezas, visto: VistoAlContar): CuerpoCajaInicial => ({
  desglose: filasDe(piezas), totalCentavos: sumaDe(piezas), versionVista: visto.version, fechaVista: visto.fecha, netoVistoCentavos: visto.netoCentavos,
})

/** ¿Ya está guardado justo lo que se mandó? Entonces se perdió la respuesta, no el conteo. */
export const esMiConteo = (c: CajaInicial, enviado: CuerpoCajaInicial, usuarioId: string): boolean =>
  c.version === enviado.versionVista + 1 && c.guardadoPor?.id === usuarioId && mismasPiezas(piezasDe(c.desglose), piezasDe(enviado.desglose))

export const conMenos = (centavos: number) => formatoMoneda(centavos).replace('-', '−')

export interface LineasDeLaCuenta { op: '+' | '−'; movido: string; nota: string; montoCentavos: number; empezo: string; explicacion: string | null }

/** De lo contado a con cuánto empezó la caja; `null` si no se ha movido efectivo. `guardada`: ya no es la revisión. */
export function lineasDeLaCuenta(contado: number, neto: number, fecha: string, hoy: string, guardada = false): LineasDeLaCuenta | null {
  if (neto === 0) return null
  const [entro, esHoy] = [neto > 0, fecha === hoy]
  const desde = esHoy ? 'Hoy' : `Desde el ${formatoFecha(fecha)}`
  return {
    op: entro ? '−' : '+',
    movido: `${desde} ya ${entro ? 'entró' : 'salió'}`,
    nota: entro ? 'Cobros menos gastos y devoluciones' : 'Gastos y devoluciones menos cobros',
    montoCentavos: Math.abs(neto),
    empezo: esHoy ? 'La caja empezó hoy con' : `La caja empezó el ${formatoFecha(fecha)} con`,
    explicacion: contado - neto >= 0 ? null
      : `No es un error: sale con signo menos porque ${desde.toLowerCase()} entró más dinero del que ${guardada ? 'había al contar' : 'hay ahora'}. ${guardada ? 'La caja quedó con lo que se contó' : 'Puedes guardar. La caja queda con lo que contaste'}: ${formatoMoneda(contado)}.`,
  }
}

const movido = (neto: number) => `${neto < 0 ? 'salido' : 'entrado'} ${formatoMoneda(Math.abs(neto))}`

/** Por qué no se guardó el conteo (frame 02f); `null` si nada cambió desde que se empezó. */
export function avisoDeCambio(visto: VistoAlContar, c: CajaInicial, usuarioId: string, hoy: string): { titulo: string; detalle: string } | null {
  if (c.version !== visto.version) {
    const guardado = c.montoCentavos === null ? '' : `Se guardó ${formatoMoneda(c.montoCentavos)}. `
    const detalle = `${guardado}Lo que contaste sigue aquí. Si el tuyo es el correcto, toca Revisar otra vez. Si no, toca Cancelar.`
    return c.guardadoPor?.id === usuarioId
      ? { titulo: 'No se guardó: ya hay un conteo tuyo más nuevo.', detalle }
      : { titulo: 'No se guardó: otro administrador guardó un conteo mientras contabas.', detalle }
  }
  if (c.fecha !== visto.fecha) return { titulo: 'No se guardó: cambió el día mientras contabas.', detalle: 'Lo que contaste sigue aquí. Revisa que ese dinero siga en la caja y toca Revisar otra vez.' }
  if (c.netoCentavos === visto.netoCentavos) return null
  const mismoSentido = c.netoCentavos < 0 === visto.netoCentavos < 0
  return {
    titulo: 'No se guardó: hubo movimientos en la caja mientras contabas.',
    detalle: `${c.fecha === hoy ? 'Hoy' : `Desde el ${formatoFecha(c.fecha)}`} ya habían ${movido(visto.netoCentavos)}; ahora ${mismoSentido ? `son ${formatoMoneda(Math.abs(c.netoCentavos))}` : `han ${movido(c.netoCentavos)}`}. Lo que contaste sigue aquí. Revisa si ese dinero está en tu cuenta y toca Revisar otra vez.`,
  }
}
