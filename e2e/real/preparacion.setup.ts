import { randomUUID } from 'node:crypto'
import { expect, test } from '@playwright/test'
import { cambiarA, entrarComo, pedir, PREFIJOS, primeroDe } from './f1'

// Spec 041: la caja solo vende y repone TAGs que están en el inventario. Antes de las e2e reales se registran los que van a usar, en las dos privadas.
test('bloques de TAGs para vender en Demo Norte y Demo Sur', async ({ page }) => {
  test.setTimeout(120_000)
  for (const [i, privada] of ['Demo Norte', 'Demo Sur'].entries()) {
    if (i === 0) await entrarComo(page, 'admin.demo', privada)
    else await cambiarA(page, 'admin.demo', privada)
    for (const p of PREFIJOS) {
      const bloque = { primero: primeroDe(p), cantidad: 1000 }
      const previa = await pedir(page, 'POST', '/inventario/bloques/vista-previa', bloque)
      expect(previa.estado, `${privada} ${bloque.primero}: ${JSON.stringify(previa.cuerpo)}`).toBe(200)
      const r = await pedir(page, 'POST', '/inventario/bloques', { ...bloque, nuevosEsperados: previa.cuerpo!.nuevos }, randomUUID())
      expect([200, 201], `${privada} ${bloque.primero}: ${JSON.stringify(r.cuerpo)}`).toContain(r.estado)
    }
  }
})
