import AxeBuilder from '@axe-core/playwright'
import { expect, test, type Page } from '@playwright/test'
import type { components } from '../src/api/tipos'
import { ApiFalsa, CONTRASENA, fichaDeMaria } from './api-falsa'
import { pdfDe, PERSONA, RFC, SECRETOS } from './constancia-falsa'
import { elegirMetodo } from './metodo'
import { reporteF1 } from './reporte-f1'

// Spec 044 (F5, docs/diseno/044, frames 12 a 20): pedir la factura al cobrar y atenderla. API simulada; personas, RFC y folios inventados. Con
// CAPTURAS_044F5=<carpeta> guarda cada pantalla con el número de su frame.

type Factura = components['schemas']['FacturaDto']
const DATOS = { rfc: RFC, razonSocial: 'MARIA EJEMPLO DEMO', regimenFiscal: '612', codigoPostal: '64000', usoCfdi: 'G03', correo: 'facturas@ejemplo.test' }
const CATALOGO: ApiFalsa['catalogoFiscal'] = {
  regimenes: [{ clave: '612', nombre: 'Actividades empresariales y profesionales', fisica: true, moral: false }],
  usos: [{ clave: 'G03', nombre: 'Gastos en general', regimenes: ['612'] }],
}
/** SCRUM-85: los datos tienen versiones. */
const V1: NonNullable<Factura['datosFiscales']> = { id: '00000000-0000-4000-8000-000000000001', actualizadoEn: '2026-11-02T16:00:00.000Z', ...DATOS }
const V2 = { ...V1, id: '00000000-0000-4000-8000-000000000002', razonSocial: 'MARIA EJEMPLO MUESTRA', codigoPostal: '64010', actualizadoEn: '2026-12-06T16:00:00.000Z' }
const FOLIO = '11111111-2222-4333-8444-555555555555'

async function entrar(page: Page, usuario: string, ruta: string, preparar?: (a: ApiFalsa) => void) {
  const api = new ApiFalsa()
  api.catalogoFiscal = CATALOGO
  api.solicitudesPendientes = 0
  preparar?.(api)
  await api.instalar(page)
  await page.goto('/entrar')
  await page.getByLabel('Usuario').fill(usuario)
  await page.getByLabel('Contraseña').fill(CONTRASENA)
  await page.getByRole('button', { name: /^Entrar/ }).click()
  await expect(page.getByRole('heading', { level: 1, name: 'Caja' })).toBeVisible()
  if (ruta) await page.goto(ruta)
  return api
}
const conDatos = (a: ApiFalsa) => { a.titulares.set('maria', { ...fichaDeMaria(), datosFiscales: [{ id: 'df1', ...DATOS }] }) }

/** Sin violaciones graves de axe, sin nada fuera de la pantalla de lado y, en el celular, con botones de 44 px. */
async function revisar(page: Page, nombre: string) {
  // El pulso del botón con el foco no termina nunca.
  await expect.poll(() => page.evaluate(() => document.getAnimations().filter((x) => x.playState === 'running' && !((x.effect as KeyframeEffect).target as Element).closest('.MuiTouchRipple-root')).length)).toBe(0)
  const r = await new AxeBuilder({ page }).exclude('button[aria-controls="cajon-principal"]').analyze()
  const graves = r.violations.filter((v) => (v.impact === 'serious' || v.impact === 'critical') && !(v.id === 'scrollable-region-focusable' && v.nodes.every((n) => n.target.join() === 'main')))
  expect(graves.map((v) => `${v.id}: ${v.nodes.map((n) => n.target.join()).join(' | ')}`), nombre).toEqual([])
  expect(await page.evaluate(() => [document.documentElement, document.querySelector('main')!].map((e) => e.scrollWidth - e.clientWidth)), `${nombre}: desborde`).toEqual([0, 0])
  const { width, height } = page.viewportSize()!
  const carpeta = process.env.CAPTURAS_044F5
  if (!carpeta) return
  const alto = await page.evaluate(() => { const m = document.querySelector('main')!; return document.querySelector('[role=dialog]') ? 0 : m.scrollHeight - m.clientHeight + window.innerHeight })
  await page.setViewportSize({ width, height: Math.max(height, Math.min(alto, 2600)) })
  await page.screenshot({ path: `${carpeta}/${nombre}-${width}.png` })
  await page.setViewportSize({ width, height })
}

