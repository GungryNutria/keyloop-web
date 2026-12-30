import AxeBuilder from '@axe-core/playwright'
import { expect, test, type Locator, type Page } from '@playwright/test'
import { ApiFalsa, CONTRASENA, fichaDeSofia, tagEscolar } from './api-falsa'
import { elegirMetodo } from './metodo'
import { quieto } from './quieto'

// Spec 036 (docs/diseno/036, contrato T2 y T3): «Reanudar» no cambia nada por sí solo; lleva al cobro y el TAG o la casa se reactivan al
// confirmar el ticket. API simulada y datos ficticios; hoy es 24 dic 2026. Con CAPTURAS_036=<carpeta> guarda cada pantalla a 1366 y 360 px.

const MOTIVO = 'Regresó a la privada'
const SIN_SABER = 'No sabemos si el ticket se guardó. Toca Reintentar: si ya se guardó, se abre; si no, se guarda ahora. No se cobra dos veces.'
const ANCHOS = [1366, 360] as const
type Caso = 'tag' | 'adeudo' | 'casa' | 'escolar'

async function escena(page: Page, caso: Caso, { usuario = 'caja.norte', ancho = 1366, preparar }: { usuario?: string; ancho?: number; preparar?: (a: ApiFalsa) => void } = {}) {
  await page.setViewportSize({ width: ancho, height: ancho === 360 ? 740 : 768 })
  const api = new ApiFalsa()
  api.hoyPrivada = '2026-12-24'
  api.cobranza = { mesesGracia: 0, diasAviso: 5, diaInicioPeriodo: 1, diasParaPagar: 24 }
  api.solicitudesPendientes = 0
  api.deudaDePropuesta = []
  api.api036 = true
  const [a, b] = api.titulares.get('maria')!.tags as Record<string, unknown>[]
  Object.assign(a!, { pagadoHasta: '2026-09', estadoCobranza: 'SUSPENDER', mesesAtraso: 3, suspendido: { desde: '2026-10', vigente: true, adeudoPrevio: null } })
  Object.assign(b!, { pagadoHasta: '2026-12', estadoCobranza: 'OK', suspension: null, mesesAtraso: 0, suspendido: null })
  if (caso === 'adeudo') Object.assign(a!, { pagadoHasta: '2026-08', suspendido: { desde: '2026-10', vigente: true, adeudoPrevio: { desde: '2026-09', hasta: '2026-09', meses: 1 } } })
  if (caso === 'casa') {
    api.modalidad = 'por_unidad'
    api.pagadoCasa = '2026-09'
    api.suspendidoCasa = { desde: '2026-10', vigente: true, adeudoPrevio: null, pagadoHasta: '2026-09' }
  }
  if (caso === 'escolar') {
    api.titulares.set('sofia', fichaDeSofia('padre de familia', { nombre: 'Sofía Ejemplo', tags: [tagEscolar('ts1', '10000005', '2027-07', { vehiculo: { id: 'vs1', descripcion: 'Rio blanco', placas: 'AAA-000' }, suspendido: { desde: '2026-10', vigente: true, adeudoPrevio: null } })] }))
    api.titularDelTicket = { id: 'sofia', nombre: 'Sofía Ejemplo' }
    api.ciclo = { id: 'c1', nombre: '2026-2027', inicio: '2026-08-24', fin: '2027-07-15' }
  }
  preparar?.(api)
  await api.instalar(page)
  await page.goto('/entrar')
  await page.getByLabel('Usuario').fill(usuario)
  await page.getByLabel('Contraseña').fill(CONTRASENA)
  await page.getByRole('button', { name: /^Entrar/ }).click()
  await page.waitForURL((u) => u.pathname !== '/entrar')
  if (usuario === 'admin.demo') api.activa = 'norte'
  return api
}

const tarjeta = (page: Page, numero = '10000001') => page.getByRole('group', { name: `TAG ${numero}`, exact: true })
const cuota = (page: Page) => page.getByRole('group', { name: 'Cuota de la casa UNO-A-101', exact: true })
const total = (page: Page, monto: string) => expect(page.getByRole('status', { name: `Total ${monto}`, exact: true })).toBeVisible()
const confirmar = (page: Page) => page.getByRole('button', { name: /^Confirmar/ })
const actualizar = (page: Page) => page.getByRole('button', { name: 'Actualizar el cobro' })
const barra = (page: Page) => page.getByRole('group', { name: 'Total y confirmar' })
const primerTag = (api: ApiFalsa) => (api.titulares.get('maria')!.tags as Record<string, unknown>[])[0]!
const sinCambios = (api: ApiFalsa) => {
  expect(api.estadosDeTag).toEqual([])
  expect(api.estadosDeCasa).toEqual([])
  expect(api.tickets).toEqual([])
}

/** De la ficha al cobro: el diálogo con su motivo. */
async function reanudar(page: Page, caso: Caso) {
  await page.goto(caso === 'escolar' ? '/titular/sofia' : '/titular/maria')
  await page.getByRole('button', { name: caso === 'casa' ? 'Reanudar casa UNO-A-101' : /^Reanudar el TAG/ }).click()
  const dialogo = page.getByRole('dialog')
  await dialogo.getByRole('textbox', { name: 'Motivo (obligatorio)' }).fill(MOTIVO)
  await dialogo.getByRole('button', { name: 'Ir a cobrar' }).click()
  await expect(page).toHaveURL(/\/cobrar$/)
  await expect(page.getByRole('status', { name: /^Total \$/ })).toBeVisible()
}

async function cobrar(page: Page, caso: Caso) {
  await reanudar(page, caso)
  await elegirMetodo(page)
  await confirmar(page).click()
  await expect(page).toHaveURL(/\/ticket\/t1$/)
  await expect(page.getByText('Ticket guardado')).toBeVisible()
}

