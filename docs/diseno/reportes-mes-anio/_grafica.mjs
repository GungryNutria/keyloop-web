// La gráfica de Mes y Año en SVG, la misma para la pantalla y el PDF. Maqueta: la app usa `columnasPorDia` y `rellenos.tsx`.
const M = [['efectivo', 'efectivoCentavos', '#203860'], ['tarjeta', 'tarjetaCentavos', '#6E86AC'], ['transferencia', 'transferenciaCentavos', 'url(#rayas)'], ['en_linea', 'enLineaCentavos', '#385890']]
const MESES = ['ene', 'feb', 'mar', 'abr', 'may', 'jun', 'jul', 'ago', 'sep', 'oct', 'nov', 'dic']
/** `p`: ReportePeriodoDto. El eje lleva todos los días o meses del periodo; los que no han llegado y los de antes de `datosDesde`, apagados. */
export function grafica(p, { ancho, alto, letra = 12, nombre }) {
  const mes = p.tipo === 'mes'
  const n = mes ? new Date(Date.UTC(+p.periodo.slice(0, 4), +p.periodo.slice(5), 0)).getUTCDate() : 12
  const maximo = Math.max(...p.filas.map((f) => f.cobradoCentavos))
  const paso = [1, 2, 2.5, 5, 10].flatMap((x) => [1e4, 1e5, 1e6, 1e7, 1e8].map((b) => x * b)).sort((a, b) => a - b).find((x) => maximo / x <= 4)
  const tope = Math.ceil(maximo / paso) * paso
  const izq = letra * 5.6, arriba = letra, base = alto - letra * 1.8
  const w = (ancho - izq) / n, y = (c) => base - ((base - arriba) * c) / tope
  let s = `<svg role="img" aria-label="${nombre}" width="100%" viewBox="0 0 ${ancho} ${alto}" font-size="${letra}" fill="#161C26" style="display:block">
<defs><pattern id="rayas" width="6" height="6" patternUnits="userSpaceOnUse" patternTransform="rotate(45)"><rect width="6" height="6" fill="#CBD3DE"/><line x1="0" y1="0" x2="0" y2="6" stroke="#4A5361" stroke-width="1.5"/></pattern></defs>`
  for (let d = 1; mes && d <= n; d++) if (new Date(`${p.periodo}-${String(d).padStart(2, '0')}T00:00:00Z`).getUTCDay() === 0) s += `<rect x="${izq + (d - 1) * w}" y="${arriba}" width="${w}" height="${base - arriba}" fill="#F3F5F8"/>`
  for (let c = paso; c <= tope; c += paso) s += `<line x1="${izq}" x2="${ancho}" y1="${y(c)}" y2="${y(c)}" stroke="#CBD3DE"/><text x="${izq - 6}" y="${y(c) + letra * 0.35}" text-anchor="end" fill="#4A5361">$${(c / 100).toLocaleString('en-US')}</text>`
  for (let i = 0; i < n; i++) {
    const f = p.filas[i], cx = izq + (i + 0.5) * w, sinDato = !f || (p.datosDesde && f.clave < p.datosDesde.slice(0, f.clave.length))
    if (!mes || w > letra * 1.5 || i === 0 || (i + 1) % 5 === 0) s += `<text x="${cx}" y="${base + letra * 1.3}" text-anchor="middle"${sinDato ? ' fill="#4A5361"' : ''}>${mes ? i + 1 : MESES[i]}</text>`
    if (!f) continue
    let c = 0
    const b = w * 0.66
    for (const [, k, color] of M) if (f[k] > 0) { s += `<rect x="${cx - b / 2}" y="${y(c + f[k])}" width="${b}" height="${y(c) - y(c + f[k])}" fill="${color}" stroke="#fff" stroke-width="0.8"/>`; c += f[k] }
  }
  return `${s}<line x1="${izq}" x2="${ancho}" y1="${base}" y2="${base}" stroke="#4A5361"/></svg>`
}
