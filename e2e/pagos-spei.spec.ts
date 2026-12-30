import AxeBuilder from '@axe-core/playwright'
import { expect, test, type Page } from '@playwright/test'
import { ApiFalsa, CONTRASENA, type PagoFalso } from './api-falsa'
import { reporteF1 } from './reporte-f1'

// Spec 025, T-8 (diseño 025, frames 18 a 20): SPEI en el panel. «Pagos en línea» con el medio, la referencia y el importe; la alerta
// «Devolver a mano» con «Registrar devolución» (clave de rastreo, sin «Resolver»: la API responde 409 USAR_DEVOLUCION_MANUAL) y el
// renglón informativo del cargo por servicio en el reporte de cierre (012). Contrato de keyloop-api@2e58ee8. Escenario ficticio de Demo
// Norte. Con CAPTURAS=<carpeta> guarda las capturas a 1366 × 768.

const PRIVADA = '11111111-1111-4111-8111-111111111111'
const HOY = '2026-12-21'

const base = (id: string, titularNombre: string, creadoEn: string, totalCentavos: number, extra: Partial<PagoFalso>): PagoFalso => ({
  id, medio: 'spei', referencia: null, cargoServicioCentavos: 600, expiraEn: creadoEn, recibidoCentavos: null, aDevolverCentavos: null, titularCelular: null, claveRastreo: null,
  privadaId: PRIVADA, privadaNombre: 'Demo Norte', titularId: 'maria', titularNombre, unidadClave: null, estado: 'aplicado', estadoDesde: creadoEn, totalCentavos,
  periodo: '2026-12', cargoId: null, motivo: null, ticket: null, reembolso: { intentos: 0, error: null, reembolsadoEn: null }, creadoEn, actualizadoEn: creadoEn,
  alertas: [], devoluciones: [], ...extra,
})

/** Frame 18: aplicado, esperando, por devolver a mano (con su alerta), cancelada por el titular y uno de tarjeta de antes. */
const pagosDelFrame = (): PagoFalso[] => [
  base('s1', 'Ana López Ruiz', '2026-12-22T01:20:00.000Z', 250000, { referencia: '00001234567890123456', ticket: { id: 'k1', folio: 1351, estado: 'vigente' } }),
  base('s2', 'Jorge Ruiz Treviño', '2026-12-22T00:55:00.000Z', 600000, { estado: 'pendiente', referencia: '00001234567890123471', expiraEn: '2026-12-23T00:55:00.000Z' }),
  base('s3', 'Mariana Robles Ibarra', '2026-12-21T18:10:00.000Z', 50000, {
    estado: 'por_reembolsar', motivo: 'MONTO_DISTINTO', referencia: '00001234567890123402', recibidoCentavos: 50000, aDevolverCentavos: 50000, titularCelular: '8100000047',
    alertas: [{ id: 'a3', pagoId: 's3', privadaId: PRIVADA, tipo: 'DEVOLUCION_MANUAL', variante: null, detalle: {}, creadaEn: '2026-12-21T18:12:00.000Z', resolucion: null }],
  }),
  base('s4', 'Óscar Villarreal Ruiz', '2026-12-20T15:14:00.000Z', 100000, { estado: 'expirado', motivo: 'CANCELADO', referencia: '00001234567890123399', estadoDesde: '2026-12-20T15:40:00.000Z' }),
  base('t5', 'Lucía Garza Peña', '2026-12-18T22:20:00.000Z', 30000, { medio: 'tarjeta', cargoServicioCentavos: 0, cargoId: 'trk2f9qx8m', ticket: { id: 'k2', folio: 1348, estado: 'vigente' } }),
]

async function entrar(page: Page, preparar?: (api: ApiFalsa) => void) {
  const api = new ApiFalsa()
  api.hoyPrivada = HOY
  api.solicitudesPendientes = 0
  api.pagosEnLinea = pagosDelFrame()
  preparar?.(api)
  await api.instalar(page)
  await page.goto('/entrar')
  await page.getByLabel('Usuario').fill('super.norte')
  await page.getByLabel('Contraseña').fill(CONTRASENA)
  await page.getByRole('button', { name: /^Entrar/ }).click()
  await expect(page).toHaveURL('/')
  return api
}

async function captura(page: Page, nombre: string) {
  if (process.env.CAPTURAS) await page.screenshot({ path: `${process.env.CAPTURAS}/${nombre}.png`, fullPage: true, animations: 'disabled' })
}

