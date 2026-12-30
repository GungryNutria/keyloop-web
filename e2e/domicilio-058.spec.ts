import AxeBuilder from '@axe-core/playwright'
import { expect, test, type Page } from '@playwright/test'
import { ApiFalsa, CONTRASENA } from './api-falsa'
import { conColonias, soloCalleYCasa, type DomiciliosFalsos } from './domicilios-falsos'
import { quieto } from './quieto'

// Elegir y agregar el domicilio (spec 058, SCRUM-89, frames 1a a 3b; AC-16 y AC-17). Nombres inventados.

const ANCHOS = [[1366, 768], [360, 740]] as const
const campo = (page: Page, nivel: string) => page.getByRole('combobox', { name: nivel, exact: true })
const COLONIA = 'Colonia', CALLE = 'Calle', EDIFICIO = 'Edificio o torre', DEPTO = 'Departamento o casa'
const opciones = (page: Page) => page.getByRole('listbox').getByRole('option')
const dialogo = (page: Page) => page.getByRole('dialog')
const siguiente = (page: Page) => page.getByRole('button', { name: /^Siguiente/ })
const agregarYUsar = (page: Page) => dialogo(page).getByRole('button', { name: 'Agregar y usar' })

async function abrirAlta(page: Page, domicilios: DomiciliosFalsos | null, ancho = 1366) {
  await page.setViewportSize({ width: ancho, height: ancho === 360 ? 740 : 768 })
  const api = new ApiFalsa()
  api.domicilios = domicilios
  await api.instalar(page)
  await page.goto('/entrar')
  await page.getByLabel('Usuario').fill('caja.norte')
  await page.getByLabel('Contraseña').fill(CONTRASENA)
  await page.keyboard.press('Enter')
  await expect(page.getByRole('heading', { name: /./ }).first()).toBeVisible()
  await expect(page.getByLabel('Contraseña')).toHaveCount(0)
  await page.goto('/alta')
  await page.getByLabel('Nombre', { exact: true }).fill('María Ejemplo')
  return api
}
async function elegir(page: Page, nivel: string, texto: string) {
  await campo(page, nivel).fill(texto)
  await page.getByRole('listbox', { name: nivel, exact: true }).getByRole('option').first().click()
}
async function agregar(page: Page, nivel: string, texto: string) {
  await campo(page, nivel).fill(texto)
  await page.getByRole('listbox', { name: nivel, exact: true }).getByRole('option').last().click()
  await expect(dialogo(page)).toBeVisible()
}
async function revisar(page: Page, nombre: string) {
  await quieto(page)
  if (process.env.CAPTURAS) await page.screenshot({ path: `${process.env.CAPTURAS}/${nombre}.png` })
  const r = await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa']).analyze()
  expect(r.violations.map((v) => `${v.id}: ${v.nodes.map((n) => n.target).join(' ')}`)).toEqual([])
  expect(await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)).toBe(0)
}

