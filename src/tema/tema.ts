import { createTheme, type Shadows } from '@mui/material/styles'
import type { CSSProperties } from 'react'
import { administrativo, alturas, cobranza, colores, espaciado, fuentes, radios, type ParDeEstado } from './tokens'

declare module '@mui/material/styles' {
  interface Palette {
    paper: string
    rail: { main: string; text: string }
    hairline: string
    inputBorder: string
    cobranza: Record<keyof typeof cobranza, ParDeEstado>
    administrativo: Record<keyof typeof administrativo, ParDeEstado>
  }
  interface PaletteOptions {
    paper?: string
    rail?: { main: string; text: string }
    hairline?: string
    inputBorder?: string
    cobranza?: Record<keyof typeof cobranza, ParDeEstado>
    administrativo?: Record<keyof typeof administrativo, ParDeEstado>
  }
  interface TypographyVariants {
    cifra: CSSProperties
    identificador: CSSProperties
  }
  interface TypographyVariantsOptions {
    cifra?: CSSProperties
    identificador?: CSSProperties
  }
}

declare module '@mui/material/Typography' {
  interface TypographyPropsVariantOverrides {
    cifra: true
    identificador: true
  }
}

// Plano: solo flotan los menús (nivel 1) y el diálogo de confirmación (nivel 2).
const sombraMenu = '0 4px 12px rgba(23, 32, 30, 0.14)'
const sombraDialogo = '0 12px 32px rgba(23, 32, 30, 0.22)'
const sombras = [
  'none',
  ...Array.from({ length: 7 }, () => 'none'),
  ...Array.from({ length: 8 }, () => sombraMenu),
  ...Array.from({ length: 9 }, () => sombraDialogo),
] as Shadows

const anilloFoco = `2px solid ${colores.focus}`

export const tema = createTheme({
  spacing: espaciado.xs,
  shape: { borderRadius: radios.control },
  shadows: sombras,
  palette: {
    mode: 'light',
    primary: { main: colores.primary, dark: colores.primaryHover, contrastText: colores.onPrimary },
    error: { main: colores.error },
    text: { primary: colores.ink, secondary: colores.inkMuted },
    background: { default: colores.paper, paper: colores.surface },
    divider: colores.hairline,
    paper: colores.paper,
    rail: { main: colores.rail, text: colores.railText },
    hairline: colores.hairline,
    inputBorder: colores.inputBorder,
    cobranza,
    administrativo,
  },
  typography: {
    fontFamily: fuentes.ui,
    fontSize: 15,
    h1: { fontSize: 20, fontWeight: 700, lineHeight: 1.25 },
    body1: { fontSize: 15, fontWeight: 400, lineHeight: 1.45 },
    body2: { fontSize: 14, fontWeight: 400, lineHeight: 1.35 },
    subtitle2: { fontSize: 13, fontWeight: 600, lineHeight: 1.3 },
    button: { fontSize: 15, fontWeight: 600, textTransform: 'none' },
    cifra: { fontFamily: fuentes.mono, fontSize: 28, fontWeight: 600, lineHeight: 1.1, fontVariantNumeric: 'tabular-nums' },
    identificador: { fontFamily: fuentes.mono, fontSize: 14, fontWeight: 500, lineHeight: 1.35, fontVariantNumeric: 'tabular-nums' },
  },
  components: {
    MuiCssBaseline: {
      styleOverrides: {
        body: { backgroundColor: colores.paper, WebkitFontSmoothing: 'antialiased' },
        ':focus-visible': { outline: anilloFoco, outlineOffset: 2 },
        a: { color: colores.primary },
      },
    },
    MuiPaper: {
      defaultProps: { elevation: 0 },
      styleOverrides: { root: { backgroundImage: 'none' } },
    },
    MuiButton: {
      defaultProps: { disableElevation: true },
      styleOverrides: { root: { height: alturas.control, padding: '0 16px' } },
    },
    MuiTextField: { defaultProps: { size: 'small', variant: 'outlined' } },
    MuiOutlinedInput: {
      styleOverrides: {
        root: {
          backgroundColor: colores.surface,
          minHeight: alturas.control,
          '& .MuiOutlinedInput-notchedOutline': { borderColor: colores.inputBorder },
          '&.Mui-focused .MuiOutlinedInput-notchedOutline': { borderColor: colores.focus, borderWidth: 2 },
        },
        input: { padding: '6px 12px' }, // la altura de 36 px la fija minHeight del root
      },
    },
    MuiTable: { defaultProps: { size: 'small' } },
    MuiTableCell: {
      styleOverrides: {
        root: { fontSize: 14, lineHeight: 1.35, borderBottomColor: colores.hairline },
        head: { fontSize: 13, fontWeight: 600, color: colores.inkMuted },
        sizeSmall: { padding: '0 12px', height: alturas.filaTabla },
      },
    },
    MuiChip: {
      styleOverrides: {
        root: { height: alturas.chip, fontSize: 13, fontWeight: 600, borderRadius: radios.pill },
      },
    },
    MuiDialog: { defaultProps: { maxWidth: 'sm', fullWidth: true } },
  },
})
