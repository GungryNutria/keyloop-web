// Tokens de la dirección A, "Papel de seguridad". Fuente: DESIGN.md (frontmatter).
// Si cambia un valor, cambia primero DESIGN.md.

export const colores = {
  rail: '#0E3B36',
  railText: '#E6F0ED',
  // Del handoff del lote A (aún no están en DESIGN.md): fila activa, bloque de privada y su borde, esqueletos.
  // Texto secundario del riel: color sólido (no opacidad) con 7.4:1 sobre el riel y 4.95:1 sobre la fila activa.
  railTextMuted: '#BBCCC8',
  railActive: '#21574F',
  railBlock: '#15463F',
  railBlockBorder: '#4F7A73',
  skeleton: '#E1E8E5',
  primary: '#0F5F55',
  primaryHover: '#0B4A42',
  onPrimary: '#FFFFFF',
  paper: '#F3F6F4',
  surface: '#FFFFFF',
  ink: '#17201E',
  inkMuted: '#4A5753',
  hairline: '#C9D4D0',
  inputBorder: '#7A8783',
  focus: '#0F5F55',
  error: '#B3261E',
  // DESIGN.md, "Falta dato" (UX-D6): solo texto e ícono sobre surface (7.1:1) o paper (6.6:1). Nunca fondo ni borde.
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
  sinPago: { bg: '#E6EAF0', ink: '#37465A' },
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