for (const [ancho] of ANCHOS) {
  test.describe(`a ${ancho}`, () => {
    test('con teclado: colonia, calle, edificio y departamento; el foco avanza solo y termina en Siguiente', async ({ page }) => {
      await abrirAlta(page, conColonias(), ancho)
      await expect(campo(page, CALLE)).toHaveAttribute('placeholder', 'Primero la colonia')
      await expect(campo(page, EDIFICIO)).toHaveAttribute('placeholder', 'Primero la calle')
      await expect(campo(page, DEPTO)).toHaveAttribute('placeholder', 'Primero el edificio')
      await revisar(page, `1a-${ancho}`)
      await campo(page, COLONIA).focus()
      await expect(opciones(page)).toHaveText(['Prado Azul4 calles', 'Prado Verde1 calle', 'Sin colonia1 calle', 'No está en la lista: agregar'])
      // Sin escribir no hay nada resaltado: un Enter de más no elige.
      await page.keyboard.press('Enter')
      await expect(campo(page, COLONIA)).toHaveValue('')
      await page.keyboard.type('azul')
      await page.keyboard.press('Enter')
      await expect(campo(page, CALLE)).toBeFocused()
      await page.keyboard.type('l')
      await expect(opciones(page)).toHaveText(['Lucero26 edificios', 'No está en la lista: agregar «l»'])
      await revisar(page, `1b-${ancho}`)
      await page.keyboard.press('Enter')
      await expect(campo(page, EDIFICIO)).toBeFocused()
      await page.keyboard.type('1')
      await expect(opciones(page).first()).toHaveText('Torre 14 deptos')
      await expect(opciones(page).nth(1)).toHaveText('Torre 104 deptos')
      await expect(opciones(page).last()).toBeInViewport()
      await revisar(page, `1c-${ancho}`)
      await page.keyboard.press('ArrowDown')
      await page.keyboard.press('Enter')
      await expect(campo(page, EDIFICIO)).toHaveValue('Torre 10')
      await expect(campo(page, DEPTO)).toBeFocused()
      await expect(opciones(page)).toHaveText(['101Vacío', '102Con residentes', '203Vacío', '204Vacío', 'No está en la lista: agregar'])
      await page.keyboard.type('depto 204')
      await page.keyboard.press('Enter')
      await expect(page.getByText('Torre 10, depto 204')).toBeVisible()
      await expect(page.getByText('Calle Lucero, Prado Azul')).toBeVisible()
      await expect(siguiente(page)).toBeFocused()
      await revisar(page, `1d-${ancho}`)
    })

    test('agregar un edificio que falta: queda elegido, lo escrito en el alta sigue y un doble clic no crea dos', async ({ page }) => {
      const api = await abrirAlta(page, conColonias(), ancho)
      await page.getByLabel('Nota (opcional)').fill('Llama antes de subir')
      await elegir(page, COLONIA, 'azul')
      await elegir(page, CALLE, 'veleta')
      await campo(page, EDIFICIO).fill('Torre 30')
      await expect(opciones(page)).toHaveText(['No está en la lista: agregar «Torre 30»'])
      await revisar(page, `2a-${ancho}`)
      await page.keyboard.press('Enter')
      await expect(dialogo(page).getByRole('heading')).toHaveText('Agregar un edificio')
      await expect(dialogo(page).getByRole('definition')).toHaveText(['Prado Azul', 'Veleta'])
      await expect(dialogo(page).getByLabel(EDIFICIO)).toHaveValue('Torre 30')
      await expect(dialogo(page).getByLabel(DEPTO)).toBeFocused()
      await page.keyboard.type('204')
      await revisar(page, `2b-${ancho}`)
      let soltar = () => {}
      api.domicilios!.lenta = { ruta: /^\/unidades$/, hasta: new Promise<void>((r) => { soltar = r }) }
      await agregarYUsar(page).dblclick()
      await page.waitForTimeout(100)
      soltar()
      await expect(dialogo(page)).toHaveCount(0)
      await expect(page.getByRole('status').filter({ hasText: 'Agregado a las listas.' })).toBeVisible()
      await expect(page.getByText('Torre 30, depto 204')).toBeVisible()
      await expect(siguiente(page)).toBeFocused()
      expect(api.domicilios!.creadas).toEqual([{ calleId: 'veleta', edificio: 'Torre 30', interior: '204' }])
      await expect(page.getByLabel('Nombre', { exact: true })).toHaveValue('María Ejemplo')
      await expect(page.getByLabel('Nota (opcional)')).toHaveValue('Llama antes de subir')
      await expect(page.getByRole('status').filter({ hasText: 'Paso 1' })).toBeVisible()
      await revisar(page, `2e-${ancho}`)
      // Ya está en las listas, y «Cambiar» conserva los niveles de arriba.
      await page.getByRole('button', { name: 'Cambiar', exact: true }).click()
      await expect(campo(page, COLONIA)).toHaveValue('Prado Azul')
      await expect(campo(page, CALLE)).toHaveValue('Veleta')
      await expect(campo(page, EDIFICIO)).toHaveValue('Torre 30')
      await expect(campo(page, DEPTO)).toBeFocused()
      await expect(opciones(page).first()).toHaveText('204Vacío')
    })

    test('si se parece, pregunta; si ya existe, se usa', async ({ page }) => {
      const api = await abrirAlta(page, conColonias(), ancho)
      await elegir(page, COLONIA, 'azul')
      await agregar(page, CALLE, 'Cometas')
      await expect(dialogo(page).getByRole('alert')).toContainText('¿Es «Cometa»?')
      await expect(agregarYUsar(page)).toHaveCount(0)
      await dialogo(page).getByLabel('Edificio o torre (opcional)').fill('Torre 3')
      await dialogo(page).getByLabel(DEPTO).fill('204')
      await revisar(page, `2c-${ancho}`)
      await dialogo(page).getByRole('button', { name: 'Usar Cometa' }).click()
      await expect(campo(page, CALLE)).toHaveValue('Cometa')
      // Sin edificios en esa calle, sigue directo la casa.
      await expect(campo(page, EDIFICIO)).toHaveAttribute('placeholder', 'Esta calle no tiene edificios')
      await expect(campo(page, DEPTO)).toBeFocused()

      await elegir(page, CALLE, 'veleta')
      await agregar(page, EDIFICIO, 'Torre 30')
      await dialogo(page).getByLabel(EDIFICIO).fill('Edificio 3')
      await dialogo(page).getByLabel(DEPTO).fill('204')
      await agregarYUsar(page).click()
      await expect(dialogo(page).getByRole('alert')).toContainText('«Torre 3» ya existe.')
      await expect(dialogo(page).getByRole('alert')).toBeFocused()
      await expect(dialogo(page).getByRole('button', { name: /diferente/ })).toHaveCount(0)
      await revisar(page, `2d-${ancho}`)
      await dialogo(page).getByRole('button', { name: 'Usar Torre 3' }).click()
      await expect(campo(page, EDIFICIO)).toHaveValue('Torre 3')
      await expect(campo(page, DEPTO)).toBeFocused()
      expect(api.domicilios!.creadas).toEqual([])
    })

    test('AC-17: una privada de calle y casa pide solo eso, y el alta termina', async ({ page }) => {
      const api = await abrirAlta(page, soloCalleYCasa(), ancho)
      await expect(campo(page, CALLE)).toBeVisible()
      await expect(campo(page, COLONIA)).toHaveCount(0)
      await expect(campo(page, EDIFICIO)).toHaveCount(0)
      await elegir(page, CALLE, 'dos')
      await expect(campo(page, DEPTO)).toBeFocused()
      await page.keyboard.type('1')
      await expect(opciones(page).first()).toHaveText('Casa 1Vacío')
      await expect(opciones(page).nth(1)).toHaveText('Casa 10Con residentes')
      await revisar(page, `3a-${ancho}`)
      await campo(page, DEPTO).fill('12')
      await page.keyboard.press('Enter')
      await expect(page.getByText('Casa 12', { exact: true })).toBeVisible()
      await expect(page.getByText('Calle Dos', { exact: true })).toBeVisible()
      await revisar(page, `3b-${ancho}`)
      await page.getByLabel('Teléfono').fill('5555550102')
      await page.getByRole('combobox', { name: 'Tipo de residente' }).click()
      await page.getByRole('option', { name: 'Propietario' }).click()
      for (const paso of ['Vehículos', 'TAGs', 'Resumen']) { await siguiente(page).click(); await expect(page.getByRole('status').filter({ hasText: paso })).toBeVisible() }
      await page.getByRole('button', { name: /^Guardar/ }).click()
      await expect(page).toHaveURL(/\/titular\/nuevo-1$/)
      expect(api.altas[0]).toMatchObject({ unidadId: 'dos-12' })
    })
  })
}

