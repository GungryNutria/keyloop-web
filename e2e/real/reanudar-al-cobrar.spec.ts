import { expect, test, type Page } from '@playwright/test'
import { elegirMetodo } from '../metodo'
import { abrirFicha, cambiarA, entrarComo, importarTitular } from './f1'

// Spec 036 contra la API real con F1 (hoy, 5 dic 2026): reanudar solo surte efecto al confirmar el ticket. Cada prueba importa su titular, lo
// suspende como administrador y cobra como cajero. La de anular necesita la T3 de la API; sin ella se salta sola.

const MOTIVO = 'Regresó a la privada'
const confirmar = (p: Page) => p.getByRole('button', { name: /^Confirmar/ })
const fila = (p: Page, tag: string) => p.getByRole('table', { name: 'TAGs del titular' }).getByRole('row', { name: new RegExp(tag) })

/** Llama a la API con la sesión de la página. */
const pedir = (p: Page, metodo: string, ruta: string, cuerpo?: unknown) => p.evaluate(async ([m, r, c]) => {
  const x = await fetch(`/api/v1${r}`, { method: m as string, headers: { 'Content-Type': 'application/json' }, ...(c ? { body: JSON.stringify(c) } : {}) })
  return { estado: x.status, cuerpo: (await x.json().catch(() => null)) as Record<string, unknown> | null }
}, [metodo, ruta, cuerpo] as const)

/** Un proveedor pagado hasta nov 2026 y suspendido desde dic 2026. Deja la sesión en su ficha, como administrador. */
async function suspendido(page: Page) {
  const { nombre, tags } = await importarTitular(page, ['2026-11'])
  await abrirFicha(page, nombre)
  const titularId = page.url().split('/').at(-1)!
  const ficha = await pedir(page, 'GET', `/titulares/${titularId}`)
  const tagId = (ficha.cuerpo!.tags as { id: string }[])[0]!.id
  const r = await pedir(page, 'POST', `/tags/${tagId}/solicitar-suspension`, { motivo: 'Prueba de la 036', reembolso: { montoCentavos: 0, sugeridoCentavos: 0, enLineaCentavos: 0 } })
  expect(r.estado, JSON.stringify(r.cuerpo)).toBe(201)
  // Se pidió por fuera de la pantalla: su caché no lo sabe.
  await page.goto('/')
  return { nombre, tag: tags[0]!, tagId, titularId }
}

async function irACobrar(p: Page, nombre: string, tag: string) {
  await abrirFicha(p, nombre)
  await expect(fila(p, tag)).toContainText('Suspendido desde dic 2026')
  await p.getByRole('button', { name: `Reanudar el TAG ${tag}` }).click()
  await p.getByRole('dialog').getByRole('textbox', { name: 'Motivo (obligatorio)' }).fill(MOTIVO)
  await p.getByRole('button', { name: 'Ir a cobrar' }).click()
  await expect(p.getByRole('group', { name: `TAG ${tag}`, exact: true }).getByRole('note')).toContainText('Se reactiva al confirmar.')
  await elegirMetodo(p)
  await expect(confirmar(p)).toBeEnabled()
}

test('el cajero sale sin cobrar y no cambia nada; al confirmar se reactiva; directo no puede', async ({ page }) => {
  test.setTimeout(120_000)
  const { nombre, tag, tagId, titularId } = await suspendido(page)
  await cambiarA(page, 'caja.norte')
  await irACobrar(page, nombre, tag)
  await page.reload()
  await expect(page.getByRole('group', { name: `TAG ${tag}`, exact: true }).getByRole('note')).toContainText('Se reactiva al confirmar.')
  await page.getByRole('button', { name: /^Cancelar/ }).click()
  await expect(fila(page, tag)).toContainText('Suspendido desde dic 2026')
  expect((await pedir(page, 'POST', `/tags/${tagId}/estado`, { accion: 'reanudar', motivo: MOTIVO })).estado).toBe(403)

  await irACobrar(page, nombre, tag)
  await confirmar(page).click()
  await expect(page.getByRole('heading', { name: /^Folio \d+/ })).toBeVisible()
  const paso = page.getByRole('region', { name: 'Qué pasó con cada TAG' })
  await expect(paso).toContainText(`${tag} · Reactivado`)
  await expect(paso).toContainText('Estaba suspendido desde dic 2026 · entra en la siguiente carga')
  const ficha = await pedir(page, 'GET', `/titulares/${titularId}`)
  expect((ficha.cuerpo!.tags as object[])[0]).toMatchObject({ pagadoHasta: '2026-12', suspendido: null })
})

