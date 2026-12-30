import AxeBuilder from '@axe-core/playwright'
import { expect, test, type Page } from '@playwright/test'
import { ApiFalsa, CONTRASENA } from './api-falsa'

// Spec 036, mes en curso ya pagado (docs/diseno/036-mes-pagado): con `suspendido.pagadoAlReanudar` los tres roles reactivan desde el diálogo,
// sin ticket. API simulada y datos ficticios; hoy es 24 dic 2026. Sin ese campo todo sigue igual: ver reanudar-al-cobrar.spec.
// Con CAPTURAS_036=<carpeta> guarda cada pantalla a 1366 y 360 px.

const MOTIVO = 'Regresó a la privada'
const RUTA = /POST .*\/reanudar$/
const FICHAS = /GET .*\/(titulares|unidades)\/[^/]+$/
type Que = 'tag' | 'casa'

async function escena(page: Page, que: Que, { usuario = 'caja.norte', ancho = 1366, pagadoHasta = '2026-12' } = {}) {
  await page.setViewportSize({ width: ancho, height: ancho === 360 ? 740 : 768 })
  const api = new ApiFalsa()
  api.hoyPrivada = '2026-12-24'
  api.cobranza = { mesesGracia: 0, diasAviso: 5, diaInicioPeriodo: 1, diasParaPagar: 24 }
  api.solicitudesPendientes = 0
  api.deudaDePropuesta = []
  api.api036 = true
  const suspendido = { desde: '2026-12', vigente: true, adeudoPrevio: null, pagadoHasta, pagadoAlReanudar: '2026-12' }
  if (que === 'casa') Object.assign(api, { modalidad: 'por_unidad', pagadoCasa: pagadoHasta, suspendidoCasa: suspendido })
  else Object.assign(primerTag(api), { pagadoHasta, estadoCobranza: 'OK', suspension: null, mesesAtraso: 0, suspendido })
  await api.instalar(page)
  await page.goto('/entrar')
  await page.getByLabel('Usuario').fill(usuario)
  await page.getByLabel('Contraseña').fill(CONTRASENA)
  await page.getByRole('button', { name: /^Entrar/ }).click()
  await page.waitForURL((u) => u.pathname !== '/entrar')
  if (usuario === 'admin.demo') api.activa = 'norte'
  return api
}

const primerTag = (api: ApiFalsa) => (api.titulares.get('maria')!.tags as Record<string, unknown>[])[0]!
const boton = (p: Page, que: Que) => p.getByRole('button', { name: que === 'casa' ? 'Reanudar casa UNO-A-101' : 'Reanudar el TAG 10000001', exact: true })
const dialogo = (p: Page, que: Que = 'tag') => p.getByRole('dialog', { name: que === 'casa' ? 'Reanudar la casa UNO-A-101' : 'Reanudar el TAG 10000001', exact: true })
const motivo = (p: Page) => p.getByRole('dialog').getByRole('textbox', { name: 'Motivo (obligatorio)' })
const accion = (p: Page, nombre = 'Reanudar') => p.getByRole('dialog').getByRole('button', { name: nombre, exact: true })
const enElTituloDeTags = (p: Page) => expect.poll(() => p.evaluate(() => document.activeElement?.id)).toBe('sec-tags')

async function abrir(page: Page, que: Que = 'tag', ruta = '/titular/maria') {
  await page.goto(ruta)
  await boton(page, que).click()
  await expect(dialogo(page, que)).toBeVisible()
  await expect(motivo(page)).toBeFocused()
}

/** Sin desborde ni violaciones graves, ya sin animaciones. */
async function revisar(page: Page, nombre: string) {
  await expect.poll(() => page.evaluate(() => document.getAnimations().some((a) => a instanceof CSSTransition && a.playState === 'running'))).toBe(false)
  expect(await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth), `${nombre} desborda`).toBeLessThanOrEqual(0)
  // «Abrir menú» ya falla `label-content-name-mismatch` a 360 px en cualquier pantalla (previo; ver cierre.spec).
  const r = await new AxeBuilder({ page }).exclude('[aria-label^="Abrir menú"]').analyze()
  expect(r.violations.filter((v) => v.impact === 'serious' || v.impact === 'critical'), JSON.stringify(r.violations.map((v) => v.id))).toEqual([])
  if (process.env.CAPTURAS_036) await page.screenshot({ path: `${process.env.CAPTURAS_036}/${nombre}-${page.viewportSize()!.width}.png` })
}

