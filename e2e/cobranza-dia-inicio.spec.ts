import AxeBuilder from '@axe-core/playwright'
import { expect, test, type Page } from '@playwright/test'
import { ApiFalsa, CONTRASENA } from './api-falsa'
import { quieto } from './quieto'

// Spec 007 (AC-9, AC-10): día de inicio del periodo en Configuración > Cobranza y periodo en curso desde la API.
// D es el último día al corriente (D-7). Contrato: keyloop-api@dbf4083. Con CAPTURAS_007=<carpeta> guarda las capturas
// con los nombres de las maquetas de docs/diseno/007/.

async function entrar(page: Page, usuario: string, preparar?: (api: ApiFalsa) => void) {
  const api = new ApiFalsa()
  preparar?.(api)
  await api.instalar(page)
  await page.goto('/entrar')
  await page.getByLabel('Usuario').fill(usuario)
  await page.getByLabel('Contraseña').fill(CONTRASENA)
  await page.getByRole('button', { name: /^Entrar/ }).click()
  if (usuario === 'admin.demo') await page.getByRole('button', { name: /^Entrar a/ }).click()
  await expect(page).toHaveURL('/')
  return api
}

async function sinViolacionesGraves(page: Page) {
  await quieto(page)
  const r = await new AxeBuilder({ page }).analyze()
  expect(r.violations.filter((v) => v.impact === 'serious' || v.impact === 'critical'), JSON.stringify(r.violations.map((v) => v.id))).toEqual([])
}

async function captura(page: Page, nombre: string) {
  const carpeta = process.env.CAPTURAS_007
  if (!carpeta) return
  // El contenido hace scroll dentro del shell: se baja hasta el final de la confirmación, si la hay, para verla completa.
  const fin = page.getByRole('region', { name: /^Confirmar/ }).getByRole('button', { name: /^Guardar/ })
  if (await fin.count()) await fin.scrollIntoViewIfNeeded()
  await page.screenshot({ path: `${carpeta}/${nombre}.png` })
}

const panel = (page: Page) => page.getByRole('region', { name: 'Cobranza', exact: true })
const dia = (page: Page) => page.getByRole('spinbutton', { name: 'Día de inicio del periodo' })
const gracia = (page: Page) => page.getByRole('spinbutton', { name: 'Meses de gracia' })
const aviso = (page: Page) => page.getByRole('spinbutton', { name: 'Días de aviso' })
const revisar = (page: Page) => page.getByRole('button', { name: 'Revisar cambio' })
const confirmacion = (page: Page) => page.getByRole('region', { name: /^Confirmar/ })
const guardar = (page: Page) => confirmacion(page).getByRole('button', { name: /^Guardar/ })

// Spec 017 (W-1): sin días para pagar (N=0) el corte es D+1; la ayuda del periodo ya no dice "desde el D+1 ya hay atraso" y la
// de la gracia ya no nombra MOROSO ni SUSPENDER (decisión del Chief, 2026-12-16).
const SIN_DIAS_G1 = (d: number) => `Sin días para pagar, el corte es el día ${d + 1} de cada periodo.`
const GRACIA_1 = (d: number) => `Con 1 mes de gracia, en el corte del ${d + 1} sale quien deba más de 1 periodo, contando el que empezó el ${d}. Quien deba hasta 1 sigue en la carga.`
const PERIODO_D1 = 'Cada periodo es un mes de calendario.'
const PERIODO_D15_DIC = 'Cada periodo va del 15 al 15 del mes siguiente y lleva el nombre del mes en que empieza. Por ejemplo, dic 2026 va del 15 dic 2026 al 15 ene 2027.'
const ADVERTENCIA = (d: number) => `Cambiar el día mueve los vencimientos al instante.Al guardar, el vencimiento, el aviso, la morosidad y la suspensión de todos los TAGs de esta privada se cuentan desde el día ${d}. Lo pagado no se toca: cada TAG sigue pagado hasta el mismo periodo, pero algunos pueden cambiar de estado y entrar o salir de la carga al panel.`
const NOTA_SIN_DIA = 'Cambia el estado de cobranza de los TAGs de esta privada y, con él, quién entra a la carga al panel. Solo cambia esta privada.'

async function abrirCobranza(page: Page) {
  await page.goto('/configuracion/cobranza')
  await expect(page.getByRole('heading', { name: 'Configuración · Cobranza', level: 1 })).toBeVisible()
  await expect(dia(page)).toBeVisible()
}

