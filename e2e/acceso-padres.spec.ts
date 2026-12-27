import AxeBuilder from '@axe-core/playwright'
import { expect, test, type Page } from '@playwright/test'
import { ApiFalsa, CONTRASENA, fichaDeSofia, tagEscolar } from './api-falsa'

// Spec 028, fase 1: acceso de padres de familia y ciclo único, con la API simulada (contrato keyloop-api #112). Datos ficticios.
// Solo local. Con CAPTURAS_028=<carpeta> guarda las capturas con los nombres de los mockups de docs/diseno/028/.

type Acceso = ApiFalsa['accesoPadres']
const ROSA = { id: 'u4', nombre: 'Rosa Garza' }
const SUSPENDIDO: Acceso = { suspendido: true, cambiadoEn: '2026-12-21T15:10:00.000Z', cambiadoPor: ROSA, cargaPendiente: false, afecta: { titulares: 62, tags: 71, sinPuesto: 4 } }
const REABIERTO: Acceso = { ...SUSPENDIDO, suspendido: false, cambiadoEn: '2027-01-07T14:40:00.000Z' }
const CICLO = { id: 'c-1', nombre: '2026-2027', inicio: '2026-08-31', fin: '2027-07-09' }
const cargaDel = (generadaEn: string, id = 'cg1', tags = 322) => ({ id, generadaEn, generadaPor: { id: 'u3', nombre: 'Luis Medina' }, filas: 212, tags })

async function entrar(page: Page, usuario: string, preparar?: (api: ApiFalsa) => void, ancho = 1366) {
  if (ancho !== 1366) await page.setViewportSize({ width: ancho, height: 740 })
  const api = new ApiFalsa()
  api.hoyPrivada = '2026-12-21'
  // Con D = 15 y N = 10 el corte de diciembre es el 26: el aviso del corte no se mete en estos escenarios.
  api.cobranza = { ...api.cobranza, diaInicioPeriodo: 15, diasParaPagar: 10 }
  api.cargas = [cargaDel('2026-11-28T15:12:00.000Z')]
  api.ciclo = { ...CICLO }
  api.titulares.set('sofia', fichaDeSofia())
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
  // Los diálogos entran con una transición: axe mediría el contraste a media opacidad.
  await page.waitForTimeout(350)
  const r = await new AxeBuilder({ page }).analyze()
  expect(r.violations.filter((v) => v.impact === 'serious' || v.impact === 'critical'), JSON.stringify(r.violations.map((v) => [v.id, v.nodes.map((n) => n.html)]))).toEqual([])
}
const sinDesborde = async (page: Page) =>
  expect(await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)).toBeLessThanOrEqual(0)

async function captura(page: Page, nombre: string, entera = false) {
  const carpeta = process.env.CAPTURAS_028
  if (!carpeta) return
  const antes = page.viewportSize()!
  if (entera) {
    const alto = await page.evaluate(() => Math.max(document.documentElement.scrollHeight, (document.querySelector('main')?.scrollHeight ?? 0) + (document.querySelector('header')?.clientHeight ?? 0)))
    await page.setViewportSize({ width: antes.width, height: Math.max(antes.height, alto) })
  }
  await page.waitForTimeout(350)
  await page.screenshot({ path: `${carpeta}/${nombre}.png` })
  await page.setViewportSize(antes)
}