test('AC-16: cambiar la colonia o la calle limpia lo de abajo; Tab y salir del campo no eligen nada', async ({ page }) => {
  await abrirAlta(page, conColonias())
  await elegir(page, COLONIA, 'azul')
  await elegir(page, CALLE, 'lucero')
  await elegir(page, EDIFICIO, '4')
  await expect(campo(page, DEPTO)).toBeFocused()
  await page.keyboard.type('204')
  await page.keyboard.press('Tab')
  await expect(campo(page, DEPTO)).toHaveValue('')
  await expect(siguiente(page)).not.toBeFocused()
  await elegir(page, CALLE, 'veleta')
  await expect(campo(page, EDIFICIO)).toHaveValue('')
  await expect(campo(page, DEPTO)).toBeDisabled()
  await elegir(page, EDIFICIO, '3')
  await elegir(page, COLONIA, 'verde')
  // La única calle de esa colonia se llena sola, y no es la de antes.
  await expect(campo(page, CALLE)).toHaveValue('Lucero')
  await expect(campo(page, EDIFICIO)).toHaveValue('')
  await expect(campo(page, EDIFICIO)).toBeFocused()
  await expect(opciones(page)).toHaveText(['Torre 14 deptos', 'Torre 24 deptos', 'No está en la lista: agregar'])
  // Sin completar no se sigue, y el foco va al que falta.
  await page.getByLabel('Teléfono').fill('5555550102')
  await page.getByRole('combobox', { name: 'Tipo de residente' }).click()
  await page.getByRole('option', { name: 'Propietario' }).click()
  await siguiente(page).click()
  await expect(page.getByRole('alert').filter({ hasText: 'Falta elegir el domicilio.' })).toBeVisible()
  await expect(campo(page, EDIFICIO)).toBeFocused()
})

