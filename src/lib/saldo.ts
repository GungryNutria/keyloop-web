import type { components } from '../api/tipos'

// Spec 043: el saldo de un ticket anulado y cómo se usa en el que lo sustituye. Las cuentas las hace la API; aquí solo se leen.

type SaldoSinDevolver = components['schemas']['SaldoSinDevolverDto']

/** Lo que no se devolvió de un ticket anulado; `null` si se anuló antes de la 043, en línea, o si no está anulado. */
export const saldoSinDevolver = (t: { saldoSinDevolver?: SaldoSinDevolver | null }): SaldoSinDevolver | null => t.saldoSinDevolver ?? null

/** Cómo termina un cobro con saldo: `porCobrar` o `porDevolver`, nunca los dos; los dos en 0 = lo cubre justo. */
export interface CuentaConSaldo { aFavor: number; porCobrar: number; porDevolver: number }

/** `null` en un cobro normal, o si del anulado no quedó nada. */
export function cuentaConSaldo(v: { saldoAFavorCentavos?: number; porCobrarCentavos?: number; porDevolverCentavos?: number } | undefined): CuentaConSaldo | null {
  return v?.saldoAFavorCentavos ? { aFavor: v.saldoAFavorCentavos, porCobrar: v.porCobrarCentavos ?? 0, porDevolver: v.porDevolverCentavos ?? 0 } : null
}