const panelAcceso = (page: Page) => page.getByRole('region', { name: 'Acceso de padres de familia' })
const interruptor = (page: Page) => panelAcceso(page).getByRole('switch', { name: 'Acceso de padres de familia' })
const panelCiclo = (page: Page) => page.getByRole('region', { name: 'Ciclo escolar' })
const aviso = (page: Page) => page.getByRole('region', { name: /^(Carga del periodo|Acceso de padres)$/ })
const tags = (page: Page) => page.getByRole('region', { name: /^TAGs \(/ })

test.describe('Configuración › Ciclos: el switch (frames 01 a 04)', () => {
  test('abierto: encendido; confirmar «Solo suspender» manda suspendido: true y se queda; cabe en 768', async ({ page }) => {
    const api = await entrar(page, 'admin.demo', (a) => { a.accesoPadres = { ...REABIERTO, cambiadoEn: '2026-08-31T14:15:00.000Z' } })
    await page.goto('/configuracion/ciclos')
    await expect(interruptor(page)).toBeChecked()
    await expect(panelAcceso(page)).toContainText('Abierto desde el 31 ago 2026, 08:15')
    await expect(panelAcceso(page)).toContainText('Lo reabrió Rosa Garza.')
    await expect(panelAcceso(page)).toContainText('62 padres de familia, con 71 TAGs')
    await expect(panelAcceso(page)).toContainText('4 no tienen el dato de padre o personal y cuentan como padres.')
    await expect(panelAcceso(page)).not.toContainText('Falta generar la carga')
    expect(await page.evaluate(() => { const m = document.querySelector('main')!; return m.scrollHeight - m.clientHeight })).toBeLessThanOrEqual(0)
    await sinViolacionesGraves(page)
    await captura(page, '01-acceso-abierto-1366')

    await interruptor(page).click()
    const dialogo = page.getByRole('dialog', { name: '¿Suspender el acceso de los padres?' })
    await expect(dialogo.getByRole('button', { name: 'Cancelar' })).toBeFocused()
    await expect(dialogo).toContainText('62 padres de familia (71 TAGs) dejan de entrar hasta que lo reabras.')
    await sinViolacionesGraves(page)
    await captura(page, '03-confirmar-suspender-1366')
    await page.keyboard.press('Escape')
    await expect(dialogo).toHaveCount(0)
    await expect(interruptor(page)).toBeChecked()
    expect(api.accesosGuardados).toEqual([])

    await interruptor(page).click()
    await dialogo.getByRole('button', { name: 'Solo suspender' }).click()
    await expect(interruptor(page)).not.toBeChecked()
    expect(api.accesosGuardados).toEqual([{ suspendido: true }])
    await expect(page).toHaveURL('/configuracion/ciclos')
    await expect(panelAcceso(page)).toContainText('Suspendido desde el 21 dic 2026, 09:10')
    await expect(panelAcceso(page)).toContainText('Los padres siguen entrando hasta que la generes y la subas al panel.')
    await expect(page.getByText('Acceso de padres suspendido.')).toBeHidden({ timeout: 8000 })
    await sinViolacionesGraves(page)
    await captura(page, '02-acceso-suspendido-1366')
    await panelAcceso(page).getByRole('button', { name: 'Ir a Carga al panel' }).click()
    await expect(page).toHaveURL('/carga')
  })

  test('reabrir e ir a Carga; si la API falla, el error va en el diálogo y el switch no se mueve', async ({ page }) => {
    const api = await entrar(page, 'admin.demo', (a) => {
      a.hoyPrivada = '2027-01-07'
      a.accesoPadres = { ...SUSPENDIDO }
      a.fallaAcceso = { estado: 500, cuerpo: { codigo: 'ERROR_INTERNO', mensaje: 'Ocurrió un error inesperado.' } }
    })
    await page.goto('/configuracion/ciclos')
    await interruptor(page).click()
    const dialogo = page.getByRole('dialog', { name: '¿Reabrir el acceso de los padres?' })
    await expect(dialogo).toContainText('Mientras no la subas al panel, los padres no pueden entrar.')
    await captura(page, '04-confirmar-reabrir-1366')
    await dialogo.getByRole('button', { name: 'Reabrir e ir a Carga' }).click()
    await expect(dialogo.getByRole('alert')).toHaveText('Ocurrió un error inesperado.')
    await expect(page.locator('input[role=switch]')).not.toBeChecked()
    api.fallaAcceso = null
    await dialogo.getByRole('button', { name: 'Reabrir e ir a Carga' }).click()
    await expect(page).toHaveURL('/carga')
    expect(api.accesosGuardados.at(-1)).toEqual({ suspendido: false })
    await expect(aviso(page)).toContainText('Acceso de padres reabierto: falta generar la carga.')
  })

  test('la red se corta pero la API sí guardó: el error queda en el diálogo y el panel muestra el estado real', async ({ page }) => {
    await entrar(page, 'admin.demo', (a) => { a.cortaRespuestaAcceso = true })
    await page.goto('/configuracion/ciclos')
    await interruptor(page).click()
    const dialogo = page.getByRole('dialog', { name: '¿Suspender el acceso de los padres?' })
    await dialogo.getByRole('button', { name: 'Solo suspender' }).click()
    await expect(dialogo.getByRole('alert')).toBeVisible()
    await expect(page.locator('input[role=switch]')).not.toBeChecked()
    await dialogo.getByRole('button', { name: 'Cancelar' }).click()
    await expect(panelAcceso(page)).toContainText('Lo suspendió Rosa Garza.')
  })

  test('con una API sin la spec 028: cada panel ofrece reintentar y el tope sigue sirviendo', async ({ page }) => {
    await entrar(page, 'admin.demo', (a) => { a.sinApi028 = true })
    await expect(aviso(page)).toHaveCount(0)
    await page.goto('/configuracion/ciclos')
    await expect(panelAcceso(page).getByRole('button', { name: 'Reintentar' })).toBeVisible()
    await expect(panelCiclo(page).getByRole('button', { name: 'Reintentar' })).toBeVisible()
    await expect(page.getByLabel('Meses (por omisión 12)')).toHaveValue('12')
    await page.goto('/titular/sofia')
    await expect(tags(page)).toContainText('1 de 1 entra en la siguiente carga al panel')
  })
})

test.describe('Configuración › Ciclos: un solo ciclo (frames 18 a 20)', () => {
  test('sin capturar → error → guardar; el nombre sale de las fechas', async ({ page }) => {
    const api = await entrar(page, 'admin.demo', (a) => { a.ciclo = null })
    await page.goto('/configuracion/ciclos')
    const guardar = panelCiclo(page).getByRole('button', { name: 'Guardar' })
    await expect(panelCiclo(page)).toContainText('Sin capturar')
    await expect(guardar).toBeDisabled()
    await expect(panelAcceso(page)).toContainText('Nunca se ha suspendido.')
    await expect(page.getByRole('button', { name: 'Agregar ciclo' })).toHaveCount(0)
    await captura(page, '18-ciclo-sin-capturar-1366')

    await panelCiclo(page).getByLabel('Inicio').fill('2026-08-31')
    await panelCiclo(page).getByLabel('Fin').fill('2026-08-31')
    await panelCiclo(page).getByLabel('Fin').blur()
    await expect(panelCiclo(page).getByRole('alert')).toHaveText('El fin debe ser después del inicio.')
    await expect(guardar).toBeDisabled()
    await sinViolacionesGraves(page)

    await panelCiclo(page).getByLabel('Fin').fill('2027-07-09')
    await expect(panelCiclo(page).getByRole('alert')).toHaveCount(0)
    await guardar.click()
    await expect(page.getByText('Fechas del ciclo guardadas.')).toBeVisible()
    await expect(panelCiclo(page)).toContainText('2026-2027')
    await expect(guardar).toBeDisabled()
    expect(api.ciclosGuardados).toEqual([{ inicio: '2026-08-31', fin: '2027-07-09' }])
  })

  test('el fin antes del inicio, sobre un ciclo guardado', async ({ page }) => {
    await entrar(page, 'admin.demo')
    await page.goto('/configuracion/ciclos')
    await panelCiclo(page).getByLabel('Fin').fill('2026-07-10')
    await panelCiclo(page).getByLabel('Fin').blur()
    await expect(panelCiclo(page).getByRole('alert')).toBeVisible()
    await expect(panelCiclo(page)).toContainText('2026-2027')
    await captura(page, '19-ciclo-error-1366')
  })

  test('terminado: se avisa y se quita al guardar un fin de hoy en adelante', async ({ page }) => {
    await entrar(page, 'admin.demo', (a) => { a.hoyPrivada = '2027-08-04'; a.accesoPadres = { ...REABIERTO } })
    await page.goto('/configuracion/ciclos')
    await expect(panelCiclo(page).getByRole('status')).toContainText('El ciclo terminó el 9 jul 2027')
    await captura(page, '20-ciclo-terminado-1366')
    await panelCiclo(page).getByLabel('Inicio').fill('2027-08-30')
    await panelCiclo(page).getByLabel('Fin').fill('2028-07-07')
    await panelCiclo(page).getByRole('button', { name: 'Guardar' }).click()
    await expect(panelCiclo(page).getByRole('status')).toHaveCount(0)
    await expect(panelCiclo(page)).toContainText('2027-2028')
  })
})

test.describe('Aviso en Caja (frames 05 a 07)', () => {
  for (const ancho of [1366, 360]) {
    test(`supervisor a ${ancho}: falta la carga al suspender y al reabrir`, async ({ page }) => {
      const api = await entrar(page, 'super.norte', (a) => { a.accesoPadres = { ...SUSPENDIDO, cargaPendiente: true } }, ancho)
      await expect(aviso(page)).toContainText('Acceso de padres suspendido: falta generar la carga.')
      await expect(aviso(page)).toContainText('Rosa Garza lo suspendió el 21 dic 2026 y la última carga es del 28 nov 2026. Los padres siguen entrando hasta que subas la nueva.')
      if (ancho === 360) await expect(aviso(page)).toContainText('Descárgala desde una computadora, en Carga al panel.')
      await expect(aviso(page).getByRole('button', { name: 'Ir a Carga al panel' })).toHaveCount(ancho === 360 ? 0 : 1)
      await sinDesborde(page)
      await sinViolacionesGraves(page)
      await captura(page, `05-caja-falta-suspender-${ancho}`)

      api.hoyPrivada = '2027-01-07'
      api.cargas = [cargaDel('2026-12-28T16:05:00.000Z')]
      api.accesoPadres = { ...REABIERTO, cargaPendiente: true }
      await page.reload()
      await expect(aviso(page)).toContainText('Rosa Garza lo reabrió el 7 ene 2027 y la última carga es del 28 dic 2026. Los padres no pueden entrar hasta que subas la nueva.')
      await captura(page, `07-caja-falta-reabrir-${ancho}`)
    })

    test(`cajero a ${ancho}: «está suspendido», sin botón y sin pedir GET /cargas`, async ({ page }) => {
      const api = await entrar(page, 'caja.norte', (a) => { a.hoyPrivada = '2026-12-22'; a.accesoPadres = { ...SUSPENDIDO, cargaPendiente: true } }, ancho)
      await expect(aviso(page)).toContainText('El acceso de padres de familia está suspendido.')
      await expect(aviso(page)).toContainText('Desde el 21 dic 2026. Se les puede cobrar. Profesores y directores siguen entrando.')
      await expect(aviso(page).getByRole('button')).toHaveCount(0)
      expect(api.peticiones).not.toContain('GET /api/v1/cargas')
      await sinDesborde(page)
      await captura(page, `06-caja-suspendido-${ancho}`)
    })
  }

  test('suspender y reabrir sin generar carga: `cargaPendiente` falso, sin aviso', async ({ page }) => {
    const api = await entrar(page, 'super.norte', (a) => { a.accesoPadres = { ...REABIERTO, cambiadoEn: '2026-12-21T16:00:00.000Z' } })
    await expect(page.getByRole('heading', { level: 1, name: 'Caja' })).toBeVisible()
    await expect.poll(() => api.peticiones.filter((p) => p === 'GET /api/v1/configuracion/acceso-padres').length).toBeGreaterThan(0)
    await page.waitForLoadState('networkidle')
    await expect(aviso(page)).toHaveCount(0)
  })
})

test.describe('Carga al panel (frames 08 y 09)', () => {
  const cambio = (numero: string, titular: string, motivo: string) => ({ tagId: numero, numero, titularId: numero, titular, motivo, suspension: null, reemplazadoPor: null })
  const PADRES = [['00061187', 'Sofía Cantú Rivas'], ['00061203', 'Héctor Luna Prado'], ['00061345', 'Daniela Ochoa Mier'], ['00061410', 'Óscar Peña Solís']] as const

  test('salen por «Acceso de padres suspendido», después de Entran y aparte de la suspensión', async ({ page }) => {
    await entrar(page, 'super.norte', (a) => {
      a.accesoPadres = { ...SUSPENDIDO, cargaPendiente: true }
      a.cargas = [cargaDel('2026-11-28T15:12:00.000Z'), cargaDel('2026-10-26T15:40:00.000Z', 'cg0', 319)]
      a.cargaAnterior = 'cg1'
      a.totalesCarga = { filas: 212, tags: 318 }
      a.entranCarga = [cambio('00051290', 'Mariana Robles Ibarra', 'pagó')]
      a.salenCarga = [cambio('00031102', 'Jorge Salinas Vela', 'SUSPENDIDO'), ...PADRES.map(([n, t]) => cambio(n, t, 'ACCESO_PADRES'))]
    })
    await page.goto('/carga')
    await expect(aviso(page)).toContainText('hasta que subas la nueva. Revisa el resumen y descarga.')
    const cambios = page.getByRole('region', { name: 'Cambios de la carga, desplazable' })
    await expect(cambios.getByRole('heading', { level: 3 })).toHaveText(['Entran (1)', 'Acceso de padres suspendido (4)', 'Salen por suspensión (1)'])
    const grupo = cambios.getByRole('region', { name: 'Acceso de padres suspendido' })
    await expect(grupo).toContainText('Siguen al corriente. Regresan al reabrir el acceso.')
    await expect(grupo).toContainText('00061187 · Sofía Cantú Rivas')
    await expect(grupo).not.toContainText('ACCESO_PADRES')
    await sinViolacionesGraves(page)
    await captura(page, '08-carga-suspendido-1366')
  })

  test('regresan en su grupo; «marcado como personal escolar» va en Entran; generar vuelve a leer el acceso', async ({ page }) => {
    const api = await entrar(page, 'super.norte', (a) => {
      a.hoyPrivada = '2027-01-07'
      a.accesoPadres = { ...REABIERTO, cargaPendiente: true }
      a.cargas = [cargaDel('2026-12-28T16:05:00.000Z', 'cg3', 318), cargaDel('2026-12-21T15:25:00.000Z', 'cg2', 318), cargaDel('2026-11-28T15:12:00.000Z'), cargaDel('2026-10-26T15:40:00.000Z', 'cg0', 319)]
      a.cargaAnterior = 'cg3'
      a.totalesCarga = { filas: 214, tags: 322 }
      a.entranCarga = [cambio('00052044', 'Raúl Treviño Sada', 'nuevo'), ...PADRES.slice(0, 3).map(([n, t]) => cambio(n, t, 'acceso de padres reabierto'))]
    })
    await page.goto('/carga')
    const cambios = page.getByRole('region', { name: 'Cambios de la carga, desplazable' })
    await expect(cambios.getByRole('heading', { level: 3 })).toHaveText(['Entran (1)', 'Acceso de padres reabierto (3)'])
    await expect(cambios).toContainText('Regresan los que siguen al corriente. Los que deben entran cuando paguen.')
    await captura(page, '09-carga-reabierto-1366')

    api.entranCarga = [cambio('00061620', 'Laura Ibáñez Coss', 'marcado como personal escolar')]
    await page.reload()
    await expect(cambios.getByRole('region', { name: 'Entran' })).toContainText('00061620 · Laura Ibáñez Coss · marcado como personal escolar')

    await page.route('**/api/v1/cargas', (r) => (r.request().method() === 'POST' ? r.fulfill({ status: 201, json: { id: 'cg4', tags: 322 } }) : r.fallback()))
    await page.route('**/api/v1/cargas/cg4/archivo', (r) => r.fulfill({ status: 200, contentType: 'application/octet-stream', body: 'x' }))
    await expect(aviso(page)).toBeVisible()
    api.accesoPadres = { ...REABIERTO }
    await page.getByRole('button', { name: 'Descargar', exact: true }).click()
    await expect(aviso(page)).toHaveCount(0)
  })
})

test.describe('Ficha (frames 10 a 14)', () => {
  for (const ancho of [1366, 360]) {
    const lista = (page: Page) => (ancho === 360 ? page.getByRole('list', { name: 'TAGs del titular' }) : page.getByRole('table', { name: 'TAGs del titular' }))

    test(`padre a ${ancho}: su etiqueta acompaña a «Al corriente», se le puede cobrar y se cambia a personal`, async ({ page }) => {
      const api = await entrar(page, 'super.norte', (a) => { a.hoyPrivada = '2026-12-22'; a.accesoPadres = { ...SUSPENDIDO } }, ancho)
      await page.goto('/titular/sofia')
      await expect(lista(page)).toContainText('Al corriente')
      await expect(lista(page)).toContainText('Acceso de padres suspendido')
      if (ancho === 360) await expect(lista(page)).toContainText('Fuera: acceso suspendido')
      await expect(tags(page)).toContainText('Sin acceso mientras siga suspendido el acceso de padres. Se le puede cobrar.')
      await expect(page.getByText(/siguiente carga al panel/)).toHaveCount(0)
      await expect(page.getByText('Padre de familia', { exact: true })).toBeVisible()
      await expect(page.getByRole('button', { name: /^Cobrar/ })).toBeEnabled()
      await sinDesborde(page)
      await sinViolacionesGraves(page)
      await captura(page, `10-ficha-padre-${ancho}`, true)

      await page.getByRole('button', { name: 'Cambiar la relación con la escuela' }).click()
      const dialogo = page.getByRole('dialog', { name: 'Relación con la escuela' })
      await expect(dialogo.getByRole('radio', { name: 'Padre de familia' })).toBeChecked()
      await expect(dialogo.getByRole('radio', { name: 'Padre de familia' })).toBeFocused()
      await sinViolacionesGraves(page)
      await captura(page, `12-cambiar-relacion-${ancho}`)
      await dialogo.getByRole('radio', { name: 'Personal escolar' }).check()
      await dialogo.getByRole('button', { name: 'Guardar' }).click()
      await expect(dialogo).toHaveCount(0)
      expect(api.editados).toEqual([{ puesto: 'docente' }])
      await expect(tags(page)).toContainText('1 de 1 entra en la siguiente carga al panel. Es personal escolar: no le aplica la suspensión de padres.')
      await expect(lista(page)).not.toContainText('Acceso de padres suspendido')
      await expect(page.getByRole('button', { name: 'Cambiar la relación con la escuela' })).toBeFocused()
    })

    test(`sin el dato a ${ancho}: el cajero lo completa; después lo ve sin «Cambiar»`, async ({ page }) => {
      const api = await entrar(page, 'caja.norte', (a) => { a.hoyPrivada = '2026-12-22'; a.accesoPadres = { ...SUSPENDIDO }; a.titulares.set('sofia', fichaDeSofia(null)) }, ancho)
      await page.goto('/titular/sofia')
      await expect(page.getByText('Falta saber si es padre o personal. Se trata como padre.')).toBeVisible()
      await expect(lista(page)).toContainText('Acceso de padres suspendido')
      await sinDesborde(page)
      await sinViolacionesGraves(page)
      await page.getByRole('button', { name: 'Completar la relación con la escuela' }).click()
      const dialogo = page.getByRole('dialog', { name: 'Relación con la escuela' })
      await expect(dialogo.locator('input:checked')).toHaveCount(0)
      await expect(dialogo.getByRole('button', { name: 'Guardar' })).toBeDisabled()
      await dialogo.getByText('Padre de familia', { exact: true }).click()
      await dialogo.getByRole('button', { name: 'Guardar' }).click()
      await expect(dialogo).toHaveCount(0)
      expect(api.completados).toEqual([{ ruta: '/api/v1/titulares/sofia/completar', cuerpo: { puesto: 'padre de familia' } }])
      await expect(page.getByText('Padre de familia', { exact: true })).toBeVisible()
      await expect(page.getByRole('button', { name: /relación con la escuela/ })).toHaveCount(0)
    })

    test(`personal escolar y sin el dato, vistos por el supervisor a ${ancho}`, async ({ page }) => {
      const LAURA = fichaDeSofia('docente', {
        id: 'laura', nombre: 'Laura Ibáñez Coss', alumno: null, vehiculos: [{ id: 'vl', marcaModelo: 'Mazda 2', placas: 'LIC-620', marbete: null }],
        tags: [tagEscolar('tl1', '00061620', '2027-07', { vehiculo: { id: 'vl', descripcion: 'Mazda 2', placas: 'LIC-620' } })],
      })
      await entrar(page, 'super.norte', (a) => { a.hoyPrivada = '2026-12-22'; a.accesoPadres = { ...SUSPENDIDO }; a.titulares.set('sofia', fichaDeSofia(null)); a.titulares.set('laura', LAURA) }, ancho)
      await page.goto('/titular/sofia')
      await expect(page.getByRole('button', { name: 'Completar la relación con la escuela' })).toBeVisible()
      await expect(lista(page)).toContainText('Acceso de padres suspendido')
      await captura(page, `13-falta-relacion-${ancho}`, true)
      await page.goto('/titular/laura')
      await expect(page.getByText('Personal escolar', { exact: true })).toBeVisible()
      await expect(tags(page)).toContainText('Es personal escolar: no le aplica la suspensión de padres.')
      if (ancho === 360) await expect(lista(page)).toContainText('Entra en la carga')
      await sinDesborde(page)
      await captura(page, `14-ficha-personal-${ancho}`, true)
    })
  }

  for (const ancho of [1366, 360]) {
    test(`sin teléfono real a ${ancho}: cambiar la relación lo pide y manda los dos datos; no se cierra mientras guarda`, async ({ page }) => {
      const api = await entrar(page, 'super.norte', (a) => { a.titulares.set('sofia', fichaDeSofia('padre de familia', { celular: null, telefonoProvisional: true })) }, ancho)
      await page.goto('/titular/sofia')
      await page.getByRole('button', { name: 'Cambiar la relación con la escuela' }).click()
      const dialogo = page.getByRole('dialog', { name: 'Relación con la escuela' })
      await expect(dialogo).toContainText('Este titular no tiene teléfono registrado. Para guardar cualquier cambio, escriba su teléfono.')
      await dialogo.getByRole('radio', { name: 'Personal escolar' }).check()
      await sinViolacionesGraves(page)
      await sinDesborde(page)
      await captura(page, `21-cambiar-relacion-sin-telefono-${ancho}`)
      await dialogo.getByRole('button', { name: 'Guardar' }).click()
      await expect(dialogo.getByRole('alert')).toHaveText('Escriba un teléfono de 10 dígitos')
      await expect(dialogo.getByLabel('Teléfono')).toBeFocused()
      expect(api.editados).toEqual([])
      await captura(page, `22-cambiar-relacion-telefono-error-${ancho}`)

      let soltar = () => {}
      const espera = new Promise<void>((ok) => { soltar = ok })
      await page.route('**/api/v1/titulares/sofia', async (r) => { if (r.request().method() === 'PATCH') await espera; await r.fallback() })
      await dialogo.getByLabel('Teléfono').fill('810 000 0001')
      await dialogo.getByRole('button', { name: 'Guardar' }).click()
      await expect(dialogo.getByRole('button', { name: 'Cancelar' })).toBeDisabled()
      await page.keyboard.press('Escape')
      await expect(dialogo).toBeVisible()
      soltar()
      await expect(dialogo).toHaveCount(0)
      expect(api.editados).toEqual([{ puesto: 'docente', celular: '8100000001' }])
      await expect(page.getByText('Personal escolar', { exact: true })).toBeVisible()
    })
  }

  test('sin teléfono real y sin el dato: completar no pide teléfono', async ({ page }) => {
    const api = await entrar(page, 'caja.norte', (a) => { a.titulares.set('sofia', fichaDeSofia(null, { celular: null, telefonoProvisional: true })) })
    await page.goto('/titular/sofia')
    await page.getByRole('button', { name: 'Completar la relación con la escuela' }).click()
    const dialogo = page.getByRole('dialog', { name: 'Relación con la escuela' })
    await expect(dialogo.getByLabel('Teléfono')).toHaveCount(0)
    await dialogo.getByRole('radio', { name: 'Personal escolar' }).check()
    await dialogo.getByRole('button', { name: 'Guardar' }).click()
    await expect(dialogo).toHaveCount(0)
    expect(api.completados.at(-1)?.cuerpo).toEqual({ puesto: 'docente' })
  })

  test('cambiar tipo a Escolar con el acceso suspendido no promete la carga', async ({ page }) => {
    await entrar(page, 'admin.demo', (a) => { a.accesoPadres = { ...SUSPENDIDO }; a.titulares.set('sofia', fichaDeSofia(null, { tipo: 'proveedor' })) })
    await page.goto('/titular/sofia')
    await page.getByRole('button', { name: 'Más acciones del titular' }).click()
    await page.getByRole('menuitem', { name: 'Cambiar tipo' }).click()
    const dialogo = page.getByRole('dialog')
    await dialogo.getByRole('combobox', { name: 'Tipo nuevo' }).click()
    await page.getByRole('option', { name: 'Escolar' }).click()
    await expect(dialogo).toContainText('Falta saber si es padre o personal: se trata como padre. Mientras el acceso de padres siga suspendido, su TAG no entra en la carga al panel.')
    await expect(dialogo).not.toContainText('pasa al grupo de Escolar')
  })

  test('dos TAGs: el moroso conserva su motivo, sin la etiqueta (AC-4)', async ({ page }) => {
    await entrar(page, 'super.norte', (a) => {
      a.hoyPrivada = '2026-12-22'
      a.accesoPadres = { ...SUSPENDIDO }
      const f = fichaDeSofia()
      f.vehiculos.push({ id: 'vs2', marcaModelo: 'Nissan March', placas: 'SCR-522', marbete: null })
      ;(f.tags as unknown[]).push(tagEscolar('ts2', '00061522', '2026-10', { estadoCobranza: 'SUSPENDER', suspension: 'SUSPENDIDO', mesesAtraso: 2, vehiculo: { id: 'vs2', descripcion: 'Nissan March', placas: 'SCR-522' } }))
      a.titulares.set('sofia', f)
    })
    await page.goto('/titular/sofia')
    const moroso = page.getByRole('row', { name: /00061522/ })
    await expect(moroso).toContainText('Moroso')
    await expect(moroso).not.toContainText('Acceso de padres suspendido')
    await expect(page.getByRole('row', { name: /00061187/ })).toContainText('Acceso de padres suspendido')
    await captura(page, '11-ficha-dos-tags-1366')
  })

  test('409 al completar: se explica en el diálogo, no se sobrescribe y la ficha se relee', async ({ page }) => {
    const api = await entrar(page, 'super.norte', (a) => { a.titulares.set('sofia', fichaDeSofia(null)) })
    await page.goto('/titular/sofia')
    await page.getByRole('button', { name: 'Completar la relación con la escuela' }).click()
    api.titulares.get('sofia')!.puesto = 'docente'
    const dialogo = page.getByRole('dialog', { name: 'Relación con la escuela' })
    await dialogo.getByRole('radio', { name: 'Padre de familia' }).check()
    await dialogo.getByRole('button', { name: 'Guardar' }).click()
    await expect(dialogo.getByRole('alert')).toContainText('Ese dato ya está capturado')
    await expect(dialogo.getByRole('button', { name: 'Guardar' })).toBeDisabled()
    await dialogo.getByRole('button', { name: 'Cancelar' }).click()
    await expect(page.getByText('Personal escolar', { exact: true })).toBeVisible()
    expect(api.editados).toEqual([])
  })

  test('Activar, Reactivar y Reanudar no prometen la siguiente carga', async ({ page }) => {
    await entrar(page, 'super.norte', (a) => {
      a.accesoPadres = { ...SUSPENDIDO }
      a.titulares.set('sofia', fichaDeSofia('padre de familia', {
        tags: [
          tagEscolar('t1', '00061187', '2027-07', { suspendido: { desde: '2026-11', hasta: null, vigente: true } }),
          tagEscolar('t2', '00061188', '2027-07', { estadoAdmin: 'pendiente_activar' }),
          tagEscolar('t3', '00061189', '2027-07', { estadoAdmin: 'cancelado', motivoEstado: 'prueba', bajaEn: '2026-12-01T16:00:00.000Z' }),
        ],
      }))
    })
    await page.goto('/titular/sofia')
    const dialogo = page.getByRole('dialog')
    await page.getByRole('button', { name: 'Reanudar el TAG 00061187' }).click()
    // Spec 036: el diálogo ya no reactiva ni promete la carga; lo dice el cobro (reanudar-al-cobrar.spec.ts).
    await expect(dialogo).toContainText('Se le cobra otra vez el ciclo escolar completo, aunque ya lo haya pagado.')
    await expect(dialogo).not.toContainText('siguiente carga')
    await dialogo.getByRole('button', { name: 'Volver' }).click()
    await page.getByRole('button', { name: 'Activar el TAG 00061188' }).click()
    await expect(dialogo).toContainText('Queda activo y entra al reabrir el acceso de padres. Se cobra con normalidad.')
    await dialogo.getByRole('button', { name: 'Volver' }).click()
    await page.getByRole('button', { name: /dados de baja/i }).click()
    await page.getByRole('button', { name: 'Reactivar el TAG 00061189' }).click()
    await expect(dialogo).toContainText('Entra al reabrir el acceso de padres.')
  })
})

test('cobrar un TAG nuevo de un padre sin acceso: la confirmación dice que entra al reabrir', async ({ page }) => {
  const api = await entrar(page, 'caja.norte', (a) => {
    a.accesoPadres = { ...SUSPENDIDO }
    a.titularDelTicket = { id: 'sofia', nombre: 'Sofía Cantú Rivas' }
    a.titulares.set('sofia', fichaDeSofia('padre de familia', { tags: [tagEscolar('n0', '00061999', '2027-07')] }))
  })
  // La confirmación recién cobrada recibe el resultado por el estado de la navegación.
  await page.evaluate(() => {
    history.pushState({ usr: { tagsCreados: [{ tagId: 'n0', numero: '00061999', origen: 'nuevo', reemplazaA: null, pagadoHasta: '2027-07' }] }, key: 'x', idx: 1 }, '', '/ticket/t1')
    dispatchEvent(new PopStateEvent('popstate', { state: history.state }))
  })
  const que = page.getByRole('region', { name: 'Qué pasó con cada TAG' })
  await expect(que).toContainText('Pagado hasta jul 2027 · entra al reabrir el acceso de padres')
  api.accesoPadres = { ...REABIERTO }
  await page.reload()
  await expect(que).toContainText('Pagado hasta jul 2027 · entra en la siguiente carga')
})

for (const ancho of [1366, 360]) {
  test(`búsqueda a ${ancho} (frame 15): la etiqueta propia; los filtros no cambian`, async ({ page }) => {
    const base = { coincide: 'nombre', exacta: false, tagsSuspendidos: 0, tipo: 'titular' as const }
    await entrar(page, 'super.norte', (a) => {
      a.hoyPrivada = '2026-12-22'
      a.resultadosBusqueda = [
        { ...base, id: 'sofia', titulo: 'Sofía Cantú Rivas', titularId: 'sofia', titularNombre: 'Sofía Cantú Rivas', tipoTitular: 'escolar', domicilio: null, numeroDeTags: 1, tagsEnSuspender: 0, tagsMorosos: 0, accesoPadresSuspendido: true },
        { ...base, id: 'arturo', titulo: 'Arturo Cantú Mora', titularId: 'arturo', titularNombre: 'Arturo Cantú Mora', tipoTitular: 'residente', domicilio: 'CR-087', numeroDeTags: 2, tagsEnSuspender: 1, tagsMorosos: 1, accesoPadresSuspendido: false },
      ]
    }, ancho)
    await page.getByRole('combobox', { name: 'Buscar' }).fill('cantú')
    const opciones = page.getByRole('option')
    await expect(opciones.nth(0)).toContainText('Acceso de padres suspendido')
    await expect(opciones.nth(0)).not.toContainText('Moroso')
    await expect(opciones.nth(1)).toContainText('Moroso')
    await expect(opciones.nth(1)).not.toContainText('Acceso de padres')
    await expect(page.getByRole('group', { name: 'Filtrar por estado' }).getByRole('button')).toHaveText(['Todos', 'Moroso', 'Suspendido'])
    await sinDesborde(page)
    await captura(page, `15-busqueda-${ancho}`)
  })

  test(`alta de un escolar a ${ancho} (frames 16 y 17): obligatorio, sin opción marcada y viaja como puesto`, async ({ page }) => {
    const api = await entrar(page, 'caja.norte', undefined, ancho)
    await page.goto('/alta')
    await expect(page.getByText('Relación con la escuela')).toHaveCount(0)
    await page.getByRole('button', { name: 'Escolar', exact: true }).click()
    await page.getByLabel('Nombre').fill('Sofía Cantú Rivas')
    await page.getByLabel('Teléfono').fill('8100000000')
    // Spec 040 (A7 y A8): alumno, nivel y escuela salen al elegir la relación.
    for (const campo of ['Alumno', 'Nivel', 'Escuela']) await expect(page.getByLabel(campo, { exact: true })).toHaveCount(0)
    const relacion = page.getByRole('group', { name: 'Relación con la escuela' })
    const [padre, personal] = [relacion.getByRole('button', { name: 'Padre de familia' }), relacion.getByRole('button', { name: 'Personal escolar' })]
    await expect(padre).toHaveAttribute('aria-pressed', 'false')
    await expect(personal).toHaveAttribute('aria-pressed', 'false')
    await sinDesborde(page)
    await captura(page, `16-alta-escolar-${ancho}`, true)

    await page.getByLabel('Nombre').press('Enter')
    await expect(page.getByRole('alert')).toHaveText('Elige si es padre de familia o personal escolar.')
    await expect(padre).toBeFocused()
    await expect(page.getByLabel('Nombre')).toHaveValue('Sofía Cantú Rivas')
    await sinViolacionesGraves(page)
    await captura(page, `17-alta-escolar-error-${ancho}`, true)

    await padre.click()
    await page.getByRole('button', { name: /^Siguiente/ }).click()
    await expect(page.getByRole('alert')).toHaveText(['Falta el nombre del alumno.', 'Elige el nivel.'])
    await expect(page.getByLabel('Alumno', { exact: true })).toBeFocused()
    await sinViolacionesGraves(page)
    await sinDesborde(page)
    await page.getByLabel('Alumno', { exact: true }).fill('Mateo Luna Cantú')

    await personal.click()
    await expect(page.getByLabel('Alumno', { exact: true })).toHaveCount(0)
    await page.getByRole('button', { name: /^Siguiente/ }).click()
    await expect(page.getByRole('alert')).toHaveText('Falta la escuela.')
    await page.getByLabel('Escuela', { exact: true }).fill('Colegio Demo')
    await sinViolacionesGraves(page)
    await page.getByRole('button', { name: /^Siguiente/ }).click()
    await expect(page.getByRole('status').filter({ hasText: 'Paso 2 de 4' })).toBeVisible()
    await page.getByRole('button', { name: ancho === 360 ? /^Atrás/ : /^Volver/ }).click()
    await expect(personal).toHaveAttribute('aria-pressed', 'true')
    for (const paso of [2, 3, 4]) {
      await page.getByRole('button', { name: /^Siguiente/ }).click()
      await expect(page.getByRole('status').filter({ hasText: `Paso ${paso} de 4` })).toBeVisible()
    }
    await expect(page.locator('dl')).toContainText('Relación con la escuelaPersonal escolar')
    await page.getByRole('button', { name: /^Guardar/ }).click()
    await expect.poll(() => api.altas).toHaveLength(1)
    // Lo escrito como padre no viaja.
    expect(api.altas[0]).toEqual({ tipo: 'escolar', nombre: 'Sofía Cantú Rivas', celular: '8100000000', puesto: 'docente', escuela: 'Colegio Demo' })
  })
}
