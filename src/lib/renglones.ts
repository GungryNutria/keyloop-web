import type { components } from '../api/tipos'
import { formatoMes } from './formato'

type Renglon = components['schemas']['RenglonVistaDto']

/** "sep–nov 2026" (mismo año: el año solo al final) o "dic 2026–nov 2027". */
function rango(desde: string, hasta: string): string {
  const a = formatoMes(desde)
  const b = formatoMes(hasta)
  return a.slice(-4) === b.slice(-4) ? `${a.slice(0, -5)}–${b}` : `${a}–${b}`
}

/** " × 2"; una sola pieza no se dice. */
const piezas = (n: number) => (n > 1 ? ` × ${n}` : '')

/**
 * Lo que cobra cada renglón del ticket, dicho con palabras: "TAG 24060085 · Mensualidad nov 2026".
 * `numeroDeExtra` es el TAG ligado a un extra cuando el renglón no lo trae (p. ej. el TAG nuevo de un alta);
 * sin número, el extra se dice sin él.
 */
export function textoDeRenglon(r: Renglon, numeroDeExtra?: string): string {
  const tag = r.numero ? `TAG ${r.numero} · ` : r.sinNumero ? 'TAG nuevo (sin número) · ' : ''
  const numero = r.numero ?? numeroDeExtra
  const conNumero = (texto: string) => (r.sinNumero ? `${texto} (sin número)` : numero ? `${texto} ${numero}` : texto)
  switch (r.tipo) {
    case 'mensual': {
      if (!r.desdeMes || !r.hastaMes) return `${tag}Mensualidad`
      if (r.desdeMes === r.hastaMes) return `${tag}Mensualidad ${formatoMes(r.desdeMes)}`
      return `${tag}Mensualidades ${rango(r.desdeMes, r.hastaMes)} (${r.mesesCobrados ?? r.mesesCubiertos ?? r.cantidad})`
    }
    case 'anual':
      return `${tag}Anualidad ${r.desdeMes && r.hastaMes ? rango(r.desdeMes, r.hastaMes) : ''}`.trim()
    case 'ciclo':
      return `${tag}Ciclo escolar${r.vigenteHasta ? ` hasta ${formatoMes(r.vigenteHasta)}` : ''}`
    case 'nuevo_tag':
      return conNumero('TAG nuevo')
    case 'cuota_unidad':
      return `${textoDeCuotas(r)}${r.desdeMes && r.hastaMes ? ` · ${r.desdeMes === r.hastaMes ? formatoMes(r.desdeMes) : rango(r.desdeMes, r.hastaMes)}` : ''}`
    case 'porta_tag':
      // Spec 033 (R4): el regalado lo dice el renglón (`cantidadRegalo`), nunca la promo de hoy; su importe ya viene en $0.00.
      return r.cantidadRegalo > 0 ? `Porta tag${piezas(r.cantidadRegalo)} (promo)` : `Porta tag${piezas(r.cantidad)}`
    case 'reposicion':
      // El renglón trae el número del TAG nuevo; el del TAG que se repone lo pone quien llama.
      if (r.sinNumero) return `Reposición de ${numeroDeExtra ?? 'TAG'} (sin número)`
      return numeroDeExtra && r.numero ? `Reposición de TAG ${numeroDeExtra} → ${r.numero}` : r.numero ? `Reposición · TAG nuevo ${r.numero}` : 'Reposición de TAG'
  }
}

/** Spec 008 (P-17): "3 cuotas de la casa UNO-A-102" ("1 cuota de la casa …"), sin el periodo. */
export function textoDeCuotas(r: Pick<Renglon, 'mesesCobrados' | 'mesesCubiertos' | 'cantidad' | 'unidadClave'>): string {
  const n = r.mesesCobrados ?? r.mesesCubiertos ?? r.cantidad
  return `${n} ${n === 1 ? 'cuota' : 'cuotas'} de la casa${r.unidadClave ? ` ${r.unidadClave}` : ''}`
}

/**
 * Spec 024 (D-7): la línea de la promo bajo un renglón anual con meses de regalo: «Promo: 1 mes de regalo» y «12 meses por 11», con
 * los meses que da la API (no fijos). `null` en cualquier otro renglón o sin regalo: el talón queda como antes.
 */
export function textoDePromo(r: Pick<Renglon, 'tipo' | 'mesesRegalo' | 'mesesCubiertos' | 'mesesCobrados'>): { titulo: string; detalle: string } | null {
  if (r.tipo !== 'anual' || !(r.mesesRegalo > 0) || r.mesesCubiertos === null || r.mesesCobrados === null) return null
  return {
    titulo: `Promo: ${r.mesesRegalo} ${r.mesesRegalo === 1 ? 'mes' : 'meses'} de regalo`,
    detalle: `${r.mesesCubiertos} meses por ${r.mesesCobrados}`,
  }
}