/** Textos de ayuda del panel, en orden: periodo, días para pagar, gracia y aviso. */
const ayudas = (page: Page) => panel(page).locator(':scope > p').allInnerTexts()

test.describe('Spec 007: día de inicio del periodo (AC-9)', () => {
  test('D=1: campos en orden, ayuda de mes de calendario, gracia de siempre y aviso con el día; sin cambios no se revisa', async ({ page }) => {
    await entrar(page, 'admin.demo')
    await abrirCobranza(page)
    await expect(panel(page).getByRole('spinbutton')).toHaveCount(4)
    expect(await panel(page).locator('label').allInnerTexts()).toEqual(['Día de inicio del periodo', 'Días para pagar', 'Meses de gracia', 'Días de aviso'])
    await expect(dia(page)).toHaveValue('1')
    await expect(dia(page)).toHaveAttribute('min', '1')
    await expect(dia(page)).toHaveAttribute('max', '28')
    await expect(dia(page)).toHaveCSS('text-align', 'right')
    // Spec 017 (UX-W1-1): rejilla 2×2, todos de 200 px.
    expect((await dia(page).boundingBox())!.width).toBe((await gracia(page).boundingBox())!.width)
    expect(await ayudas(page)).toEqual([PERIODO_D1, SIN_DIAS_G1(1), GRACIA_1(1), 'Con 5 días de aviso, un TAG que vence el día 1 o en los próximos 5 días se marca como próximo a vencer; en pantalla sigue «Al corriente».'])
    await expect(revisar(page)).toBeDisabled()
    await sinViolacionesGraves(page)
    await captura(page, '01-cobranza-d1-1366')
  })

  test('D=15 guardado: campo en 15, ayuda "del 15 al 15" con el periodo en curso de la API y aviso sin "este mes"', async ({ page }) => {
    await entrar(page, 'admin.demo', (api) => { api.cobranza = { mesesGracia: 1, diasAviso: 7, diaInicioPeriodo: 15 }; api.hoyPrivada = '2026-12-20' })
    await abrirCobranza(page)
    await expect(dia(page)).toHaveValue('15')
    const textos = await ayudas(page)
    expect(textos).toEqual([PERIODO_D15_DIC, SIN_DIAS_G1(15), GRACIA_1(15), 'Con 7 días de aviso, un TAG que vence el día 15 o en los próximos 7 días se marca como próximo a vencer; en pantalla sigue «Al corriente».'])
    expect(textos.join(' ')).not.toContain('este mes')
    // El campo apunta a la ayuda del periodo.
    const ayudaId = await dia(page).getAttribute('aria-describedby')
    await expect(page.locator(`[id="${ayudaId}"]`)).toHaveText(PERIODO_D15_DIC)
    await sinViolacionesGraves(page)
    await captura(page, '02-cobranza-d15-1366')
  })

  test('error 1 a 28: mensaje junto al campo, Revisar deshabilitado y la ayuda sigue con el día guardado', async ({ page }) => {
    await entrar(page, 'admin.demo')
    await abrirCobranza(page)
    for (const malo of ['0', '29', '']) {
      await dia(page).fill(malo)
      await expect(panel(page).getByRole('alert')).toHaveText('Escribe un día del 1 al 28.')
      await expect(dia(page)).toHaveAttribute('aria-invalid', 'true')
      await expect(revisar(page)).toBeDisabled()
      expect((await ayudas(page))[0]).toBe(PERIODO_D1)
    }
    // Con el error, el campo sigue describiéndose con su mensaje y con la ayuda.
    expect((await dia(page).getAttribute('aria-describedby'))!.split(' ')).toHaveLength(2)
    await dia(page).fill('29')
    await sinViolacionesGraves(page)
    await captura(page, '04-cobranza-error-dia-1366')

    // Un día válido actualiza los textos en vivo y habilita Revisar.
    await dia(page).fill('15')
    await expect(panel(page).getByRole('alert')).toHaveCount(0)
    await expect(revisar(page)).toBeEnabled()
    expect(await ayudas(page)).toEqual([
      PERIODO_D15_DIC, // el ejemplo usa el periodo en curso con el día guardado (D=1, hoy 2026-12-05): dic 2026
      SIN_DIAS_G1(15),
      GRACIA_1(15),
      'Con 5 días de aviso, un TAG que vence el día 15 o en los próximos 5 días se marca como próximo a vencer; en pantalla sigue «Al corriente».',
    ])
    await captura(page, '03-cobranza-editando-1366')
  })

  test('1 cambio (solo el día): título de un cambio, advertencia, nota corta, foco fuera de Guardar y PATCH solo con el día', async ({ page }) => {
    const api = await entrar(page, 'admin.demo')
    await abrirCobranza(page)
    await dia(page).fill('15')
    await revisar(page).click()
    await expect(confirmacion(page).getByRole('heading')).toHaveText('Confirmar cambio: día de inicio del periodo de 1 a 15')
    const advertencia = confirmacion(page).getByRole('note')
    await expect(advertencia).toHaveText(ADVERTENCIA(15))
    await expect(advertencia).toHaveCSS('border-top-width', '1px')
    await expect(advertencia).toHaveCSS('border-top-color', 'rgb(22, 28, 38)') // ink
    await expect(advertencia).toHaveCSS('border-top-left-radius', '6px')
    await expect(guardar(page)).toHaveAttribute('aria-describedby', (await advertencia.getAttribute('id'))!)
    await expect(confirmacion(page).getByText('Solo cambia esta privada.', { exact: true })).toBeVisible()
    await expect(confirmacion(page).getByText(NOTA_SIN_DIA)).toHaveCount(0)
    // El foco no salta a la acción que confirma; el orden de tabulación es Día, Días para pagar, Meses, Días de aviso, Revisar, Volver, Guardar.
    await expect(guardar(page)).not.toBeFocused()
    await dia(page).focus()
    for (const siguiente of [page.getByRole('spinbutton', { name: 'Días para pagar' }), gracia(page), aviso(page), revisar(page), confirmacion(page).getByRole('button', { name: 'Volver' }), guardar(page)]) {
      await page.keyboard.press('Tab')
      await expect(siguiente).toBeFocused()
    }
    await sinViolacionesGraves(page)
    await captura(page, '05-confirmar-dia-1366')

    await guardar(page).click()
    await expect(page.getByText('Cobranza guardada. Solo cambia esta privada.')).toBeVisible()
    expect(api.parchesConfig).toEqual([{ diaInicioPeriodo: 15 }])
    await expect(confirmacion(page)).toHaveCount(0)
    // Lo vuelve a leer de la API: 2026-12-05 con D=15 cae en el periodo de noviembre (con D=1 era diciembre).
    await expect(dia(page)).toHaveValue('15')
    await expect(revisar(page)).toBeDisabled()
    expect((await ayudas(page))[0]).toContain('Por ejemplo, nov 2026 va del 15 nov 2026 al 15 dic 2026')
  })

  test('2 cambios (día y aviso): "Confirmar 2 cambios", filas en orden y advertencia; el PATCH lleva ambos', async ({ page }) => {
    const api = await entrar(page, 'admin.demo', (a) => { a.cobranza.diasAviso = 7 })
    await abrirCobranza(page)
    await dia(page).fill('15')
    await aviso(page).fill('5')
    await revisar(page).click()
    await expect(confirmacion(page).getByRole('heading')).toHaveText('Confirmar 2 cambios')
    expect(await confirmacion(page).locator('p').allInnerTexts()).toEqual([
      expect.stringMatching(/^Día de inicio del periodo\s+de 1 a 15$/),
      expect.stringMatching(/^Días de aviso\s+de 7 a 5$/),
      'Cambiar el día mueve los vencimientos al instante.',
      expect.stringContaining('se cuentan desde el día 15.'),
      'Solo cambia esta privada.',
    ])
    await sinViolacionesGraves(page)
    await captura(page, '06-confirmar-dos-cambios-1366')
    await guardar(page).click()
    await expect(page.getByText('Cobranza guardada. Solo cambia esta privada.')).toBeVisible()
    expect(api.parchesConfig).toEqual([{ diaInicioPeriodo: 15, diasAviso: 5 }])
  })

  test('gracia y aviso sin el día: lista los dos (antes solo decía gracia), sin advertencia y con la nota de siempre', async ({ page }) => {
    const api = await entrar(page, 'admin.demo')
    await abrirCobranza(page)
    await gracia(page).fill('2')
    await aviso(page).fill('7')
    await revisar(page).click()
    await expect(confirmacion(page).getByRole('heading')).toHaveText('Confirmar 2 cambios')
    await expect(confirmacion(page).getByText(/^Meses de gracia\s*de 1 a 2$/)).toBeVisible()
    await expect(confirmacion(page).getByText(/^Días de aviso\s*de 5 a 7$/)).toBeVisible()
    await expect(confirmacion(page).getByRole('note')).toHaveCount(0)
    await expect(guardar(page)).not.toHaveAttribute('aria-describedby')
    await expect(confirmacion(page).getByText(NOTA_SIN_DIA)).toBeVisible()
    await captura(page, '07-confirmar-sin-dia-1366')
    await guardar(page).click()
    await expect(page.getByText('Cobranza guardada. Solo cambia esta privada.')).toBeVisible()
    expect(api.parchesConfig).toEqual([{ mesesGracia: 2, diasAviso: 7 }])

    // Un solo cambio que no es el día conserva el título de hoy.
    await gracia(page).fill('3')
    await revisar(page).click()
    await expect(confirmacion(page).getByRole('heading')).toHaveText('Confirmar cambio: meses de gracia de 2 a 3')
  })

  test('400 de la API: el mensaje del campo en el alert y el panel sigue abierto', async ({ page }) => {
    const api = await entrar(page, 'admin.demo', (a) => { a.rechazarDia = true })
    await abrirCobranza(page)
    await dia(page).fill('15')
    await revisar(page).click()
    await guardar(page).click()
    await expect(confirmacion(page).getByRole('alert')).toHaveText('El día de inicio del periodo va del 1 al 28.')
    await expect(confirmacion(page).getByRole('heading')).toHaveText('Confirmar cambio: día de inicio del periodo de 1 a 15')
    expect(api.parchesConfig).toEqual([{ diaInicioPeriodo: 15 }])
    expect(api.cobranza.diaInicioPeriodo).toBe(1)
    await sinViolacionesGraves(page)
    await captura(page, '08-confirmar-400-1366')
  })

  test('Privadas: el día de inicio del periodo se copia con la configuración', async ({ page }) => {
    await entrar(page, 'admin.demo')
    await page.goto('/configuracion/privadas')
    await page.getByRole('button', { name: 'Nueva privada' }).click()
    await expect(page.getByText(/días de aviso, día de inicio del periodo, métodos de pago/)).toBeVisible()
  })

  test('360 px: Configuración no se monta (captura 09)', async ({ page }) => {
    await entrar(page, 'admin.demo')
    await page.setViewportSize({ width: 360, height: 740 })
    await page.goto('/configuracion/cobranza')
    await expect(dia(page)).toHaveCount(0)
    await captura(page, '09-cobranza-360')
  })
})

