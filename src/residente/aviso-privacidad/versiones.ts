// Manifiesto del aviso de privacidad del portal (spec 023, R-5, Q1 ⭐ A). Cada versión es un archivo inmutable en `versiones/`;
// nunca se edita uno publicado: una versión nueva es un archivo nuevo, su línea aquí (la vigente es la última), el `?raw` de texto.ts y
// la constante `AVISO_PRIVACIDAD_VIGENTE` de keyloop-api (`src/core/aviso-privacidad.ts`), en el mismo release (la api primero).
// `sha256` es el del archivo tal cual está en git (LF por `.gitattributes`); versiones.test.ts lo recalcula.
// Sin imports: el e2e (Playwright) lo usa para la API simulada.

export interface VersionAviso {
  /** `AAAA-MM-DD`, con sufijo `-n` si sale más de una el mismo día (mismo formato que la API). */
  version: string
  /** Fecha de publicación, `AAAA-MM-DD`. */
  publicadoEl: string
  sha256: string
  /** Texto provisional: la página lo marca «Borrador». */
  borrador: boolean
}

export const VERSIONES: readonly VersionAviso[] = [
  { version: '2026-12-19', publicadoEl: '2026-12-19', sha256: '0223e965f309704b6189262c7e7ea3817690d1f49016d57be285951c637e8324', borrador: true },
  { version: '2026-12-20', publicadoEl: '2026-12-20', sha256: '1808d5eb0ab7069a26bb78fb87ea0b2349829d4107d148dafee72a3eee0592c0', borrador: false },
]

export const AVISO_VIGENTE: VersionAviso = VERSIONES[VERSIONES.length - 1]!
