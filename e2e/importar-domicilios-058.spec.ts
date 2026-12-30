import AxeBuilder from '@axe-core/playwright'
import { expect, test, type Page } from '@playwright/test'
import { ApiFalsa, CONTRASENA, vistaPreviaImportacion } from './api-falsa'
import { quieto } from './quieto'

// Spec 058, E2: importar por domicilio. API simulada; personas, TAGs y casas inventados. Con CAPTURAS_058=<carpeta> guarda las pantallas.
test.use({ viewport: { width: 1366, height: 768 } })
type Resumen = ReturnType<typeof vistaPreviaImportacion>
const XLSX = 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'
const NOMBRES = ['María Ejemplo', '=1+1 <b>José</b> Muestra', 'Ana Prueba', 'Luis Modelo', 'Rosa Demo']
const NO_COINCIDEN = [
  { fila: 14, direccion: 'Prado Azul / Cometas / Torre 3 / 204', columna: 'calle', motivo: 'La calle no está en el catálogo.' },
  { fila: 57, direccion: 'Prado Azul / Lucero / Torre 40 / 102', columna: 'edificio', motivo: 'El edificio no está en esa calle.' },
  { fila: 58, direccion: 'Prado Azul / Lucero / Torre 40 / 103', columna: 'edificio', motivo: 'El edificio no está en esa calle.' },
  { fila: 121, direccion: 'Prado Azul / Molino / Torre 2 / 1204', columna: 'interior', motivo: 'El departamento o casa no está en el catálogo.' },
  { fila: 203, direccion: 'Farol / Torre 6 / 301', columna: 'colonia', motivo: 'Hay más de un domicilio así: escribe la colonia.' },
]
const porHoja = (entran: number, fuera: number) => ({ porHoja: { Titulares: { nuevas: entran, actualizadas: 0, sinCambios: 0, conError: fuera, conAdvertencia: 0, conservados: 0 } } })
const tag = (numero: string, titular: string) => ({ numero, titular, accion: 'nueva' as const, pagadoHasta: '2026-12', estadoAdmin: 'activo', estatusExcel: 'OK', estadoKeyloop: 'OK', diferencia: false })
const TEXTO = 'Estas personas no entran, y si ya existían no cambian. La lista que descargas dice qué TAGs quedan fuera con cada una; los demás sí entran.'

function conRechazos(filas = NO_COINCIDEN, entran = 1235): Resumen {
  return {
    ...vistaPreviaImportacion({
      conteos: { nuevas: entran, actualizadas: 0, sinCambios: 0, conError: filas.length * 2, conAdvertencia: 0, conservados: 0 },
      errores: filas.flatMap((f) => [
        { hoja: 'Titulares', fila: f.fila, columna: f.columna, motivo: f.motivo },
        { hoja: 'Tags', fila: f.fila, columna: 'titular', motivo: 'Su titular no entró: revisa su domicilio.' },
      ]),
      noNormalizadas: filas.map(({ fila, direccion, motivo }, i) => ({ fila, direccion, motivo, nombre: NOMBRES[i % 5] })),
      noCoinciden: filas.length,
    }),
    ...porHoja(entran, filas.length),
  }
}

