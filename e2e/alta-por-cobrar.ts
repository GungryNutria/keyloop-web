import type { Page } from '@playwright/test'
import { PERSONAS } from './api-falsa'

const DEMO_NORTE = '11111111-1111-4111-8111-111111111111'

/** Deja en el cobro el alta de un residente nuevo de la UNO-A-101, como llega del alta guiada: los datos guardados para `caja.norte` en Demo Norte y, en el historial, su referencia. */
export async function abrirAltaPorCobrar(page: Page, nombre: string, numero: string) {
  const titular = { tipo: 'residente', nombre, celular: '5555500320', unidadId: 'u101' }
  const borrador = { alta: { nombre, titular, tags: [{ numero }] } }
  await page.evaluate(([clave, guardado]) => {
    sessionStorage.setItem(clave, guardado)
    history.replaceState({ usr: { ref: 'prueba' }, key: 'prueba', idx: 0 }, '', '/alta/cobrar')
  }, [`caja.altaEnCurso.${PERSONAS['caja.norte']!.id}.${DEMO_NORTE}.prueba`, JSON.stringify({ entrada: 'prueba', guardadoEn: Date.now(), borrador })] as const)
  await page.reload()
}
