import { formatoFechaConDia, formatoMoneda } from '../../lib/formato'

// Spec 024 (diseño docs/diseno/024, D-2 a D-5): textos de la tarjeta «1 mes de regalo en la anualidad». Las fechas viajan como
// "AAAA-MM-DD" y se comparan como texto; `hoy` es el de la privada (GET /promos), nunca el reloj del navegador.

export interface ValoresPromo {
  activa: boolean
  /** "AAAA-MM-DD" o `null` (sin límite). */
  inicio: string | null
  fin: string | null
}

export type EstadoHoy = 'aplica' | 'empieza' | 'termino' | 'apagada'

/** "2026-12-21" → "lun 21 dic" (la etiqueta de la franja «Hoy» y el último día de la promo, sin año). */
export const diaSinAnio = (iso: string): string => formatoFechaConDia(iso).slice(0, -5)

/** "2026-12-21" → "21 dic". */
const diaYMes = (iso: string): string => diaSinAnio(iso).split(' ').slice(1).join(' ')

/** El día anterior de una fecha "AAAA-MM-DD", sin pasar por la zona horaria. */
export function diaAnterior(iso: string): string {
  const [a, m, d] = iso.split('-').map(Number) as [number, number, number]
  return new Date(Date.UTC(a, m - 1, d - 1)).toISOString().slice(0, 10)
}

/** D-3: qué hace la caja hoy con lo guardado. `aplicaHoy` lo decide la API; las fechas solo dicen el porqué. */
export function estadoHoy(p: ValoresPromo & { aplicaHoy: boolean }, hoy: string): EstadoHoy {
  if (!p.activa) return 'apagada'
  if (p.aplicaHoy) return 'aplica'
  return p.inicio && p.inicio > hoy ? 'empieza' : 'termino'
}

/** La píldora y el texto de la franja «Hoy» (frames 01 a 04). */
export function franjaHoy(p: ValoresPromo & { aplicaHoy: boolean }, hoy: string): { estado: EstadoHoy; pildora: string; texto: string } {
  const estado = estadoHoy(p, hoy)
  const termina = p.fin ? ` Termina el ${formatoFechaConDia(p.fin)}.` : ' Sin fecha de fin.'
  switch (estado) {
    case 'apagada':
      return { estado, pildora: 'Apagada', texto: 'Las anualidades se cobran completas: 12 meses.' }
    case 'aplica':
      return { estado, pildora: 'Aplica hoy', texto: `Toda anualidad que se cobre en caja lleva 1 mes de regalo.${termina}` }
    case 'empieza':
      return { estado, pildora: `Empieza el ${formatoFechaConDia(p.inicio!)}`, texto: `Hasta el ${diaSinAnio(diaAnterior(p.inicio!))} se cobran los 12 meses.${termina}` }
    case 'termino': {
      // Q8: el switch no se apaga solo. Sin fin (no debería pasar si la API dijo que no aplica) se cuenta desde ayer.
      const fin = p.fin ?? diaAnterior(hoy)
      return {
        estado,
        pildora: `Terminó el ${formatoFechaConDia(fin)}`,
        texto: `Su último día fue el ${diaYMes(fin)}. El switch sigue encendido, pero hoy las anualidades se cobran completas. Apágala o cambia las fechas.`,
      }
    }
  }
}

/** D-4: el fin no puede ser antes del inicio (la API también lo rechaza: CHECK inicio <= fin). */
export const fechasValidas = (inicio: string | null, fin: string | null): boolean => !inicio || !fin || inicio <= fin

const textoFecha = (iso: string | null) => (iso ? formatoFechaConDia(iso) : 'vacío')

/** D-5: los cambios contra lo guardado, con su antes y después, en el orden de la tarjeta. */
export function cambiosDePromo(guardado: ValoresPromo, borrador: ValoresPromo): { etiqueta: string; antes: string; despues: string }[] {
  const salida: { etiqueta: string; antes: string; despues: string }[] = []
  if (guardado.activa !== borrador.activa) {
    salida.push({ etiqueta: 'Promo', antes: guardado.activa ? 'activa' : 'apagada', despues: borrador.activa ? 'activa' : 'apagada' })
  }
  if (guardado.inicio !== borrador.inicio) salida.push({ etiqueta: 'Desde', antes: textoFecha(guardado.inicio), despues: textoFecha(borrador.inicio) })
  if (guardado.fin !== borrador.fin) salida.push({ etiqueta: 'Hasta', antes: textoFecha(guardado.fin), despues: textoFecha(borrador.fin) })
  return salida
}

/** D-5: la nota del panel Confirmar dice desde cuándo aplica: con «Desde» futuro, ese día; vacío o ya pasado, al confirmar. */
export function notaDeConfirmar(inicio: string | null, hoy: string): string {
  const desde = inicio && inicio > hoy ? `desde el ${formatoFechaConDia(inicio)}` : 'desde que confirmes'
  return `Aplica a los cobros en caja ${desde}. Los tickets ya emitidos no cambian. El pago en línea sigue cobrando 12 meses. Solo cambia esta privada.`
}

/** D-2: el ejemplo con la mensualidad de residente vigente: la anualidad con la promo (11) y sin ella (12). */
export function ejemploDePromo(mensualResidente: number): { mensualidad: string; conPromo: string; sinPromo: string } {
  return { mensualidad: formatoMoneda(mensualResidente), conPromo: formatoMoneda(mensualResidente * 11), sinPromo: formatoMoneda(mensualResidente * 12) }
}
