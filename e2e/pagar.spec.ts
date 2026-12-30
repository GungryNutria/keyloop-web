import { expect, test, type Page } from '@playwright/test'
import { CELULARES, CLABE, CONTRASENA_R, PAGO_ID, ResidenteFalso, TAGS, vistaAdelanto, vistaDividida, vistaDivididaSinAnual, vistaPorCasa } from './residente-falsa'

// E2E del pago por SPEI del portal (spec 025, T-8; diseño 025, frames 01 a 14 y 17) con la API simulada (contrato de keyloop-api@630165e,
// #104 + #118), a 360 y 1366: Inicio, Pagar (mensualidad o anualidad por TAG, el cargo por servicio, la división), la referencia (CLABE, monto
// exacto, BBVA, copiar, cancelar) y los desenlaces (aplicado, pago 1 de 2, vencida, cancelada, devolución). Solo local.
// Con CAPTURAS=<carpeta> guarda capturas de página completa.

const MEDIDAS = [
  { nombre: '360', viewport: { width: 360, height: 740 }, movil: true },
  { nombre: '1366', viewport: { width: 1366, height: 768 }, movil: false },
] as const

async function revisarPantalla(page: Page, captura?: string) {
  await expect.poll(() => page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)).toBeLessThanOrEqual(0)
  expect(await page.locator('body').innerText()).not.toMatch(/keyloop/i)
  if (captura && process.env.CAPTURAS) await page.screenshot({ path: `${process.env.CAPTURAS}/${captura}.png`, fullPage: true, animations: 'disabled' })
}

async function entrarComoAna(page: Page) {
  await page.goto('/residente/entrar')
  await page.getByLabel('Celular').fill(CELULARES.ana)
  await page.getByRole('button', { name: 'Continuar' }).click()
  await page.getByLabel('Contraseña', { exact: true }).fill(CONTRASENA_R)
  await page.getByRole('button', { name: 'Entrar', exact: true }).click()
  await expect(page.getByRole('heading', { level: 1, name: 'Hola, Ana' })).toBeVisible()
}

const casilla = (page: Page) => page.getByRole('checkbox', { name: /^Acepto los términos y condiciones/ })
const generar = (page: Page) => page.getByRole('button', { name: /^Generar referencia/ })
const resumen = (page: Page) => page.getByRole('region', { name: 'Resumen y pago' })
const opcionDe = (page: Page, numero: string, opcion: 'Mensualidad' | 'Anualidad') =>
  page.getByRole('radiogroup', { name: `Qué pagas del TAG ${numero}` }).getByRole('radio', { name: new RegExp(`^${opcion}`) })