async function entrar(page: Page) {
  const api = new ApiFalsa()
  await api.instalar(page)
  await page.goto('/entrar')
  await page.getByLabel('Usuario').fill('admin.demo')
  await page.getByLabel('Contraseña').fill(CONTRASENA)
  await page.keyboard.press('Enter')
  await page.getByRole('radio', { name: /Demo Norte/ }).click()
  await page.keyboard.press('Enter')
  await expect(page.getByRole('navigation', { name: 'Principal' })).toBeVisible()
  await page.goto('/configuracion/importar')
  return api
}
async function subir(page: Page, importacion: Resumen) {
  const api = await entrar(page)
  api.importacion = importacion
  await page.getByTestId('archivo-importacion').setInputFiles({ name: 'residentes.xlsx', mimeType: XLSX, buffer: Buffer.from('x') })
  await expect(page.getByText(/Vista previa: aún no se guardó nada/)).toBeVisible()
  return api
}
async function revisar(page: Page, nombre: string) {
  for (const width of [1366, 360]) {
    await page.setViewportSize({ width, height: width === 360 ? 740 : 768 })
    expect(await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth), `${nombre} a ${width}`).toBe(0)
    await quieto(page)
    const r = await new AxeBuilder({ page }).analyze()
    expect(r.violations.filter((v) => v.impact === 'serious' || v.impact === 'critical').map((v) => `${v.id}: ${v.nodes.map((n) => n.target.join()).join(' | ')}`), `${nombre} a ${width}`).toEqual([])
    if (process.env.CAPTURAS_058) {
      // En escritorio desplaza el `main`: se crece la ventana para verla entera.
      const alto = await page.evaluate(() => Math.max(document.documentElement.scrollHeight, ...Array.from(document.querySelectorAll('main')).map((m) => m.scrollHeight + 60)))
      await page.setViewportSize({ width, height: Math.min(alto, 3000) })
      await page.screenshot({ path: `${process.env.CAPTURAS_058}/${nombre}-${width}.png` })
    }
  }
  await page.setViewportSize({ width: 1366, height: 768 })
}
const personas = (page: Page) => page.getByRole('group', { name: 'Personas del archivo' })
const panel = (page: Page) => page.getByRole('region', { name: '5 domicilios no coinciden', exact: true })

test('antes de confirmar: cuántas entran, cuántas quedan fuera con sus TAGs, por qué, y la lista se descarga', async ({ page }) => {
  const api = await subir(page, conRechazos())
  await expect(personas(page)).toHaveText('1,235personas entran5personas quedan fuera5TAGs quedan fuera')
  await expect(panel(page)).toContainText(TEXTO)
  await expect(panel(page).getByRole('row')).toHaveCount(6)
  await expect(panel(page).getByRole('row').nth(1)).toContainText('La calle no está en el catálogo.')
  // El nombre va como texto, tal cual viene en el Excel.
  await expect(panel(page).getByRole('cell', { name: '=1+1 <b>José</b> Muestra', exact: true })).toBeVisible()
  await expect(panel(page)).not.toContainText('Ahí también están los nombres.')
  // Los de domicilio no se repiten abajo; los de sus TAGs sí se ven.
  await expect(page.getByRole('heading', { name: /^Errores \(5\)/ })).toBeVisible()
  await revisar(page, '01-no-coinciden')

  // Filtro con teclado: Esc cierra la lista sin cancelar la vista previa.
  const ver = panel(page).getByRole('combobox', { name: /^Ver/ })
  await ver.focus()
  await page.keyboard.press('Enter')
  await expect(page.getByRole('option').first()).toHaveText('Todos (5)')
  await page.keyboard.press('Escape')
  await expect(page.getByRole('option')).toHaveCount(0)
  await expect(panel(page)).toBeVisible()
  await page.keyboard.press('Enter')
  await page.keyboard.press('ArrowDown')
  await page.keyboard.press('Enter')
  await expect(ver).toHaveText('El edificio no está en esa calle. (2)')
  await expect(panel(page).getByRole('row')).toHaveCount(3)
  await expect(page.getByRole('dialog')).toHaveCount(0)

  let pedida = ''
  await page.route('**/no-coinciden.xlsx', (r) => { pedida = new URL(r.request().url()).pathname; return r.fulfill({ status: 200, contentType: XLSX, headers: { 'Content-Disposition': 'attachment; filename="no-coinciden.xlsx"' }, body: 'x' }) })
  const [archivo] = await Promise.all([page.waitForEvent('download'), panel(page).getByRole('button', { name: 'Descargar esta lista' }).click()])
  expect([archivo.suggestedFilename(), pedida]).toEqual(['no-coinciden.xlsx', '/api/v1/importaciones/imp-015/no-coinciden.xlsx'])

  await page.getByRole('button', { name: /^Importar 1,235 filas válidas/ }).click()
  await expect(page.getByRole('dialog')).toContainText('Quedan fuera 5 personas y 5 TAGs.')
  await page.getByRole('dialog').getByRole('button', { name: 'Importar' }).click()
  const final = page.getByRole('region', { name: 'Importación guardada' })
  await expect(final).toContainText('Quedaron fuera 5 personas y 5 TAGs.')
  await expect(final.getByRole('button', { name: 'Descargar los que no coincidieron' })).toBeVisible()
  expect(api.importacionesConfirmadas).toEqual(['imp-015'])
})