test('casas sueltas en una calle con edificios, y una calle sin edificios', async ({ page }) => {
  const api = await abrirAlta(page, conColonias())
  await elegir(page, COLONIA, 'azul')
  await elegir(page, CALLE, 'veleta')
  await expect(opciones(page).first()).toHaveText('Sin edificio (2 casas)')
  await opciones(page).first().click()
  await elegir(page, DEPTO, '7')
  await expect(page.getByText('Casa 7', { exact: true })).toBeVisible()
  await page.getByRole('button', { name: 'Cambiar', exact: true }).click()
  await expect(campo(page, EDIFICIO)).toHaveValue('Sin edificio (2 casas)')
  await elegir(page, CALLE, 'brisa')
  await agregar(page, DEPTO, '15')
  await agregarYUsar(page).click()
  await expect(page.getByText('Casa 15', { exact: true })).toBeVisible()
  expect(api.domicilios!.creadas).toEqual([{ calleId: 'brisa', interior: '15' }])
})

test('una calle que ya existe sin colonia se usa: no se crea otra', async ({ page }) => {
  const api = await abrirAlta(page, conColonias())
  await elegir(page, COLONIA, 'azul')
  await agregar(page, CALLE, 'calle farol')
  await expect(dialogo(page).getByRole('alert')).toContainText('«Farol» ya existe.')
  await expect(dialogo(page).getByRole('alert')).toContainText('Todavía no tiene colonia.')
  await dialogo(page).getByLabel(DEPTO).fill('9')
  // El Enter que sigue al que abrió el diálogo no cuenta (`MISMO_IMPULSO_MS`).
  await page.waitForTimeout(500)
  await page.keyboard.press('Enter')
  await expect(dialogo(page).getByRole('alert')).toBeFocused()
  expect(api.domicilios!.creadas).toEqual([])
  await dialogo(page).getByRole('button', { name: 'Usar Farol' }).click()
  await expect(campo(page, COLONIA)).toHaveValue('Sin colonia')
  await expect(campo(page, CALLE)).toHaveValue('Farol')
  await elegir(page, DEPTO, '9')
  await expect(page.getByText('Casa 9', { exact: true })).toBeVisible()
  await expect(page.getByText('Calle Farol', { exact: true })).toBeVisible()
})

test('la calle que otra caja agregó mientras tanto se encuentra antes de crear', async ({ page }) => {
  const api = await abrirAlta(page, conColonias())
  await elegir(page, COLONIA, 'azul')
  await agregar(page, CALLE, 'Granito')
  await dialogo(page).getByLabel(DEPTO).fill('3')
  api.domicilios!.calles.push({ id: 'granito', nombre: 'Granito', claveCorta: 'GRANITO', coloniaId: null })
  await agregarYUsar(page).click()
  await expect(dialogo(page).getByRole('alert')).toContainText('«Granito» ya existe.')
  expect(api.domicilios!.creadas).toEqual([])
})

test('colonia, calle y casa nuevas; «No, es diferente» agrega', async ({ page }) => {
  const api = await abrirAlta(page, conColonias())
  await agregar(page, COLONIA, 'Prado Lila')
  await expect(dialogo(page).getByLabel(CALLE, { exact: true })).toBeFocused()
  await dialogo(page).getByLabel(CALLE, { exact: true }).fill('Farola')
  await dialogo(page).getByLabel(DEPTO).fill('1')
  await agregarYUsar(page).click()
  await expect(dialogo(page).getByRole('alert')).toContainText('¿Es «Farol»?')
  await dialogo(page).getByRole('button', { name: 'No, es diferente: agregar' }).click()
  await expect(page.getByText('Calle Farola, Prado Lila')).toBeVisible()
  expect(api.domicilios!.creadas).toEqual([{ calle: 'Farola', colonia: 'Prado Lila', interior: '1' }])
})