for (const m of MEDIDAS) {
  test.describe(`pago por SPEI a ${m.nombre} px`, () => {
    test.use({ viewport: m.viewport, hasTouch: m.movil, isMobile: m.movil })

    let api: ResidenteFalso
    test.beforeEach(async ({ page, context }) => {
      await context.grantPermissions(['clipboard-read', 'clipboard-write'])
      api = new ResidenteFalso()
      api.pagosEnLinea = true
      await api.instalar(page)
      await entrarComoAna(page)
    })

    test('Inicio (frame 01): «Pagar en línea» sin monto, por SPEI y con el cargo dicho antes de entrar', async ({ page }) => {
      const debes = page.getByRole('region', { name: 'Lo que debes' })
      const boton = debes.getByRole('link', { name: 'Pagar en línea', exact: true })
      await expect(boton).toBeVisible()
      await expect(debes).toContainText('Por transferencia SPEI desde tu banco. Mensualidad o anualidad, tú eliges.')
      await expect(debes).toContainText('Cargo por servicio en línea: $6.00 por pago. En la caja no se cobra.')
      await expect(debes).not.toContainText(/tarjeta/i)
      await revisarPantalla(page, `01-inicio-pagar-${m.nombre}`)
      await boton.click()
      await expect(page.getByRole('heading', { level: 1, name: 'Pagar en línea' })).toBeVisible()
    })

    test('pagar la mensualidad (frame 02): desglose con el cargo, casilla obligatoria y la referencia (frame 07)', async ({ page }) => {
      await page.goto('/residente/pagar')
      await expect(page.getByRole('heading', { level: 1, name: 'Pagar en línea' })).toBeVisible()
      // Cada TAG con sus dos opciones; la mensualidad marcada; las vencidas aparte (van en las dos).
      await expect(opcionDe(page, '0002 7781', 'Mensualidad')).toBeChecked()
      await expect(opcionDe(page, '0004 2210', 'Mensualidad')).toBeChecked()
      await expect(page.getByText('Debes oct y nov 2026')).toBeVisible()
      await expect(resumen(page)).toContainText('Cargo por servicio en línea')
      await expect(resumen(page)).toContainText('$6.00')
      await expect(resumen(page)).toContainText('Total a transferir$1,206.00')
      await expect(resumen(page)).toContainText('Las promociones aplican solo en caja.')
      await expect(resumen(page)).not.toContainText(/tarjeta|Openpay/i)
      // La liga de los términos va a la página nueva de T&C, en otra pestaña.
      const liga = resumen(page).getByRole('link', { name: 'términos y condiciones' })
      await expect(liga).toHaveAttribute('href', '/residente/terminos')
      await expect(liga).toHaveAttribute('target', '_blank')
      await expect(casilla(page)).not.toBeChecked()
      await expect(generar(page)).toBeDisabled()
      await revisarPantalla(page, `02-pagar-mensualidad-${m.nombre}`)
      expect(api.llamadas.filter((l) => l.ruta === '/pagos' && l.metodo === 'POST')).toHaveLength(0)

      await casilla(page).check()
      await expect(generar(page)).toHaveText('Generar referencia de pago')
      await generar(page).click()
      await expect(page).toHaveURL(new RegExp(`/residente/pagos/${PAGO_ID}$`))
      // Sin elegir nada, el POST no manda `anual` (la API sigue su selección) y lleva la versión de los T&C del portal.
      expect(api.cuerposDePago).toEqual([{ terminos: { version: '2026-12-29' } }])
      expect(api.llavesDePago[0]).toMatch(/^[0-9a-f-]{36}$/)
      expect(api.cuerposDeMas).toEqual([])

      // Frame 07: la referencia.
      await expect(page.getByRole('heading', { level: 1, name: 'Transfiere $1,206.00' })).toBeVisible()
      const datos = page.getByRole('region', { name: 'Datos para tu transferencia' })
      await expect(datos).toContainText('0121 8000 1234 5678 97')
      await expect(datos).toContainText('0000 1234 5678 9012 3456')
      await expect(datos).toContainText('Vence el mar 22 dic 2026 a las 18:40')
      await expect(datos).toContainText('¿Tu banco es BBVA?')
      await expect(datos).toContainText('1234567')
      await expect(datos.getByRole('note')).toContainText('Transfiere el monto exacto: $1,206.00')
      await expect(page.getByRole('status').filter({ hasText: 'Esperando tu transferencia' })).toBeVisible()
      await datos.getByRole('button', { name: 'Copiar CLABE' }).click()
      await expect(datos.getByRole('button', { name: 'Copiada' })).toBeVisible()
      expect(await page.evaluate(() => navigator.clipboard.readText())).toBe(CLABE)
      await revisarPantalla(page, `07-referencia-spei-${m.nombre}`)

      // Frame 09: Inicio con la referencia abierta.
      await page.goto('/residente')
      const debes = page.getByRole('region', { name: 'Lo que debes' })
      await expect(debes).toContainText('Esperando tu transferencia de $1,206.00')
      await expect(debes).toContainText('Vence el mar 22 dic a las 18:40.')
      await revisarPantalla(page, `09-inicio-esperando-${m.nombre}`)
      await debes.getByRole('link', { name: 'Ver datos para transferir' }).click()
      await expect(page.getByRole('heading', { level: 1, name: 'Transfiere $1,206.00' })).toBeVisible()
      // Pagar con un pago abierto lleva a su referencia.
      await page.goto('/residente/pagar')
      await expect(page).toHaveURL(new RegExp(`/residente/pagos/${PAGO_ID}$`))
    })

    test('pagar la anualidad (frame 03): la vista previa con `anual` y el POST con la misma selección', async ({ page }) => {
      await page.goto('/residente/pagar')
      await expect(resumen(page)).toContainText('Total a transferir$1,206.00')
      await opcionDe(page, '0004 2210', 'Anualidad').check()
      await expect(opcionDe(page, '0004 2210', 'Anualidad')).toBeChecked()
      await expect(resumen(page)).toContainText('Total a transferir$4,506.00')
      await expect(resumen(page)).toContainText('Anualidad$3,600.00TAG 0004 2210 · dic 2026 – nov 2027')
      // La mensualidad del TAG en anualidad sale de la vista sin anualidad.
      await expect(opcionDe(page, '0004 2210', 'Mensualidad')).toHaveAccessibleName(/\$300\.00/)
      expect(api.selecciones).toContainEqual([TAGS[1]!.id])
      expect(api.selecciones).toContainEqual([])
      await revisarPantalla(page, `03-pagar-anualidad-${m.nombre}`)
      await casilla(page).check()
      await generar(page).click()
      await expect(page.getByRole('heading', { level: 1, name: 'Transfiere $4,506.00' })).toBeVisible()
      expect(api.cuerposDePago).toEqual([{ terminos: { version: '2026-12-29' }, anual: [TAGS[1]!.id] }])

      // Volver a mensualidad manda `anual: []` (no la selección de una división pendiente).
      api.enCurso = false
      await page.goto('/residente/pagar')
      await opcionDe(page, '0004 2210', 'Anualidad').check()
      await expect(resumen(page)).toContainText('Total a transferir$4,506.00')
      await opcionDe(page, '0004 2210', 'Mensualidad').check()
      await expect(resumen(page)).toContainText('Total a transferir$1,206.00')
      await casilla(page).check()
      await generar(page).click()
      await expect(page).toHaveURL(new RegExp(`/residente/pagos/${PAGO_ID}$`))
      expect(api.cuerposDePago.at(-1)).toEqual({ terminos: { version: '2026-12-29' }, anual: [] })
    })

    test('adelantar (frame 04): al corriente, «adelanto» o la anualidad del año', async ({ page }) => {
      api.vistaPor = vistaAdelanto
      await page.goto('/residente/pagar')
      await expect(page.getByRole('heading', { level: 1, name: 'Adelantar tu pago' })).toBeVisible()
      await expect(page.getByText('Estás al corriente. Si quieres, adelanta el mes o paga el año.')).toBeVisible()
      await expect(opcionDe(page, '0004 2210', 'Mensualidad')).toHaveAccessibleName(/dic 2026 · adelanto/)
      await opcionDe(page, '0004 2210', 'Anualidad').check()
      await expect(resumen(page)).toContainText('Total a transferir$3,606.00')
      await expect(resumen(page)).toContainText('Anualidad$3,600.00TAG 0004 2210 · dic 2026 – nov 2027')
      await revisarPantalla(page, `04-pagar-adelantar-${m.nombre}`)
    })

    test('cuota por casa (frame 05): lo que pagas fijo, sin anualidad ni promociones', async ({ page }) => {
      api.aPagar = vistaPorCasa()
      await page.goto('/residente/pagar')
      await expect(page.getByText('Revisa lo que pagas. Después te damos los datos para transferir desde tu banco.')).toBeVisible()
      await expect(page.getByRole('region', { name: 'Lo que pagas' })).toContainText('Cuota de la casa · Casa CN-031Mensualidad dic 2026 · 2 TAGs incluidos')
      await expect(page.getByRole('region', { name: 'Lo que pagas' })).toContainText('Lo del mes · a más tardar el 25 dic')
      await expect(page.getByText('En tu privada la cuota es por casa y se paga mes a mes.')).toBeVisible()
      await expect(page.getByRole('radiogroup')).toHaveCount(0)
      await expect(resumen(page)).toContainText('Total a transferir$606.00')
      await expect(resumen(page)).not.toContainText('Las promociones aplican solo en caja.')
      await revisarPantalla(page, `05-pagar-por-casa-${m.nombre}`)
    })

    test('pago dividido (frames 06 y 11): «Pago 1 de 2», sin prometer cuántos serán, y después el 2 de 2 que guardó el servidor', async ({ page }) => {
      api.aPagar = vistaDividida(1)
      api.aPagarSinAnual = vistaDivididaSinAnual()
      await page.goto('/residente/pagar')
      await expect(opcionDe(page, '0002 7781', 'Mensualidad')).toHaveAccessibleName(/\$1,800\.00 dic 2026/)
      await expect(resumen(page)).toContainText('Tu pago se divide en 2.')
      await expect(resumen(page)).toContainText('Los 2 suman $46,812.00.')
      await expect(resumen(page)).toContainText('Cuando se aplique el pago 1, te damos la referencia del 2.')
      const pagos = resumen(page).getByRole('list', { name: 'Pagos' })
      await expect(pagos).toContainText('Pago 1 de 2')
      await expect(pagos).toContainText('TAG 0002 7781 · oct y nov 2026 + anualidad')
      await expect(pagos).toContainText('Pago 2 de 2')
      await revisarPantalla(page, `06-pagar-dividido-${m.nombre}`)
      await casilla(page).check()
      await expect(generar(page)).toHaveText('Generar referencia del pago 1 · $25,206.00')
      await generar(page).click()
      await expect(page.getByRole('region', { name: 'Datos para tu transferencia' })).toContainText('Datos para tu transferencia · pago 1 de 2')

      // Se aplica el pago 1: la vista previa sigue la división pendiente (Q-3 B) y ofrece el pago 2 de 2.
      api.estadosDelPago = ['aplicado']
      api.enCurso = false
      api.aPagar = vistaDividida(2)
      await page.reload()
      await expect(page.getByRole('heading', { level: 1, name: 'Pago 1 de 2 aplicado' })).toBeVisible()
      const falta = page.getByRole('region', { name: 'Falta el pago 2 de 2' })
      await expect(falta).toContainText('TAG 0004 2210 · anualidad dic 2026 – nov 2027')
      // El TAG que se acaba de pagar ya no sale «Moroso».
      await expect(page.locator('dl')).toContainText('Al corriente')
      await expect(page.locator('dl')).not.toContainText('Moroso')
      await expect(falta).toContainText('$21,606.00')
      await revisarPantalla(page, `11-aplicado-pago-1-de-2-${m.nombre}`)
      await falta.getByRole('button', { name: 'Generar referencia del pago 2' }).click()
      await expect.poll(() => api.cuerposDePago.length).toBe(2)
      expect(api.cuerposDePago[1]).toEqual({ terminos: { version: '2026-12-29' } })

      // Inicio con la división pendiente: «Pago 2 de 2 · $X».
      api.enCurso = false
      await page.goto('/residente')
      await expect(page.getByRole('link', { name: 'Pago 2 de 2 · $21,606.00' })).toBeVisible()
    })

    test('cancelar la referencia (frames 08 y 13): el foco en «No, conservarla»; al confirmar, cancelada', async ({ page }) => {
      await page.goto(`/residente/pagos/${PAGO_ID}`)
      await page.getByRole('button', { name: 'Cancelar referencia' }).click()
      const dialogo = page.getByRole('alertdialog', { name: '¿Cancelar la referencia?' })
      await expect(dialogo).toBeVisible()
      await expect(dialogo.getByRole('button', { name: 'No, conservarla' })).toBeFocused()
      await expect(dialogo).toContainText('Si ya transferiste, no la canceles.')
      await revisarPantalla(page, `08-cancelar-referencia-${m.nombre}`)
      await page.keyboard.press('Escape')
      await expect(dialogo).toHaveCount(0)
      expect(api.llamadas.filter((l) => l.ruta.endsWith('/cancelar'))).toHaveLength(0)

      await page.getByRole('button', { name: 'Cancelar referencia' }).click()
      await dialogo.getByRole('button', { name: 'Sí, cancelar' }).click()
      await expect(page.getByRole('heading', { level: 1, name: 'Cancelaste la referencia' })).toBeVisible()
      await expect(page.getByRole('heading', { level: 1, name: 'Cancelaste la referencia' })).toBeFocused()
      await expect(page.getByText('Ya no transfieras a esa CLABE con esa referencia.')).toBeVisible()
      await revisarPantalla(page, `13-cancelada-${m.nombre}`)
      await page.getByRole('link', { name: 'Generar otra referencia' }).click()
      await expect(page.getByRole('heading', { level: 1, name: 'Pagar en línea' })).toBeVisible()
      await expect(casilla(page)).not.toBeChecked()
    })

    // Sin `goto` ni recargar entre pasos: la vista previa con el pago abierto queda en la caché, que es lo que hacía rebotar a la referencia
    // cerrada (tester de #87 contra la API real).
    for (const cierre of ['cancelada', 'vencida'] as const) {
      test(`con la referencia ${cierre} sin recargar, «Generar otra referencia» lleva a Pagar y crea otro pago`, async ({ page }) => {
        await page.clock.install()
        await page.getByRole('link', { name: 'Pagar en línea', exact: true }).click()
        await opcionDe(page, '0004 2210', 'Anualidad').check()
        await expect(resumen(page)).toContainText('Total a transferir$4,506.00')
        await casilla(page).check()
        await generar(page).click()
        await expect(page.getByRole('heading', { level: 1, name: 'Transfiere $4,506.00' })).toBeVisible()
        if (cierre === 'cancelada') {
          await page.getByRole('button', { name: 'Cancelar referencia' }).click()
          await page.getByRole('button', { name: 'Sí, cancelar' }).click()
        } else {
          api.estadosDelPago = ['expirado']
          await page.clock.runFor(31_000)
        }
        await expect(page.getByRole('heading', { level: 1, name: cierre === 'cancelada' ? 'Cancelaste la referencia' : 'Tu referencia venció' })).toBeVisible()

        const visitadas: string[] = []
        page.on('framenavigated', (f) => { visitadas.push(new URL(f.url()).pathname) })
        await page.getByRole('link', { name: 'Generar otra referencia' }).click()
        await expect(page.getByRole('heading', { level: 1, name: 'Pagar en línea' })).toBeVisible()
        // Con lo mismo elegido, y sin pasar otra vez por la referencia cerrada.
        await expect(opcionDe(page, '0004 2210', 'Anualidad')).toBeChecked()
        await expect(resumen(page)).toContainText('Total a transferir$4,506.00')
        expect(visitadas).toEqual(['/residente/pagar'])

        await casilla(page).check()
        await generar(page).click()
        await expect(page.getByRole('heading', { level: 1, name: 'Transfiere $4,506.00' })).toBeVisible()
        expect(api.pagoId).not.toBe(PAGO_ID)
        await expect(page).toHaveURL(new RegExp(`/residente/pagos/${api.pagoId}$`))
        expect(new Set(api.llavesDePago).size).toBe(2)
      })
    }

    test('desenlaces: aplicado (frame 10), vencida (12) y la devolución (14) con su clave de rastreo al terminar', async ({ page }) => {
      api.estadosDelPago = ['aplicado']
      await page.goto(`/residente/pagos/${PAGO_ID}`)
      await expect(page.getByRole('heading', { level: 1, name: 'Pago aplicado' })).toBeVisible()
      const datos = page.locator('dl')
      await expect(datos).toContainText('Total del ticket$1,200.00')
      await expect(datos).toContainText('Cargo por servicio en línea$6.00')
      await expect(datos).toContainText('Total pagado$1,206.00')
      await expect(datos).toContainText('MétodoEn línea · transferencia SPEI')
      await revisarPantalla(page, `10-aplicado-${m.nombre}`)

      api.estadosDelPago = ['expirado']
      await page.reload()
      await expect(page.getByRole('heading', { level: 1, name: 'Tu referencia venció' })).toBeVisible()
      await expect(page.getByText(/No se aplicó ningún pago a tu cuenta\./)).toBeVisible()
      await revisarPantalla(page, `12-vencida-${m.nombre}`)

      api.estadosDelPago = ['por_reembolsar']
      api.pagar = { motivo: 'MONTO_DISTINTO', recibidoCentavos: 120000, recibidoEn: '2026-12-22T01:20:00.000Z', aDevolverCentavos: 120000 }
      await page.reload()
      await expect(page.getByRole('heading', { level: 1, name: 'Te vamos a devolver tu transferencia' })).toBeVisible()
      await expect(page.getByText(/Como el monto no coincide, no pudimos aplicarlo/)).toBeVisible()
      await expect(page.getByRole('listitem').filter({ hasText: 'Recibimos tu transferencia' })).toHaveText('Recibimos tu transferencialun 21 dic, 19:20')
      // Spec 055: el mismo plazo que la sección 7 de los términos y condiciones.
      await expect(page.getByRole('listitem').filter({ hasText: 'Te transferimos' })).toHaveText('Te transferimos $1,200.00 a tu cuentaen un máximo de 10 días hábiles desde que nos das tu cuenta')
      await expect(page.getByText(/55 •••• ••78/)).toBeVisible()
      await expect(page.getByText(/Nunca tu NIP/)).toBeVisible()
      await revisarPantalla(page, `14-devolucion-${m.nombre}`)

      api.estadosDelPago = ['reembolsado']
      api.pagar = { ...api.pagar, claveRastreo: 'MBAN01002612230012345678' }
      await page.reload()
      await expect(page.getByRole('heading', { level: 1, name: 'Te devolvimos tu transferencia' })).toBeVisible()
      await expect(page.getByText(/clave de rastreo MBAN01002612230012345678/)).toBeVisible()
    })

    test('M1: si falla la vista previa de la selección actual, no se puede generar la referencia (la vista ya no corresponde al POST)', async ({ page }) => {
      api.rechazarAnual = [422, 'ANUALIDAD_NO_DISPONIBLE', 'La anualidad en línea no está disponible para este TAG.']
      await page.goto('/residente/pagar')
      await expect(resumen(page)).toContainText('Total a transferir$1,206.00')
      await casilla(page).check()
      await expect(generar(page)).toBeEnabled()
      await opcionDe(page, '0004 2210', 'Anualidad').check()
      // Se queda a la vista la última que sí calculó, con el porqué, y el botón deshabilitado: nunca se manda la selección rechazada.
      await expect(page.getByText('La anualidad en línea no está disponible para este TAG.').first()).toBeVisible({ timeout: 15_000 })
      await expect(resumen(page)).toContainText('Total a transferir$1,206.00')
      await expect(generar(page)).toBeDisabled()
      expect(api.cuerposDePago).toEqual([])
      // Al volver a una selección válida, se puede otra vez.
      await opcionDe(page, '0004 2210', 'Mensualidad').check()
      await expect(generar(page)).toBeEnabled()
    })

    test('409 TERMINOS_DESACTUALIZADOS al generar: lo dice, ofrece recargar y no crea la referencia', async ({ page }) => {
      await page.goto('/residente/pagar')
      await casilla(page).check()
      // La API publica otra versión con la página ya abierta: el Pagar manda la de los T&C del portal que mostró, ya vieja.
      api.terminosCondiciones = { ...api.terminosCondiciones, version: '2027-01-01' }
      await generar(page).click()
      await expect(page.getByRole('button', { name: 'Recargar' })).toBeVisible()
      await expect(page).toHaveURL(/\/residente\/pagar$/)
      expect(api.cuerposDePago).toEqual([expect.objectContaining({ terminos: { version: '2026-12-29' } })])
    })

    test('vista previa con 422: tope («paga en la caja»), sin casilla ni botón', async ({ page }) => {
      api.aPagar = [422, 'TOPE_EXCEDIDO', 'Este monto no se puede pagar en línea. Por favor paga en la caja.']
      await page.goto('/residente/pagar')
      await expect(page.getByText('Este monto no se puede pagar en línea. Por favor paga en la caja.')).toBeVisible()
      await expect(casilla(page)).toHaveCount(0)
      await expect(generar(page)).toHaveCount(0)
    })

    test('Mis tickets (frame 17): el pago SPEI dice el cargo aparte', async ({ page }) => {
      await page.goto('/residente/tickets')
      await expect(page.getByText('Tus pagos en la caja y en línea. Descarga el PDF de cada uno.')).toBeVisible()
      await expect(page.getByText('En línea · SPEI').first()).toBeVisible()
      await expect(page.getByText('$300.00 + $6.00 de cargo por servicio').first()).toBeVisible()
      await revisarPantalla(page, `17-mis-tickets-${m.nombre}`)
    })
  })
}
