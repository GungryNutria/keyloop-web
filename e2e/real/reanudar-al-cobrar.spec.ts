import { expect, test, type Page } from '@playwright/test'
import { elegirMetodo } from '../metodo'
import { abrirFicha, altaCobrada, cambiarA, entrarComo, importarTitular } from './f1'
import { textoDePdf } from './pdf'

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

/** Suspende como administrador el único TAG del titular. Deja la sesión en la caja. */
async function suspender(page: Page, nombre: string) {
  await abrirFicha(page, nombre)
  const titularId = page.url().split('/').at(-1)!
  const ficha = await pedir(page, 'GET', `/titulares/${titularId}`)
  const { id: tagId, numero: tag } = (ficha.cuerpo!.tags as { id: string; numero: string }[])[0]!
  const r = await pedir(page, 'POST', `/tags/${tagId}/solicitar-suspension`, { motivo: 'Prueba de la 036', reembolso: { montoCentavos: 0, sugeridoCentavos: 0, enLineaCentavos: 0 } })
  expect(r.estado, JSON.stringify(r.cuerpo)).toBe(201)
  // Se pidió por fuera de la pantalla: su caché no lo sabe.
  await page.goto('/')
  return { nombre, tag, tagId, titularId }
}

/** Un proveedor pagado hasta nov 2026 y suspendido desde dic 2026. */
async function suspendido(page: Page) {
  const { nombre } = await importarTitular(page, ['2026-11'])
  return suspender(page, nombre)
}

const tagDe = async (p: Page, titularId: string) => ((await pedir(p, 'GET', `/titulares/${titularId}`)).cuerpo!.tags as object[])[0]

/** Confirma y devuelve el ticket que respondió la API. */
async function cobrar(p: Page) {
  const respuesta = p.waitForResponse((r) => r.url().endsWith('/api/v1/tickets') && r.request().method() === 'POST')
  await confirmar(p).click()
  const r = await respuesta
  const ticket = (await r.json()) as { id: string; renglones: Record<string, unknown>[]; tags: Record<string, unknown>[] }
  expect(r.status(), JSON.stringify(ticket)).toBe(201)
  await expect(p.getByRole('region', { name: 'Qué pasó con cada TAG' })).toContainText('Reactivado')
  return ticket
}