test('la casa que otra caja acaba de agregar (409) se ofrece y se usa', async ({ page }) => {
  const api = await abrirAlta(page, conColonias())
  await elegir(page, COLONIA, 'azul')
  await elegir(page, CALLE, 'lucero')
  await elegir(page, EDIFICIO, '4')
  await agregar(page, DEPTO, '305')
  api.domicilios!.unidades.push({ id: 'de-otra', calleId: 'lucero', edificioId: 'lucero-4', interior: '305' })
  await agregarYUsar(page).click()
  await expect(dialogo(page).getByRole('alert')).toContainText('«Torre 4, depto 305» ya existe.')
  await dialogo(page).getByRole('button', { name: 'Usar ese domicilio' }).click()
  await expect(page.getByText('Torre 4, depto 305')).toBeVisible()
  await expect(page.getByText('Calle Lucero, Prado Azul')).toBeVisible()
  await expect(page.getByText('Agregado a las listas.')).toHaveCount(0)
})

test('sin red el diálogo sigue abierto con lo escrito; si sí se guardó, al repetir se usa la misma', async ({ page }) => {
  const api = await abrirAlta(page, conColonias())
  await elegir(page, COLONIA, 'azul')
  await elegir(page, CALLE, 'lucero')
  await agregar(page, EDIFICIO, 'Torre 40')
  await dialogo(page).getByLabel(DEPTO).fill('1')
  api.sinRed = /POST .*\/unidades$/
  await agregarYUsar(page).click()
  await expect(dialogo(page).getByRole('alert')).toContainText('No se pudo conectar')
  await expect(dialogo(page).getByLabel(EDIFICIO)).toHaveValue('Torre 40')
  await expect(dialogo(page).getByLabel(DEPTO)).toHaveValue('1')
  expect(api.domicilios!.creadas).toHaveLength(0)
  api.sinRed = null
  api.pierdeRespuesta = /POST .*\/unidades$/
  await agregarYUsar(page).click()
  await expect(dialogo(page).getByRole('alert')).toContainText('No se pudo conectar')
  api.pierdeRespuesta = null
  await agregarYUsar(page).click()
  await dialogo(page).getByRole('button', { name: 'Usar ese domicilio' }).click()
  await expect(page.getByText('Torre 40, depto 1')).toBeVisible()
  await expect(page.getByLabel('Nombre', { exact: true })).toHaveValue('María Ejemplo')
  expect(api.domicilios!.edificios.filter((e) => e.nombre === 'Torre 40')).toHaveLength(1)
})

test('la respuesta tardía de una calle anterior no se ve en la nueva', async ({ page }) => {
  const d = conColonias()
  let soltar = () => {}
  d.lenta = { ruta: /\/calles\/lucero\/edificios/, hasta: new Promise<void>((r) => { soltar = r }) }
  await abrirAlta(page, d)
  await elegir(page, COLONIA, 'azul')
  await elegir(page, CALLE, 'lucero')
  await expect(page.getByText('Cargando…')).toBeVisible()
  await elegir(page, CALLE, 'veleta')
  await expect(opciones(page)).toHaveText(['Sin edificio (2 casas)', 'Torre 34 deptos', 'Torre 54 deptos', 'No está en la lista: agregar'])
  const llego = page.waitForResponse(/lucero\/edificios/)
  soltar()
  await llego
  await page.waitForTimeout(200)
  await expect(opciones(page)).toHaveCount(4)
  await expect(campo(page, CALLE)).toHaveValue('Veleta')
})

test('una lista que falla se reintenta sin perder lo elegido', async ({ page }) => {
  const api = await abrirAlta(page, conColonias())
  await elegir(page, COLONIA, 'azul')
  api.sinRed = /edificios$/
  await elegir(page, CALLE, 'lucero')
  await expect(opciones(page)).toHaveText(['No se pudo cargar. Reintentar'])
  api.sinRed = null
  await page.keyboard.press('Enter')
  await expect(opciones(page).first()).toHaveText('Torre 14 deptos')
  await expect(campo(page, CALLE)).toHaveValue('Lucero')

  api.sinRed = /colonias$/
  await page.goto('/alta')
  await expect(page.getByText('No se pudieron cargar los domicilios.')).toBeVisible()
  api.sinRed = null
  await page.getByRole('button', { name: 'Reintentar' }).click()
  await expect(campo(page, COLONIA)).toBeVisible()
})