async function sinViolacionesGraves(page: Page) {
  await page.waitForLoadState('networkidle')
  await page.waitForTimeout(450)
  const r = await new AxeBuilder({ page }).analyze()
  expect(r.violations.filter((v) => v.impact === 'serious' || v.impact === 'critical'), JSON.stringify(r.violations.map((v) => v.id))).toEqual([])
}

const filaDe = (page: Page, titular: string) => page.getByRole('table', { name: 'Pagos en línea' }).getByRole('row').filter({ hasText: titular })

test.describe('Spec 025, T-8: SPEI en el panel', () => {
  test.use({ viewport: { width: 1366, height: 768 } })

  test('frame 18: medio y referencia, importe con el cargo, esperando con su vencimiento y la cancelada por el titular', async ({ page }) => {
    await entrar(page)
    await page.goto('/pagos-en-linea')
    await page.getByRole('button', { name: 'Todos', exact: true }).click()
    await expect(page.getByText('Pagos desde el portal del residente. Ahora son por transferencia SPEI; los de tarjeta anteriores siguen aquí.')).toBeVisible()
    const tabla = page.getByRole('table', { name: 'Pagos en línea' })
    await expect(tabla.getByRole('columnheader', { name: 'Medio y referencia' })).toBeVisible()
    await expect(tabla.getByRole('columnheader', { name: 'Importe' })).toBeVisible()
    const ana = filaDe(page, 'Ana López Ruiz')
    await expect(ana).toContainText('SPEI')
    await expect(ana).toContainText('Ref. 0000 1234 5678 9012 3456')
    await expect(ana).toContainText('$2,506.00')
    await expect(ana).toContainText('$2,500.00 + $6.00 cargo')
    await expect(filaDe(page, 'Jorge Ruiz Treviño')).toContainText('Esperando la transferencia · vence 22 dic, 18:55')
    await expect(filaDe(page, 'Óscar Villarreal Ruiz')).toContainText('Cancelada por el titular · 20 dic, 09:40')
    const lucia = filaDe(page, 'Lucía Garza Peña')
    await expect(lucia).toContainText('Tarjeta')
    await expect(lucia).toContainText('Cargo trk2f9qx8m')
    await expect(lucia).not.toContainText('cargo por servicio')
    // La CLABE de InnovAccess no se muestra en el panel (no ayuda a conciliar).
    await expect(tabla).not.toContainText(/0121 ?8000/)
    await captura(page, '18-panel-pagos-spei-1366')
    await sinViolacionesGraves(page)
  })

  test('frame 19: «Devolver a mano» sin «Resolver»; «Registrar devolución» con el celular, valida la clave y la manda', async ({ page }) => {
    const api = await entrar(page)
    await page.goto('/pagos-en-linea')
    const mariana = filaDe(page, 'Mariana Robles Ibarra')
    await expect(mariana).toContainText('Devolver a mano')
    await expect(mariana).toContainText('Llegaron $500.00 y la referencia era por $506.00. Llama al titular, pide su CLABE (no la anotes) y transfiere $500.00. Luego registra la clave de rastreo.')
    await expect(mariana.getByRole('button', { name: /^Resolver/ })).toHaveCount(0)
    await mariana.getByRole('button', { name: 'Registrar devolución del pago de Mariana Robles Ibarra' }).click()

    const dialogo = page.getByRole('dialog', { name: 'Registrar devolución manual' })
    await expect(dialogo).toContainText('Mariana Robles Ibarra')
    await expect(dialogo).toContainText('81 0000 0047')
    await expect(dialogo).toContainText('0000 1234 5678 9012 3402')
    await expect(dialogo).toContainText('A devolver$500.00')
    const clave = dialogo.getByLabel('Clave de rastreo (obligatoria)')
    await expect(clave).toBeFocused()
    const registrar = dialogo.getByRole('button', { name: 'Registrar devolución', exact: true })
    await expect(registrar).toBeDisabled()
    await clave.fill('MBAN-0100')
    await clave.blur()
    await expect(dialogo.getByText('La clave de rastreo es de 1 a 30 letras o números, sin espacios ni signos.')).toBeVisible()
    await expect(registrar).toBeDisabled()
    await clave.fill('MBAN01002612230012345678')
    await captura(page, '19-panel-devolucion-manual-1366')
    await sinViolacionesGraves(page)
    await registrar.click()
    await expect(dialogo).toHaveCount(0)
    expect(api.devolucionesManuales).toEqual([{ pagoId: 's3', cuerpo: { claveRastreo: 'MBAN01002612230012345678' } }])
    await expect(page.getByText('Devolución registrada')).toBeVisible()
    // Sin alertas abiertas, el filtro «Con alerta» queda vacío.
    await expect(page.getByText('No hay alertas abiertas. Todo en orden.')).toBeVisible()
  })

  test('una devolución por suspensión hecha a mano manda su `devolucionId`', async ({ page }) => {
    const api = await entrar(page, (a) => {
      a.pagosEnLinea = [base('s9', 'Ana López Ruiz', '2026-12-10T18:00:00.000Z', 250000, {
        referencia: '00001234567890123456', ticket: { id: 'k1', folio: 1351, estado: 'vigente' }, titularCelular: '8100000031',
        devoluciones: [{ forma: 'manual', claveRastreo: null, id: 'd1', solicitudId: 'ss1', ticketId: 'k1', ticketFolio: 1351, montoCentavos: 30000, estado: 'pendiente', motivo: null, intentos: 0, error: null, creadaEn: '2026-12-19T16:00:00.000Z', hechaEn: null }],
        alertas: [{ id: 'a9', pagoId: 's9', privadaId: PRIVADA, tipo: 'DEVOLUCION_MANUAL', variante: 'devolucion:d1', detalle: { devolucionId: 'd1' }, creadaEn: '2026-12-19T16:00:00.000Z', resolucion: null }],
      })]
    })
    await page.goto('/pagos-en-linea')
    await filaDe(page, 'Ana López Ruiz').getByRole('button', { name: /^Registrar devolución/ }).click()
    const dialogo = page.getByRole('dialog', { name: 'Registrar devolución manual' })
    await expect(dialogo).toContainText('A devolver$300.00')
    await dialogo.getByLabel('Clave de rastreo (obligatoria)').fill('BNET0001')
    await dialogo.getByRole('button', { name: 'Registrar devolución', exact: true }).click()
    await expect(dialogo).toHaveCount(0)
    expect(api.devolucionesManuales).toEqual([{ pagoId: 's9', cuerpo: { claveRastreo: 'BNET0001', devolucionId: 'd1' } }])
  })

  test('frame 20: el cargo por servicio en el reporte de cierre, renglón informativo fuera del total', async ({ page }) => {
    await entrar(page, (api) => {
      const r = reporteF1()
      const CARGO = { dia: 1800, mtd: 6600, ytd: 6600 } as const
      // La fila «En línea» (solo las cuotas, frame 20) y el cargo aparte.
      const EN = { dia: 900000, mtd: 1480000, ytd: 1480000 } as const
      r.metodos = [...r.metodos, 'en_linea']
      for (const p of ['dia', 'mtd', 'ytd'] as const) {
        const t = r.resultados[p]
        t.filas.push({ etiqueta: 'en_linea', valores: [EN[p], 0], total: EN[p] })
        t.totalesColumna[0] = (t.totalesColumna[0] ?? 0) + EN[p]
        t.granTotal += EN[p]
        t.cargoServicio = { centavos: CARGO[p] }
      }
      api.reporteCierre = r
    })
    await page.goto(`/corte/reporte?fecha=${HOY}`)
    const resultados = page.getByRole('table', { name: 'Resultados: ingresos, gastos y neto' })
    const fila = resultados.getByRole('row').filter({ has: page.getByRole('rowheader', { name: /Cargo por servicio en línea/ }) })
    await expect(fila.getByRole('rowheader')).toContainText('informativo · fuera del total')
    await expect(fila.getByRole('cell')).toHaveText(['—', '—', '$18.00', '—', '—', '$66.00', '—', '—', '$66.00'])
    const enLinea = resultados.getByRole('row').filter({ has: page.getByRole('rowheader', { name: 'En línea', exact: true }) })
    await expect(enLinea.getByRole('cell')).toHaveText(['$9,000.00', '—', '$9,000.00', '$14,800.00', '—', '$14,800.00', '$14,800.00', '—', '$14,800.00'])
    await expect(page.getByText('El cargo por servicio en línea (por cada pago SPEI) lo cobra InnovAccess: no es ingreso de la privada, no entra al total ni al corte.')).toBeVisible()
    await captura(page, '20-panel-reporte-012-1366')
  })
})
