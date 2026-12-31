import type { components } from '../../api/tipos'
import type { CierreDia, CierreHecho } from './cierre'
import type { CuerpoAjuste } from './datos'
import { mismasPiezas, piezasDe } from './denominaciones'

// SCRUM-91: un movimiento de dinero que se mandó y no se sabe si se guardó. Se anota antes de mandarlo y se borra solo al saberlo, para que cerrar la
// ventana, cambiar de pantalla o recargar no lo olvide. localStorage: también sobrevive a la pestaña, y solo lleva montos y el motivo.

type Solicitud = components['schemas']['SolicitudDto']

export interface MovimientoEnDuda {
  /** El corte contra el que se mandó: la API solo lo guarda si sigue en esa versión. */
  corte: Pick<CierreHecho, 'id' | 'fecha' | 'version'>
  cuerpo: CuerpoAjuste
  /** Lo que se mete (+) o se quita (−). */
  centavos: number
  /** Las solicitudes iguales que ya había antes de mandarlo. */
  antes: string[]
  enviadoEn: number
}

export type Comprobado =
  | { estado: 'si'; d: CierreDia; solicitud: Solicitud['estado'] | null }
  | { estado: 'no'; d: CierreDia }
  /** No aparece, pero el envío todavía podría llegar. */
  | { estado: 'sinRastro'; d: CierreDia }

const enMemoria = new Map<string, string>()
// Uno por persona y privada, no por corte: el dinero de un corte pasa al siguiente, y la duda también.
const claveDe = (usuarioId: string, privadaId: string | undefined) => `corte.movimientoEnDuda.${usuarioId}.${privadaId ?? ''}`

export function leerDuda(usuarioId: string, privadaId: string | undefined): MovimientoEnDuda | null {
  const clave = claveDe(usuarioId, privadaId)
  let texto = enMemoria.get(clave) ?? null
  try { texto ??= localStorage.getItem(clave) } catch { /* sin almacenamiento, lo que haya en memoria */ }
  try { return texto ? (JSON.parse(texto) as MovimientoEnDuda) : null } catch { return null }
}

export function guardarDuda(usuarioId: string, privadaId: string | undefined, m: MovimientoEnDuda) {
  const [clave, texto] = [claveDe(usuarioId, privadaId), JSON.stringify(m)]
  try { localStorage.setItem(clave, texto) } catch { enMemoria.set(clave, texto) }
}

export function borrarDuda(usuarioId: string, privadaId: string | undefined) {
  const clave = claveDe(usuarioId, privadaId)
  enMemoria.delete(clave)
  try { localStorage.removeItem(clave) } catch { /* no había nada */ }
}

/** Mis solicitudes con ese mismo ajuste. Sin comparar el motivo: la API puede guardarlo con otros espacios, y negar uno guardado lo duplicaría. */
export const iguales = (mias: readonly Solicitud[], corteId: string, cuerpo: CuerpoAjuste): Solicitud[] =>
  mias.filter(({ cierreAjuste: a }) => a?.cierreId === corteId && a.ajusteCentavos === cuerpo.ajusteCentavos && (!a.ajusteDesglose || mismasPiezas(piezasDe(a.ajusteDesglose), piezasDe(cuerpo.ajusteDesglose))))

export const MIAS_POR_PAGINA = 200
const UN_DIA = 24 * 60 * 60 * 1000

/**
 * ¿Se guardó? Todo ajuste deja su solicitud. Si no está y el corte ya cambió de versión, o ya no es el último, la API tampoco lo aceptará después: no se
 * guardó. `d` tiene que leerse antes que `mias`: al revés, uno que se guarda entre las dos lecturas se daría por perdido.
 */
export function comprobar(m: MovimientoEnDuda, d: CierreDia, mias: readonly Solicitud[]): Comprobado {
  const mia = iguales(mias, m.corte.id, m.cuerpo).find((s) => !m.antes.includes(s.id))
  if (mia) return { estado: 'si', d, solicitud: mia.estado }
  // Con más solicitudes de las que caben en la lista, la suya pudo quedar fuera. El día de margen es por el reloj del equipo.
  const completa = mias.length < MIAS_POR_PAGINA || mias.some((s) => Date.parse(s.creadaEn) < m.enviadoEn - UN_DIA)
  const yaNoEntra = d.cierre?.id === m.corte.id && (d.cierre.version !== m.corte.version || !d.esUltimoCierre)
  return { estado: completa && yaNoEntra ? 'no' : 'sinRastro', d }
}
