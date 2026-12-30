import { expect, type Page } from '@playwright/test'

/**
 * Espera a que terminen las transiciones antes de medir con axe: «Confirmar» cambia de color en 250 ms al encenderse y, a medias, axe mide un contraste
 * que no se queda. No cuenta lo que no termina (un indicador girando) ni la onda del toque.
 */
export const quieto = (page: Page) => expect.poll(() => page.evaluate(() => document.getAnimations().filter((a) =>
  a.playState === 'running' && a.effect?.getComputedTiming().endTime !== Infinity && !((a.effect as KeyframeEffect).target as Element | null)?.closest('.MuiTouchRipple-root')).length)).toBe(0)