/** Detiene el envío hasta que se suelte. */
async function detener(page: Page) {
  let soltar = () => {}
  const puerta = new Promise<void>((listo) => { soltar = listo })
  await page.route('**/api/v1/*/*/reanudar', async (r) => { await puerta; await r.fallback() })
  return () => soltar()
}

for (const ancho of [1366, 360]) {
  test.describe(`a ${ancho} px`, () => {
    test('01, 04 y 06 · TAG: el cajero reactiva sin cobrar; doble clic y Enter mandan uno solo', async ({ page }) => {
      const api = await escena(page, 'tag', { ancho })
      await abrir(page)
      await expect(dialogo(page)).toContainText('Ya tiene pagado dic 2026: no se le cobra. Se reactiva al darle Reanudar.')
      await expect(dialogo(page).getByRole('note')).toHaveText('Queda pagado hasta dic 2026. Entra en la siguiente carga al panel.')
      await expect(accion(page)).toBeDisabled()
      await page.keyboard.press('Escape')
      await expect(page.getByRole('dialog')).toHaveCount(0)
      await expect(boton(page, 'tag')).toBeFocused()
      expect(api.reanudados).toEqual([])

      await boton(page, 'tag').click()
      await motivo(page).fill(MOTIVO)
      await revisar(page, '01-tag')
      const soltar = await detener(page)
      await accion(page).dblclick()
      const enviando = accion(page, 'Reanudando…')
      await expect(enviando).toHaveAttribute('aria-disabled', 'true')
      await expect(enviando).toBeFocused()
      await page.keyboard.press('Enter')
      await page.keyboard.press('Escape')
      await page.mouse.click(5, 5)
      await expect(accion(page, 'Volver')).toBeDisabled()
      await expect(dialogo(page)).toBeVisible()
      await revisar(page, '06-enviando')
      soltar()
      await expect(page.getByText('Se reanudó el TAG 10000001. Pagado hasta dic 2026.', { exact: true })).toBeVisible()
      await expect(page.getByRole('dialog')).toHaveCount(0)
      await enElTituloDeTags(page)
      await expect(boton(page, 'tag')).toHaveCount(0)
      await revisar(page, '04-reanudado')
      expect(api.reanudados).toEqual([{ id: 'tm1', cuerpo: { motivo: MOTIVO } }])
      expect([api.estadosDeTag, api.tickets]).toEqual([[], []])
      await expect(page).toHaveURL(/\/titular\/maria$/)
    })

    test('02 y 05 · casa: se reactiva con sus TAGs desde la ficha y desde la unidad', async ({ page }) => {
      const api = await escena(page, 'casa', { ancho })
      for (const ruta of ['/titular/maria', '/unidad/u101']) {
        Object.assign(api, { suspendidoCasa: { desde: '2026-12', vigente: true, adeudoPrevio: null, pagadoHasta: '2026-12', pagadoAlReanudar: '2026-12' }, reanudados: [] })
        await abrir(page, 'casa', ruta)
        await expect(dialogo(page, 'casa')).toContainText('Ya tiene pagado dic 2026: no se le cobra. Se reactiva con sus 3 TAGs al darle Reanudar.')
        await expect(dialogo(page, 'casa').getByRole('note')).toHaveText('Queda pagada hasta dic 2026. Sus 3 TAGs entran en la siguiente carga al panel.')
        await motivo(page).fill(MOTIVO)
        await revisar(page, '02-casa')
        await accion(page).click()
        await expect(page.getByText('Se reanudó la casa UNO-A-101. Pagada hasta dic 2026.', { exact: true })).toBeVisible()
        await expect(page.getByRole('dialog')).toHaveCount(0)
        await expect.poll(() => page.evaluate(() => document.activeElement?.id)).toBe(ruta.startsWith('/unidad') ? 'cuota-casa-u101' : 'sec-tags')
        await revisar(page, '05-casa-reanudada')
        expect(api.reanudados).toEqual([{ id: 'u101', cuerpo: { motivo: MOTIVO } }])
        expect([api.estadosDeCasa, api.tickets]).toEqual([[], []])
      }
    })

    test('03 · lo pagado por adelantado se pierde, y el aviso final lo dice', async ({ page }) => {
      const api = await escena(page, 'tag', { ancho, pagadoHasta: '2027-11' })
      await abrir(page)
      await expect(dialogo(page).getByRole('note')).toHaveText('Los meses que pagó por adelantado (ene–nov 2027) ya no valen. Queda pagado hasta dic 2026. Desde ene 2027 se le vuelve a cobrar.')
      await motivo(page).fill(MOTIVO)
      await revisar(page, '03-adelantado')
      await accion(page).click()
      await expect(page.getByText('Se reanudó el TAG 10000001. Pagado hasta dic 2026. Desde ene 2027 se le vuelve a cobrar.', { exact: true })).toBeVisible()
      expect(primerTag(api).pagadoHasta).toBe('2026-12')
    })

    for (const que of ['tag', 'casa'] as const) {
      test(`07 · otra caja ya reactivó (${que}): lo dice sin afirmar que fue este envío`, async ({ page }) => {
        const api = await escena(page, que, { ancho })
        await abrir(page, que)
        await motivo(page).fill(MOTIVO)
        if (que === 'casa') api.suspendidoCasa = null
        else primerTag(api).suspendido = null
        await accion(page).click()
        await expect(page.getByText(que === 'casa' ? 'La casa UNO-A-101 ya se había reactivado. Pagada hasta dic 2026.' : 'El TAG 10000001 ya se había reactivado. Pagado hasta dic 2026.', { exact: true })).toBeVisible()
        await expect(page.getByText('Se reanudó')).toHaveCount(0)
        await expect(page.getByRole('dialog')).toHaveCount(0)
        await enElTituloDeTags(page)
        await revisar(page, `07-ya-reactivado-${que}`)
        expect(api.reanudados).toHaveLength(1)
      })

      test(`08 · ya no está pagado (${que}): el mismo diálogo lleva al cobro con el motivo`, async ({ page }) => {
        const api = await escena(page, que, { ancho })
        await abrir(page, que)
        await motivo(page).fill(MOTIVO)
        // Cambió el mes con el diálogo abierto.
        api.hoyPrivada = '2027-01-01'
        const suspendido = { desde: '2026-12', vigente: true, adeudoPrevio: null, pagadoHasta: '2026-12', pagadoAlReanudar: null }
        if (que === 'casa') api.suspendidoCasa = suspendido
        else primerTag(api).suspendido = suspendido
        await accion(page).focus()
        await page.keyboard.press('Enter')
        await expect(dialogo(page, que).getByRole('alert')).toHaveText('No se reactivó.Falta pagar ene 2027: se reactiva al cobrarlo.')
        await expect(dialogo(page, que)).toContainText(`Sigue ${que === 'casa' ? 'suspendida' : 'suspendido'} hasta que confirmes el cobro.`)
        await expect(dialogo(page, que).getByRole('note')).toContainText('Se le cobra desde ene 2027, el mes en curso.')
        await expect(motivo(page)).toHaveValue(MOTIVO)
        await expect(accion(page, 'Ir a cobrar')).toBeFocused()
        await revisar(page, `08-falta-pagar-${que}`)
        await page.keyboard.press('Enter')
        await expect(page).toHaveURL(/\/titular\/maria\/cobrar$/)
        // En el historial va solo la referencia; el motivo, en lo guardado de quien está en la caja.
        const [enElHistorial, guardado] = await page.evaluate(() => {
          const usr = (history.state as { usr: { ref: string } }).usr
          return [Object.keys(usr), Object.entries(sessionStorage).find(([k]) => k.endsWith(usr.ref))?.[1] ?? 'null'] as const
        })
        expect(enElHistorial).toEqual(['ref'])
        expect((JSON.parse(guardado) as { borrador: unknown }).borrador).toEqual({ reanudar: que === 'casa' ? { casa: true, motivo: MOTIVO } : { tagId: 'tm1', motivo: MOTIVO } })
        await expect(page.getByRole('note').filter({ hasText: 'Se reactiva al confirmar.' })).toBeVisible()
        expect(api.reanudados).toHaveLength(1)
      })

      test(`09 · se perdió la respuesta (${que}): relee, dice cómo quedó y no manda otra vez`, async ({ page }) => {
        const api = await escena(page, que, { ancho })
        await abrir(page, que)
        await motivo(page).fill(MOTIVO)
        api.pierdeRespuesta = RUTA
        api.sinRed = FICHAS
        await accion(page).click()
        await expect(page.getByRole('dialog').getByRole('alert')).toHaveText('No se pudo conectar con el servidor.Revisa la conexión y reintenta. No se reactivará dos veces.')
        await expect(accion(page, 'Reintentar')).toBeFocused()
        await revisar(page, `09-sin-respuesta-${que}`)
        api.pierdeRespuesta = null
        api.sinRed = null
        await page.evaluate(() => window.dispatchEvent(new Event('online')))
        await expect(page.getByText(que === 'casa' ? 'Se reanudó la casa UNO-A-101. Pagada hasta dic 2026.' : 'Se reanudó el TAG 10000001. Pagado hasta dic 2026.', { exact: true })).toBeVisible()
        await enElTituloDeTags(page)
        expect(api.reanudados).toHaveLength(1)
      })
    }
  })
}

