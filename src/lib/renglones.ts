import type { components } from '../api/tipos'
import { formatoMes } from './formato'

type Renglon = components['schemas']['RenglonVistaDto']

/** "sep–nov 2026" (mismo año: el año solo al final) o "dic 2026–nov 2027". */
function rango(desde: string, hasta: string): string {
  const a = formatoMes(desde)
  const b = formatoMes(hasta)
  return a.slice(-4) === b.slice(-4) ? `${a.slice(0, -5)}–${b}` : `${a}–${b}`
}

/**
 * Lo que cobra cada renglón del ticket, dicho con palabras: "TAG 24060085 · Mensualidad nov 2026".
 * `numeroDeExtra` es el TAG ligado a un extra cuando el renglón no lo trae (p. ej. el TAG nuevo de un alta);
 * sin número, el extra se dice sin él.
 */
export function textoDeRenglon(r: Renglon, numeroDeExtra?: string): string {
  const tag = r.numero ? `TAG ${r.numero} · ` : ''
  const numero = r.numero ?? numeroDeExtra
  const conNumero = (texto: string) => (numero ? `${texto} ${numero}` : texto)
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
      return conNumero('Nuevo TAG (tarjeta)')
    case 'porta_tag':
      return 'Porta tag'
    case 'reposicion':
      return conNumero('Reposición de TAG')
  }
}
