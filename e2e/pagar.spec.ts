import { expect, test, type Page } from '@playwright/test'
import { CELULARES, CONTRASENA_R, PAGO_ID, ResidenteFalso, URL_OPENPAY } from './residente-falsa'

// E2E del pago en línea del portal (spec 020 F2, T-6, AC-24) con la API simulada (contrato de keyloop-api@73184ca), a 360 y 1366: Pagar
// (casilla, Idempotency-Key, cuerpo vacío, solo a Openpay y en la misma pestaña), el regreso con cada estado del enum de la API, los
// bloqueos (429, tope, pago en curso, no disponible) y los T&C y reembolsos de ejemplo. Solo local. Con CAPTURAS=<carpeta> guarda capturas.

const MEDIDAS = [
  { nombre: '360', viewport: { width: 360, height: 740 }, movil: true },
  { nombre: '1366', viewport: { width: 1366, height: 768 }, movil: false },
] as const

async function revisarPantalla(page: Page, captura?: string) {
  await expect.poll(() => page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)).toBeLessThanOrEqual(0)
  expect(await page.locator('body').innerText()).not.toMatch(/keyloop/i)
  if (captura && process.env.CAPTURAS) await page.screenshot({ path: `${process.env.CAPTURAS}/${captura}.png`, fullPage: true })
}

async function entrarComoAna(page: Page) {
  await page.goto('/residente/entrar')
  await page.getByLabel('Celular').fill(CELULARES.ana)
  await page.getByRole('button', { name: 'Continuar' }).click()
  await page.getByLabel('Contraseña', { exact: true }).fill(CONTRASENA_R)
  await page.getByRole('button', { name: 'Entrar', exact: true }).click()
  await expect(page.getByRole('heading', { level: 1, name: 'Hola, Ana' })).toBeVisible()
}

/** El formulario de Openpay del sandbox, simulado: registra que se llegó y no sale a internet. */
async function simularOpenpay(page: Page) {
  const visitas: string[] = []
  await page.route('https://sandbox-api.openpay.mx/**', (route) => {
    visitas.push(route.request().url())
    return route.fulfill({ status: 200, contentType: 'text/html', body: '<h1>Openpay simulado</h1>' })
  })
  return visitas
}

const botonPagar = (page: Page) => page.getByRole('button', { name: /^Ir a pagar/ })
const casilla = (page: Page) => page.getByRole('checkbox', { name: /Acepto los términos y condiciones/ })