test('rechazada cuyo TAG sí entra, junto a un TAG ajeno con error: no se dice que sus TAGs quedan fuera', async ({ page }) => {
  const base = conRechazos(NO_COINCIDEN.slice(0, 1), 0)
  await subir(page, {
    ...base, tags: [tag('10000014', 'R-14')],
    errores: [base.errores[0], { hoja: 'Tags', fila: 90, columna: 'numero', motivo: 'El TAG debe tener exactamente 8 dígitos.' }],
  })
  await expect(personas(page)).toHaveText('0personas entran1persona queda fuera1TAG entra1TAG queda fuera')
  const region = page.getByRole('region', { name: '1 domicilio no coincide', exact: true })
  await expect(region).toContainText(TEXTO)
  await expect(region).not.toContainText('ni sus TAGs')
})

test('sin el nombre (importación que no lo trae): no hay columna y se dice dónde está', async ({ page }) => {
  const r = conRechazos()
  await subir(page, { ...r, noNormalizadas: r.noNormalizadas.map(({ fila, direccion, motivo }) => ({ fila, direccion, motivo })) })
  await expect(panel(page).getByRole('columnheader')).toHaveText(['Fila', 'El Excel dice', 'Por qué no entra'])
  await expect(panel(page)).toContainText('Ahí también están los nombres.')
})

test('una casa cambió después de la vista previa: no se guardó nada y hay que volver a subir el archivo', async ({ page }) => {
  await subir(page, conRechazos())
  await page.route('**/confirmar', (r) => r.fulfill({ status: 409, json: { codigo: 'DOMICILIO_CAMBIO', mensaje: 'Un domicilio del archivo cambió después de la vista previa: no se guardó nada. Vuelve a subir el archivo.' } }))
  await page.getByRole('button', { name: /^Importar 1,235 filas válidas/ }).click()
  const dialogo = page.getByRole('dialog')
  await dialogo.getByRole('button', { name: 'Importar' }).click()
  await expect(dialogo.getByRole('alert')).toHaveText('Un domicilio del archivo cambió después de la vista previa: no se guardó nada. Vuelve a subir el archivo.')
  await expect(dialogo.getByRole('button', { name: 'Reintentar' })).toHaveCount(0)
  await revisar(page, '02-domicilio-cambio')
  await dialogo.getByRole('button', { name: 'Subir el archivo otra vez' }).click()
  await expect(page.getByRole('button', { name: 'Elegir archivo' })).toBeFocused()
})

test('catálogo de domicilios: conteos por nivel, sin pintar miles de claves', async ({ page }) => {
  await subir(page, vistaPreviaImportacion({
    conteos: { nuevas: 5177, actualizadas: 0, sinCambios: 0, conError: 0, conAdvertencia: 0, conservados: 0 },
    unidadesNuevas: Array.from({ length: 5177 }, (_, i) => `LUC-${i}`),
    noCoinciden: 0,
    domicilios: { coloniasNuevas: 2, callesNuevas: 14, callesActualizadas: 0, edificiosNuevos: 180, edificiosActualizados: 1, domiciliosNuevos: 5177 },
  }))
  await expect(page.getByRole('list', { name: 'Lo que agrega o cambia' }).getByRole('listitem')).toHaveText(['2 colonias nuevas', '14 calles nuevas', '180 edificios nuevos', '1 edificio cambia', '5,177 departamentos o casas nuevos'])
  await expect(page.getByText(/^5,177 unidades nuevas: LUC-0, .*LUC-19 y 5,157 más\.$/)).toBeVisible()
  await expect(personas(page)).toHaveCount(0)
  await expect(page.getByRole('button', { name: 'Descargar esta lista' })).toHaveCount(0)
  await revisar(page, '03-catalogo')
})

