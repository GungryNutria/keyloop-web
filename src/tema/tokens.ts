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

export interface ParDeEstado {
  bg: string
  ink: string
}

export const cobranza = {
  ok: { bg: '#E3F2E8', ink: '#1B5E34' },
  avisar: { bg: '#FFF1CC', ink: '#6B4E00' },
  moroso: { bg: '#FFE2CC', ink: '#8A3B00' },
  suspender: { bg: '#FBE0DE', ink: '#8C1D18' },
  // Spec 017 (P-C): Moroso (SUSPENDER con 2 cortes o más sin pagar) es la única píldora oscura, para no confundirse con Suspendido.
  suspenderMoroso: { bg: '#8C1D18', ink: '#FFFFFF' },
  sinPago: { bg: '#ECECEC', ink: '#4A4A4A' },
} as const satisfies Record<string, ParDeEstado>

export const administrativo = {
  sacado: { bg: '#FFFFFF', ink: '#4B2E83' },
  cancelado: { bg: '#2B3432', ink: '#FFFFFF' },
} as const satisfies Record<string, ParDeEstado>

export const fuentes = {
  ui: "'Atkinson Hyperlegible Next', system-ui, sans-serif",
  mono: "'Atkinson Hyperlegible Mono', ui-monospace, monospace",
} as const

// Retícula de 4 px.
export const espaciado = { xs: 4, sm: 8, md: 12, lg: 16, xl: 24, xxl: 32 } as const

export const radios = { tag: 2, control: 6, pill: 999 } as const

export const alturas = { control: 36, filaTabla: 40, chip: 24, rail: 232 } as const
