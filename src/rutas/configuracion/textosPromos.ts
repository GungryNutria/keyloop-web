import type { components } from '../../api/tipos'
import { formatoFechaConDia, formatoMoneda } from '../../lib/formato'
import type { MetodoPromo } from './datos'

// Spec 024 (diseño docs/diseno/024, D-2 a D-5) y spec 033: textos de las tarjetas de promos, por tipo. Las fechas viajan como
// "AAAA-MM-DD" y se comparan como texto; `hoy` es el de la privada (GET /promos), nunca el reloj del navegador.

export type TipoPromo = components['schemas']['PromoDto']['tipo']
export type { MetodoPromo }

/** En el orden de las casillas (el de los botones del cobro). */
export const METODOS_PROMO: { metodo: MetodoPromo; etiqueta: string }[] = [
  { metodo: 'efectivo', etiqueta: 'Efectivo' },
  { metodo: 'transferencia', etiqueta: 'Transferencia' },
  { metodo: 'tarjeta', etiqueta: 'Tarjeta' },
]

/** "efectivo", "efectivo y tarjeta", "efectivo, transferencia y tarjeta" (en el orden de las casillas). */
export function listaDeMetodos(metodos: readonly MetodoPromo[], union = 'y'): string {
  const nombres = METODOS_PROMO.filter((m) => metodos.includes(m.metodo)).map((m) => m.etiqueta.toLowerCase())
  return nombres.length > 1 ? `${nombres.slice(0, -1).join(', ')} ${union} ${nombres.at(-1)!}` : (nombres[0] ?? 'ninguno')
}

interface TextosDePromo {
  titulo: string
  descripcion: string
  /** Por qué no aplica en el pago en línea: va tras «No aplica en el pago en línea del portal: ». */
  enLinea: string
  /** La franja «Hoy»: apagada, vigente, antes de «Desde» (con su último día sin promo) y después de «Hasta». */
  apagada: string
  aplica: string
  antes: (ultimoDia: string) => string
  terminada: string
  /** La nota de Confirmar: a qué aplica y lo que no cambia. */
  alcance: string
  noCambia: string
}

/** En el orden en que salen las tarjetas. */
export const TEXTOS_PROMO: Record<TipoPromo, TextosDePromo> = {
  mes_regalo: {
    titulo: '1 mes de regalo en la anualidad',
    descripcion: 'Al cobrar una anualidad se cubren 12 meses y se cobran 11.',
    enLinea: 'ahí siempre se cobran los 12 meses.',
    apagada: 'Las anualidades se cobran completas: 12 meses.',
    aplica: 'Toda anualidad que se cobre en caja lleva 1 mes de regalo.',
    antes: (dia) => `Hasta el ${dia} se cobran los 12 meses.`,
    terminada: 'hoy las anualidades se cobran completas',
    alcance: 'Aplica a los cobros en caja',
    noCambia: 'El pago en línea sigue cobrando 12 meses.',
  },
  porta_tag_gratis: {
    titulo: 'Porta TAG gratis',
    descripcion: 'Cada TAG nuevo que se vende en caja lleva su porta TAG sin costo. El porta TAG suelto y el de una reposición se cobran.',
    enLinea: 'ahí no se venden TAGs.',
    apagada: 'El porta TAG de un TAG nuevo se cobra a su precio.',
    aplica: 'Todo TAG nuevo que se venda en caja lleva su porta TAG gratis.',
    antes: (dia) => `Hasta el ${dia} el porta TAG se cobra a su precio.`,
    terminada: 'hoy el porta TAG se cobra a su precio',
    alcance: 'Aplica a los TAGs nuevos que se vendan en caja',
    noCambia: 'El porta TAG suelto y el de una reposición se siguen cobrando.',
  },
}

export interface ValoresPromo {
  activa: boolean
  /** "AAAA-MM-DD" o `null` (sin límite). */
  inicio: string | null
  fin: string | null
  /** Con qué métodos de caja aplica; `undefined` con una API anterior que no los manda (aplica con todos). */
  metodos?: MetodoPromo[]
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

/** « Solo con efectivo o transferencia.» si la promo no acepta todos los métodos de caja; nada si los acepta o no se saben. */
const soloCon = (metodos: readonly MetodoPromo[] | undefined) =>
  metodos && metodos.length > 0 && metodos.length < METODOS_PROMO.length ? ` Solo con ${listaDeMetodos(metodos, 'o')}.` : ''

/** La píldora y el texto de la franja «Hoy» (frames 01 a 04). */
export function franjaHoy(tipo: TipoPromo, p: ValoresPromo & { aplicaHoy: boolean }, hoy: string): { estado: EstadoHoy; pildora: string; texto: string } {
  const estado = estadoHoy(p, hoy)
  const textos = TEXTOS_PROMO[tipo]
  const termina = p.fin ? ` Termina el ${formatoFechaConDia(p.fin)}.` : ' Sin fecha de fin.'
  switch (estado) {
    case 'apagada':
      return { estado, pildora: 'Apagada', texto: textos.apagada }
    case 'aplica':
      return { estado, pildora: 'Aplica hoy', texto: `${textos.aplica}${soloCon(p.metodos)}${termina}` }
    case 'empieza':
      return { estado, pildora: `Empieza el ${formatoFechaConDia(p.inicio!)}`, texto: `${textos.antes(diaSinAnio(diaAnterior(p.inicio!)))}${termina}` }
    case 'termino': {
      // Q8: el switch no se apaga solo. Sin fin (no debería pasar si la API dijo que no aplica) se cuenta desde ayer.
      const fin = p.fin ?? diaAnterior(hoy)
      return {
        estado,
        pildora: `Terminó el ${formatoFechaConDia(fin)}`,
        texto: `Su último día fue el ${diaYMes(fin)}. El switch sigue encendido, pero ${textos.terminada}. Apágala o cambia las fechas.`,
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
  if (guardado.metodos && borrador.metodos && listaDeMetodos(guardado.metodos) !== listaDeMetodos(borrador.metodos)) {
    salida.push({ etiqueta: 'Métodos de pago', antes: listaDeMetodos(guardado.metodos), despues: listaDeMetodos(borrador.metodos) })
  }
  return salida
}

/** D-5: la nota del panel Confirmar dice desde cuándo aplica: con «Desde» futuro, ese día; vacío o ya pasado, al confirmar. */
export function notaDeConfirmar(tipo: TipoPromo, inicio: string | null, hoy: string): string {
  const desde = inicio && inicio > hoy ? `desde el ${formatoFechaConDia(inicio)}` : 'desde que confirmes'
  const { alcance, noCambia } = TEXTOS_PROMO[tipo]
  return `${alcance} ${desde}. Los tickets ya emitidos no cambian. ${noCambia} Solo cambia esta privada.`
}

/** D-2: el ejemplo con la mensualidad de residente vigente: la anualidad con la promo (11) y sin ella (12). */
export function ejemploDePromo(mensualResidente: number): { mensualidad: string; conPromo: string; sinPromo: string } {
  return { mensualidad: formatoMoneda(mensualResidente), conPromo: formatoMoneda(mensualResidente * 11), sinPromo: formatoMoneda(mensualResidente * 12) }
}