/** El PDF del ticket en sus dos formatos, como texto. */
async function pdfs(p: Page, id: string) {
  const textos: string[] = []
  for (const formato of ['', '?formato=carta']) {
    const r = await p.request.get(`/api/v1/tickets/${id}/pdf${formato}`)
    expect(r.status()).toBe(200)
    textos.push(textoDePdf(await r.body()))
  }
  return textos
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

test('escolar: paga otra vez el ciclo completo, aunque ya lo tuviera pagado', async ({ page }) => {
  test.setTimeout(120_000)
  const { nombre } = await importarTitular(page, ['2027-07'], 'escolar')
  const { tag, titularId } = await suspender(page, nombre)
  await cambiarA(page, 'caja.norte')
  await abrirFicha(page, nombre)
  await page.getByRole('button', { name: `Reanudar el TAG ${tag}` }).click()
  await expect(page.getByRole('dialog').getByRole('note')).toHaveText('Se le cobra otra vez el ciclo escolar completo, aunque ya lo haya pagado.')
  await page.getByRole('dialog').getByRole('button', { name: 'Volver' }).click()
  await irACobrar(page, nombre, tag)
  const tarjeta = page.getByRole('group', { name: `TAG ${tag}`, exact: true })
  await expect(tarjeta.getByRole('note')).toContainText('Paga otra vez el ciclo escolar completo.')
  const fin = await tarjeta.getByLabel('Vigente hasta').inputValue()
  expect(fin).toMatch(/^20\d\d-\d\d-\d\d$/)
  const { cicloEscolar } = (await pedir(page, 'GET', '/tarifas/vigente')).cuerpo as { cicloEscolar: number }
  const ticket = await cobrar(page)
  expect(ticket.renglones).toMatchObject([{ tipo: 'ciclo', numero: tag, vigenteHasta: fin, importeCentavos: cicloEscolar }])
  expect(ticket.tags).toMatchObject([{ reanuda: { desde: '2026-12', pagadoHasta: '2027-07', adeudoPrevio: null } }])
  expect(await tagDe(page, titularId)).toMatchObject({ pagadoHasta: fin.slice(0, 7), suspendido: null })
  for (const texto of await pdfs(page, ticket.id)) {
    expect(texto).toContain(tag)
    expect(texto).not.toContain('adeudo anterior a la suspensión')
  }
})

test('anualidad: reactiva con los 12 meses desde el mes en curso', async ({ page }) => {
  test.setTimeout(120_000)
  // El alta deja pagado diciembre: suspendido desde diciembre, ese mes ya no cuenta y se cobra otra vez.
  await entrarComo(page, 'admin.demo', 'Demo Norte')
  const { nombre } = await altaCobrada(page)
  const { tag, titularId } = await suspender(page, nombre)
  await cambiarA(page, 'caja.norte')
  await irACobrar(page, nombre, tag)
  const tarjeta = page.getByRole('group', { name: `TAG ${tag}`, exact: true })
  await tarjeta.getByRole('button', { name: 'Anualidad' }).click()
  await expect(tarjeta).toContainText('dic 2026 a nov 2027')
  await expect(confirmar(page)).toBeEnabled()
  const ticket = await cobrar(page)
  expect(ticket.renglones).toMatchObject([{ tipo: 'anual', numero: tag, desdeMes: '2026-12', hastaMes: '2027-11', mesesCubiertos: 12 }])
  expect(ticket.tags).toMatchObject([{ reanuda: { desde: '2026-12', pagadoHasta: '2026-12' } }])
  expect(await tagDe(page, titularId)).toMatchObject({ pagadoHasta: '2027-11', suspendido: null })
})

test('adeudo anterior a la suspensión: se cobra junto con el mes en curso y el PDF lo dice', async ({ page }) => {
  test.setTimeout(120_000)
  // Debía desde octubre, pagó noviembre y se suspendió; al anular ese ticket vuelve a deber noviembre, ya suspendido.
  const { nombre } = await importarTitular(page, ['2026-10'])
  await abrirFicha(page, nombre)
  const id = page.url().split('/').at(-1)!
  const tagId = ((await tagDe(page, id)) as { id: string }).id
  const borrador = { titularId: id, metodo: 'efectivo', renglones: [{ tagId, esquema: 'mensual', desde: '2026-11', meses: 1 }] }
  const { totalCentavos } = (await pedir(page, 'POST', '/cobro/vista-previa', borrador)).cuerpo as { totalCentavos: number }
  const pago = await page.evaluate(async (b) => {
    const r = await fetch('/api/v1/tickets', { method: 'POST', headers: { 'Content-Type': 'application/json', 'Idempotency-Key': crypto.randomUUID() }, body: JSON.stringify(b) })
    return { estado: r.status, cuerpo: (await r.json()) as { id: string } }
  }, { ...borrador, totalEsperadoCentavos: totalCentavos })
  expect(pago.estado, JSON.stringify(pago.cuerpo)).toBe(201)
  const { tag, titularId } = await suspender(page, nombre)
  const anulado = await pedir(page, 'POST', `/tickets/${pago.cuerpo.id}/solicitar-anulacion`, { motivo: 'Prueba de la 036' })
  expect(anulado.estado, JSON.stringify(anulado.cuerpo)).toBe(201)

  await cambiarA(page, 'caja.norte')
  await irACobrar(page, nombre, tag)
  await expect(page.getByRole('group', { name: `TAG ${tag}`, exact: true }).getByRole('note')).toContainText('Son 2 meses: nov 2026, que debía desde antes de la suspensión, y dic 2026.')
  const ticket = await cobrar(page)
  expect(ticket.renglones).toMatchObject([{ tipo: 'mensual', desdeMes: '2026-11', hastaMes: '2026-12' }])
  expect(await tagDe(page, titularId)).toMatchObject({ pagadoHasta: '2026-12', suspendido: null })
  for (const texto of await pdfs(page, ticket.id)) expect(texto).toContain('Incluye nov 2026, adeudo anterior a la suspensión.')
})

for (const despues of ['se canceló', 'se volvió a suspender'] as const) {
  test(`pantalla 13: el cajero lee en la API qué pasaría si el TAG ${despues} después de cobrar`, async ({ page }) => {
    test.setTimeout(120_000)
    const { nombre, tag, tagId } = await suspendido(page)
    // El cajero solo abre los tickets que él cobró.
    await cambiarA(page, 'caja.norte')
    await irACobrar(page, nombre, tag)
    const ticket = await cobrar(page)
    await cambiarA(page, 'admin.demo', 'Demo Norte')
    if (despues === 'se canceló') {
      const r = await pedir(page, 'POST', `/tags/${tagId}/estado`, { accion: 'cancelar', motivo: 'Prueba de la 036' })
      expect(r.estado, JSON.stringify(r.cuerpo)).toBeLessThan(300)
    } else await suspender(page, nombre)

    await cambiarA(page, 'caja.norte')
    await page.goto(`/ticket/${ticket.id}`)
    await page.getByRole('button', { name: 'Solicitar anulación' }).click()
    const formulario = page.getByRole('region', { name: /^Solicitar anulación del ticket/ })
    // No «vuelve a quedar suspendido»: cancelado sigue cancelado, y la suspensión nueva no se pisa.
    await expect(formulario.getByRole('list', { name: 'Si se autoriza:' }).getByRole('listitem')).toHaveText([`${tag} regresa a pagado hasta nov 2026`])
    await formulario.getByRole('textbox', { name: 'Motivo (obligatorio)' }).fill('Prueba de la 036')
    await formulario.getByRole('button', { name: 'Solicitar anulación' }).click()
    await expect(page.getByRole('note').filter({ hasText: 'Anulación pendiente' })).toContainText(`Si se autoriza: ${tag} regresa a pagado hasta nov 2026.`)
  })
}
