import { expect, test, type Page } from '@playwright/test'
import { altaCobrada, cambiarA, entrarComo, pedir, sinViolacionesGraves, sufijo } from './f1'

// Spec 037 T-3 contra keyloop-api de verdad: dos altas cobradas, una anulada, y dos gastos, uno cancelado. Los ajustes salen en su sección. El
// anulado sin devolver sigue en los ingresos, marcado (spec 043: conserva lo que entró). Otras pruebas cobran el mismo día: por eso se comparan los registros propios y el cuadre, no totales fijos.

const filas = (page: Page, seccion: RegExp) => page.getByRole('region', { name: seccion }).getByRole('row')
  .evaluateAll((trs) => trs.map((tr) => Array.from((tr as HTMLTableRowElement).cells, (c) => c.textContent ?? '')))

test('reporte de cierre completo: ingresos, horas, gasto diario y ajustes con lo que se acaba de registrar', async ({ page }) => {
  test.setTimeout(120_000)
  await entrarComo(page, 'caja.norte')
  const vigente = await altaCobrada(page)
  const anulado = await altaCobrada(page)
  await cambiarA(page, 'admin.demo', 'Demo Norte')

  const crearGasto = async (concepto: string, montoCentavos: number) => {
    // `pedir` no manda la `Idempotency-Key` que exige esta ruta.
    const r = await page.evaluate(async (cuerpo) => {
      const x = await fetch('/api/v1/gastos', { method: 'POST', headers: { 'Content-Type': 'application/json', 'Idempotency-Key': crypto.randomUUID() }, body: JSON.stringify(cuerpo) })
      return { estado: x.status, cuerpo: await x.json() as { id: string; folio: number } }
    }, { concepto, montoCentavos })
    expect(r.estado, JSON.stringify(r.cuerpo)).toBeLessThan(300)
    return r.cuerpo
  }
  await crearGasto(`Papelería ${sufijo()}`, 12050)
  const cancelado = await crearGasto(`Capturado dos veces ${sufijo()}`, 9900)
  const motivo = `Prueba de la 037 ${sufijo()}`
  const c = await pedir(page, 'POST', `/gastos/${cancelado.id}/solicitar-cancelacion`, { motivo })
  expect(c.cuerpo).toMatchObject({ estado: 'aprobada' })
  const lista = await pedir(page, 'GET', '/tickets')
  const ticket = (lista.cuerpo!.items as { id: string; folio: number }[]).find((t) => t.folio === anulado.folio)!
  const a = await pedir(page, 'POST', `/tickets/${ticket.id}/solicitar-anulacion`, { motivo, devolucion: { montoCentavos: 0 } })
  expect(a.estado, JSON.stringify(a.cuerpo)).toBeLessThan(300)

  await page.goto('/corte/reporte')
  await expect(page.getByRole('heading', { level: 1 })).toHaveText(/^Reporte de cierre · /)
  await expect(page.getByRole('region', { name: /^Ingresos del día \(\d+\)$/ })).toBeVisible()
  const verTodos = page.getByRole('button', { name: /^Ver los \d+ tickets$/ })
  if (await verTodos.count()) await verTodos.click()

  const ingresos = await filas(page, /^Ingresos del día \(\d+\)$/)
  const propio = ingresos.find((f) => f[0] === String(vigente.folio))!
  expect(propio[2]).toBe(vigente.nombre)
  expect(propio[3]).toMatch(/^[a-z]{3} \d{4} · TAG nuevo$/)
  // Las dos altas cobran lo mismo. Anulado sin devolver, su dinero se quedó: sale con su importe y con la marca, que el vigente no lleva.
  const suyo = ingresos.find((f) => f[0] === String(anulado.folio))!
  expect(suyo[2]).toBe(anulado.nombre)
  expect(suyo[3]).toBe(`${propio[3]} · Anulado`)
  expect(suyo.at(-1)).toBe(propio.at(-1))

  // El cuadre del T-0 §4: ingresos, horas, resultados y el último día de la recaudación dan lo mismo.
  const total = ingresos.at(-1)!.at(-1)!
  // Los renglones suman el total, con el anulado dentro. El importe va al principio de la celda; un ticket pagado con saldo trae después su nota.
  const centavos = (x: string) => Math.round(Number(/^-?\$[\d,]+\.\d{2}/.exec(x)![0].replace(/[$,]/g, '')) * 100)
  expect(ingresos.slice(1, -1).reduce((s, f) => s + centavos(f.at(-1)!), 0)).toBe(centavos(total))
  const horas = await filas(page, /^Productividad hora por hora$/)
  expect(horas.at(-1)!.at(-1)).toBe(total)
  expect((await filas(page, /^Resultados: /)).find((f) => f[0] === 'Total')?.[1]).toBe(total)
  expect((await filas(page, /^Recaudación diaria MTD/)).at(-2)?.at(-2)).toBe(total)
  // El gasto del día en el gasto diario es el de «Gastos del día», sin el cancelado.
  expect((await filas(page, /^Gasto diario del mes/)).at(-2)?.[1]).toBe((await filas(page, /^Gastos del día$/)).at(-1)?.at(-1))

  const ajustes = await filas(page, /^Ajustes y cancelaciones del mes/)
  expect(ajustes.find((f) => f[0] === `Ticket ${anulado.folio}Anulado`)).toEqual(expect.arrayContaining(['$0.00', motivo]))
  expect(ajustes.find((f) => f[0] === `Gasto ${cancelado.folio}Cancelado`)).toEqual(expect.arrayContaining(['$99.00', '$0.00', '-$99.00', motivo]))
  await expect(page.getByRole('region', { name: /^Recaudación por día y forma de pago · / }).getByRole('img')).toBeVisible()

  await page.waitForTimeout(450)
  await sinViolacionesGraves(page)
  const descarga = page.waitForEvent('download')
  await page.getByRole('button', { name: 'Descargar PDF' }).click()
  expect((await descarga).suggestedFilename()).toMatch(/^reporte-cierre-.*\.pdf$/)

  if (process.env.CAPTURAS_037) {
    const alto = await page.evaluate(() => Math.max(...Array.from(document.querySelectorAll('*'), (e) => e.scrollHeight)))
    await page.setViewportSize({ width: 1366, height: alto })
    await page.screenshot({ path: `${process.env.CAPTURAS_037}/real-1366.png` })
  }
})
