import { rfcUtil } from './validar'

const HOST = 'siat.sat.gob.mx'
const RUTA = '/app/qr/faces/pages/mobile/validadorqr.jsf'

/** Un «Ñ» puede venir en UTF-8 (`%C3%91`) o en Latin-1 (`%D1`), que `decodeURIComponent` no lee. */
function decodificar(s: string): string {
  try { return decodeURIComponent(s) } catch { return s.replace(/%([0-9a-f]{2})/gi, (_, h: string) => String.fromCharCode(parseInt(h, 16))) }
}

/**
 * El RFC del QR de una constancia, o `null` si el QR no es de una. La dirección nunca se abre: solo se lee. Se aceptan el host y la ruta
 * exactos del SAT, y `D3=<idCIF>_<RFC>`; el idCIF (la llave para consultar sus datos) se descarta aquí.
 */
export function rfcDelQr(texto: string): string | null {
  let url: URL
  try { url = new URL(texto.trim()) } catch { return null }
  if (url.protocol !== 'https:' || url.host !== HOST || url.pathname !== RUTA || url.username || url.password) return null
  // `D1=10` es la constancia; el SAT usa la misma página para otros documentos.
  if (url.searchParams.get('D1') !== '10') return null
  // Va al final y se toma del texto: un RFC de empresa puede llevar «&», que `searchParams` partiría.
  const crudo = /[?&]D3=(.+)$/.exec(url.search)?.[1]
  if (!crudo) return null
  const rfc = /^\d+_(.+)$/.exec(decodificar(crudo))?.[1]?.toUpperCase()
  return rfc && rfcUtil(rfc) ? rfc : null
}
