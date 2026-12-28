// Tokens de la dirección A, "Papel de seguridad", con la paleta de InnovAccess (spec 003, UX-T1). Fuente: DESIGN.md (frontmatter).
// Si cambia un valor, cambia primero DESIGN.md.

export const colores = {
  rail: '#203860',
  railText: '#E6ECF5',
  // Del handoff del lote A y de UX-T1 (la guía de marca fija rail, rail-text, rail-text-muted y rail-active;
  // bloque de privada, su borde y esqueletos los deriva T-26 de la misma paleta; los pares los mide contraste.test.ts).
  // Texto secundario del riel: color sólido (no opacidad).
  railTextMuted: '#B9C6DA',
  railActive: '#2E4C7E',
  railBlock: '#2A4470',
  railBlockBorder: '#6E86AC',
  skeleton: '#E3E8EF',
  primary: '#385890',
  primaryHover: '#203860',
  onPrimary: '#FFFFFF',
  paper: '#F3F5F8',
  surface: '#FFFFFF',
  ink: '#161C26',
  inkMuted: '#4A5361',
  hairline: '#CBD3DE',
  inputBorder: '#7A8494',
  focus: '#385890',
  // UX-T1: solo en el logo (imagen). No se usa como color de interfaz; está aquí para medir su contraste.
  brandBright: '#4070B8',
  error: '#B3261E',
  // DESIGN.md, "Falta dato" (UX-D6): solo texto e ícono sobre surface o paper. Nunca fondo ni borde.
  faltaDato: '#7A4F00',
} as const

/** Spec 048: en una pantalla a todo el ancho, hasta dónde llega un renglón de texto corrido (unas 90 letras). */
export const RENGLON_LEGIBLE = '64ch'

export interface ParDeEstado {
  bg: string
  ink: string
}

export const cobranza = {
  ok: { bg: '#E3F2E8', ink: '#1B5E34' },
  avisar: { bg: '#FFF1CC', ink: '#6B4E00' },
  // `moroso` = colores de "Por pagar" (el MOROSO del enum, dentro de la gracia); la etiqueta "Moroso" es `suspenderMoroso`.
  moroso: { bg: '#FFE2CC', ink: '#8A3B00' },
  // Spec 017 (P-C): Moroso (SUSPENDER, desde el primer corte sin pagar; decisión del Chief del 2026-12-18) es la única píldora oscura.
  suspenderMoroso: { bg: '#8C1D18', ink: '#FFFFFF' },
  sinPago: { bg: '#ECECEC', ink: '#4A4A4A' },
  // Spec 019 (UX-1): Suspendido, la pausa del cobro que aprueba un supervisor o administrador. Violeta, lejos de los demás estados.
  suspendido: { bg: '#EDE7F6', ink: '#4527A0' },
} as const satisfies Record<string, ParDeEstado>

/** El borde de las notas violetas de lo suspendido (specs 019 y 036). */
export const suspendidoBorde = '#B39DDB'

/** Spec 019 (UX-1): la marca "Suspensión pendiente" (contorno punteado sobre fondo blanco); acompaña a la píldora, nunca la sustituye. */
export const suspensionPendiente = { borde: '#7E57C2', ink: '#4527A0' } as const

export const administrativo = {
  cancelado: { bg: '#2B3432', ink: '#FFFFFF' },
} as const satisfies Record<string, ParDeEstado>

/**
 * Spec 020 F2 (diseño 020-f2, `f2.css`): estados del pago en línea en el panel. Reusan los pares de cobranza; «En proceso» es el único
 * nuevo (azul tenue con tinta del riel). `alertaRiel`: el número de alertas abiertas en el riel.
 */
export const pagoEnLinea = {
  enProceso: { bg: '#E3E8F3', ink: '#203860' },
  aplicado: cobranza.ok,
  reembolsoPendiente: cobranza.avisar,
  reembolsado: cobranza.suspendido,
  noCompletado: cobranza.sinPago,
  alertaRiel: { bg: '#FFD8D4', ink: '#8C1D18' },
} as const satisfies Record<string, ParDeEstado>

export const fuentes = {
  ui: "'Atkinson Hyperlegible Next', system-ui, sans-serif",
  mono: "'Atkinson Hyperlegible Mono', ui-monospace, monospace",
} as const

// Retícula de 4 px.
export const espaciado = { xs: 4, sm: 8, md: 12, lg: 16, xl: 24, xxl: 32 } as const

export const radios = { tag: 2, control: 6, pill: 999 } as const

export const alturas = { control: 36, filaTabla: 40, chip: 24, rail: 232 } as const

/**
 * T-0 019 (diseño 019-devoluciones): estado de una devolución a la tarjeta. Reusa pares: Pendiente como «Reembolso pendiente», Devuelta
 * como «Reembolsado» y Retenida con el rojo tenue de la alerta del riel.
 */
export const devolucionEnLinea = {
  pendiente: pagoEnLinea.reembolsoPendiente,
  hecha: pagoEnLinea.reembolsado,
  retenida: pagoEnLinea.alertaRiel,
} as const satisfies Record<string, ParDeEstado>
