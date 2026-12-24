import type { Page } from '@playwright/test'

/** Spec 034 (R1): en la caja el método de pago no viene elegido; sin él, Confirmar está deshabilitado. Volver a elegir el mismo no lo quita. */
export const elegirMetodo = (page: Page, nombre = 'Efectivo') =>
  page.getByRole('group', { name: /^Método/ }).getByRole('button', { name: nombre, exact: true }).click()