for (const m of MEDIDAS) {
  test.describe(`pago en línea a ${m.nombre} px`, () => {
    test.use({ viewport: m.viewport, hasTouch: m.movil, isMobile: m.movil })

    let api: ResidenteFalso
    test.beforeEach(async ({ page }) => {
      api = new ResidenteFalso()
      await api.instalar(page)
      await entrarComoAna(page)
    })

    test('Pagar: desglose, casilla obligatoria y a Openpay en la misma pestaña con Idempotency-Key y cuerpo vacío', async ({ page }) => {
      const openpay = await simularOpenpay(page)
      await page.goto('/residente/pagar')
      await expect(page.getByRole('heading', { level: 1, name: 'Pagar en línea' })).toBeVisible()
      const desglose = page.getByRole('region', { name: 'Lo que pagas' })
      await expect(desglose).toContainText('TAG 0002 7781 · Honda Fit')
      await expect(desglose).toContainText('Mensualidad oct, nov y dic 2026 · 3 × $300.00')
      await expect(desglose).toContainText('Total a pagar$1,200.00')
      await expect(desglose).toContainText('Anualidades y pagos parciales, en la caja.')

      // Casilla desmarcada al llegar y botón deshabilitado sin mensaje de error; las 3 ligas abren en otra pestaña.
      await expect(casilla(page)).not.toBeChecked()
      await expect(botonPagar(page)).toBeDisabled()
      await expect(page.getByRole('alert')).toHaveCount(0)
      const confirma = page.getByRole('region', { name: 'Confirma y paga' })
      for (const [nombre, ruta] of [['términos y condiciones', '/residente/terminos'], ['política de reembolsos', '/residente/reembolsos'], ['aviso de privacidad', '/residente/aviso-privacidad']]) {
        const liga = confirma.getByRole('link', { name: new RegExp(nombre) })
        await expect(liga).toHaveAttribute('href', ruta)
        await expect(liga).toHaveAttribute('target', '_blank')
      }
      await expect(casilla(page)).toHaveAttribute('aria-describedby', 'ayuda-pago-privacidad')
      await revisarPantalla(page, `pagar-${m.nombre}`)
      expect(api.llamadas.filter((l) => l.ruta === '/pagos')).toHaveLength(0) // la API no se toca hasta «Ir a pagar»

      await casilla(page).check()
      await expect(botonPagar(page)).toHaveText('Ir a pagar $1,200.00')
      await revisarPantalla(page, `pagar-listo-${m.nombre}`)
      await botonPagar(page).click()
      await expect(page).toHaveURL(URL_OPENPAY)
      expect(openpay).toEqual([URL_OPENPAY])
      expect(api.llavesDePago).toHaveLength(1)
      expect(api.llavesDePago[0]).toMatch(/^[0-9a-f-]{36}$/)
      expect(api.llamadas.find((l) => l.ruta === '/pagos')?.cuerpo).toEqual({})
      expect(api.cuerposDeMas).toEqual([])
    })

    test('S4: una URL que no es de Openpay nunca se abre; va al regreso a consultar el pago', async ({ page }) => {
      api.pagar = { url: 'https://openpay.mx.evil.example/pago' }
      let salio = false
      await page.route('https://openpay.mx.evil.example/**', (route) => {
        salio = true
        return route.abort()
      })
      await page.goto('/residente/pagar')
      await casilla(page).check()
      await botonPagar(page).click()
      await expect(page).toHaveURL(`/residente/pagos/${PAGO_ID}`)
      await expect(page.getByRole('heading', { level: 1, name: 'Confirmando tu pago…' })).toBeVisible()
      expect(salio).toBe(false)
    })

    test('si el total de la API no es el que se ve, pide confirmarlo antes de ir a Openpay', async ({ page }) => {
      const openpay = await simularOpenpay(page)
      api.pagar = { totalCentavos: 150000 }
      await page.goto('/residente/pagar')
      await casilla(page).check()
      await botonPagar(page).click()
      await expect(page.getByText('El total a pagar es $1,500.00.')).toBeVisible()
      await expect(botonPagar(page)).toHaveText('Ir a pagar $1,500.00')
      expect(openpay).toEqual([])
      await botonPagar(page).click()
      await expect(page).toHaveURL(URL_OPENPAY)
    })

    test('bloqueos: 429, tope, pago en curso y no disponible dejan «Ir a pagar» deshabilitado con su aviso', async ({ page }) => {
      const casos: [number, string, string, string][] = [
        [429, 'DEMASIADOS_INTENTOS', 'Hiciste muchos intentos de pago.', 'Llegaste al límite de intentos de pago por ahora.'],
        [422, 'TOPE_EXCEDIDO', 'Este monto no se puede pagar en línea. Por favor paga en la caja.', 'Este pago no se puede hacer en línea.'],
        [409, 'PAGO_EN_CURSO', 'Ya hay un pago en línea en curso para tu casa.', 'Ya hay un pago en línea en curso para tu casa.'],
        [422, 'PAGO_EN_LINEA_NO_DISPONIBLE', 'El pago en línea no está disponible. Puedes pagar en la caja.', 'El pago en línea no está disponible.'],
      ]
      for (const [estado, codigo, mensaje, titulo] of casos) {
        api.pagar = { error: [estado, codigo, mensaje] }
        await page.goto('/residente/pagar')
        await casilla(page).check()
        await botonPagar(page).click()
        const aviso = page.getByRole('region', { name: 'Confirma y paga' }).getByRole('status')
        await expect(aviso, codigo).toContainText(titulo)
        await expect(botonPagar(page), codigo).toBeDisabled()
        if (codigo === 'DEMASIADOS_INTENTOS') {
          await expect(aviso).toContainText('Podrás intentar otra vez en una hora.')
          await revisarPantalla(page, `limite-intentos-${m.nombre}`)
        }
        // PAGO_EN_CURSO es un 409 que no es compuerta: no saca de la pantalla.
        await expect(page).toHaveURL(/\/residente\/pagar$/)
      }
    })

    test('regreso: confirmando → aplicado; el estado sale de la API y no del ?id= de la URL', async ({ page }) => {
      api.estadosDelPago = ['pendiente', 'aplicado']
      await page.goto(`/residente/pagos/${PAGO_ID}?id=tr-completado`)
      await expect(page.getByRole('heading', { level: 1, name: 'Confirmando tu pago…' })).toBeVisible()
      await expect(page.getByText('No cierres esta página ni vuelvas a pagar.')).toBeVisible()
      await revisarPantalla(page, `regreso-confirmando-${m.nombre}`)
      await expect(page.getByRole('heading', { level: 1, name: 'Pago aplicado' })).toBeVisible({ timeout: 6_000 })
      await expect(page.getByRole('heading', { level: 1, name: 'Pago aplicado' })).toBeFocused()
      await expect(page.getByText('$1,200.00')).toBeVisible()
      await revisarPantalla(page, `regreso-aplicado-${m.nombre}`)
      const consultas = api.llamadas.filter((l) => l.ruta === `/pagos/${PAGO_ID}`).length
      // Sin redirección automática: sigue aquí y deja de consultar.
      await page.waitForTimeout(3_500)
      await expect(page).toHaveURL(new RegExp(`/residente/pagos/${PAGO_ID}`))
      expect(api.llamadas.filter((l) => l.ruta === `/pagos/${PAGO_ID}`).length).toBe(consultas)
      const descarga = page.waitForEvent('download')
      await page.getByRole('button', { name: 'Descargar el ticket' }).click()
      expect((await descarga).suggestedFilename()).toBe('ticket-1342.pdf')
      await page.getByRole('link', { name: 'Ir a Inicio' }).click()
      await expect(page.getByRole('heading', { level: 1, name: 'Hola, Ana' })).toBeVisible()
    })

    test('regreso: rechazado → «Intentar otra vez» vuelve a Pagar con la casilla desmarcada', async ({ page }) => {
      api.estadosDelPago = ['rechazado']
      await page.goto(`/residente/pagos/${PAGO_ID}`)
      await expect(page.getByRole('heading', { level: 1, name: 'Tu pago no se completó' })).toBeVisible()
      await expect(page.getByText('Openpay o tu banco no autorizaron el cargo.')).toBeVisible()
      await revisarPantalla(page, `regreso-rechazado-${m.nombre}`)
      await page.getByRole('link', { name: 'Intentar otra vez' }).click()
      await expect(page.getByRole('heading', { level: 1, name: 'Pagar en línea' })).toBeVisible()
      await expect(casilla(page)).not.toBeChecked()
    })

    test('regreso: expirado, por reembolsar y reembolsado', async ({ page }) => {
      const casos = [
        ['expirado', 'El intento de pago venció', 'No se hizo ningún cargo.'],
        ['por_reembolsar', 'Estamos devolviendo tu pago', 'En proceso.'],
        ['reembolsado', 'Te devolvimos tu pago', 'Tu banco la refleja en 1 a 3 días hábiles'],
      ] as const
      for (const [estado, titulo, texto] of casos) {
        api.estadosDelPago = [estado]
        await page.goto(`/residente/pagos/${PAGO_ID}`)
        await expect(page.getByRole('heading', { level: 1, name: titulo })).toBeVisible()
        await expect(page.getByText(texto)).toBeVisible()
        await expect(page.getByRole('link', { name: 'Ir a Inicio' })).toBeVisible()
        if (estado !== 'expirado') await expect(page.getByRole('link', { name: 'Intentar otra vez' })).toHaveCount(0)
        await revisarPantalla(page, `regreso-${estado}-${m.nombre}`)
      }
    })

    test('regreso: creando sin URL que no se resuelve en 60 s deja de consultar y lo dice (seguimiento de la T-2)', async ({ page }) => {
      await page.clock.install()
      api.estadosDelPago = ['creando']
      await page.goto(`/residente/pagos/${PAGO_ID}`)
      await expect(page.getByRole('heading', { level: 1, name: 'Preparando tu pago…' })).toBeVisible()
      const contar = () => api.llamadas.filter((l) => l.ruta === `/pagos/${PAGO_ID}`).length
      // De 3 en 3 s, dejando que cada consulta responda (con el reloj simulado, un salto de 60 s no da tiempo a la red).
      for (let s = 3; s <= 63; s += 3) {
        await page.clock.runFor(3_000)
        await page.waitForTimeout(60)
      }
      await expect(page.getByRole('heading', { level: 1, name: 'Tu pago sigue en confirmación' })).toBeVisible()
      await expect(page.getByText('No pagues otra vez.')).toBeVisible()
      const consultas = contar()
      expect(consultas).toBeGreaterThanOrEqual(15) // cada 3 s durante 60 s
      expect(consultas).toBeLessThanOrEqual(22)
      for (let s = 0; s < 10; s += 1) {
        await page.clock.runFor(3_000)
        await page.waitForTimeout(60)
      }
      expect(contar()).toBe(consultas)
      await revisarPantalla(page, `regreso-sin-respuesta-${m.nombre}`)
      // «Revisar otra vez» vuelve a consultar.
      api.estadosDelPago = ['aplicado']
      await page.getByRole('button', { name: 'Revisar otra vez' }).click()
      await expect(page.getByRole('heading', { level: 1, name: 'Pago aplicado' })).toBeVisible()
    })

    test('regreso: un pago ajeno o inexistente (404) no se reintenta', async ({ page }) => {
      await page.goto('/residente/pagos/e4444444-0000-4000-8000-000000000999')
      await expect(page.getByRole('heading', { level: 1, name: 'No encontramos este pago' })).toBeVisible()
      expect(api.llamadas.filter((l) => l.ruta.startsWith('/pagos/')).length).toBe(1)
    })
  })
}

test('T&C y reembolsos: públicos, con el texto de ejemplo marcado «Borrador»', async ({ page }) => {
  for (const [ruta, titulo] of [['/residente/terminos', 'Términos y condiciones del pago en línea'], ['/residente/reembolsos', 'Política de reembolsos del pago en línea']]) {
    await page.goto(ruta)
    await expect(page.getByRole('heading', { level: 1, name: titulo })).toBeVisible()
    await expect(page.getByText('Borrador', { exact: true })).toBeVisible()
    await expect(page.getByText('Texto de ejemplo.')).toBeVisible()
    await revisarPantalla(page)
  }
})