/** Sin desborde, sin violaciones graves y, si se pide, con su captura de la pantalla entera. */
async function revisar(page: Page, nombre: string) {
  await expect.poll(() => page.evaluate(() => Array.from(document.querySelectorAll('.MuiDialog-container'), (e) => getComputedStyle(e).opacity).every((o) => o === '1'))).toBe(true)
  await page.waitForLoadState('networkidle')
  // Un botón que se acaba de activar cambia de color en 250 ms: axe mediría un contraste que no es el suyo.
  await expect.poll(() => page.evaluate(() => document.getAnimations().some((a) => a instanceof CSSTransition && a.playState === 'running'))).toBe(false)
  const { width, height } = page.viewportSize()!
  if (!(await page.getByRole('dialog').count())) {
    const alto = await page.evaluate(() => {
      let extra = 0
      for (let x: Element | null = document.querySelector('main'); x; x = x.parentElement) extra = Math.max(extra, x.scrollHeight - x.clientHeight)
      return innerHeight + extra
    })
    await page.setViewportSize({ width, height: Math.max(height, Math.min(alto + 4, 3200)) })
  }
  expect(await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth), `${nombre} desborda`).toBeLessThanOrEqual(0)
  // Nada se sale de su tarjeta, aunque el documento no desborde (la píldora de la casa a 360 px).
  const fuera = await page.evaluate(() => Array.from(document.querySelectorAll('main .MuiChip-root, main button, main p')).filter((e) => {
    const r = e.getBoundingClientRect()
    const caja = e.closest('section, [role="group"], li')?.getBoundingClientRect()
    return r.width > 1 && getComputedStyle(e).position !== 'absolute' && (r.right > innerWidth + 0.5 || (caja !== undefined && caja.width > 0 && r.right > caja.right + 1))
  }).map((e) => e.textContent))
  expect(fuera, `${nombre}: se sale de su tarjeta`).toEqual([])
  // Ni las píldoras salen recortadas.
  expect(await page.evaluate(() => Array.from(document.querySelectorAll('main .MuiChip-label')).filter((e) => e.scrollWidth > e.clientWidth + 1).map((e) => e.textContent)), `${nombre}: píldoras recortadas`).toEqual([])
  // «Abrir menú» ya falla `label-content-name-mismatch` a 360 px en cualquier pantalla (previo; ver cierre.spec).
  await quieto(page)
  const r = await new AxeBuilder({ page }).exclude('[aria-label^="Abrir menú"]').analyze()
  expect(r.violations.filter((v) => v.impact === 'serious' || v.impact === 'critical'), JSON.stringify(r.violations.map((v) => v.id))).toEqual([])
  if (process.env.CAPTURAS_036) {
    await page.waitForTimeout(350)
    await page.screenshot({ path: `${process.env.CAPTURAS_036}/${nombre}-${width}.png` })
  }
  await page.setViewportSize({ width, height })
}