test('la lista de domicilios se descarga; con la API anterior lo dice y todo lo demás sigue', async ({ page }) => {
  await entrar(page)
  const boton = page.getByRole('button', { name: 'Descargar los domicilios' })
  await boton.click()
  await expect(page.getByRole('alert')).toHaveText('La lista de domicilios todavía no está disponible.')
  await page.route('**/domicilios/catalogo.xlsx', (r) => r.fulfill({ status: 200, contentType: XLSX, headers: { 'Content-Disposition': 'attachment; filename="domicilios.xlsx"' }, body: 'x' }))
  const [archivo] = await Promise.all([page.waitForEvent('download'), boton.click()])
  expect(archivo.suggestedFilename()).toBe('domicilios.xlsx')
  await expect(page.getByRole('alert')).toHaveCount(0)
  await revisar(page, '04-elegir')
})

test('con la API anterior (sin `noCoinciden` ni `domicilios`): los errores de siempre, sin descarga, y se importa', async ({ page }) => {
  const api = await subir(page, { ...conRechazos(NO_COINCIDEN.slice(0, 2), 3), noCoinciden: undefined })
  await expect(page.getByRole('heading', { name: /^Errores \(4\)/ })).toBeVisible()
  await expect(page.getByText('Fila 14 · "Prado Azul / Cometas / Torre 3 / 204" · La calle no está en el catálogo.')).toBeVisible()
  for (const nombre of [/no coinciden?$/, 'Domicilios del archivo']) await expect(page.getByRole('region', { name: nombre })).toHaveCount(0)
  await expect(page.getByRole('button', { name: 'Descargar esta lista' })).toHaveCount(0)
  await page.getByRole('button', { name: /^Importar 3 filas válidas/ }).click()
  await page.getByRole('dialog').getByRole('button', { name: 'Importar' }).click()
  await expect(page.getByRole('region', { name: 'Importación guardada' })).toBeVisible()
  expect(api.importacionesConfirmadas).toEqual(['imp-015'])
})

test('seis mil filas sin coincidir, con sus TAGs: la pantalla no se traba', async ({ page }) => {
  const filas = Array.from({ length: 6000 }, (_, i) => ({ ...NO_COINCIDEN[i % 5], fila: i + 2 }))
  await subir(page, {
    ...conRechazos(filas, 6000),
    tags: Array.from({ length: 6000 }, (_, i) => tag(String(90000000 + i), `R-${i}`)),
  })
  const region = page.getByRole('region', { name: '6,000 domicilios no coinciden', exact: true })
  await expect(region.getByText('Se ven 100 de 6,000.')).toBeVisible()
  const medir = (texto: string) => page.evaluate(async (t) => {
    const b = Array.from(document.querySelectorAll('button')).find((x) => (x.getAttribute('aria-label') ?? x.textContent ?? '').startsWith(t))!
    const desde = performance.now()
    b.click()
    await new Promise((ok) => requestAnimationFrame(() => requestAnimationFrame(ok)))
    return performance.now() - desde
  }, texto)
  const mas = await medir('Ver 100 más: domicilios')
  await expect(region.getByRole('row').nth(101)).toBeFocused()
  const errores = await medir('Ver 100 más: lista de errores')
  const confirmar = await medir('Importar 6,000 filas')
  await expect(page.getByRole('dialog')).toBeVisible()
  for (const t of [mas, errores, confirmar]) expect(t).toBeLessThan(1_000)
})
