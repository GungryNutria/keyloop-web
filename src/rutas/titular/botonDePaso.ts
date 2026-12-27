/** Los botones «−» y «+» de la caja: 36 px y 44 en el celular. */
export const BOTON_DE_PASO = { width: { xs: 44, md: 36 }, minWidth: 0, height: { xs: 44, md: 36 }, p: 0, flexShrink: 0 } as const

/** Spec 040: apagado sin soltar el foco (`aria-disabled`, no `disabled`). Se ve como los apagados de MUI. */
export const APAGADO_CON_FOCO = {
  '&[aria-disabled="true"]': { color: 'action.disabled', borderColor: 'action.disabledBackground', bgcolor: 'transparent', cursor: 'default', '&:hover': { bgcolor: 'transparent', borderColor: 'action.disabledBackground' } },
} as const
