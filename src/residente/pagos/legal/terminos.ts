// Manifiesto de los términos y condiciones y la política de reembolsos del pago en línea (spec 020 F2, T-2b; 023 Q7). Mismo patrón que
// `aviso-privacidad/versiones.ts`: el texto vive aquí (`terminos.md` y `reembolsos.md`) y keyloop-api guarda la versión vigente y su
// `sha256` en `TERMINOS_PAGO_VIGENTES` (`src/core/terminos-pago.ts`). El POST del Pagar manda la versión que se mostró; si no es la
// vigente de la API, 409 `TERMINOS_DESACTUALIZADOS`.
// `sha256`: de los bytes de `terminos.md` seguidos de los de `reembolsos.md` (LF, tal cual están en git, sin separador). Cambiar
// cualquiera de los dos es una versión nueva: aquí, en la API y en el mismo release (la api primero). terminos.test.ts lo recalcula.
// Sin imports: el e2e (Playwright) lo usa para la API simulada.

export interface TerminosPago {
  /** `AAAA-MM-DD`, con sufijo `-n` si sale más de una el mismo día (mismo formato que la API). */
  version: string
  sha256: string
  /** Texto de ejemplo: las páginas lo marcan «Borrador». */
  borrador: boolean
}

export const TERMINOS_VIGENTES: TerminosPago = {
  version: '2026-12-19',
  sha256: 'b7fe900990a8f35add9cf904f17dd710a06b31531fc9bc296c7e7dd3e93415d3',
  borrador: true,
}