for (const ancho of ANCHOS) {
  test.describe(`pantallas a ${ancho} px`, () => {
    test.describe.configure({ timeout: 90_000 })

    test('01, 03, 06 y 10 · TAG: ficha, diálogo, cobro y ticket del cajero', async ({ page }) => {
      const api = await escena(page, 'tag', { ancho })
      await page.goto('/titular/maria')
      const boton = page.getByRole('button', { name: 'Reanudar el TAG 10000001' })
      await expect(boton).toBeVisible()
      await expect(page.getByText('Lo reanuda un supervisor')).toHaveCount(0)
      await revisar(page, '01-ficha-tag')

      await boton.click()
      const dialogo = page.getByRole('dialog', { name: 'Reanudar el TAG 10000001' })
      await expect(dialogo.getByRole('textbox', { name: 'Motivo (obligatorio)' })).toBeFocused()
      await expect(dialogo).toContainText('Sigue suspendido hasta que confirmes el cobro. Si sales sin cobrar, no cambia nada.')
      await expect(dialogo.getByRole('note')).toHaveText('Se le cobra desde dic 2026, el mes en curso. Los meses suspendidos no se deben.')
      await expect(dialogo.getByRole('button', { name: 'Ir a cobrar' })).toBeDisabled()
      await revisar(page, '03-dialogo-tag')
      // Esc cierra y el foco regresa a Reanudar.
      await page.keyboard.press('Escape')
      await expect(dialogo).toHaveCount(0)
      await expect(boton).toBeFocused()

      await reanudar(page, 'tag')
      sinCambios(api)
      await expect(page.getByText('Un ticket es de un solo titular. Trae el TAG que se va a reanudar.')).toBeVisible()
      const t = tarjeta(page)
      await expect(t.locator('.MuiChip-label')).toHaveText([ancho === 360 ? 'Suspendido' : 'Suspendido desde oct 2026', 'Al corriente'])
      await expect(t.getByRole('note')).toHaveText('Se reactiva al confirmar. Si sales sin cobrar, sigue suspendido.')
      await expect(t.getByRole('button', { name: 'Reponer' })).toHaveCount(0)
      await expect(t.getByRole('img')).toHaveAttribute('aria-label', /Pagado hasta sep 2026, suspendido desde oct 2026/)
      await expect(page.getByRole('region', { name: 'Vista previa del cobro' })).toContainText('Al confirmar, el TAG 10000001 se reactiva y entra en la siguiente carga.')
      await elegirMetodo(page)
      await expect(confirmar(page)).toBeEnabled()
      await revisar(page, '06-cobro-tag')

      await confirmar(page).click()
      await expect(page).toHaveURL(/\/ticket\/t1$/)
      expect(api.tickets).toEqual([{ titularId: 'maria', metodo: 'efectivo', renglones: [{ tagId: 'tm1', esquema: 'mensual', desde: '2026-12', meses: 1, reanudar: { motivo: MOTIVO } }], totalEsperadoCentavos: 9000 }])
      expect(api.estadosDeTag).toEqual([])
      // Ya cobrado no se vuelve a calcular: la API diría «ya se había reactivado» por este mismo ticket.
      await page.waitForLoadState('networkidle')
      expect(api.peticiones.slice(api.peticiones.lastIndexOf('POST /api/v1/tickets'))).not.toContain('POST /api/v1/cobro/vista-previa')
      const paso = page.getByRole('region', { name: 'Qué pasó con cada TAG' })
      await expect(paso).toContainText('10000001 · Reactivado')
      await expect(paso).toContainText('Estaba suspendido desde oct 2026 · entra en la siguiente carga')
      await revisar(page, '10-confirmacion-tag')
    })

    test('04, 07 y 17 · con adeudo anterior: cobra los dos, no baja del mínimo y REANUDAR_SIN_MES', async ({ page }) => {
      const api = await escena(page, 'adeudo', { ancho })
      await page.goto('/titular/maria')
      await page.getByRole('button', { name: 'Reanudar el TAG 10000001' }).click()
      await expect(page.getByRole('dialog').getByRole('note')).toContainText('También se cobra sep 2026, que debía desde antes de la suspensión.')
      await revisar(page, '04-dialogo-con-adeudo')
      await reanudar(page, 'adeudo')
      const t = tarjeta(page)
      await expect(t.getByRole('note')).toContainText('Son 2 meses: sep 2026, que debía desde antes de la suspensión, y dic 2026. Para reactivarlo hay que pagar los dos.')
      for (const b of [t.getByRole('button', { name: 'Un mes menos para 10000001' }), t.getByRole('button', { name: '1', exact: true })]) {
        await expect(b).toBeDisabled()
        await expect(b).toHaveAccessibleDescription(/Para reactivarlo hay que pagar los dos/)
      }
      const meses = t.getByRole('group', { name: 'Meses de 10000001', exact: true })
      await t.focus()
      await page.keyboard.press('ArrowDown')
      await expect(meses).toContainText('2 meses')
      await page.keyboard.press('ArrowUp')
      await expect(meses).toContainText('3 meses')
      await page.keyboard.press('ArrowDown')
      await page.keyboard.press('ArrowDown')
      await expect(meses).toContainText('2 meses')
      await elegirMetodo(page)
      await total(page, '$180.00')
      await revisar(page, '07-cobro-con-adeudo')

      api.exigeMasMeses = true
      await confirmar(page).click()
      const aviso = page.getByRole('alert').filter({ hasText: 'Para reactivar el TAG 10000001, el ticket tiene que pagar hasta dic 2026.' })
      await expect(aviso).toBeVisible()
      if (ancho === 360) await expect(barra(page).getByRole('alert')).toContainText('tiene que pagar hasta dic 2026.')
      await expect(page.getByRole('alert')).toHaveCount(1)
      await expect(actualizar(page)).toHaveCount(0)
      await revisar(page, '17-aviso-sin-mes-en-curso')
      api.exigeMasMeses = false
      await t.getByRole('button', { name: 'Un mes más para 10000001' }).click()
      await expect(aviso).toHaveCount(0)
      await total(page, '$270.00')
      await confirmar(page).click()
      await expect(page).toHaveURL(/\/ticket\/t1$/)
      expect(api.tickets).toMatchObject([{ renglones: [{ desde: '2026-11', meses: 3, reanudar: { motivo: MOTIVO } }] }])
    })

    test('02, 05, 09, 11 y 24 · casa: ficha, diálogo, cobro, ticket y reabierto', async ({ page }) => {
      const api = await escena(page, 'casa', { ancho })
      await page.goto('/titular/maria')
      const boton = page.getByRole('button', { name: 'Reanudar casa UNO-A-101' })
      await expect(boton).toBeVisible()
      await revisar(page, '02-ficha-casa')
      await boton.click()
      await expect(page.getByRole('dialog', { name: 'Reanudar la casa UNO-A-101' })).toContainText('Sigue suspendida hasta que confirmes el cobro.')
      await revisar(page, '05-dialogo-casa')

      await reanudar(page, 'casa')
      sinCambios(api)
      await expect(page.getByText('Un ticket es de un solo titular. Trae la cuota de la casa que se va a reanudar.')).toBeVisible()
      await expect(cuota(page).getByRole('note')).toHaveText('Se reactiva al confirmar. Si sales sin cobrar, la casa sigue suspendida.')
      await expect(cuota(page).getByRole('button', { name: 'Reponer' })).toHaveCount(0)
      await expect(page.getByText('No se cobra la cuota ni sus TAGs')).toHaveCount(0)
      await expect(page.getByRole('region', { name: 'Vista previa del cobro' })).toContainText('Al confirmar, la casa UNO-A-101 se reactiva y sus 3 TAGs entran en la siguiente carga.')
      await elegirMetodo(page)
      await revisar(page, '09-cobro-casa')
      await confirmar(page).click()
      await expect(page).toHaveURL(/\/ticket\/t1$/)
      expect(api.tickets).toEqual([{ titularId: 'maria', metodo: 'efectivo', renglones: [], cuotaCasa: { desde: '2026-12', meses: 1, reanudar: { motivo: MOTIVO } }, totalEsperadoCentavos: 60000 }])
      expect(api.estadosDeCasa).toEqual([])
      const paso = page.getByRole('region', { name: 'Qué pasó con la casa' })
      await expect(paso).toContainText('UNO-A-101 · Reactivada')
      await expect(paso).toContainText('Estaba suspendida desde oct 2026 · sus 3 TAGs entran en la siguiente carga')
      const ticket = page.getByRole('region', { name: 'Ticket 101' })
      await expect(ticket).toContainText('Casa: pagado hasta dic 2026 · ahora')
      const filas = ticket.getByRole('list', { name: 'TAGs al corriente con la casa (3)' }).getByRole('listitem')
      for (const i of [0, 1, 2]) {
        await expect(filas.nth(i).locator('.MuiChip-label')).toHaveText(['Suspendido', 'Al corriente'])
        await expect(filas.nth(i)).toContainText('Pagado hasta dic 2026 · vuelve a la siguiente carga')
      }
      await revisar(page, '11-confirmacion-casa')

      await page.goto('/')
      await page.goto('/ticket/t1')
      await expect(paso).toContainText('Estaba suspendida desde oct 2026')
      await expect(ticket).not.toContainText('carga')
      await revisar(page, '24-ticket-casa-reabierto')
    })

    test('08 · quitar deja el TAG suspendido, vacía el total y «Volver a agregar» conserva el motivo', async ({ page }) => {
      const api = await escena(page, 'tag', { ancho })
      await reanudar(page, 'tag')
      await elegirMetodo(page)
      await expect(confirmar(page)).toBeEnabled()
      await page.getByRole('button', { name: 'Quitar el TAG 10000001 del ticket' }).click()
      const volver = page.getByRole('button', { name: 'Volver a agregar' })
      await expect(volver).toBeFocused()
      await expect(page.getByRole('note').filter({ hasText: 'El TAG 10000001 (Versa gris) está suspendido desde oct 2026' })).toContainText('Sigue suspendido: no se cobra en este ticket.')
      await expect(confirmar(page)).toBeDisabled()
      await expect(page.getByRole('status', { name: 'Sin total: no hay nada que cobrar' })).toHaveText('—')
      await expect(page.getByRole('region', { name: 'Vista previa del cobro' })).not.toContainText('se reactiva')
      await revisar(page, '08-cobro-quitado')
      // Enter fuera de un control tampoco confirma.
      await page.evaluate(() => (document.activeElement as HTMLElement).blur())
      await page.keyboard.press('Enter')
      sinCambios(api)
      await volver.click()
      await expect(tarjeta(page)).toBeFocused()
      await total(page, '$90.00')
      await confirmar(page).click()
      await expect(page).toHaveURL(/\/ticket\/t1$/)
      expect(api.tickets).toMatchObject([{ renglones: [{ tagId: 'tm1', reanudar: { motivo: MOTIVO } }] }])
    })

    test('12, 14 y 24 · el administrador anula: vuelve a quedar suspendido y nunca dice Reactivado', async ({ page }) => {
      const api = await escena(page, 'tag', { ancho, usuario: 'admin.demo' })
      await cobrar(page, 'tag')
      await page.goto('/')
      await page.goto('/ticket/t1')
      const paso = page.getByRole('region', { name: 'Qué pasó con cada TAG' })
      await expect(paso).toContainText('Estaba suspendido desde oct 2026')
      await expect(paso).not.toContainText('carga')
      await revisar(page, '24-ticket-reabierto')
      await page.getByRole('button', { name: 'Anular ticket' }).click()
      const formulario = page.getByRole('region', { name: 'Anular el ticket 101' })
      await expect(formulario.getByRole('listitem')).toHaveText(['10000001 vuelve a quedar suspendido desde oct 2026'])
      await formulario.getByRole('textbox', { name: 'Motivo (obligatorio)' }).fill('Se cobró por error')
      await revisar(page, '12-anular-administrador')
      await formulario.getByRole('radio', { name: 'No' }).check()
      await formulario.getByRole('button', { name: 'Anular sin devolver' }).click()
      await expect(page.getByText('Ticket 101 anulado. El TAG 10000001 quedó suspendido.')).toBeVisible()
      await expect(page.getByRole('note', { name: 'ANULADO' })).toBeFocused()
      await expect(page.getByText('Reactivado')).toHaveCount(0)
      await revisar(page, '14-anulado')
      await page.goto('/titular/maria')
      await expect(page.getByText('Suspendido desde oct 2026')).toBeVisible()
      expect(api.anulaciones).toHaveLength(1)
    })

    test('13 · el cajero solicita la anulación y ve que volvería a quedar suspendido', async ({ page }) => {
      await escena(page, 'tag', { ancho })
      await cobrar(page, 'tag')
      await page.getByRole('button', { name: 'Solicitar anulación' }).click()
      const formulario = page.getByRole('region', { name: 'Solicitar anulación del ticket 101' })
      await expect(formulario.getByRole('list', { name: 'Si se autoriza:' }).getByRole('listitem')).toHaveText(['10000001 vuelve a quedar suspendido desde oct 2026'])
      await expect(formulario).not.toContainText('nov 2026')
      await revisar(page, '13-anular-cajero')
    })

    test('15 · YA_REANUDADO: Confirmar se bloquea, el foco va a «Actualizar el cobro» y sigue sin reanudar', async ({ page }) => {
      const api = await escena(page, 'tag', { ancho })
      await reanudar(page, 'tag')
      await elegirMetodo(page)
      // Otra caja lo reactivó y le cobró diciembre.
      Object.assign(primerTag(api), { suspendido: null, pagadoHasta: '2026-12', estadoCobranza: 'OK' })
      api.deudaDePropuesta = [{ tagId: 'tm1', estado: 'OK', desde: '2027-01', meses: 1 }]
      await confirmar(page).click()
      await expect(page.getByRole('alert')).toContainText('El TAG 10000001 ya se había reactivado. Este cobro no se hizo.')
      await expect(actualizar(page)).toBeFocused()
      await expect(confirmar(page)).toBeDisabled()
      await revisar(page, '15-aviso-otra-caja')
      // Con Enter tampoco se confirma: el foco regresa al botón.
      await page.evaluate(() => (document.activeElement as HTMLElement).blur())
      await page.keyboard.press('Enter')
      await expect(actualizar(page)).toBeFocused()
      expect(api.tickets).toEqual([])
      await actualizar(page).click()
      await expect(page.getByRole('alert')).toHaveCount(0)
      await expect(tarjeta(page)).toContainText('ene 2027')
      await expect(tarjeta(page).getByRole('note')).toHaveCount(0)
      await expect(tarjeta(page).getByRole('button', { name: 'Reponer' })).toBeVisible()
      // El foco vuelve al inicio del cobro y el método se elige otra vez.
      expect(await page.evaluate(() => document.activeElement !== document.body && document.activeElement?.contains(document.querySelector('h1')))).toBe(true)
      await expect(page.getByText('Falta elegir el método de pago.').last()).toBeVisible()
      await elegirMetodo(page)
      await expect(confirmar(page)).toBeEnabled()
      expect(JSON.stringify(api.borradores.at(-1))).not.toContain('reanudar')
      // Recargar no lo trae de vuelta.
      await page.reload()
      await expect(tarjeta(page)).toContainText('ene 2027')
      await expect(tarjeta(page).getByRole('note')).toHaveCount(0)
    })

    test('16 · MESES_CAMBIARON: «Actualizar el cobro» conserva la reactivación y el motivo', async ({ page }) => {
      const api = await escena(page, 'tag', { ancho })
      await reanudar(page, 'tag')
      await elegirMetodo(page)
      // Se anuló el ticket de septiembre: ahora también debe ese mes desde antes.
      Object.assign(primerTag(api), { pagadoHasta: '2026-08', suspendido: { desde: '2026-10', vigente: true, adeudoPrevio: { desde: '2026-09', hasta: '2026-09', meses: 1 } } })
      await confirmar(page).click()
      await expect(page.getByRole('alert')).toContainText('Los meses por cobrar cambiaron. Este cobro no se hizo.')
      await expect(actualizar(page)).toBeFocused()
      await expect(confirmar(page)).toBeDisabled()
      await revisar(page, '16-aviso-meses-cambiaron')
      await page.keyboard.press('Enter')
      await expect(tarjeta(page)).toContainText('Son 2 meses')
      await expect(page.getByRole('alert')).toHaveCount(0)
      await elegirMetodo(page)
      await total(page, '$180.00')
      await confirmar(page).click()
      await expect(page).toHaveURL(/\/ticket\/t1$/)
      expect(api.tickets).toMatchObject([{ renglones: [{ desde: '2026-11', meses: 2, reanudar: { motivo: MOTIVO } }] }])
    })

    test('20 y 21 · escolar: paga el ciclo completo otra vez', async ({ page }) => {
      const api = await escena(page, 'escolar', { ancho })
      await page.goto('/titular/sofia')
      await page.getByRole('button', { name: 'Reanudar el TAG 10000005' }).click()
      await expect(page.getByRole('dialog').getByRole('note')).toHaveText('Se le cobra otra vez el ciclo escolar completo, aunque ya lo haya pagado.')
      await revisar(page, '20-escolar-dialogo')
      await reanudar(page, 'escolar')
      await expect(tarjeta(page, '10000005').getByRole('note')).toContainText('Paga otra vez el ciclo escolar completo.')
      await expect(page.getByLabel('Vigente hasta')).toHaveValue('2027-07-15')
      await expect(tarjeta(page, '10000005').getByRole('img')).toHaveAttribute('aria-label', 'Pagado hasta sep 2026, suspendido desde oct 2026, de ago 2026 a jul 2027')
      await elegirMetodo(page)
      await total(page, '$1,200.00')
      await revisar(page, '21-escolar-cobro')
      await confirmar(page).click()
      await expect(page).toHaveURL(/\/ticket\/t1$/)
      expect(api.tickets).toMatchObject([{ renglones: [{ tagId: 'ts1', esquema: 'ciclo', vigenteHasta: '2027-07-15', reanudar: { motivo: MOTIVO } }] }])
      await expect(page.getByRole('region', { name: 'Qué pasó con cada TAG' })).toContainText('Estaba suspendido desde oct 2026 · entra en la siguiente carga')
    })

    test('23 · REANUDAR_EN_CERO: el diálogo no lo aplica; si se llega después, sin total y sin confirmar', async ({ page }) => {
      const EN_CERO = 'El descuento deja en $0.00 el mes del TAG 10000001 y así no se puede reactivar. Baja el descuento.'
      const api = await escena(page, 'tag', { ancho })
      await reanudar(page, 'tag')
      await elegirMetodo(page)
      const dialogo = page.getByRole('dialog', { name: 'Agregar descuento' })
      const descontar = async () => {
        await page.getByRole('button', { name: /^Agregar descuento/ }).click()
        await dialogo.getByLabel('Monto del descuento').fill('90')
        await dialogo.getByLabel('Justificación (obligatoria)').fill('Apoyo de la mesa directiva')
        await dialogo.getByRole('button', { name: 'Aplicar descuento' }).click()
      }
      await descontar()
      await expect(dialogo.getByRole('alert')).toHaveText(EN_CERO)
      await revisar(page, '23-descuento-en-cero')
      await dialogo.getByRole('button', { name: 'Cancelar' }).click()
      // Con 2 meses sí cabe; al bajar a 1, ya no.
      await tarjeta(page).getByRole('button', { name: 'Un mes más para 10000001' }).click()
      await descontar()
      await expect(dialogo).toHaveCount(0)
      await total(page, '$90.00')
      await tarjeta(page).getByRole('button', { name: 'Un mes menos para 10000001' }).click()
      const talon = page.getByRole('region', { name: 'Vista previa del cobro' })
      // A 360 px el aviso va también en la barra, junto a Confirmar, y solo uno se anuncia.
      await expect(talon.getByText(EN_CERO)).toBeVisible()
      if (ancho === 360) await expect(barra(page).getByRole('alert')).toHaveText(EN_CERO)
      await expect(page.getByRole('alert')).toHaveCount(1)
      await expect(talon).toContainText('Mensualidad dic 2026')
      await expect(confirmar(page)).toBeDisabled()
      await expect(page.getByRole('status', { name: /^Total \$/ })).toHaveCount(0)
      await revisar(page, '23b-descuento-en-cero-despues')
      await talon.getByRole('button', { name: 'Quitar el descuento' }).click()
      await total(page, '$90.00')
      await expect(confirmar(page)).toBeEnabled()
      expect(api.tickets).toEqual([])
    })
  })
}

