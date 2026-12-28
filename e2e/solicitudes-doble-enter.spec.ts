import { expect, test, type Locator, type Page } from '@playwright/test'
import { ApiFalsa, CONTRASENA } from './api-falsa'

// Una pulsación o un clic nunca resuelve una solicitud distinta de la que se eligió: al aprobar la primera, la lista se recorre y la
// siguiente queda bajo el foco y bajo el cursor. API simulada y datos ficticios; se cuentan las peticiones que salen y a qué id.

const APROBAR = /^Aprobar/
/** Las tres pendientes, de la más antigua a la más nueva: así las muestra la bandeja. */
const [A, B, C] = ['ss-1', 'ss-2', 'ss-3'] as const

interface Escenario { api: ApiFalsa; salieron: string[]; detalle: Locator; bandeja: Locator; lista: Locator }

/** El motivo está cerrado hasta que se pide rechazar. */
const rechazar = (e: { detalle: Locator }) => e.detalle.getByRole('button', { name: /^Rechazar/ }).click()
async function abrir(page: Page, { usuario = 'super.norte', demora = 0, ids = [A, B, C] as string[] } = {}): Promise<Escenario> {
  const api = new ApiFalsa()
  api.solicitudesPendientes = 0
  // La API entrega de la más nueva a la más antigua.
  api.suspensiones = [...ids].reverse().map((id) => ({
    id, tagId: `t-${id}`, tagNumero: `9000000${id.slice(-1)}`, titularId: 'maria', titularNombre: 'María Ejemplo', pagadoHasta: '2027-03', motivo: 'Prueba', por: { id: 'u1', nombre: 'caja.norte' },
    en: '2026-12-05T16:00:00.000Z', estado: 'pendiente', resueltaPor: null, motivoRechazo: null, reembolso: null,
  }))
  for (const x of api.suspensiones) {
    api.sugeridos[x.tagId] = {
      desde: '2027-01', hasta: '2027-03', meses: 3, mesesSinTicket: 0, centavos: 27000, cajaCentavos: 27000, enLineaCentavos: 0,
      desglose: [{ ticketId: 't0', folio: 100, en: '2026-10-05T16:00:00.000Z', tipo: 'mensual', desde: '2027-01', hasta: '2027-03', meses: 3, porMesCentavos: 9000, subtotalCentavos: 27000, metodo: 'efectivo', retenido: false, motivoRetenido: null }],
    }
  }
  await api.instalar(page)
  if (demora) await page.route('**/api/v1/solicitudes/*/aprobar', async (r) => { await new Promise((ok) => setTimeout(ok, demora)); await r.fallback() })
  const salieron: string[] = []
  page.on('request', (r) => {
    const m = /\/solicitudes\/([^/]+)\/(aprobar|rechazar)$/.exec(new URL(r.url()).pathname)
    if (m) salieron.push(`${m[2]} ${m[1]}`)
  })
  // El cliente de la API se queda con `fetch` al cargar: se envuelve antes (`medir`).
  await page.addInitScript(() => {
    const original = window.fetch
    window.fetch = (...a) => {
      if (a[0] instanceof Request && /\/(aprobar|rechazar)$/.test(new URL(a[0].url).pathname)) (window as unknown as { __alResolver?: () => void }).__alResolver?.()
      return original(...a)
    }
  })
  await page.goto('/entrar')
  await page.getByLabel('Usuario').fill(usuario)
  await page.getByLabel('Contraseña').fill(CONTRASENA)
  await page.getByRole('button', { name: /^Entrar/ }).click()
  if (usuario === 'admin.demo') await page.getByRole('button', { name: 'Entrar a Demo Norte' }).click()
  await expect(page).toHaveURL('/')
  await page.goto('/solicitudes')
  const e = {
    api, salieron, detalle: page.getByRole('region', { name: 'Detalle de la solicitud' }), bandeja: page.getByRole('group', { name: 'Por autorizar' }),
    lista: page.getByRole('listbox', { name: 'Solicitudes pendientes' }),
  }
  if (ids.length) await expect(e.lista.getByRole('option')).toHaveCount(ids.length)
  // Más que la espera al abrir: aquí se prueba lo que pasa después.
  await page.waitForTimeout(600)
  return e
}

