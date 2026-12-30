// Manifiesto de los términos y condiciones del portal (spec 025, T-5 y T-8): se aceptan al activar la cuenta, junto al aviso de
// privacidad, y otra vez con cada versión nueva (409 `ACEPTAR_TERMINOS`). Misma mecánica que `aviso-privacidad/versiones.ts` (spec 023):
// cada versión es un archivo inmutable en `versiones/`; una versión nueva es un archivo nuevo, su línea aquí (la vigente es la última), el
// `?raw` de texto.ts y la constante `TERMINOS_VIGENTES` de keyloop-api (`src/core/terminos.ts`), en el mismo release (la api primero).
// La identidad de la aceptación es la versión: un texto distinto nunca reemplaza el hash de una versión publicada.
// `sha256` es el del archivo tal cual está en git (LF por `.gitattributes`); versiones.test.ts lo recalcula.
// Son también los del Pagar: cada pago manda esta versión y keyloop-api guarda su evidencia por pago.
// Sin imports: el e2e (Playwright) lo usa para la API simulada.

export interface VersionTerminos {
  /** `AAAA-MM-DD`, con sufijo `-n` si sale más de una el mismo día (mismo formato que la API). */
  version: string
  /** Fecha de publicación, `AAAA-MM-DD`. */
  publicadoEl: string
  sha256: string
  /** Texto provisional: la página lo marca «Borrador». */
  borrador: boolean
  /** «Qué incluyen» (o «Qué cambió») de la re-aceptación (diseño 025, frame 16, D-10): de 2 a 4 líneas. */
  resumen: readonly string[]
}

export const VERSIONES_TERMINOS: readonly VersionTerminos[] = [
  // PROVISIONAL: el archivo es exactamente `PROVISIONAL` + LF, el mismo hash de keyloop-api (`VERSION_TERMINOS_PROVISIONAL`). El texto
  // definitivo sale con otra versión (la fecha de publicación), nunca con esta.
  {
    version: '2026-12-21',
    publicadoEl: '2026-12-21',
    sha256: 'b866e8056fcf1a92cdcf05917ba0c7bda4b8b51bcf51c8295d060311e8e6decb',
    borrador: true,
    resumen: [
      'Pago en línea por SPEI, con referencia de 24 horas.',
      'Cargo por servicio en línea de $6.00 por pago. En la caja no se cobra.',
      'Anualidad en línea sin promociones: esas aplican solo en caja.',
      'Devoluciones en un máximo de 5 días hábiles.',
    ],
  },
  {
    version: '2026-12-29',
    publicadoEl: '2026-12-29',
    sha256: '4a77726db7ca5e47bece4befcba7f955d1aa217676452b31e6ca716c3e603b3c',
    borrador: false,
    resumen: [
      'Pago en línea por SPEI, con referencia de 24 horas.',
      'Cargo por servicio en línea de $6.00 por transferencia. En la caja no se cobra.',
      'Anualidad en línea sin promociones: esas aplican solo en caja.',
      'Si un pago no se puede aplicar, te lo devolvemos completo en un máximo de 10 días hábiles.',
    ],
  },
]

export const TERMINOS_CONDICIONES_VIGENTES: VersionTerminos = VERSIONES_TERMINOS[VERSIONES_TERMINOS.length - 1]!
