// Los meses viajan como "2026-12" (contrato de la API). Aquí solo se les suma y se comparan.

export const aIndice = (mes: string): number => {
  const m = /^(\d{4})-(\d{2})/.exec(mes)
  if (!m) throw new RangeError(`Mes inválido: ${mes}`)
  return Number(m[1]) * 12 + Number(m[2]) - 1
}

export const deIndice = (i: number): string => `${Math.floor(i / 12)}-${String((i % 12) + 1).padStart(2, '0')}`

/** "2026-11" + 2 → "2027-01". Admite negativos. */
export const sumarMeses = (mes: string, n: number): string => deIndice(aIndice(mes) + n)

/** Meses de `desde` a `hasta`, ambos incluidos; vacío si `hasta` es anterior. */
export function rangoDeMeses(desde: string, hasta: string): string[] {
  const salida: string[] = []
  for (let i = aIndice(desde); i <= aIndice(hasta); i++) salida.push(deIndice(i))
  return salida
}