/** Pasa el tiempo suficiente para que saliera cualquier petición de más. */
async function soloSalio(page: Page, e: Escenario, esperado: string[]) {
  await page.waitForTimeout(700)
  expect(e.salieron).toEqual(esperado)
}

/**
 * Mide dentro de la página, con el reloj de los eventos: cuándo se pulsó, cuándo cambió lo que se muestra y cuándo se pintó, y qué
 * pulsación mandó cada resolución. `congela` la traba ese tiempo justo después de cada cambio, antes de pintar.
 */
async function medir(page: Page, e: Escenario, congela = 0, nombre: string | RegExp = APROBAR) {
  await page.setViewportSize({ width: 1366, height: 1600 })
  const boton = e.detalle.getByRole('button', { name: nombre })
  await boton.scrollIntoViewIfNeeded()
  await boton.focus()
  const caja = (await boton.boundingBox())!
  const punto = { x: Math.round(caja.x + 20), y: Math.round(caja.y + caja.height / 2) }
  await page.evaluate(({ congela, punto }) => {
    const m = { clics: [] as number[], hora: 0, fuera: 0, pintados: [] as number[], envios: [] as { clic: number; pintado: number | null }[], pendiente: false }
    ;(window as unknown as { __m: typeof m }).__m = m
    const titulo = () => document.querySelector('section[aria-label="Detalle de la solicitud"] h2')?.textContent ?? ''
    const anotar = (ev: Event) => {
      if (!ev.isTrusted) return
      m.clics.push(ev.timeStamp)
      m.hora = ev.timeStamp
      // El botón, o su lugar mientras está deshabilitado: el clic no cayó fuera por un desplazamiento.
      if (ev instanceof MouseEvent) {
        const cae = Array.from(document.querySelectorAll('section[aria-label="Detalle de la solicitud"] button')).some((b) => { const r = b.getBoundingClientRect(); return punto.x >= r.x && punto.x <= r.right && punto.y >= r.y && punto.y <= r.bottom })
        if (!cae && titulo()) m.fuera++
      }
    }
    // `pointerdown`: un botón deshabilitado no recibe `click`.
    window.addEventListener('pointerdown', anotar, true)
    window.addEventListener('keydown', anotar, true)
    // La hora con la que decide la app es la del `click`, unos milisegundos después.
    window.addEventListener('click', (ev) => { if (ev.isTrusted) m.hora = ev.timeStamp }, true)
    let antes = titulo()
    new MutationObserver(() => {
      if (titulo() === antes) return
      antes = titulo()
      m.pendiente = true
      requestAnimationFrame(() => setTimeout(() => { m.pintados.push(new Event('x').timeStamp); m.pendiente = false }, 0))
      const fin = performance.now() + congela
      while (performance.now() < fin);
    }).observe(document, { subtree: true, childList: true, characterData: true })
    ;(window as unknown as { __alResolver: () => void }).__alResolver = () => m.envios.push({ clic: m.hora, pintado: m.pendiente ? Infinity : m.pintados.at(-1) ?? null })
  }, { congela, punto })
  const cdp = await page.context().newCDPSession(page)
  return {
    /** A ritmo fijo, sin esperar a que la página atienda cada una: el ritmo es el de la mano. */
    pulsar: async (con: 'clics' | 'Enter', n: number, cada: number) => {
      const enviados: Promise<unknown>[] = []
      const inicio = Date.now()
      for (let i = 0; i < n; i++) {
        await new Promise((ok) => setTimeout(ok, Math.max(0, inicio + i * cada - Date.now())))
        if (con === 'clics') for (const type of ['mousePressed', 'mouseReleased'] as const) enviados.push(cdp.send('Input.dispatchMouseEvent', { type, ...punto, button: 'left', clickCount: 1 }))
        else for (const type of ['keyDown', 'keyUp'] as const) enviados.push(cdp.send('Input.dispatchKeyEvent', { type, key: 'Enter', code: 'Enter', windowsVirtualKeyCode: 13, ...(type === 'keyDown' ? { text: '\r' } : {}) }))
      }
      await Promise.all(enviados)
      await page.waitForTimeout(1_000)
    },
    /** Pase lo que pase con el equipo: toda resolución salió de una pulsación hecha 500 ms o más después de pintarse lo que resolvió. */
    comprobar: async (fuera = 0) => {
      const m = await page.evaluate(() => {
        const x = (window as unknown as { __m: { clics: number[]; fuera: number; pintados: number[]; envios: { clic: number; pintado: number | null }[] } }).__m
        return { ...x, envios: x.envios.map((v) => ({ ...v, espera: v.pintado === null ? null : v.clic - v.pintado })) }
      })
      expect(m.fuera, 'clics fuera del botón').toBe(fuera)
      expect(m.envios.length).toBeGreaterThan(0)
      for (const v of m.envios.slice(1)) expect(v.espera, JSON.stringify(m)).toBeGreaterThanOrEqual(500)
      return m
    },
  }
}