test('09 · si no se guardó, «Reintentar» relee y manda uno', async ({ page }) => {
  const api = await escena(page, 'tag')
  await abrir(page)
  await motivo(page).fill(MOTIVO)
  api.sinRed = new RegExp(`${RUTA.source}|${FICHAS.source}`)
  await accion(page).click()
  await expect(accion(page, 'Reintentar')).toBeVisible()
  expect(api.reanudados).toEqual([])
  api.sinRed = null
  await accion(page, 'Reintentar').click()
  await expect(page.getByText('Se reanudó el TAG 10000001. Pagado hasta dic 2026.', { exact: true })).toBeVisible()
  expect(api.reanudados).toEqual([{ id: 'tm1', cuerpo: { motivo: MOTIVO } }])
})

test('09 · si mientras tanto lo cancelaron, no dice que se reanudó', async ({ page }) => {
  const api = await escena(page, 'tag')
  await abrir(page)
  await motivo(page).fill(MOTIVO)
  api.sinRed = new RegExp(`${RUTA.source}|${FICHAS.source}`)
  await accion(page).click()
  await expect(accion(page, 'Reintentar')).toBeVisible()
  Object.assign(primerTag(api), { estadoAdmin: 'cancelado', suspendido: null })
  const leida = page.waitForResponse((r) => r.url().endsWith('/titulares/maria'))
  api.sinRed = RUTA
  await page.evaluate(() => window.dispatchEvent(new Event('online')))
  await leida
  await expect(accion(page, 'Reintentar')).toBeVisible()
  await expect(page.getByText('Se reanudó')).toHaveCount(0)
})

