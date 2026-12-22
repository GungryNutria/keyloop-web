// La versión de los términos del Pagar que manda el `POST /residente/pagos` (spec 020 F2, T-2b; 023 Q7: casilla aparte en el Pagar). Es
// copia de `TERMINOS_PAGO_VIGENTES` de keyloop-api (`src/core/terminos-pago.ts`): si no coincide, 409 `TERMINOS_DESACTUALIZADOS` al pagar
// (`verificar-terminos-api.mjs`, job `calidad`, compara versión y hash).
// Spec 025 (T-0, T-8): los textos de esta versión (`terminos.md` y `reembolsos.md`, que hablaban de tarjeta) se retiraron de la web; la
// casilla del Pagar ahora liga a los términos y condiciones del portal (`terminos/versiones.ts`), que integran la política de devoluciones.
// La API sigue guardando como evidencia de la casilla este hash, el de esos textos retirados: hasta que keyloop-api mueva
// `TERMINOS_PAGO_VIGENTES` a la versión de los términos del portal, la evidencia no es la del texto que se muestra (pendiente de la API,
// reportado en la T-8). Sin imports: el e2e (Playwright) lo usa para la API simulada.

export interface TerminosPago {
  /** `AAAA-MM-DD`, con sufijo `-n` si sale más de una el mismo día (mismo formato que la API). */
  version: string
  sha256: string
  borrador: boolean
}

export const TERMINOS_PAGO_VIGENTES: TerminosPago = {
  version: '2026-12-19',
  sha256: 'b7fe900990a8f35add9cf904f17dd710a06b31531fc9bc296c7e7dd3e93415d3',
  borrador: true,
}