test.describe('Spec 007: periodo en curso desde la API, no del reloj de la caja (AC-10)', () => {
  // Reloj del navegador en diciembre; la privada (D=15, hoy 2026-12-10) sigue en el periodo de noviembre.
  const preparar = (api: ApiFalsa) => { api.cobranza.diaInicioPeriodo = 15; api.hoyPrivada = '2026-12-10' }
  const marcaMesEnCurso = async (tira: ReturnType<Page['getByRole']>) => {
    await expect(tira.locator('[title="nov 2026"]')).toHaveCSS('border-top-width', '2px')
    const diciembre = tira.locator('[title="dic 2026"]')
    if (await diciembre.count()) await expect(diciembre).not.toHaveCSS('border-top-width', '2px')
  }

  test.beforeEach(async ({ page }) => {
    await page.clock.setFixedTime(new Date('2026-12-20T12:00:00-06:00'))
  })

  test('la tira de la Ficha marca noviembre', async ({ page }) => {
    await entrar(page, 'caja.norte', preparar)
    expect(await page.evaluate(() => new Date().getMonth())).toBe(11) // el camino viejo (mesDeHoy) marcaría diciembre
    await page.goto('/titular/maria')
    const tira = page.getByRole('img', { name: /^Pagado hasta oct 2026/ })
    await expect(tira).toHaveAccessibleName('Pagado hasta oct 2026, de dic 2025 a nov 2026')
    await marcaMesEnCurso(tira)
    await captura(page, 'ac10-ficha-noviembre')
  })

  test('la tira del Cobro marca noviembre', async ({ page }) => {
    await entrar(page, 'caja.norte', preparar)
    await page.goto('/titular/maria/cobrar')
    const tira = page.getByRole('img', { name: /^Pagado hasta oct 2026/ }).first()
    await expect(tira).toBeVisible()
    await marcaMesEnCurso(tira)
    await captura(page, 'ac10-cobro-noviembre')
  })
})