test.describe('Solicitudes · Por autorizar: una pulsación, una solicitud', () => {
  for (const ms of [100, 250, 600]) {
    test(`dos Enter en Aprobar separados ${ms} ms aprueban solo la primera`, async ({ page }) => {
      const e = await abrir(page)
      await e.detalle.getByRole('button', { name: APROBAR }).focus()
      await page.keyboard.press('Enter')
      await page.waitForTimeout(ms)
      await page.keyboard.press('Enter')
      await soloSalio(page, e, [`aprobar ${A}`])
      await expect(e.lista.getByRole('option')).toHaveCount(2)
      await expect(e.bandeja).toBeFocused()
    })
  }

  test('dos Enter en la lista, a 250 ms, aprueban solo la primera (administrador)', async ({ page }) => {
    const e = await abrir(page, { usuario: 'admin.demo' })
    await expect(e.lista).toBeFocused()
    await page.keyboard.press('Enter')
    await page.waitForTimeout(250)
    await page.keyboard.press('Enter')
    await soloSalio(page, e, [`aprobar ${A}`])
  })

  test('al volver a «Por autorizar» con la lista ya leída, Enter aprueba exactamente una', async ({ page }) => {
    const e = await abrir(page)
    await page.getByRole('tab', { name: 'Mis solicitudes' }).click()
    await expect(e.lista).toHaveCount(0)
    await page.getByRole('tab', { name: 'Por autorizar' }).click()
    await expect(e.lista).toBeFocused()
    await page.waitForTimeout(1_500)
    await page.keyboard.press('Enter')
    await soloSalio(page, e, [`aprobar ${A}`])
  })

  test('dos Enter con la API lenta: la respuesta llega entre los dos', async ({ page }) => {
    const e = await abrir(page, { demora: 200 })
    await e.detalle.getByRole('button', { name: APROBAR }).focus()
    await page.keyboard.press('Enter')
    await page.waitForTimeout(260)
    await page.keyboard.press('Enter')
    await soloSalio(page, e, [`aprobar ${A}`])
  })

  // Los dos llegan antes del repintado: ni `disabled` ni `isPending` alcanzan a frenar el segundo, que diría que ya la resolvió alguien más.
  test('dos clics seguidos mandan una sola resolución, al aprobar y al rechazar', async ({ page }) => {
    const e = await abrir(page)
    await e.detalle.getByRole('button', { name: APROBAR }).evaluate((b: HTMLElement) => { b.click(); b.click() })
    await soloSalio(page, e, [`aprobar ${A}`])
    await expect(page.getByRole('alert')).toHaveCount(0)
    await expect(e.lista.getByRole('option')).toHaveCount(2)
    await rechazar(e)
    await e.detalle.getByLabel('Rechazar siempre pide motivo').fill('Prueba')
    await e.detalle.getByRole('button', { name: 'Confirmar rechazo' }).evaluate((b: HTMLElement) => { b.click(); b.click() })
    await soloSalio(page, e, [`aprobar ${A}`, `rechazar ${B}`])
  })

  for (const accion of ['aprobar', 'rechazar'] as const) {
    test(`${accion} sin red falla en el momento y no sale solo al volver la conexión`, async ({ page }) => {
      const e = await abrir(page)
      if (accion === 'rechazar') { await rechazar(e); await e.detalle.getByLabel('Rechazar siempre pide motivo').fill('Prueba') }
      const boton = e.detalle.getByRole('button', { name: accion === 'aprobar' ? APROBAR : 'Confirmar rechazo' })
      // La API simulada contesta aun sin red: además se corta. Lo que se prueba es `navigator.onLine` en falso.
      e.api.sinRed = /POST .*\/(aprobar|rechazar)$/
      await page.context().setOffline(true)
      await boton.click()
      await expect(e.detalle.getByRole('alert')).toContainText('No se pudo conectar con el servidor.')
      await expect(boton).toBeEnabled()
      e.api.sinRed = null
      await page.context().setOffline(false)
      await soloSalio(page, e, [`${accion} ${A}`])
      expect(e.api.suspensiones.every((x) => x.estado === 'pendiente')).toBe(true)
      // El candado se soltó: ahora sí se resuelve.
      await boton.click()
      await soloSalio(page, e, [`${accion} ${A}`, `${accion} ${A}`])
      await expect(e.lista.getByRole('option')).toHaveCount(2)
    })
  }

  test('dos Espacio, a 250 ms, aprueban solo la primera', async ({ page }) => {
    const e = await abrir(page)
    await e.detalle.getByRole('button', { name: APROBAR }).focus()
    await page.keyboard.press('Space')
    await page.waitForTimeout(250)
    await page.keyboard.press('Space')
    await soloSalio(page, e, [`aprobar ${A}`])
  })

  for (const donde of ['Aprobar', 'la lista'] as const) {
    test(`Enter sostenido en ${donde} aprueba solo la primera`, async ({ page }) => {
      const e = await abrir(page)
      await (donde === 'Aprobar' ? e.detalle.getByRole('button', { name: APROBAR }) : e.lista).focus()
      // Cada `down` sin `up` es una repetición (`event.repeat`), como la tecla oprimida.
      for (let i = 0; i < 30; i++) { await page.keyboard.down('Enter'); await page.waitForTimeout(33) }
      await page.keyboard.up('Enter')
      await soloSalio(page, e, [`aprobar ${A}`])
    })
  }

  for (const ms of [100, 250, 400]) {
    test(`doble clic en Aprobar, a ${ms} ms, aprueba solo la primera`, async ({ page }) => {
      // Cabe todo: sin desplazamiento, el Aprobar de la siguiente queda justo bajo el cursor.
      await page.setViewportSize({ width: 1366, height: 1600 })
      const e = await abrir(page)
      const boton = e.detalle.getByRole('button', { name: APROBAR })
      await boton.scrollIntoViewIfNeeded()
      const caja = (await boton.boundingBox())!
      await page.mouse.move(caja.x + 20, caja.y + caja.height / 2)
      await page.mouse.down(); await page.mouse.up()
      await page.waitForTimeout(ms)
      await page.mouse.down({ clickCount: 2 }); await page.mouse.up({ clickCount: 2 })
      await soloSalio(page, e, [`aprobar ${A}`])
    })
  }

  for (const demora of [0, 1000]) {
    for (const con of ['clics', 'Enter'] as const) {
      test(`ráfaga de ocho ${con} cada 300 ms, con la API a ${demora} ms: solo sale la primera`, async ({ page }) => {
        const e = await abrir(page, { demora })
        const r = await medir(page, e)
        await r.pulsar(con, 8, 300)
        const { clics } = await r.comprobar()
        // Con el equipo tan cargado que entre dos hubo medio segundo, ya no fue una ráfaga: queda lo que revisa `comprobar`.
        const rafaga = clics.every((c, i) => i === 0 || c - clics[i - 1]! < 500)
        test.info().annotations.push({ type: 'ritmo', description: rafaga ? 'ráfaga' : 'el equipo la partió' })
        if (rafaga) await soloSalio(page, e, [`aprobar ${A}`])
      })
    }
  }

  for (const con of ['clics', 'Enter'] as const) {
    test(`con la página congelada 1.3 s tras el cambio, dos ${con} a 1 s mandan una sola aprobación; después de la espera, sí se aprueba la siguiente`, async ({ page }) => {
      const e = await abrir(page)
      const r = await medir(page, e, 1_300)
      await r.pulsar(con, 2, 1_000)
      await r.comprobar()
      await soloSalio(page, e, [`aprobar ${A}`])
      if (con === 'clics') await e.detalle.getByRole('button', { name: APROBAR }).click()
      else { await e.lista.focus(); await page.keyboard.press('Enter') }
      await soloSalio(page, e, [`aprobar ${A}`, `aprobar ${B}`])
    })

    test(`con el procesador 10 veces más lento, seis ${con} cada 900 ms: nada se aprueba antes de 500 ms de pintado`, async ({ page }) => {
      test.setTimeout(90_000)
      const e = await abrir(page)
      const r = await medir(page, e)
      const cdp = await page.context().newCDPSession(page)
      await cdp.send('Emulation.setCPUThrottlingRate', { rate: 10 })
      await r.pulsar(con, 6, 900)
      await cdp.send('Emulation.setCPUThrottlingRate', { rate: 1 })
      await r.comprobar()
    })
  }

  test('con la página congelada 1.3 s tras el cambio, dos clics a 1 s en Confirmar rechazo rechazan solo la primera; después, la siguiente se rechaza', async ({ page }) => {
    const e = await abrir(page)
    const motivo = e.detalle.getByLabel('Rechazar siempre pide motivo')
    await rechazar(e)
    await motivo.fill('No procede')
    const r = await medir(page, e, 1_300, 'Confirmar rechazo')
    await r.pulsar('clics', 2, 1_000)
    // El motivo se cerró con la primera: el segundo clic ya no tiene qué pulsar.
    await r.comprobar(1)
    await expect(e.detalle.getByRole('button', { name: 'Confirmar rechazo' })).toHaveCount(0)
    await soloSalio(page, e, [`rechazar ${A}`])
    await rechazar(e)
    await motivo.fill('No procede')
    await e.detalle.getByRole('button', { name: 'Confirmar rechazo' }).click()
    await soloSalio(page, e, [`rechazar ${A}`, `rechazar ${B}`])
  })

  test('Confirmar rechazo con doble Enter y con doble clic rechaza solo la primera', async ({ page }) => {
    const e = await abrir(page)
    const confirmar = e.detalle.getByRole('button', { name: 'Confirmar rechazo' })
    await rechazar(e)
    await e.detalle.getByRole('textbox', { name: 'Rechazar siempre pide motivo' }).fill('No procede')
    await confirmar.focus()
    await page.keyboard.press('Enter')
    await page.waitForTimeout(250)
    await page.keyboard.press('Enter')
    await soloSalio(page, e, [`rechazar ${A}`])
    await expect(e.bandeja).toBeFocused()
    await rechazar(e)
    await e.detalle.getByRole('textbox', { name: 'Rechazar siempre pide motivo' }).fill('No procede')
    await confirmar.dblclick({ delay: 20 })
    await soloSalio(page, e, [`rechazar ${A}`, `rechazar ${B}`])
  })

  test('el resultado se anuncia y la siguiente se resuelve a propósito solo con el teclado', async ({ page }) => {
    const e = await abrir(page)
    await page.keyboard.press('Enter')
    await expect(e.bandeja).toBeFocused()
    await expect(page.getByRole('status').filter({ hasText: 'Suspensión aprobada · reembolso $270.00 en efectivo.' })).toBeVisible()
    await page.waitForTimeout(600)
    // Tab regresa a la lista, con la siguiente.
    await page.keyboard.press('Tab')
    await expect(e.lista).toBeFocused()
    await page.keyboard.press('Enter')
    await soloSalio(page, e, [`aprobar ${A}`, `aprobar ${B}`])
    // La flecha también, sin saltarse la que se muestra.
    await page.keyboard.press('ArrowDown')
    await expect(e.lista).toBeFocused()
    await page.keyboard.press('Enter')
    await soloSalio(page, e, [`aprobar ${A}`, `aprobar ${B}`, `aprobar ${C}`])
    // Sin pendientes, el foco sigue en un lugar con nombre.
    await expect(page.getByText(/^No hay solicitudes por autorizar/)).toBeVisible()
    await expect(e.bandeja).toBeFocused()
  })

  test('si otra persona ya la resolvió (409), la lista se corrige de inmediato y el segundo clic no cae en la siguiente', async ({ page }) => {
    await page.setViewportSize({ width: 1366, height: 1600 })
    const e = await abrir(page)
    // Otra persona resolvió la primera y también la última; la bandeja todavía muestra las tres.
    for (const x of e.api.suspensiones) if (x.id !== B) x.estado = 'aprobada'
    const caja = (await e.detalle.getByRole('button', { name: APROBAR }).boundingBox())!
    const clic = () => page.mouse.click(caja.x + 20, caja.y + caja.height / 2)
    await clic()
    await expect(e.lista.getByRole('option')).toHaveCount(1, { timeout: 3_000 })
    await clic()
    await page.keyboard.press('Enter')
    await expect(e.bandeja.getByRole('alert')).toHaveText('Suspensión del TAG 90000001: La solicitud ya se resolvió.')
    await soloSalio(page, e, [`aprobar ${A}`])
    await expect(e.detalle).toContainText('90000002')
  })

  test('recién abierta, elegir una y dar Enter la aprueba sin esperar', async ({ page }) => {
    const e = await abrir(page)
    await page.reload()
    await e.lista.getByRole('option').nth(1).click()
    await page.keyboard.press('Enter')
    await soloSalio(page, e, [`aprobar ${B}`])
  })

  test('si otra persona resuelve la que se está rechazando, lo que se sigue tecleando no es el motivo de la siguiente', async ({ page }) => {
    test.setTimeout(60_000)
    const e = await abrir(page)
    const motivo = e.detalle.getByRole('textbox', { name: 'Rechazar siempre pide motivo' })
    await rechazar(e)
    await expect(motivo).toBeFocused()
    e.api.suspensiones.find((x) => x.id === A)!.estado = 'aprobada'
    // Sigue tecleando hasta que la bandeja se relee sola (cada 30 s), y un poco más.
    await expect(async () => {
      await page.keyboard.type('recibo pagado ', { delay: 30 })
      expect(await e.lista.getByRole('option').count()).toBe(2)
    }).toPass({ timeout: 40_000, intervals: [10] })
    await page.keyboard.type('por error, revisar recibo', { delay: 30 })
    await expect(e.detalle).toContainText('90000002')
    await expect(motivo).toHaveCount(0)
    await expect(e.detalle.getByRole('button', { name: 'Confirmar rechazo' })).toHaveCount(0)
    await soloSalio(page, e, [])
  })

  test('si otra persona resuelve la que se está viendo, el Enter y el clic que iban para ella no caen en la siguiente', async ({ page }) => {
    test.setTimeout(60_000)
    const e = await abrir(page)
    await e.lista.getByRole('option').nth(1).click()
    await expect(e.detalle).toContainText('90000002')
    const otra = e.api.suspensiones.find((x) => x.id === B)!
    otra.estado = 'aprobada'
    const boton = e.detalle.getByRole('button', { name: APROBAR })
    await boton.scrollIntoViewIfNeeded()
    const caja = (await boton.boundingBox())!
    await e.lista.focus()
    // La bandeja se relee sola cada 30 s.
    await expect(e.lista.getByRole('option')).toHaveCount(2, { timeout: 35_000 })
    await page.mouse.click(caja.x + 20, caja.y + caja.height / 2)
    await page.keyboard.press('Enter')
    await soloSalio(page, e, [])
  })
})
