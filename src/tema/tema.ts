import { createTheme, type Shadows, type Theme } from '@mui/material/styles'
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
const sombraMenu = '0 4px 12px rgba(22, 28, 38, 0.14)'
const sombraDialogo = '0 12px 32px rgba(22, 28, 38, 0.22)'
const sombras = [
  'none',
  ...Array.from({ length: 7 }, () => 'none'),
  ...Array.from({ length: 8 }, () => sombraMenu),
  ...Array.from({ length: 9 }, () => sombraDialogo),
] as Shadows

const anilloFoco = `2px solid ${colores.focus}`

// UX-D7: por debajo de `md` (1024) todo lo interactivo mide 44 px o más y el texto de campo, 16 px
// (sin zoom automático de iOS). Se usa `min-height`: gana a las alturas fijas de 36 px de escritorio,
// que no cambian por encima de `md`.
const tactil = (t: Theme) => t.breakpoints.down('md')

export const tema = createTheme({
  breakpoints: { values: { xs: 0, sm: 600, md: 1024, lg: 1280, xl: 1536 } },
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
        // Los textos largos sin espacios (correo, razón social, archivo) cortan en vez de ensanchar la página.
        '@media (max-width: 1023.95px)': { body: { overflowWrap: 'anywhere' } },
        ':focus-visible': { outline: anilloFoco, outlineOffset: 2 },
        a: { color: colores.primaryHover },
      },
    },
    MuiPaper: {
      defaultProps: { elevation: 0 },
      styleOverrides: { root: { backgroundImage: 'none' } },
    },
    MuiButton: {
      defaultProps: { disableElevation: true },
      styleOverrides: {
        root: ({ theme }) => ({ height: alturas.control, padding: '0 16px', [tactil(theme)]: { minHeight: 44, minWidth: 44 } }),
      },
    },
    MuiIconButton: {
      styleOverrides: { root: ({ theme }) => ({ [tactil(theme)]: { minHeight: 44, minWidth: 44 } }) },
    },
    MuiCheckbox: { styleOverrides: { root: ({ theme }) => ({ [tactil(theme)]: { padding: 10 } }) } },
    MuiRadio: { styleOverrides: { root: ({ theme }) => ({ [tactil(theme)]: { padding: 10 } }) } },
    MuiFormControlLabel: { styleOverrides: { root: ({ theme }) => ({ [tactil(theme)]: { minHeight: 44 } }) } },
    MuiTab: { styleOverrides: { root: ({ theme }) => ({ [tactil(theme)]: { minHeight: 44, minWidth: 44 } }) } },
    // AC-UX-20: opción elegida llena en primary; las demás, ink sobre surface con borde input-border.
    MuiToggleButton: {
      styleOverrides: {
        root: ({ theme }) => ({
          color: colores.ink,
          backgroundColor: colores.surface,
          borderColor: colores.inputBorder,
          '&.Mui-selected, &.Mui-selected:hover': { color: colores.onPrimary, backgroundColor: colores.primary },
          [tactil(theme)]: { minHeight: 44, minWidth: 44 },
        }),
      },
    },
    MuiMenuItem: { styleOverrides: { root: ({ theme }) => ({ [tactil(theme)]: { minHeight: 44 } }) } },
    MuiTextField: { defaultProps: { size: 'small', variant: 'outlined' } },
    // AC-UX-20: el placeholder por omisión (tinta al 42 %) no llega a 4.5:1.
    MuiInputBase: { styleOverrides: { input: { '&::placeholder': { color: colores.inkMuted, opacity: 1 } } } },
    MuiOutlinedInput: {
      styleOverrides: {
        root: ({ theme }) => ({
          backgroundColor: colores.surface,
          minHeight: alturas.control,
          '& .MuiOutlinedInput-notchedOutline': { borderColor: colores.inputBorder },
          '&.Mui-focused .MuiOutlinedInput-notchedOutline': { borderColor: colores.focus, borderWidth: 2 },
          [tactil(theme)]: { minHeight: 44, fontSize: 16 },
        }),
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
    MuiDialog: {
      defaultProps: { maxWidth: 'sm', fullWidth: true },
      // Confirmaciones por debajo de `sm`: a todo el ancho menos 16 px por lado. Las de formulario van a pantalla completa.
      styleOverrides: {
        paper: ({ theme }) => ({ [theme.breakpoints.down('sm')]: { margin: 16, width: 'calc(100% - 32px)', maxWidth: 'calc(100% - 32px)' } }),
        paperFullScreen: ({ theme }) => ({ [theme.breakpoints.down('sm')]: { margin: 0, width: '100%', maxWidth: '100%' } }),
      },
    },
    MuiDialogActions: {
      styleOverrides: {
        // Botones apilados a todo el ancho si no caben; la acción principal va abajo (último en el DOM).
        root: ({ theme }) => ({
          [theme.breakpoints.down('sm')]: {
            flexDirection: 'column',
            alignItems: 'stretch',
            gap: 8,
            '& > :not(style) ~ :not(style)': { marginLeft: 0 },
            '& .MuiButton-root': { minHeight: 48 },
          },
        }),
      },
    },
  },
})
