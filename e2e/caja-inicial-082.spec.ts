import AxeBuilder from '@axe-core/playwright'
import { expect, test, type Page } from '@playwright/test'
import { ApiFalsa, CONTRASENA } from './api-falsa'
import { quieto } from './quieto'

// SCRUM-82: Configuración › Caja y el Corte de una privada que no ha contado con cuánto empieza (frames 01 a 07). API simulada y datos ficticios.
// Con CAPTURAS_082=<carpeta> guarda cada pantalla.

const MIL = [0, 2, 4, 6, 5, 6, 14, 10, 15, 8, 4] // $3,000.00
const QUINIENTOS = [0, 0, 1, 2, 1, 1, 2, 1, 1, 2, 2] // $500.00
const CONFIGURAR = '/configuracion/caja'
const TODOS = [360, 1180, 1366]

async function entrar(page: Page, usuario = 'admin.demo', preparar?: (api: ApiFalsa) => void) {
  const api = new ApiFalsa()
  api.solicitudesPendientes = 0
  api.cajaInicial = null
  preparar?.(api)
  await api.instalar(page)
  await page.goto('/entrar')
  await page.getByLabel('Usuario').fill(usuario)
  await page.getByLabel('Contraseña').fill(CONTRASENA)
  await page.getByRole('button', { name: /^Entrar/ }).click()
  if (usuario === 'admin.demo') await page.getByRole('button', { name: 'Entrar a Demo Norte' }).click()
  await expect(page).toHaveURL('/')
  return api
}
const cobros = (centavos: number) => (api: ApiFalsa) => { api.cobrosEfectivo[api.hoyPrivada] = { centavos, tickets: 3 } }
const casilla = (page: Page, d: number) => page.locator(`#contado-${d}`)
const dialogo = (page: Page) => page.getByRole('dialog')
const revisarConteo = (page: Page) => page.getByRole('button', { name: 'Revisar', exact: true }).click()
const guardar = (page: Page) => dialogo(page).getByRole('button', { name: 'Guardar' }).click()
const guardada = (page: Page) => page.getByRole('region', { name: 'Dinero contado en la caja' })
const aviso = (page: Page) => page.locator('#caja-aviso')
const conteos = (page: Page) => page.evaluate(() => Object.keys(sessionStorage).filter((k) => k.startsWith('caja.conteo.')).length)
async function contar(page: Page, cuantas = MIL) {
  await casilla(page, 100000).focus()
  for (const n of cuantas) { await page.keyboard.type(String(n)); await page.keyboard.press('Enter') }
}

async function pantalla(page: Page, nombre: string) {
  await quieto(page)
  await expect.poll(() => page.evaluate(() => document.getAnimations().filter((a) => a.effect?.getTiming().iterations !== Infinity).length)).toBe(0)
  expect(await page.evaluate(() => [document.documentElement, document.querySelector('main')!].map((e) => e.scrollWidth - e.clientWidth))).toEqual([0, 0])
  const r = await new AxeBuilder({ page }).exclude('button[aria-controls="cajon-principal"]').analyze()
  expect(r.violations.filter((v) => v.impact === 'serious' || v.impact === 'critical').map((v) => [v.id, v.nodes[0]?.html])).toEqual([])
  const carpeta = process.env.CAPTURAS_082
  if (!carpeta) return
  const { width, height } = page.viewportSize()!
  const alto = await page.evaluate(() => { const m = document.querySelector('main')!; return m.scrollHeight - m.clientHeight + innerHeight })
  await page.setViewportSize({ width, height: Math.max(height, alto) })
  await page.screenshot({ path: `${carpeta}/${nombre}-${width}.png` })
  await page.setViewportSize({ width, height })
}