const total = (page: Page, t: string) => expect(page.getByRole('status', { name: t, exact: true })).toBeVisible()
const factura = (page: Page, si: 'Sí' | 'No') => page.getByRole('group', { name: '¿Requiere factura?' }).getByRole('button', { name: si, exact: true })
const confirmar = (page: Page) => page.getByRole('button', { name: /^Confirmar/ })
const talon = (page: Page) => page.getByRole('region', { name: 'Vista previa del cobro' })
/** Deja solo el TAG 10000001, un mes: $90.00. */
async function unMes(page: Page) {
  await page.getByRole('button', { name: 'Quitar el TAG 10000002 del ticket' }).click()
  await page.getByRole('group', { name: 'TAG 10000001' }).getByRole('button', { name: '1', exact: true }).click()
  await total(page, 'Total $90.00')
}

const unaFactura = (folio: number, nombre: string, estado: Factura['estado'], centavos: number, dia: string, x: Partial<Factura> = {}): Factura => ({
  id: `f${folio}`, estado, solicitadaEn: `2026-12-${dia}T17:20:00.000Z`, ticket: { id: folio === 112 ? 't0' : 't1', folio, estado: estado === 'por_cancelar' ? 'anulado' : 'vigente', metodo: 'efectivo' }, titular: { id: 'maria', nombre, tipo: 'residente' },
  datosFiscales: V1, subtotalCentavos: centavos, ivaCentavos: Math.round(centavos * 0.16), totalCentavos: Math.round(centavos * 1.16), folioFiscal: null, motivo: null, atendidaEn: null, atendidaPor: null, ...x,
})
/** `/facturas` de la API, con sus reglas: filtros, folio repetido y estados. Va después de `entrar`: gana la última ruta que se instala. */
async function bandeja(page: Page) {
  const b = {
    items: [
      unaFactura(125, 'María Ejemplo', 'pendiente', 9000, '05'), unaFactura(118, 'Transportes Demo', 'pendiente', 99000, '04'), unaFactura(112, 'José Muestra', 'por_cancelar', 18000, '03', { folioFiscal: FOLIO.replace('1', '2') }),
      unaFactura(104, 'Transportes Demo', 'hecha', 27000, '02', { folioFiscal: FOLIO.replace('1', '3') }), unaFactura(98, 'Laura Muestra', 'rechazada', 9000, '01', { motivo: 'El RFC no coincide con el nombre' }),
    ],
    exportados: [] as unknown[], hechas: [] as unknown[],
  }
  await page.route('**/api/v1/facturas**', (r) => {
    const url = new URL(r.request().url())
    const json = (status: number, cuerpo: unknown) => r.fulfill({ status, contentType: 'application/json', body: JSON.stringify(cuerpo) })
    if (url.pathname.endsWith('/exportar')) {
      b.exportados.push(r.request().postDataJSON())
      return r.fulfill({ status: 200, headers: { 'Content-Disposition': 'attachment; filename="facturas-todas-2026-12.xlsx"' }, contentType: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet', body: 'PK' })
    }
    const accion = /facturas\/(f\d+)\/(hecha|rechazar|cancelada)$/.exec(url.pathname)
    if (accion) {
      const f = b.items.find((x) => x.id === accion[1])!
      const c = r.request().postDataJSON() as { folioFiscal?: string; motivo?: string; datosFiscalesId?: string; usarAnteriores?: boolean } | null
      if (accion[2] === 'hecha') {
        b.hechas.push(c)
        if (c!.datosFiscalesId !== f.datosFiscales!.id) {
          if (!c!.usarAnteriores) return json(409, { codigo: 'DATOS_FISCALES_CAMBIARON', mensaje: 'Los datos de facturación cambiaron: revisa con cuáles se hizo la factura.', detalles: { anteriores: V1, vigentes: f.datosFiscales } })
          f.datosFiscales = V1
        }
      }
      const otra = c?.folioFiscal && b.items.find((x) => x !== f && x.folioFiscal === c.folioFiscal)
      if (otra) return json(409, { codigo: 'FOLIO_FISCAL_REPETIDO', mensaje: `Ese folio fiscal ya está en el ticket ${otra.ticket.folio}.` })
      Object.assign(f, accion[2] === 'hecha' ? { estado: 'hecha', folioFiscal: c!.folioFiscal } : accion[2] === 'rechazar' ? { estado: 'rechazada', motivo: c!.motivo } : { estado: 'cancelada' })
      return json(200, f)
    }
    const [estado, mes] = [url.searchParams.get('estado') ?? 'por_atender', url.searchParams.get('mes')]
    const items = b.items.filter((f) => (estado === 'todas' || (estado === 'por_atender' ? ['pendiente', 'por_cancelar'].includes(f.estado) : f.estado === estado)) && (!mes || f.solicitadaEn.startsWith(mes)))
    return json(200, { items: estado === 'por_atender' ? items.reverse() : items, total: items.length, pagina: 1, tamano: 25, porAtender: 3 })
  })
  return b
}
const detalle = (page: Page, folio: number) => page.getByRole('region', { name: `Factura del ticket ${folio}` })
const lista = (page: Page) => page.getByRole('list', { name: 'Facturas' })
async function filtrar(page: Page, campo: string, opcion: string) {
  await page.getByRole('combobox', { name: campo }).click()
  await page.getByRole('option', { name: opcion, exact: true }).click()
}

for (const [ancho, alto] of [[1366, 768], [360, 740]] as const) {
  test.describe(`a ${ancho}`, () => {
    test.use({ viewport: { width: ancho, height: alto }, ...(ancho === 360 ? { hasTouch: true, isMobile: true } : {}) })

    test('12, 13 y 15 · con datos hay que elegir; con Sí se suma el IVA y el ticket lo dice', async ({ page }) => {
      const api = await entrar(page, 'caja.norte', '/titular/maria/cobrar', conDatos)
      await unMes(page)
      await expect(page.getByText('Falta elegir.', { exact: true })).toBeVisible()
      await expect(page.getByText('Elige si requiere factura para confirmar')).toBeVisible()
      await expect(confirmar(page)).toBeDisabled()
      await revisar(page, '12-cobro-pregunta')
      await factura(page, 'Sí').click()
      await total(page, 'Total $104.40')
      await expect(talon(page)).toContainText('IVA 16 %$14.40')
      await elegirMetodo(page)
      await expect(confirmar(page)).toBeEnabled()
      await expect(page.getByText('Efectivo · con factura').first()).toBeVisible()
      await revisar(page, '13-cobro-con-factura')
      await confirmar(page).click()
      const hoja = page.getByRole('region', { name: 'Ticket 101' })
      await expect(hoja).toContainText('Efectivo · con factura')
      await expect(hoja.getByRole('group', { name: 'Factura' })).toContainText('Pendiente')
      await revisar(page, '15-ticket')
      expect(api.tickets).toMatchObject([{ requiereFactura: true, totalEsperadoCentavos: 10440 }])
    })

    test('14 · sin datos: abre en No; se agregan ahí mismo desde el PDF, y de él no sale nada más', async ({ page }) => {
      const api = await entrar(page, 'caja.norte', '/titular/maria/cobrar')
      const salio: string[] = []
      page.on('request', (r) => salio.push(`${r.url()} ${r.postDataBuffer()?.toString('latin1') ?? ''}`))
      page.on('console', (m) => salio.push(m.text()))
      await unMes(page)
      await expect(factura(page, 'No')).toHaveAttribute('aria-pressed', 'true')
      await factura(page, 'Sí').click()
      await expect(page.getByText('Faltan los datos de facturación')).toBeVisible()
      await expect(page.getByText('Agrega los datos de facturación para confirmar')).toBeVisible()
      await expect(confirmar(page)).toBeDisabled()
      await total(page, 'Total $90.00')
      await revisar(page, '14-cobro-sin-datos')
      await page.getByRole('button', { name: 'Agregar datos' }).click()
      const d = page.getByRole('dialog', { name: 'Datos de facturación' })
      await page.getByLabel('Constancia en PDF').setInputFiles({ name: 'constancia.pdf', mimeType: 'application/pdf', buffer: pdfDe(PERSONA) })
      await expect(d.getByLabel('RFC')).toHaveValue(RFC)
      await d.getByRole('combobox', { name: 'Uso de CFDI' }).click()
      await page.getByRole('option', { name: /^G03/ }).click()
      await d.getByLabel('Correo para la factura').fill(DATOS.correo)
      await d.getByRole('button', { name: 'Guardar datos' }).click()
      await expect(d).toHaveCount(0)
      await total(page, 'Total $104.40')
      await expect(page.getByRole('button', { name: 'Ver datos' })).toBeFocused()
      await elegirMetodo(page)
      await confirmar(page).click()
      await expect(page).toHaveURL(/\/ticket\/t1$/)
      expect(api.fiscalesGuardados).toHaveLength(1)
      const todo = salio.join('\n')
      expect(todo).toContain(RFC)
      const guardado = await page.evaluate(() => JSON.stringify([{ ...localStorage }, { ...sessionStorage }, history.state]))
      for (const secreto of Object.values(SECRETOS)) { expect(todo).not.toContain(secreto); expect(guardado).not.toContain(secreto) }
      expect(todo).not.toContain('%PDF')
    })

    test('17 y 18 · la bandeja: filtros en la URL, detalle, exportar y marcar hecha', async ({ page }) => {
      await entrar(page, 'super.norte', '', (a) => { conDatos(a); a.cobrado = { titularId: 'maria', requiereFactura: true, renglones: [{ tagId: 'tm1', meses: 1 }] } })
      const b = await bandeja(page)
      await page.goto('/solicitudes')
      await page.getByRole('tab', { name: 'Facturas' }).click()
      await expect(lista(page).getByRole('button')).toHaveCount(3)
      await filtrar(page, 'Estado', 'Todas')
      await filtrar(page, 'Mes', 'dic 2026')
      await expect(page).toHaveURL('/solicitudes?vista=facturas&estado=todas&mes=2026-12')
      await expect(lista(page).getByRole('button')).toHaveCount(5)
      await expect(detalle(page, 125)).toContainText('IVA 16 %$14.40')
      await expect(page.getByRole('tab', { name: 'Facturas' })).toBeInViewport()
      await revisar(page, '17-facturas')
      const bajada = page.waitForEvent('download')
      await page.getByRole('button', { name: 'Exportar a Excel' }).click()
      expect((await bajada).suggestedFilename()).toBe('facturas-todas-2026-12.xlsx')
      expect(b.exportados).toEqual([{ estado: 'todas', mes: '2026-12' }])
      await detalle(page, 125).getByRole('button', { name: 'Marcar hecha' }).click()
      const folio = page.getByLabel('Folio fiscal de la factura')
      await expect(folio).toBeFocused()
      await folio.fill(b.items[3]!.folioFiscal!)
      await page.getByRole('button', { name: 'Guardar como hecha' }).click()
      await expect(page.getByText('Ese folio fiscal ya está en el ticket 104.')).toBeVisible()
      await folio.fill(FOLIO.replaceAll('-', ''))
      await revisar(page, '18-marcar-hecha')
      await page.keyboard.press('Enter')
      await expect(detalle(page, 125)).toContainText(FOLIO)
      await expect(detalle(page, 125).getByRole('button')).toHaveCount(0)
      await expect(lista(page).getByRole('button').first()).toContainText('Hecha')
      // Recargar conserva los filtros.
      await page.reload()
      await expect(lista(page).getByRole('button')).toHaveCount(5)
    })

    test('SCRUM-85 · corrigen los datos con la factura abierta: se ven las dos versiones y queda la que se usó', async ({ page }) => {
      await entrar(page, 'super.norte', '')
      const b = await bandeja(page)
      await page.goto('/solicitudes?vista=facturas')
      await lista(page).getByRole('button', { name: /^Ticket 125/ }).click()
      const d = detalle(page, 125)
      await expect(d).toContainText('64000')
      b.items[0]!.datosFiscales = V2
      const guardar = async () => {
        await d.getByRole('button', { name: 'Marcar hecha' }).click()
        await d.getByLabel('Folio fiscal de la factura').fill(FOLIO)
        await page.keyboard.press('Enter')
      }
      await guardar()
      const cambio = d.getByRole('group', { name: 'Los datos de facturación cambiaron' })
      await expect(cambio).toContainText('Antes: 64000Ahora: 64010')
      await expect(cambio).toContainText('Antes: MARIA EJEMPLO DEMOAhora: MARIA EJEMPLO MUESTRA')
      await expect(cambio.getByRole('heading')).toBeFocused()
      await expect(cambio.getByRole('button', { name: 'La hice con los datos de antes' })).toBeInViewport()
      await revisar(page, '22-datos-cambiaron')
      await cambio.getByRole('button', { name: 'La hice con los datos de antes' }).click()
      await expect(d).toContainText('Hecha')
      await expect(d).toContainText('64000')
      expect(b.hechas).toEqual([{ folioFiscal: FOLIO, datosFiscalesId: V1.id }, { folioFiscal: FOLIO, datosFiscalesId: V1.id, usarAnteriores: true }])
    })

    test('SCRUM-85 · sin datos: la bandeja lo dice y ahí mismo se agregan', async ({ page }) => {
      await entrar(page, 'super.norte', '')
      const b = await bandeja(page)
      b.items[0]!.datosFiscales = null
      await page.goto('/solicitudes?vista=facturas')
      await lista(page).getByRole('button', { name: /^Ticket 125.*Faltan datos/ }).click()
      await expect(detalle(page, 125).getByRole('button', { name: 'Marcar hecha' })).toHaveCount(0)
      await revisar(page, '23-faltan-datos')
      await detalle(page, 125).getByRole('button', { name: 'Agregar datos' }).click()
      await expect(page.getByRole('dialog', { name: 'Datos de facturación' }).getByRole('button', { name: /^Escribir los datos/ })).toBeVisible()
    })

    test('SCRUM-85 · se corrigen en la bandeja aunque la persona ya no facture', async ({ page }) => {
      const api = await entrar(page, 'super.norte', '', conDatos)
      const b = await bandeja(page)
      b.items[0]!.titular.tipo = 'escolar'
      await page.goto('/solicitudes?vista=facturas')
      await lista(page).getByRole('button', { name: /^Ticket 125/ }).click()
      await revisar(page, '25-corregir-datos')
      await detalle(page, 125).getByRole('button', { name: 'Corregir datos' }).click()
      const d = page.getByRole('dialog', { name: 'Datos de facturación' })
      await expect(d).toContainText('Se usarán en todas sus facturas pendientes.')
      await revisar(page, '26-dialogo-bandeja')
      await d.getByLabel('Código postal').fill('64010')
      b.items[0]!.datosFiscales = { ...V2, razonSocial: DATOS.razonSocial }
      await d.getByRole('button', { name: 'Guardar datos' }).click()
      await expect(d).toHaveCount(0)
      await expect(detalle(page, 125)).toContainText('64010')
      expect([api.fiscalesGuardados, api.fiscalesVistos]).toEqual([[{ ...DATOS, codigoPostal: '64010' }], [DATOS]])
    })

    test('SCRUM-85 · el ticket dice si los datos cambiaron después del cobro', async ({ page }) => {
      await entrar(page, 'super.norte', '/ticket/t1', (a) => { conDatos(a); a.fiscalesCambiaron = true; a.cobrado = { titularId: 'maria', requiereFactura: true, renglones: [{ tagId: 'tm1', meses: 1 }] } })
      await expect(page.getByRole('group', { name: 'Factura' })).toContainText('Los datos cambiaron después del cobro. El ticket impreso conserva los anteriores.')
      await revisar(page, '24-ticket-cambiaron')
    })

    test('19 y 20 · rechazar con motivo, y la que hay que cancelar ante el SAT', async ({ page }) => {
      await entrar(page, 'super.norte', '')
      await bandeja(page)
      await page.goto('/solicitudes?vista=facturas')
      // La más antigua primero.
      await expect(detalle(page, 112)).toContainText('El ticket 112 se anuló.')
      await revisar(page, '20-por-cancelar')
      await detalle(page, 112).getByRole('button', { name: 'Ya la cancelé' }).click()
      await expect(detalle(page, 112)).toContainText('Cancelada')
      await expect(lista(page).getByRole('button')).toHaveCount(2)
      await lista(page).getByRole('button', { name: /^Ticket 125/ }).click()
      await detalle(page, 125).getByRole('button', { name: 'Rechazar' }).click()
      await page.getByLabel('Motivo del rechazo (obligatorio)').fill('El RFC no coincide con el nombre')
      await revisar(page, '19-rechazar')
      await page.getByRole('button', { name: 'Rechazar la factura' }).click()
      await expect(detalle(page, 125)).toContainText('Rechazada')
      await expect(lista(page).getByRole('button')).toHaveCount(1)
    })

    test('el reporte dice «IVA incluido» con su nota', async ({ page }) => {
      const r = reporteF1()
      const iva = (p: 'dia' | 'mtd' | 'ytd', centavos: number) => ({ ...r.resultados[p], ivaIncluido: { centavos } })
      await entrar(page, 'super.norte', '')
      await page.route('**/api/v1/reportes/cierre**', (x) => x.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ ...r, resultados: { dia: iva('dia', 1440), mtd: iva('mtd', 8640), ytd: iva('ytd', 10080) } }) }))
      await page.goto(`/corte/reporte?fecha=${r.fecha}`)
      await expect(page.getByRole('row', { name: /^IVA incluido/ })).toContainText('$14.40')
      await expect(page.getByText('IVA de los tickets vigentes con factura; puede no coincidir con lo que entró ese día.')).toBeVisible()
      await revisar(page, '21-reporte-iva')
    })
  })
}
