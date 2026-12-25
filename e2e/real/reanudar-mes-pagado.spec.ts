import { expect, test, type Page } from '@playwright/test'
import { abrirFicha, altaCobrada, cambiarA, entrarComo, pedir, suspender } from './f1'

// Spec 036, mes en curso ya pagado, contra la API real con F1 (hoy, 5 dic 2026). El ejemplo aprobado: paga diciembre, se suspende y regresa
// en diciembre: el cajero lo reactiva sin ticket. Necesita la API con `POST /tags/:id/reanudar`.

const MOTIVO = 'Regresó a la privada'

/** El cajero reactiva desde el diálogo ya abierto. Falla si la web intenta cobrar o manda más de uno. */
async function reactivar(page: Page, aviso: string) {
  const envios: string[] = []
  page.on('request', (r) => { if (r.method() === 'POST') envios.push(new URL(r.url()).pathname.replace(/[0-9a-f-]{36}/, ':id')) })
  const dialogo = page.getByRole('dialog')
  await expect(dialogo).toContainText('Ya tiene pagado dic 2026: no se le cobra.')
  await dialogo.getByRole('textbox', { name: 'Motivo (obligatorio)' }).fill(MOTIVO)
  await dialogo.getByRole('button', { name: 'Reanudar', exact: true }).dblclick()
  await expect(page.getByText(aviso, { exact: true })).toBeVisible()
  await expect(dialogo).toHaveCount(0)
  await expect(page).toHaveURL(/\/titular\/[^/]+$/)
  return envios
}

test('TAG: pagó diciembre, se suspendió y regresa en diciembre: se reactiva sin cobrar', async ({ page }) => {
  test.setTimeout(120_000)
  await entrarComo(page, 'admin.demo', 'Demo Norte')
  const { nombre } = await altaCobrada(page)
  const { tag, tagId, titularId } = await suspender(page, nombre)
  await cambiarA(page, 'caja.norte')
  await abrirFicha(page, nombre)
  await page.getByRole('button', { name: `Reanudar el TAG ${tag}` }).click()
  expect(await reactivar(page, `Se reanudó el TAG ${tag}. Pagado hasta dic 2026.`)).toEqual(['/api/v1/tags/:id/reanudar'])
  const ficha = await pedir(page, 'GET', `/titulares/${titularId}`)
  expect((ficha.cuerpo!.tags as object[])[0]).toMatchObject({ pagadoHasta: '2026-12', suspendido: null, estadoAdmin: 'activo' })
  const otra = await pedir(page, 'POST', `/tags/${tagId}/reanudar`, { motivo: MOTIVO })
  expect([otra.estado, otra.cuerpo!.codigo]).toEqual([409, 'YA_REANUDADO'])
})

test('casa: pagó diciembre, se suspendió y regresa en diciembre: se reactiva con sus TAGs sin cobrar', async ({ page }) => {
  test.setTimeout(150_000)
  // En Demo Sur: para pasar a cobro por casa no puede haber TAGs suspendidos, y las demás pruebas los dejan en Demo Norte.
  await entrarComo(page, 'admin.demo', 'Demo Sur')
  const calles = (await pedir(page, 'GET', '/calles')).cuerpo as unknown as { claveCorta: string }[]
  if (!calles.some((c) => c.claveCorta === 'UNO')) {
    expect((await pedir(page, 'POST', '/calles', { nombre: 'Calle Uno', claveCorta: 'UNO' })).estado).toBe(201)
    await page.goto('/')
  }
  // El alta paga diciembre del TAG y, al pasar la privada a cobro por casa, la casa arranca con ese pagado.
  const { nombre } = await altaCobrada(page)
  const tarifa = (await pedir(page, 'GET', '/tarifas/vigente')).cuerpo as Record<string, unknown>
  if (!tarifa.mensualUnidad) {
    const r = await pedir(page, 'POST', '/tarifas', { ...tarifa, id: undefined, vigenteDesde: undefined, mensualUnidad: 60000 })
    expect(r.estado, JSON.stringify(r.cuerpo)).toBe(201)
  }
  const cambio = await pedir(page, 'PATCH', '/configuracion', { modalidadCobro: 'por_unidad' })
  expect(cambio.estado, JSON.stringify(cambio.cuerpo)).toBe(200)
  try {
    await page.goto('/')
    await abrirFicha(page, nombre)
    const titularId = page.url().split('/').at(-1)!
    const { casa } = (await pedir(page, 'GET', `/titulares/${titularId}`)).cuerpo as { casa: { unidadId: string; clave: string; pagadoHasta: string } }
    expect(casa.pagadoHasta).toBe('2026-12')
    const s = await pedir(page, 'POST', `/unidades/${casa.unidadId}/solicitar-suspension`, { motivo: 'Prueba de la 036', reembolso: { montoCentavos: 0, sugeridoCentavos: 0, enLineaCentavos: 0 } })
    expect(s.estado, JSON.stringify(s.cuerpo)).toBe(201)
    await page.goto('/')
    await cambiarA(page, 'caja.sur')
    await abrirFicha(page, nombre)
    await page.getByRole('button', { name: `Reanudar casa ${casa.clave}` }).click()
    expect(await reactivar(page, `Se reanudó la casa ${casa.clave}. Pagada hasta dic 2026.`)).toEqual(['/api/v1/unidades/:id/reanudar'])
    const ficha = await pedir(page, 'GET', `/titulares/${titularId}`)
    expect(ficha.cuerpo!.casa).toMatchObject({ pagadoHasta: '2026-12', suspendido: null })
  } finally {
    // Las demás pruebas cobran por TAG.
    await page.goto('/')
    await cambiarA(page, 'admin.demo', 'Demo Sur')
    expect((await pedir(page, 'PATCH', '/configuracion', { modalidadCobro: 'por_tag' })).estado).toBe(200)
  }
})