for (const ancho of TODOS) {
  test.describe(`Configuración › Caja a ${ancho}`, () => {
    test.use({ viewport: { width: ancho, height: ancho === 360 ? 740 : 768 } })

    test('01, 02a, 02b y 03: contar, revisar y guardar', async ({ page }) => {
      const api = await entrar(page)
      await page.goto(CONFIGURAR)
      await expect(page.getByRole('note')).toContainText('Falta contar con cuánto dinero empieza la caja.')
      await pantalla(page, '01-sin-configurar')
      // «Revisar» sin contar lleva a la primera casilla vacía y no abre la revisión.
      await contar(page, MIL.slice(0, 6))
      await expect(casilla(page, 1000)).toBeFocused()
      await expect(page.getByText('Faltan por contar: $10, $5, $2, $1 y 50¢.')).toBeVisible()
      await pantalla(page, '02a-contando')
      await revisarConteo(page)
      await expect(casilla(page, 1000)).toBeFocused()
      await expect(dialogo(page)).toHaveCount(0)
      // Recargar no borra lo contado.
      await page.reload()
      await expect(casilla(page, 50000)).toHaveValue('2')
      await contar(page)
      await revisarConteo(page)
      await expect(dialogo(page).getByRole('button', { name: /^Volver/ })).toBeFocused()
      await expect(dialogo(page)).toContainText('Contaste ahora$3,000.00')
      await expect(dialogo(page)).not.toContainText('La caja empezó')
      await pantalla(page, '02b-revision')
      await guardar(page)
      await expect(page.getByText('Caja guardada · $3,000.00.')).toBeVisible()
      await expect(page.getByRole('heading', { name: 'Dinero contado en la caja' })).toBeFocused()
      await expect(guardada(page)).toContainText('Si cancelas un gasto de antes de contar, vuelve a contar la caja.')
      await expect(guardada(page)).toContainText(/Lo contó .+ · 5 dic 2026, 11:40\./)
      await pantalla(page, '03-configurada')
      expect(api.cajasRecibidas).toHaveLength(1)
      expect(api.cajasRecibidas[0]).toMatchObject({ totalCentavos: 300000, versionVista: 0, fechaVista: api.hoyPrivada, netoVistoCentavos: 0 })
      expect(await conteos(page)).toBe(0)
      // Volver a contar abre vacías, con el foco en la primera; cancelar no cambia nada.
      await page.getByRole('button', { name: 'Volver a contar' }).click()
      await expect(casilla(page, 100000)).toBeFocused()
      await expect(casilla(page, 50000)).toHaveValue('')
      await page.keyboard.type('9')
      await page.getByRole('button', { name: 'Cancelar' }).click()
      await expect(page.getByRole('heading', { name: 'Dinero contado en la caja' })).toBeFocused()
      expect(await conteos(page)).toBe(0)
      expect(api.cajasRecibidas).toHaveLength(1)
    })

    test('02c y 02d: con movimientos hoy, dice con cuánto empezó, también si sale negativo', async ({ page }) => {
      const api = await entrar(page, 'admin.demo', cobros(36000))
      await page.goto(CONFIGURAR)
      await contar(page)
      await revisarConteo(page)
      await expect(dialogo(page)).toContainText('Hoy ya entróCobros menos gastos y devoluciones$360.00La caja empezó hoy con$2,640.00')
      await pantalla(page, '02c-con-movimientos')
      await page.keyboard.press('Escape')
      cobros(80000)(api)
      await page.reload()
      // El conteo guardado se empezó con otras cifras: lo dice antes de abrir la revisión.
      await revisarConteo(page)
      await expect(aviso(page)).toContainText('Hoy ya habían entrado $360.00; ahora son $800.00.')
      await contar(page, QUINIENTOS)
      await revisarConteo(page)
      await expect(dialogo(page)).toContainText('La caja empezó hoy con−$300.00')
      await expect(dialogo(page)).toContainText('No es un error: sale con signo menos porque hoy entró más dinero del que hay ahora. Puedes guardar. La caja queda con lo que contaste: $500.00.')
      await pantalla(page, '02d-negativo')
      await guardar(page)
      await expect(guardada(page)).toContainText('La caja empezó hoy con−$300.00')
      expect(api.cajaInicial!.saldoInicialCentavos).toBe(-30000)
    })

    test('02e y 02f: en $0 pregunta; un cobro mientras cuenta no guarda, lo dice y conserva las casillas', async ({ page }) => {
      const api = await entrar(page, 'admin.demo', cobros(36000))
      await page.goto(CONFIGURAR)
      await casilla(page, 100000).fill('0')
      await page.getByRole('button', { name: 'Poner 0 en las vacías' }).click()
      await revisarConteo(page)
      await expect(dialogo(page).getByRole('heading', { name: '¿La caja está vacía?' })).toBeVisible()
      await expect(dialogo(page).getByRole('button', { name: 'Sí, está vacía' })).toBeVisible()
      await pantalla(page, '02e-en-cero')
      await page.keyboard.press('Escape')
      await contar(page)
      cobros(45000)(api)
      await revisarConteo(page)
      await guardar(page)
      await expect(aviso(page)).toBeFocused()
      await expect(dialogo(page)).toHaveCount(0)
      await expect(aviso(page)).toContainText('No se guardó: hubo movimientos en la caja mientras contabas.')
      await expect(aviso(page)).toContainText('Hoy ya habían entrado $360.00; ahora son $450.00.')
      await expect(casilla(page, 1000)).toHaveValue('14')
      await pantalla(page, '02f-entro-un-cobro')
      await revisarConteo(page)
      await expect(dialogo(page).getByRole('alert')).toHaveCount(0)
      await expect(dialogo(page)).toContainText('La caja empezó hoy con$2,550.00')
      await guardar(page)
      await expect(guardada(page)).toBeVisible()
      expect(api.cajaInicial!.saldoInicialCentavos).toBe(255000)
    })

    test('04a y 04b: en uso, ya no se cambia', async ({ page }) => {
      const api = await entrar(page, 'admin.demo', (a) => { a.cierres = [corte(a)] })
      await page.goto(CONFIGURAR)
      const enUso = page.getByRole('region', { name: 'La caja ya está en uso' })
      await expect(enUso.getByRole('link', { name: 'Ir a Corte de caja' })).toBeVisible()
      await expect(page.getByRole('region', { name: 'Lo que se contó al empezar' })).toHaveCount(0)
      await pantalla(page, '04b-en-uso-de-antes')
      api.cajaInicial = { fecha: '2026-10-01', montoCentavos: 300000, desglose: [{ denominacionCentavos: 50000, cantidad: 6 }], saldoInicialCentavos: 300000, version: 1, por: { id: 'u4', nombre: 'Rosa Garza' }, en: '2026-10-01T15:00:00.000Z' }
      await page.reload()
      await expect(page.getByRole('region', { name: 'Lo que se contó al empezar' })).toContainText('$3,000.00')
      await expect(page.getByRole('button', { name: 'Volver a contar' })).toHaveCount(0)
      await pantalla(page, '04a-en-uso')
    })

    for (const usuario of ['admin.demo', 'super.norte', 'caja.norte']) {
      test(`05 y 06: Corte sin configurar, ${usuario}`, async ({ page }) => {
        await entrar(page, usuario, cobros(54000))
        await page.goto('/corte')
        const cierre = page.getByRole('region', { name: 'Cierre del día' })
        const nota = cierre.getByRole('note')
        await expect(nota).toContainText('Todavía no se puede hacer el corte de Demo Norte ni agregar gastos.')
        await expect(nota).toContainText(usuario === 'admin.demo' ? 'Primero cuenta con cuánto dinero empieza la caja. Se hace en Configuración.' : 'Pídele a un administrador que ponga con cuánto dinero empieza la caja.')
        await expect(cierre).toContainText('Falta contar con cuánto empieza la caja.')
        await expect(page.getByRole('link', { name: 'Contar la caja' })).toHaveCount(0)
        await expect(page.getByRole('button', { name: 'Agregar gasto' })).toHaveCount(0)
        await pantalla(page, `05-sin-configurar-${usuario.split('.')[0]}`)
        await page.goto('/corte/contar')
        await expect(page).toHaveURL(/\/corte(\?dia=|$)/)
        await page.goto('/inicio')
        const hoy = page.getByRole('region', { name: 'Corte de hoy' })
        await expect(hoy).toContainText('Falta contar con cuánto empieza la caja.')
        await expect(hoy.getByRole('link', { name: 'Poner el dinero de la caja' })).toHaveCount(usuario === 'admin.demo' ? 1 : 0)
      })
    }

    test('07: con la caja configurada, el primer corte lo hace el cajero, sin capturar el saldo inicial', async ({ page }) => {
      const api = await entrar(page, 'caja.norte', (a) => {
        a.cajaInicial = { fecha: a.hoyPrivada, montoCentavos: 300000, desglose: [], saldoInicialCentavos: 300000, version: 1, por: { id: 'u4', nombre: 'Rosa Garza' }, en: `${a.hoyPrivada}T15:00:00.000Z` }
      })
      await page.goto('/corte')
      await expect(page.getByRole('region', { name: 'Cierre del día' })).toContainText('Lo que se contó en Configuración.')
      await page.getByRole('link', { name: 'Contar la caja' }).click()
      await expect(casilla(page, 100000)).toBeFocused()
      await expect(page.getByLabel(/Saldo inicial/)).toHaveCount(0)
      await pantalla(page, '07-contar')
      await contar(page)
      await page.getByRole('button', { name: 'Revisar cierre' }).click()
      await dialogo(page).getByRole('button', { name: 'Cerrar el día' }).click()
      await expect(page.getByText(/cerrado\. Saldo a continuar: \$3,000\.00\./)).toBeVisible()
      expect(api.cierres[0]!.saldoInicial).toMatchObject({ origen: 'configuracion', centavos: 300000 })
    })
  })
}