test('con la API anterior se elige y se crea como antes', async ({ page }) => {
  const api = await abrirAlta(page, null)
  await page.getByLabel('Unidad (obligatoria)').fill('uno')
  await page.getByRole('option', { name: /UNO-A-102/ }).click()
  await expect(siguiente(page)).toBeFocused()
  await page.getByRole('button', { name: 'Cambiar', exact: true }).click()
  await expect(page.getByLabel('Unidad (obligatoria)')).toBeVisible()
  await expect(page.getByRole('button', { name: 'Crear unidad' })).toBeVisible()
  expect(api.domicilios).toBeNull()
})

/** Escribe el nombre completo y lo elige con Enter: MUI no avisa que el texto cambió, porque no cambió. */
async function exacto(page: Page, nivel: string, texto: string) {
  await campo(page, nivel).fill(texto)
  await expect(page.getByRole('listbox', { name: nivel, exact: true }).getByRole('option').first()).toContainText(texto)
  await page.keyboard.press('Enter')
}
/** Azul con Lucero (131 y 141) y Veleta (solo 900); Verde con una sola calle, Cedro. */
function conUnicos() {
  const d = conColonias()
  d.calles = [
    { id: 'lucero', nombre: 'Lucero', claveCorta: 'LUCERO', coloniaId: 'azul' }, { id: 'veleta', nombre: 'Veleta', claveCorta: 'VELETA', coloniaId: 'azul' },
    { id: 'cedro', nombre: 'Cedro', claveCorta: 'CEDRO', coloniaId: 'verde' },
  ]
  d.edificios = [
    { id: 'l131', nombre: '131', calleId: 'lucero' }, { id: 'l141', nombre: '141', calleId: 'lucero' }, { id: 'v900', nombre: '900', calleId: 'veleta' },
    { id: 'c1', nombre: '1', calleId: 'cedro' }, { id: 'c2', nombre: '2', calleId: 'cedro' },
  ]
  d.unidades = d.edificios.flatMap((e) => ['101', '102'].map((interior) => ({ id: `${e.id}-${interior}`, calleId: e.calleId, edificioId: e.id, interior })))
  return d
}

test('con el nombre exacto de la calle, al cambiar de colonia se ve la calle que se guarda', async ({ page }) => {
  await abrirAlta(page, conUnicos())
  await exacto(page, COLONIA, 'Prado Azul')
  await exacto(page, CALLE, 'Lucero')
  await expect(campo(page, EDIFICIO)).toBeFocused()
  await exacto(page, COLONIA, 'Prado Verde')
  await expect(campo(page, EDIFICIO)).toBeFocused()
  await expect(campo(page, CALLE)).toHaveValue('Cedro')
  await exacto(page, EDIFICIO, '2')
  await exacto(page, DEPTO, '101')
  await expect(page.getByText('Calle Cedro, Prado Verde')).toBeVisible()
})

test('con el nombre exacto del edificio, al cambiar de calle se ve el edificio que se guarda', async ({ page }) => {
  await abrirAlta(page, conUnicos())
  await exacto(page, COLONIA, 'Prado Azul')
  // Veleta queda leída: al volver a ella su único edificio está desde el primer momento.
  await exacto(page, CALLE, 'Veleta')
  await expect(campo(page, EDIFICIO)).toHaveValue('900')
  await exacto(page, CALLE, 'Lucero')
  await exacto(page, EDIFICIO, '131')
  await expect(campo(page, DEPTO)).toBeFocused()
  await exacto(page, CALLE, 'Veleta')
  await expect(campo(page, DEPTO)).toBeFocused()
  await expect(campo(page, EDIFICIO)).toHaveValue('900')
  await expect(campo(page, DEPTO)).toHaveValue('')
  await exacto(page, DEPTO, '101')
  await expect(page.getByText(/900, depto 101/)).toBeVisible()
})

test('volver a escribir y elegir lo ya elegido tampoco deja el texto pegado', async ({ page }) => {
  await abrirAlta(page, conColonias())
  await exacto(page, COLONIA, 'Prado Azul')
  await expect(campo(page, CALLE)).toBeFocused()
  await exacto(page, COLONIA, 'Prado Azul')
  // Usar Farol, que no tiene colonia, cambia el nivel de arriba.
  await agregar(page, CALLE, 'Farol')
  await dialogo(page).getByRole('button', { name: 'Usar Farol' }).click()
  await expect(campo(page, COLONIA)).toHaveValue('Sin colonia')
  await expect(campo(page, CALLE)).toHaveValue('Farol')
  await expect(campo(page, DEPTO)).toBeFocused()
})

