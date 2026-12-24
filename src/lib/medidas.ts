import { useMediaQuery, useTheme } from '@mui/material'

// Medidas de UX-D7 (DESIGN.md, "Responsivo"): móvil < 600, tableta 600 a 1023, escritorio 1024 o más.
// `noSsr` lee la medida desde el primer render: sin ese salto no hay parpadeo de la forma equivocada.
const OPCIONES = { noSsr: true } as const

/** Menos de 1024 px: barra superior, cajón y una columna (móvil y tableta). */
export function useBajoMd() {
  const tema = useTheme()
  return useMediaQuery(tema.breakpoints.down('md'), OPCIONES)
}

/** Menos de 600 px: móvil (tarjetas, diálogos a pantalla completa, búsqueda que se abre). */
export function useBajoSm() {
  const tema = useTheme()
  return useMediaQuery(tema.breakpoints.down('sm'), OPCIONES)
}

/** Alto de ventana menor a 500 px (teléfono acostado): la barra superior deja de ser fija. */
export function useAltoBajo() {
  return useMediaQuery('(max-height: 499.95px)', OPCIONES)
}

/** En el cobro, «Suspendido desde oct 2026 › Al corriente» no cabe en la tarjeta con la ventana a menos de 1280 px: ahí va sin el mes (spec 036). */
export const useSuspendidoCorto = () => !useAnchoMinimo(1280)

/** `true` si la ventana mide al menos `px` de ancho. */
export function useAnchoMinimo(px: number) {
  return useMediaQuery(`(min-width: ${px}px)`, OPCIONES)
}