const corte = (a: ApiFalsa): ApiFalsa['cierres'][number] => ({
  id: 'c1', fecha: '2026-12-04', saldoInicial: { centavos: 100000, origen: 'captura', desdeCierre: null, diasSinCerrar: [] }, efectivoCobradoCentavos: 0, gastosEfectivoCentavos: 0, ticketsEfectivo: 0, gastosRegistrados: 0,
  gastosCancelados: 0, contadoCentavos: 100000, retiroBancoCentavos: 0, ajusteSaldoCentavos: 0, observaciones: null, cerradoPor: { id: 'u3', nombre: 'super.norte' }, cerradoEn: `${a.hoyPrivada}T03:00:00.000Z`, ajuste: null,
})

test.describe('SCRUM-82: reglas', () => {
  test('AC-12: el gasto rechazado se guarda después de configurar, sin volver a capturarlo', async ({ page }) => {
    const api = await entrar(page, 'admin.demo', (a) => { a.cajaInicial = { fecha: a.hoyPrivada, montoCentavos: 0, desglose: [], saldoInicialCentavos: 0, version: 1, por: { id: 'u4', nombre: 'Rosa Garza' }, en: `${a.hoyPrivada}T15:00:00.000Z` } })
    await page.goto('/corte')
    await page.getByRole('button', { name: 'Agregar gasto' }).click()
    const v = page.getByRole('dialog', { name: 'Agregar gasto' })
    await v.getByLabel('Monto').fill('180')
    await v.getByLabel('Concepto').fill('Garrafones de agua')
    api.cajaInicial = null
    await v.getByRole('button', { name: 'Agregar gasto' }).click()
    await expect(v.getByRole('alert')).toBeFocused()
    await expect(v.getByRole('alert')).toContainText('Primero cuenta con cuánto dinero empieza la caja.')
    await pantalla(page, '12-gasto-sin-configurar')
    const [otra] = await Promise.all([page.waitForEvent('popup'), v.getByRole('link', { name: /^Poner el dinero de la caja/ }).click()])
    await api.instalar(otra)
    await otra.goto(CONFIGURAR)
    await contar(otra)
    await revisarConteo(otra)
    await guardar(otra)
    await expect(guardada(otra)).toBeVisible()
    await otra.close()
    await v.getByRole('button', { name: 'Agregar gasto' }).click()
    await expect(v).toHaveCount(0)
    expect(api.gastos.map((g) => [g.concepto, g.montoCentavos])).toEqual([['Garrafones de agua', 18000]])
  })

  test('se pierde la respuesta: no guarda dos veces y termina como guardada', async ({ page }) => {
    const api = await entrar(page)
    await page.goto(CONFIGURAR)
    await contar(page)
    await revisarConteo(page)
    api.pierdeRespuesta = /^PUT .*caja-inicial$/
    await guardar(page)
    await expect(guardada(page)).toBeVisible()
    expect(api.cajasRecibidas).toHaveLength(1)
    expect(api.cajaInicial!.version).toBe(1)
  })

  for (const espera of [false, true]) {
    test(`respuesta perdida, Volver y corregir: lo corregido no se pierde (${espera ? 'se entera sola' : 'al guardar'})`, async ({ page }) => {
      await page.clock.install()
      const api = await entrar(page)
      await page.goto(CONFIGURAR)
      await contar(page)
      await revisarConteo(page)
      api.pierdeRespuesta = /^PUT .*caja-inicial$/
      // La relectura tampoco contesta: queda en duda de verdad.
      let caida = true
      const sondeos: (string | undefined)[] = []
      await page.route('**/api/v1/configuracion/caja-inicial', (ruta) => {
        if (ruta.request().method() !== 'GET') return ruta.fallback()
        sondeos.push(ruta.request().headers()['x-sondeo'])
        return caida ? ruta.abort() : ruta.fallback()
      })
      await guardar(page)
      await expect(dialogo(page).getByRole('button', { name: 'Reintentar' })).toBeVisible()
      expect(api.cajasRecibidas).toHaveLength(1)
      expect(sondeos).toEqual([undefined])
      await page.keyboard.press('Escape')
      await casilla(page, 50000).fill('3')
      if (espera) {
        caida = false
        await page.clock.fastForward(5_100)
        await expect(aviso(page)).toContainText('Se guardó $3,000.00')
        expect(sondeos.slice(1).every((s) => s === '1')).toBe(true)
        // Estaba escribiendo: el foco no se mueve.
        await expect(casilla(page, 50000)).toBeFocused()
      } else {
        await revisarConteo(page)
        caida = false
        await dialogo(page).getByRole('button', { name: /Guardar|Reintentar/ }).click()
        await expect(aviso(page)).toContainText('Se guardó $3,000.00')
        await expect(aviso(page)).toBeFocused()
      }
      await expect(aviso(page)).toContainText('ya hay un conteo tuyo más nuevo')
      await expect(casilla(page, 50000)).toHaveValue('3')
      expect(api.cajasRecibidas).toHaveLength(1)
      await revisarConteo(page)
      await expect(dialogo(page)).toContainText('$3,500.00')
      await guardar(page)
      await expect(page.getByText('Caja guardada · $3,500.00.')).toBeVisible()
      expect(api.cajasRecibidas).toHaveLength(2)
      expect(api.cajasRecibidas[1]).toMatchObject({ totalCentavos: 350000, versionVista: 1 })
    })
  }

  test('sin red: lo dice, conserva el conteo y «Reintentar» lo guarda una vez', async ({ page }) => {
    const api = await entrar(page)
    await page.goto(CONFIGURAR)
    await contar(page)
    await revisarConteo(page)
    api.sinRed = /caja-inicial/
    await guardar(page)
    await expect(dialogo(page).getByRole('alert')).toContainText('No se pudo conectar con el servidor.')
    api.sinRed = null
    await dialogo(page).getByRole('button', { name: 'Reintentar' }).click()
    await expect(guardada(page)).toBeVisible()
    expect(api.cajaInicial!.version).toBe(1)
  })

  test('otro administrador guardó mientras contaba', async ({ page }) => {
    const api = await entrar(page)
    await page.goto(CONFIGURAR)
    await contar(page)
    api.cajaInicial = { fecha: api.hoyPrivada, montoCentavos: 250000, desglose: [{ denominacionCentavos: 50000, cantidad: 5 }], saldoInicialCentavos: 250000, version: 1, por: { id: 'u9', nombre: 'admin.sur' }, en: `${api.hoyPrivada}T17:00:00.000Z` }
    await revisarConteo(page)
    await guardar(page)
    await expect(aviso(page)).toBeFocused()
    await expect(aviso(page)).toContainText('No se guardó: otro administrador guardó un conteo mientras contabas.Se guardó $2,500.00. Lo que contaste sigue aquí. Si el tuyo es el correcto, toca Revisar otra vez. Si no, toca Cancelar.')
    await expect(casilla(page, 50000)).toHaveValue('2')
  })

  test('hacen el primer corte mientras contaba: ya no se cambia', async ({ page }) => {
    const api = await entrar(page)
    await page.goto(CONFIGURAR)
    await contar(page)
    await revisarConteo(page)
    api.cierres = [corte(api)]
    await guardar(page)
    await expect(page.getByRole('heading', { name: 'La caja ya está en uso' })).toBeFocused()
    expect(await conteos(page)).toBe(0)
  })

  test('días sin cerrar antes del primer corte: desde que se contó la caja sí se sumaron; antes, no', async ({ page }) => {
    const api = await entrar(page, 'admin.demo', (a) => {
      a.cajaInicial = { fecha: '2026-12-01', montoCentavos: 100000, desglose: [], saldoInicialCentavos: 100000, version: 1, por: { id: 'u4', nombre: 'Rosa Garza' }, en: '2026-12-01T15:00:00.000Z' }
      a.cobrosEfectivo['2026-12-02'] = { centavos: 5000, tickets: 1 }
    })
    const nota = page.getByRole('region', { name: 'Cierre del día' }).getByRole('note')
    await page.goto('/corte?dia=2026-11-30')
    await expect(nota).toHaveText('Este día es anterior al día en que Demo Norte empezó a usar la caja. No se cierra: lo que se movió ese día ya está en el dinero que se contó al empezar.')
    api.cierres = [{ ...corte(api), fecha: '2026-12-03' }]
    for (const dia of ['2026-12-01', '2026-12-02']) {
      await page.goto(`/corte?dia=${dia}`)
      await expect(nota).toHaveText('Este día no se cerró y ya hay un cierre posterior (3 dic 2026). Sus movimientos se sumaron al saldo arrastrado.')
    }
    await page.goto('/corte?dia=2026-11-30')
    await expect(nota).toContainText('Este día es anterior al primer cierre de Demo Norte (3 dic 2026).')
  })

  test('en celular solo se abre Caja; las demás pestañas siguen siendo de escritorio', async ({ page }) => {
    await page.setViewportSize({ width: 360, height: 740 })
    await entrar(page)
    await page.goto(CONFIGURAR)
    await expect(page.getByRole('heading', { name: 'Configuración · Caja' })).toBeVisible()
    await page.getByRole('tab', { name: 'Cobranza' }).click()
    await expect(page.getByRole('heading', { name: 'Esta pantalla es para escritorio' })).toBeVisible()
  })

  test('supervisor y cajero no entran a Configuración › Caja', async ({ page }) => {
    const api = await entrar(page, 'super.norte')
    const pedidas = () => api.peticiones.filter((x) => x.includes('caja-inicial'))
    await page.goto(CONFIGURAR)
    await expect(page.getByRole('button', { name: 'Revisar' })).toHaveCount(0)
    expect(pedidas()).toEqual([])
  })
})