test('otra casa «Sin edificio» en una calle con edificios: explica por qué pide edificio', async ({ page }) => {
  await abrirAlta(page, conColonias(), 360)
  await elegir(page, COLONIA, 'azul')
  await elegir(page, CALLE, 'veleta')
  await elegir(page, EDIFICIO, 'sin edificio')
  await agregar(page, DEPTO, '9')
  await expect(dialogo(page).getByText(/^Esta calle ya tiene edificios/)).toBeVisible()
  await revisar(page, '2f-360')
  await agregarYUsar(page).click()
  await expect(dialogo(page).getByText('Escribe el edificio o torre.')).toBeVisible()
})

// Al cerrarse, el diálogo regresa el foco a su campo, que abre su lista, y de ahí el foco salta al nivel que sigue: la primera no debe quedarse abierta.
/** Las listas a la vista son exactamente estas, y siguen siéndolo cuando todo se asienta; con Esc no queda ninguna. */
async function soloAbiertas(page: Page, niveles: string[]) {
  await expect(dialogo(page)).toHaveCount(0)
  await quieto(page)
  await page.waitForTimeout(200)
  expect(await page.getByRole('listbox').evaluateAll((l) => l.map((x) => x.getAttribute('aria-label')))).toEqual(niveles)
  if (niveles.length) await expect(campo(page, niveles[0]!)).toBeFocused()
}
for (const [ancho, alto] of ANCHOS) {
  test(`a ${ancho}: después de cada salida del diálogo solo queda abierta la lista que toca`, async ({ page }) => {
    const api = await abrirAlta(page, conColonias(), ancho)
    const usar = (n: string) => dialogo(page).getByRole('button', { name: n }).click()
    // «Usar» en cada nivel.
    await agregar(page, COLONIA, 'Prado Azules')
    await usar('Usar Prado Azul')
    await soloAbiertas(page, [CALLE])
    await agregar(page, CALLE, 'Luceros')
    await dialogo(page).getByLabel('Edificio o torre (opcional)').fill('Torre 3')
    await dialogo(page).getByLabel(DEPTO).fill('9')
    await usar('Usar Lucero')
    await soloAbiertas(page, [EDIFICIO])
    if (process.env.CAPTURAS) await page.screenshot({ path: `${process.env.CAPTURAS}/usar-lucero-${ancho}.png` })
    await agregar(page, EDIFICIO, 'Edificio 4')
    await usar('Usar Torre 4')
    await soloAbiertas(page, [DEPTO])
    // «Volver», Esc y clic fuera regresan al mismo campo.
    const salidas = [() => usar('Volver'), () => page.keyboard.press('Escape'), ...(ancho === 360 ? [] : [() => page.mouse.click(5, alto - 5)])]
    for (const salir of salidas) {
      await agregar(page, DEPTO, '305')
      await salir()
      await soloAbiertas(page, [DEPTO])
      await page.keyboard.press('Escape')
      await soloAbiertas(page, [])
    }
    // El 409, «Usar» una casa y «Agregar y usar» completan el domicilio: ninguna.
    const cambiar = async () => { await page.getByRole('button', { name: 'Cambiar', exact: true }).click(); await expect(campo(page, DEPTO)).toBeFocused() }
    await agregar(page, DEPTO, '305')
    api.domicilios!.unidades.push({ id: 'de-otra', calleId: 'lucero', edificioId: 'lucero-4', interior: '305' })
    await agregarYUsar(page).click()
    await usar('Usar ese domicilio')
    await soloAbiertas(page, [])
    await expect(siguiente(page)).toBeFocused()
    await cambiar()
    await agregar(page, DEPTO, 'depto 204')
    await usar('Usar 204')
    await soloAbiertas(page, [])
    await expect(siguiente(page)).toBeFocused()
    await cambiar()
    await agregar(page, DEPTO, '306')
    await agregarYUsar(page).click()
    await soloAbiertas(page, [])
    await expect(siguiente(page)).toBeFocused()
  })
}