test('dos cajas a la vez: un ticket; la segunda ve que ya se había reactivado y actualiza el cobro', async ({ page, browser }) => {
  test.setTimeout(120_000)
  const { nombre, tag } = await suspendido(page)
  await cambiarA(page, 'caja.norte')
  const contexto = await browser.newContext({ baseURL: test.info().project.use.baseURL })
  const otra = await contexto.newPage()
  await entrarComo(otra, 'super.norte')
  await irACobrar(page, nombre, tag)
  await irACobrar(otra, nombre, tag)
  await confirmar(otra).click()
  await expect(otra.getByRole('heading', { name: /^Folio \d+/ })).toBeVisible()
  await contexto.close()

  const respuesta = page.waitForResponse((r) => r.url().endsWith('/api/v1/tickets') && r.request().method() === 'POST')
  await confirmar(page).click()
  const r = await respuesta
  expect([r.status(), ((await r.json()) as { codigo?: string }).codigo]).toEqual([409, 'YA_REANUDADO'])
  await expect(page.getByRole('alert')).toContainText(`El TAG ${tag} ya se había reactivado. Este cobro no se hizo.`)
  await expect(confirmar(page)).toBeDisabled()
  const boton = page.getByRole('button', { name: 'Actualizar el cobro' })
  await expect(boton).toBeFocused()
  await boton.click()
  const tarjeta = page.getByRole('group', { name: `TAG ${tag}`, exact: true })
  await expect(tarjeta).toContainText('ene 2027')
  await expect(tarjeta.getByRole('note')).toHaveCount(0)
})

test('un descuento que deja el mes en $0.00 no reactiva', async ({ page }) => {
  test.setTimeout(120_000)
  const { nombre, tag } = await suspendido(page)
  await cambiarA(page, 'caja.norte')
  await irACobrar(page, nombre, tag)
  const total = (await page.getByRole('status', { name: /^Total \$/ }).getAttribute('aria-label'))!.replace(/[^\d.]/g, '')
  await page.getByRole('button', { name: /^Agregar descuento/ }).click()
  const dialogo = page.getByRole('dialog')
  await dialogo.getByLabel('Monto del descuento').fill(total)
  await dialogo.getByLabel('Justificación (obligatoria)').fill('Prueba de la 036')
  await dialogo.getByRole('button', { name: 'Aplicar descuento' }).click()
  await expect(dialogo.getByRole('alert')).toHaveText(`El descuento deja en $0.00 el mes del TAG ${tag} y así no se puede reactivar. Baja el descuento.`)
})

test('anular el ticket lo deja suspendido otra vez (T3)', async ({ page }) => {
  test.setTimeout(120_000)
  const { nombre, tag, titularId } = await suspendido(page)
  await irACobrar(page, nombre, tag)
  await confirmar(page).click()
  await expect(page.getByRole('heading', { name: /^Folio \d+/ })).toBeVisible()
  const ticketId = page.url().split('/').at(-1)!
  const previa = await pedir(page, 'GET', `/tickets/${ticketId}/regresos`)
  test.skip(!previa.cuerpo || !('regresoCasa' in previa.cuerpo), 'La API todavía no tiene la T3 de la spec 036.')
  await page.getByRole('button', { name: 'Anular ticket' }).click()
  const formulario = page.getByRole('region', { name: /^Anular el ticket/ })
  await expect(formulario.getByRole('listitem')).toHaveText([`${tag} vuelve a quedar suspendido desde dic 2026`])
  await formulario.getByRole('textbox', { name: 'Motivo (obligatorio)' }).fill('Prueba de la 036')
  await formulario.getByRole('button', { name: 'Anular ticket' }).click()
  await expect(page.getByText(`El TAG ${tag} quedó suspendido.`)).toBeVisible()
  await expect(page.getByText('Reactivado')).toHaveCount(0)
  const ficha = await pedir(page, 'GET', `/titulares/${titularId}`)
  expect((ficha.cuerpo!.tags as object[])[0]).toMatchObject({ pagadoHasta: '2026-11', suspendido: { desde: '2026-12', vigente: true } })
})