test.describe('reglas', () => {
  test.describe.configure({ timeout: 90_000 })

  test('salir, regresar y recargar no cambian nada; sin motivo no se reanuda', async ({ page, context }) => {
    const api = await escena(page, 'tag')
    await reanudar(page, 'tag')
    // Recargar conserva el motivo (va en el historial del navegador).
    await page.reload()
    await expect(tarjeta(page).getByRole('note')).toContainText('Se reactiva al confirmar.')
    await total(page, '$90.00')
    expect(api.borradores.at(-1)).toMatchObject({ renglones: [{ reanudar: { motivo: MOTIVO } }] })
    await page.goBack()
    await expect(page.getByText('Suspendido desde oct 2026')).toBeVisible()
    await page.goForward()
    await expect(tarjeta(page).getByRole('note')).toContainText('Se reactiva al confirmar.')
    await page.getByRole('button', { name: /^Cancelar/ }).click()
    await expect(page.getByText('Suspendido desde oct 2026')).toBeVisible()
    sinCambios(api)
    // La dirección sola (otra pestaña) no trae el motivo: el TAG sale como suspendido, no se cobra y manda a la ficha.
    const otra = await context.newPage()
    await api.instalar(otra)
    await otra.goto('/titular/maria/cobrar')
    await expect(otra.getByRole('note').filter({ hasText: 'está suspendido desde oct 2026' })).toContainText('No se cobra mientras esté suspendido. Reanúdalo en la ficha')
    await expect(tarjeta(otra)).toHaveCount(0)
    await expect(confirmar(otra)).toBeDisabled()
    sinCambios(api)
  })

  test('22 · el supervisor ve el mismo cobro; cambiar de privada avisa que sigue suspendido', async ({ page }) => {
    const api = await escena(page, 'tag', { usuario: 'admin.demo' })
    await reanudar(page, 'tag')
    await expect(tarjeta(page).getByRole('note')).toContainText('Se reactiva al confirmar.')
    await page.keyboard.press('Alt+KeyP')
    await page.keyboard.press('ArrowDown')
    await page.keyboard.press('Enter')
    await expect(page.getByRole('dialog').getByText('El cobro en curso se descarta: María Ejemplo, 1 TAG, $90.00 sin confirmar. El TAG 10000001 sigue suspendido.')).toBeVisible()
    sinCambios(api)
  })

  test('anualidad con adeudo anterior: manda los vencidos y la anualidad, y reactiva', async ({ page }) => {
    const api = await escena(page, 'adeudo', { preparar: (a) => { a.promo = { activa: false, inicio: null, fin: null } } })
    await reanudar(page, 'adeudo')
    await tarjeta(page).getByRole('button', { name: 'Anualidad' }).click()
    await elegirMetodo(page)
    await total(page, '$1,170.00')
    await confirmar(page).click()
    await expect(page).toHaveURL(/\/ticket\/t1$/)
    expect(api.tickets).toMatchObject([{ renglones: [{ esquema: 'mensual', desde: '2026-11', meses: 1 }, { esquema: 'anual', desde: '2026-12', reanudar: { motivo: MOTIVO } }] }])
  })

  test('trae también lo que debe el titular; quitar el que se reanuda deja cobrar lo demás', async ({ page }) => {
    const api = await escena(page, 'tag', { preparar: (a) => { a.deudaDePropuesta = [{ tagId: 'tm2', estado: 'SUSPENDER', desde: '2026-12', meses: 1 }] } })
    await reanudar(page, 'tag')
    await expect(page.getByText('Trae el TAG que se va a reanudar y su TAG que debe, con los meses propuestos.')).toBeVisible()
    await page.getByRole('button', { name: 'Quitar el TAG 10000001 del ticket' }).click()
    await elegirMetodo(page)
    await total(page, '$90.00')
    await confirmar(page).click()
    await expect(page).toHaveURL(/\/ticket\/t1$/)
    expect(api.tickets).toMatchObject([{ renglones: [{ tagId: 'tm2' }] }])
    expect(JSON.stringify(api.tickets)).not.toContain('reanudar')
    await expect(page.getByText('Reactivado')).toHaveCount(0)
  })

  test('casa: quitar la cuota la deja suspendida, vacía el total y se puede volver a agregar', async ({ page }) => {
    const api = await escena(page, 'casa')
    await reanudar(page, 'casa')
    await elegirMetodo(page)
    await page.getByRole('button', { name: 'Quitar la cuota de la casa del ticket' }).click()
    await expect(page.getByRole('button', { name: 'Volver a agregar' })).toBeFocused()
    await expect(page.getByRole('note').filter({ hasText: 'La casa UNO-A-101 está suspendida desde oct 2026' })).toContainText('Sigue suspendida: no se cobra en este ticket.')
    await expect(cuota(page)).toHaveCount(0)
    await expect(confirmar(page)).toBeDisabled()
    // Un TAG nuevo de esa casa se puede vender: solo el plástico.
    await page.getByRole('button', { name: 'Agregar TAG nuevo' }).click()
    await expect(page.getByText('Se cobra solo el plástico. Su casa sigue suspendida: no entra en la carga hasta que se reanude.')).toBeVisible()
    await page.getByRole('button', { name: 'Quitar el TAG nuevo 1 del ticket' }).click()
    await page.getByRole('button', { name: 'Volver a agregar' }).click()
    await expect(cuota(page)).toBeFocused()
    await total(page, '$600.00')
    await confirmar(page).click()
    await expect(page).toHaveURL(/\/ticket\/t1$/)
    expect(api.tickets).toMatchObject([{ cuotaCasa: { reanudar: { motivo: MOTIVO } } }])
  })

  test('casa: anular el ticket la deja suspendida y no dice Reactivada para ningún rol', async ({ page }) => {
    const api = await escena(page, 'casa', { usuario: 'admin.demo' })
    await cobrar(page, 'casa')
    await page.getByRole('button', { name: 'Anular ticket' }).click()
    const formulario = page.getByRole('region', { name: 'Anular el ticket 101' })
    await expect(formulario.getByRole('listitem')).toHaveText(['La casa UNO-A-101 vuelve a quedar suspendida desde oct 2026 y sus TAGs con ella.'])
    await formulario.getByRole('textbox', { name: 'Motivo (obligatorio)' }).fill('Se cobró por error')
    await formulario.getByRole('radio', { name: 'No' }).check()
    await formulario.getByRole('button', { name: 'Anular sin devolver' }).click()
    await expect(page.getByText('Ticket 101 anulado. La casa UNO-A-101 quedó suspendida.')).toBeVisible()
    for (const rol of ['administrador', 'supervisor', 'cajero'] as const) {
      api.persona = { ...api.persona!, rol }
      await page.goto('/ticket/t1')
      await expect(page.getByRole('note', { name: 'ANULADO' })).toBeVisible()
      const ticket = page.getByRole('region', { name: 'Ticket 101' })
      await expect(ticket).not.toContainText('Reactivada')
      await expect(ticket).not.toContainText('Al corriente')
    }
  })

  test('al anular, si se pierde la respuesta solo dice que se anuló', async ({ page }) => {
    const api = await escena(page, 'tag', { usuario: 'admin.demo' })
    await cobrar(page, 'tag')
    await page.getByRole('button', { name: 'Anular ticket' }).click()
    const formulario = page.getByRole('region', { name: 'Anular el ticket 101' })
    await formulario.getByRole('textbox', { name: 'Motivo (obligatorio)' }).fill('Se cobró por error')
    api.pierdeRespuesta = /POST .*solicitar-anulacion/
    await formulario.getByRole('radio', { name: 'No' }).check()
    await formulario.getByRole('button', { name: 'Anular sin devolver' }).click()
    await expect(page.getByText('Ticket 101 anulado.', { exact: true })).toBeVisible()
    await expect(page.getByText('quedó suspendido')).toHaveCount(0)
  })

  test('si se pierde la respuesta del cobro, reintentar no lo cobra dos veces', async ({ page }) => {
    const api = await escena(page, 'tag')
    await reanudar(page, 'tag')
    await elegirMetodo(page)
    api.pierdeTicket = true
    await confirmar(page).click()
    await expect(page.getByRole('alert')).toContainText(SIN_SABER)
    api.pierdeTicket = false
    await page.getByRole('button', { name: /^Reintentar/ }).click()
    await expect(page).toHaveURL(/\/ticket\/t1$/)
    expect(api.tickets).toHaveLength(1)
    await expect(page.getByText('Reactivado')).toBeVisible()
  })

  for (const ancho of ANCHOS) {
    test(`a ${ancho} px, con un cobro del que no se supo no se cambia nada ni dice «ya se había reactivado»: solo queda Reintentar`, async ({ page }) => {
      const api = await escena(page, 'tag', { ancho })
      await reanudar(page, 'tag')
      await elegirMetodo(page)
      // El ticket sí se guardó y reactivó el TAG, pero la respuesta no llegó.
      api.pierdeTicket = true
      await confirmar(page).click()
      await expect(page.getByRole('alert')).toContainText(SIN_SABER)
      await expect(page.getByRole('button', { name: /^Reintentar/ })).toHaveCount(1)
      api.pierdeTicket = false
      // Volver a calcular contestaría YA_REANUDADO por ese mismo cobro: ni al cambiar los meses ni al volver la red se pide.
      const antes = api.peticiones.filter((p) => p.includes('/vista-previa')).length
      await expect(page.locator('main [inert] button[aria-label="Un mes más para 10000001"]')).toHaveCount(1)
      await page.context().setOffline(true)
      await page.context().setOffline(false)
      await page.waitForTimeout(400)
      expect(api.peticiones.filter((p) => p.includes('/vista-previa'))).toHaveLength(antes)
      await expect(page.getByRole('alert')).toHaveCount(1)
      await expect(page.getByRole('alert')).toContainText(SIN_SABER)
      await expect(page.getByText('ya se había reactivado')).toHaveCount(0)
      await expect(actualizar(page)).toHaveCount(0)
      await expect(confirmar(page)).toHaveCount(0)
      await revisar(page, '15b-aviso-envio-dudoso')
      await page.getByRole('button', { name: 'Reintentar' }).click()
      await expect(page).toHaveURL(/\/ticket\/t1$/)
      await expect(page.getByText('Reactivado')).toBeVisible()
      expect(api.tickets).toHaveLength(1)
    })
  }

  test('si el envío del que no se supo no se guardó y otra caja lo reactivó, Reintentar lo dice y pide actualizar', async ({ page }) => {
    const api = await escena(page, 'tag')
    await reanudar(page, 'tag')
    await elegirMetodo(page)
    api.redCaida = true
    await confirmar(page).click()
    await expect(page.getByRole('alert')).toContainText(SIN_SABER)
    api.redCaida = false
    Object.assign(primerTag(api), { suspendido: null, pagadoHasta: '2026-12', estadoCobranza: 'OK' })
    api.deudaDePropuesta = [{ tagId: 'tm1', estado: 'OK', desde: '2027-01', meses: 1 }]
    await page.getByRole('button', { name: /^Reintentar/ }).click()
    await expect(page.getByRole('alert')).toContainText('El TAG 10000001 ya se había reactivado. Este cobro no se hizo.')
    await expect(actualizar(page)).toBeFocused()
    await actualizar(page).click()
    // Confirmar no quedó muerto: el candado se soltó y el cobro de ahora sí sale.
    await expect(tarjeta(page)).toContainText('ene 2027')
    await elegirMetodo(page)
    await expect(confirmar(page)).toBeEnabled()
    await confirmar(page).click()
    await expect(page).toHaveURL(/\/ticket\/t1$/)
    expect(api.tickets).toHaveLength(1)
  })

  for (const [como, disparar] of [
    ['doble clic', (page: Page) => confirmar(page).evaluate((b: HTMLElement) => { b.click(); b.click() })],
    ['doble Enter', (page: Page) => page.evaluate(() => {
      (document.activeElement as HTMLElement | null)?.blur()
      for (let i = 0; i < 2; i++) document.body.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true, cancelable: true }))
    })],
  ] as const) {
    test(`${como} en Confirmar: un solo envío y un solo ticket`, async ({ page }) => {
      const api = await escena(page, 'tag')
      await reanudar(page, 'tag')
      await elegirMetodo(page)
      await expect(confirmar(page)).toBeEnabled()
      // Los dos en el mismo instante, antes de que la pantalla se repinte.
      await disparar(page)
      await expect(page).toHaveURL(/\/ticket\/t1$/)
      await page.waitForLoadState('networkidle')
      expect(api.peticiones.filter((x) => x === 'POST /api/v1/tickets')).toHaveLength(1)
      expect(api.tickets).toHaveLength(1)
    })
  }

  test('19 · sin nada que cobrar: directo para quien supervisa y «Lo reanuda un supervisor» para el cajero', async ({ page }) => {
    const api = await escena(page, 'tag', { usuario: 'super.norte', preparar: (a) => { a.tarifa = { mensualResidente: 0 } } })
    await page.goto('/titular/maria')
    await page.getByRole('button', { name: 'Reanudar el TAG 10000001' }).click()
    const dialogo = page.getByRole('dialog')
    await expect(dialogo).toContainText('Aquí no hay nada que cobrar: se reactiva al darle Reanudar.')
    await dialogo.getByRole('textbox', { name: 'Motivo (obligatorio)' }).fill(MOTIVO)
    // Si mientras tanto le pusieron precio, la API lo dice.
    api.errorEstadoTag = { status: 422, codigo: 'REANUDAR_AL_COBRAR', mensaje: 'Recarga la página: ahora se reactiva al cobrar.' }
    await dialogo.getByRole('button', { name: 'Reanudar' }).click()
    await expect(dialogo.getByRole('alert')).toHaveText('Recarga la página: ahora se reactiva al cobrar.')
    api.errorEstadoTag = null
    await dialogo.getByRole('button', { name: 'Reanudar' }).click()
    await expect(page.getByText('Se reanudó el TAG 10000001.')).toBeVisible()
    await expect(page).toHaveURL('/titular/maria')
    expect(api.estadosDeTag.at(-1)).toEqual({ id: 'tm1', cuerpo: { accion: 'reanudar', motivo: MOTIVO } })

    api.persona = { ...api.persona!, rol: 'cajero' }
    Object.assign(primerTag(api), { suspendido: { desde: '2026-10', vigente: true, adeudoPrevio: null } })
    await page.goto('/titular/maria')
    await expect(page.getByText('Lo reanuda un supervisor')).toBeVisible()
    await expect(page.getByRole('button', { name: /^Reanudar/ })).toHaveCount(0)
  })

  test('casa con cuota en $0: directo para quien supervisa', async ({ page }) => {
    const api = await escena(page, 'casa', { usuario: 'super.norte', preparar: (a) => { a.cuotaCasa = 0 } })
    await page.goto('/unidad/u101')
    await page.getByRole('button', { name: 'Reanudar casa UNO-A-101' }).click()
    await page.getByRole('dialog').getByRole('textbox', { name: 'Motivo (obligatorio)' }).fill(MOTIVO)
    await page.getByRole('dialog').getByRole('button', { name: 'Reanudar' }).click()
    await expect(page.getByText('Se reanudó la casa UNO-A-101.')).toBeVisible()
    expect(api.estadosDeCasa).toEqual([{ id: 'u101', cuerpo: { accion: 'reanudar', motivo: MOTIVO } }])
  })

  test('padre con el acceso suspendido (028): entra al reabrir, en el cobro y en el ticket', async ({ page }) => {
    await escena(page, 'escolar', { preparar: (a) => { a.accesoPadres = { ...a.accesoPadres, suspendido: true, cambiadoEn: '2026-12-20T15:00:00.000Z' } } })
    await reanudar(page, 'escolar')
    await expect(page.getByRole('region', { name: 'Vista previa del cobro' })).toContainText('Al confirmar, el TAG 10000005 se reactiva y entra al reabrir el acceso de padres.')
    await elegirMetodo(page)
    await confirmar(page).click()
    await expect(page.getByRole('region', { name: 'Qué pasó con cada TAG' })).toContainText('Estaba suspendido desde oct 2026 · entra al reabrir el acceso de padres')
  })

  test('18 · DESDE_REQUERIDO solo pinta el mensaje de la API', async ({ page }) => {
    const api = await escena(page, 'tag')
    await reanudar(page, 'tag')
    await elegirMetodo(page)
    await page.route(/\/api\/v1\/tickets$/, (r) => r.fulfill({ status: 422, contentType: 'application/json', body: JSON.stringify({ codigo: 'DESDE_REQUERIDO', mensaje: 'Recarga la página para cobrar.' }) }))
    await confirmar(page).click()
    await expect(page.getByRole('alert')).toContainText('Recarga la página para cobrar.')
    await expect(actualizar(page)).toHaveCount(0)
    expect(api.tickets).toEqual([])
  })

  /** Todo el encabezado que va junto (píldoras y flecha) queda a la misma altura. */
  const enUnaLinea = async (grupo: Locator) => {
    const ys = await grupo.locator('.MuiChip-root').evaluateAll((e) => e.map((x) => Math.round(x.getBoundingClientRect().top)))
    expect(ys).toHaveLength(2)
    expect(ys[0]).toBe(ys[1])
  }
  for (const ancho of [1024, 1100, 1279, 1280, 1365]) {
    test(`a ${ancho} px las píldoras del cobro caben enteras`, async ({ page }) => {
      const api = await escena(page, 'tag', { ancho })
      await reanudar(page, 'tag')
      await enUnaLinea(tarjeta(page))
      await revisar(page, '06-cobro-tag')
      Object.assign(api, { modalidad: 'por_unidad', pagadoCasa: '2026-09', suspendidoCasa: { desde: '2026-10', vigente: true, adeudoPrevio: null } })
      await reanudar(page, 'casa')
      await expect(cuota(page).locator('.MuiChip-label')).toHaveText(['Suspendido desde oct 2026', 'Al corriente'])
      await enUnaLinea(cuota(page))
      await revisar(page, '09-cobro-casa')
    })
  }
})