test('08 · si no se puede releer, lleva al cobro sin decir qué meses', async ({ page }) => {
  const api = await escena(page, 'tag')
  await abrir(page)
  await motivo(page).fill(MOTIVO)
  primerTag(api).suspendido = { desde: '2026-12', vigente: true, adeudoPrevio: null, pagadoHasta: '2026-12', pagadoAlReanudar: null }
  api.sinRed = FICHAS
  await accion(page).click()
  await expect(dialogo(page).getByRole('alert')).toHaveText('No se reactivó.Falta pagar el mes en curso: se reactiva al cobrarlo.')
  await expect(dialogo(page).getByRole('note')).toHaveCount(0)
  await expect(motivo(page)).toHaveValue(MOTIVO)
  await expect(accion(page, 'Ir a cobrar')).toBeEnabled()
})

test('otro rechazo de la API sale en el diálogo y el motivo se queda', async ({ page }) => {
  await escena(page, 'tag')
  await abrir(page)
  await motivo(page).fill(MOTIVO)
  await page.route('**/api/v1/tags/*/reanudar', (r) => r.fulfill({ status: 422, contentType: 'application/json', body: JSON.stringify({ codigo: 'TRANSICION_INVALIDA', mensaje: 'El TAG está cancelado.' }) }))
  await accion(page).click()
  await expect(dialogo(page).getByRole('alert')).toHaveText('No se reactivó.El TAG está cancelado.')
  await expect(motivo(page)).toHaveValue(MOTIVO)
  await expect(accion(page)).toBeFocused()
})

test('casa: mientras no se lee la unidad, no cuenta los TAGs', async ({ page }) => {
  const api = await escena(page, 'casa')
  api.sinRed = /GET .*\/unidades\/[^/]+$/
  await abrir(page, 'casa')
  await expect(dialogo(page, 'casa')).toContainText('Se reactiva con sus TAGs al darle Reanudar.')
  await expect(dialogo(page, 'casa').getByRole('note')).toHaveText('Queda pagada hasta dic 2026. Sus TAGs entran en la siguiente carga al panel.')
})

for (const usuario of ['super.norte', 'admin.demo']) {
  test(`${usuario} reactiva igual, sin pasar por el cobro`, async ({ page }) => {
    const api = await escena(page, 'tag', { usuario })
    await abrir(page)
    await motivo(page).fill(MOTIVO)
    await accion(page).click()
    await expect(page.getByText('Se reanudó el TAG 10000001. Pagado hasta dic 2026.', { exact: true })).toBeVisible()
    expect([api.reanudados.length, api.estadosDeTag, api.tickets]).toEqual([1, [], []])
  })
}
