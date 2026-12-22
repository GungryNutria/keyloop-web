import type { Rol } from '../../sesion/sesion'

// Aviso del día de corte (spec 017, W-4 y D-10). Todas las fechas son de la privada (`hoy`, `corteDelPeriodo` y `zonaHoraria`
// de GET /configuracion); nunca el reloj del navegador.

/** Quien genera la carga: el mismo `permitido` de Carga al panel. */
export const generaCargas = (rol: Rol) => rol === 'supervisor' || rol === 'administrador'

/**
 * Un instante (el `generadaEn` de una carga) → "AAAA-MM-DD" del día en la zona de la privada. `null` si el instante o la zona
 * no son válidos: se llama en render y el aviso no es crítico, así que nunca debe tumbar la pantalla.
 */
export function fechaEnZona(instante: string, zona: string): string | null {
  const fecha = new Date(instante)
  if (Number.isNaN(fecha.getTime())) return null
  try {
    // en-CA da el formato ISO AAAA-MM-DD.
    return new Intl.DateTimeFormat('en-CA', { timeZone: zona, year: 'numeric', month: '2-digit', day: '2-digit' }).format(fecha)
  } catch {
    return null // RangeError de una zona inválida
  }
}

export interface AvisoDeCorte {
  /** Día del corte, "AAAA-MM-DD". */
  corte: string
  /** Día de la última carga en la zona de la privada, o `null` si todavía no hay cargas. */
  ultimaCarga: string | null
}

/** Día de la última carga en la zona de la privada; `null` si no hay cargas y `undefined` si alguna fecha no se puede leer. */
export function ultimaCargaDe(cargas: { generadaEn: string }[], zona: string): string | null | undefined {
  let ultima: string | null = null
  for (const c of cargas) {
    const dia = fechaEnZona(c.generadaEn, zona)
    if (dia === null) return undefined
    if (ultima === null || dia > ultima) ultima = dia
  }
  return ultima
}

/**
 * El aviso sale si quien entra genera cargas, ya llegó el corte (hoy ≥ corte) y no hay una carga desde el corte.
 * `cargas` es `undefined` mientras carga o si GET /cargas falló: entonces no se avisa (no es crítico, UX-W4-2). Tampoco si
 * alguna fecha no se puede leer: sin saber cuándo fue la última carga, mejor callar que avisar de más.
 */
export function avisoDeCorte(e: { rol: Rol; hoy: string; corte: string; zona: string; cargas: { generadaEn: string }[] | undefined }): AvisoDeCorte | null {
  if (!generaCargas(e.rol) || e.cargas === undefined || e.hoy < e.corte) return null
  const ultimaCarga = ultimaCargaDe(e.cargas, e.zona)
  if (ultimaCarga === undefined || (ultimaCarga !== null && ultimaCarga >= e.corte)) return null
  return { corte: e.corte, ultimaCarga }
}
