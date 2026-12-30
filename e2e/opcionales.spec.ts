import AxeBuilder from '@axe-core/playwright'
import { expect, test, type Page } from '@playwright/test'
import { ApiFalsa, CONTRASENA, fichaDeRosa } from './api-falsa'
import { elegirDomicilio } from './domicilios-falsos'

// Campos opcionales (T-54, T-55, T-57; AC-UX-11, AC-UX-77 a AC-UX-79) contra la API simulada, que repite
// las reglas de keyloop-api: lo vacío se completa, lo capturado da 409 y un vehículo vacío da 400.

async function entrar(page: Page, usuario = 'caja.norte') {
  const api = new ApiFalsa()
  await api.instalar(page)
  await page.goto('/entrar')
  await page.getByLabel('Usuario').fill(usuario)
  await page.getByLabel('Contraseña').fill(CONTRASENA)
  await page.keyboard.press('Enter')
  if (usuario === 'admin.demo') {
    await expect(page.getByRole('heading', { name: 'Elegir privada' })).toBeVisible()
    await page.getByRole('radio', { name: /Demo Norte/ }).click()
    await page.keyboard.press('Enter')
  }
  await expect(page.getByRole('navigation', { name: 'Principal' })).toBeVisible()
  return api
}

async function sinViolacionesGraves(page: Page) {
  const r = await new AxeBuilder({ page }).analyze()
  expect(r.violations.filter((v) => v.impact === 'serious' || v.impact === 'critical'), JSON.stringify(r.violations.map((v) => v.id))).toEqual([])
}

const dd = (page: Page, termino: string) => page.locator(`dt:text-is("${termino}") + dd`)

test.describe('ficha con datos vacíos (AC-UX-77, AC-123)', () => {
  test('Rosa Pendiente: Falta dato, Sin correo, Sin TAG y Completar en línea con foco, Enter y Esc', async ({ page }) => {
    const api = await entrar(page)
    api.titulares.set('rosa', fichaDeRosa())
    await page.goto('/titular/rosa')
    await expect(page.getByRole('heading', { name: 'Rosa Pendiente' })).toBeVisible()

    // El lector de pantalla dice "Celular: Falta dato": término y definición, con el ícono oculto.
    await expect(dd(page, 'Teléfono (WhatsApp)')).toContainText('Falta dato')
    await expect(dd(page, 'Residente')).toContainText('Falta dato')
    await expect(dd(page, 'Correo')).toContainText('Sin correo')
    await expect(page.getByRole('list', { name: 'Vehículos' })).toContainText('Auto Demo')
    await expect(page.getByRole('list', { name: 'Vehículos' })).toContainText('Placas: Falta dato')
    await expect(page.getByText('Sin TAG: no se cobra hasta que tenga uno.')).toBeVisible()
    await expect(page.getByRole('button', { name: /^Cobrar/ })).toHaveCount(0)
    await expect(page.getByRole('button', { name: 'Agregar TAG' })).toHaveCount(1)
    await sinViolacionesGraves(page)

    // Celular: 9 dígitos se rechazan junto al campo; uno válido se guarda con Enter y el foco pasa a Completar tipo de residente.
    await page.getByRole('button', { name: 'Completar teléfono' }).click()
    await expect(page.getByRole('textbox', { name: 'teléfono' })).toBeFocused()
    await page.keyboard.type('871000006')
    await page.keyboard.press('Enter')
    await expect(page.getByRole('alert').filter({ hasText: 'Escriba un teléfono de 10 dígitos' })).toBeVisible()
    await page.keyboard.type('0')
    await page.keyboard.press('Enter')
    await expect(page.getByRole('status').filter({ hasText: 'Teléfono guardado' })).toBeVisible()
    await expect(dd(page, 'Teléfono (WhatsApp)')).toHaveText('8710000060')
    await expect(page.getByRole('button', { name: 'Completar tipo de residente' })).toBeFocused()
    expect(api.completados[0]).toEqual({ ruta: '/api/v1/titulares/rosa/completar', cuerpo: { celular: '8710000060' } })

    // Tipo de residente es una lista; Esc cancela sin cambios y devuelve el foco a Completar.
    await page.getByRole('button', { name: 'Completar tipo de residente' }).click()
    await page.keyboard.press('Escape')
    await expect(page.getByRole('button', { name: 'Completar tipo de residente' })).toBeFocused()
    await page.getByRole('button', { name: 'Completar tipo de residente' }).click()
    await page.getByLabel('tipo de residente', { exact: true }).selectOption('inquilino')
    await page.keyboard.press('Enter')
    await expect(dd(page, 'Residente')).toHaveText('Inquilino')
    await expect(page.getByRole('button', { name: 'Completar correo' })).toBeFocused()

    // Un correo sin formato se rechaza; Esc cancela. Las placas son lo último de la ficha: el foco va a la acción principal.
    await page.keyboard.press('Enter')
    await page.keyboard.type('rosa@correo')
    await page.keyboard.press('Enter')
    await expect(page.getByRole('alert').filter({ hasText: 'Escribe un correo' })).toBeVisible()
    await page.keyboard.press('Escape')
    await expect(page.getByRole('button', { name: 'Completar correo' })).toBeFocused()
    await page.getByRole('button', { name: 'Completar placas' }).click()
    await page.keyboard.type('QWE-111-A')
    await page.keyboard.press('Enter')
    await expect(page.getByRole('list', { name: 'Vehículos' })).toContainText('QWE-111-A')
    expect(api.completados.at(-1)).toEqual({ ruta: '/api/v1/vehiculos/v1/completar', cuerpo: { placas: 'QWE-111-A' } })
    await expect(page.getByRole('button', { name: 'Agregar TAG' })).toBeFocused()

    // El último dato que queda también devuelve el foco a la acción principal.
    await page.getByRole('button', { name: 'Completar correo' }).click()
    await page.keyboard.type('rosa@correo.example')
    await page.keyboard.press('Enter')
    await expect(dd(page, 'Correo')).toHaveText('rosa@correo.example')
    await expect(page.getByRole('button', { name: 'Agregar TAG' })).toBeFocused()

    // Con todo capturado, el cajero no ve ninguna acción de completar ni Falta dato.
    await expect(page.getByRole('button', { name: /^Completar/ })).toHaveCount(0)
    await expect(page.getByText('Falta dato')).toHaveCount(0)
    await sinViolacionesGraves(page)
  })

  test('un dato que alguien más capturó da 409: el cajero lo ve y no se sobrescribe', async ({ page }) => {
    const api = await entrar(page)
    api.titulares.set('rosa', fichaDeRosa())
    await page.goto('/titular/rosa')
    await expect(page.getByRole('button', { name: 'Completar teléfono' })).toBeVisible()
    api.titulares.get('rosa')!.celular = '8711111111'
    await page.getByRole('button', { name: 'Completar teléfono' }).click()
    await page.keyboard.type('8710000060')
    await page.keyboard.press('Enter')
    await expect(page.getByRole('alert').filter({ hasText: 'ya está capturado' })).toBeVisible()
    await expect(dd(page, 'Teléfono (WhatsApp)')).toContainText('8711111111')
    await expect(page.getByRole('button', { name: 'Completar teléfono' })).toHaveCount(0)
  })

  test('visita programada sin teléfono: «Falta dato» y se completa en la ficha (spec 040, A9)', async ({ page }) => {
    const api = await entrar(page)
    api.titulares.set('v', { ...fichaDeRosa(), id: 'v', tipo: 'visita_programada', nombre: 'Visita Demo', unidad: null, vehiculos: [] })
    await page.goto('/titular/v')
    await expect(dd(page, 'Teléfono (WhatsApp)')).toContainText('Falta dato')
    await page.getByRole('button', { name: 'Completar teléfono' }).click()
    await page.keyboard.type('55 5555 0103')
    await page.keyboard.press('Enter')
    await expect(dd(page, 'Teléfono (WhatsApp)')).toHaveText('5555550103')
    await expect(page.getByText('Falta dato')).toHaveCount(0)
  })
})

test.describe('alta con opcionales (AC-UX-11, AC-UX-78, AC-120)', () => {
  test('Rosa Pendiente con solo teclado: pasos sin renglones, resumen sin Completar y Guardar sin TAG', async ({ page }) => {
    const api = await entrar(page)
    await page.goto('/alta')
    await expect(page.getByLabel('Teléfono')).toBeVisible()
    await expect(page.getByLabel('Correo (opcional)')).toBeVisible()
    await page.getByLabel('Nombre', { exact: true }).fill('Rosa Pendiente')
    await page.getByLabel('Teléfono').fill('5555550102')
    // El tipo de residente es obligatorio en el alta; se elige con el teclado.
    await page.getByRole('combobox', { name: 'Tipo de residente' }).focus()
    await page.keyboard.press('ArrowDown')
    await page.keyboard.press('Enter')
    await expect(page.getByRole('combobox', { name: 'Tipo de residente' })).toHaveText('Propietario')
    await elegirDomicilio(page)
    await expect(page.getByRole('button', { name: /^Siguiente/ })).toBeFocused()
    await sinViolacionesGraves(page)
    await page.keyboard.press('Enter')

    // Vehículos y TAGs abren sin renglones y con el foco en "Agregar…"; Tab lleva a Siguiente.
    await expect(page.getByRole('heading', { name: 'Vehículos de Rosa Pendiente' })).toBeVisible()
    await expect(page.getByRole('button', { name: 'Agregar vehículo' })).toBeFocused()
    await expect(page.getByRole('textbox')).toHaveCount(0)
    await sinViolacionesGraves(page)
    await page.keyboard.press('Tab')
    await expect(page.getByRole('button', { name: /^Siguiente/ })).toBeFocused()
    await page.keyboard.press('Enter')
    await expect(page.getByRole('heading', { name: 'TAGs de Rosa Pendiente' })).toBeVisible()
    await expect(page.getByRole('button', { name: 'Agregar TAG' })).toBeFocused()
    await expect(page.getByRole('textbox')).toHaveCount(0)
    await page.keyboard.press('Tab')
    await page.keyboard.press('Enter')

    // El resumen marca lo que falta sin detener nada, y Guardar no abre el cobro.
    await expect(page.getByRole('heading', { name: 'Resumen antes de guardar' })).toBeVisible()
    await expect(dd(page, 'Teléfono (WhatsApp)')).toHaveText('5555550102')
    await expect(dd(page, 'Residente')).toHaveText('Propietario')
    await expect(page.getByText(/^Sin TAG: se guarda sin cobro\./)).toBeVisible()
    await expect(page.getByRole('button', { name: /^Completar/ })).toHaveCount(0)
    await sinViolacionesGraves(page)
    await expect(page.getByRole('button', { name: /^Guardar/ })).toBeFocused()
    await page.keyboard.press('Enter')

    // La ficha abre con el aviso y el foco en Agregar TAG; el cuerpo no llevó ni TAGs ni vehículos.
    await expect(page).toHaveURL(/\/titular\/nuevo-1$/)
    await expect(page.getByRole('status').filter({ hasText: 'Titular guardado sin TAG' })).toBeVisible()
    await expect(page.getByRole('button', { name: 'Agregar TAG' })).toBeFocused()
    expect(api.altas[0]).toEqual({ tipo: 'residente', nombre: 'Rosa Pendiente', celular: '5555550102', tenencia: 'propietario', unidadId: 'u102' })
  })

  test('un vehículo agregado vacío no deja avanzar: el error está junto al vehículo y ofrece Quitar', async ({ page }) => {
    const api = await entrar(page)
    await page.goto('/alta')
    await page.getByLabel('Nombre', { exact: true }).fill('Rosa Pendiente')
    await page.getByLabel('Teléfono').fill('5555550102')
    await page.getByRole('combobox', { name: 'Tipo de residente' }).click()
    await page.getByRole('option', { name: 'Propietario' }).click()
    await elegirDomicilio(page)
    await expect(page.getByRole('button', { name: /^Siguiente/ })).toBeFocused()
    await page.keyboard.press('Enter')
    await page.keyboard.press('Enter') // Agregar vehículo
    await expect(page.getByLabel(/^Marca y modelo del vehículo 1/)).toBeFocused()
    // La marca lleva el tope de la API (spec 004, F2); las placas, 8 letras o números (spec 040, A1).
    await expect(page.getByLabel(/^Marca y modelo del vehículo 1/)).toHaveAttribute('maxlength', '80')
    await expect(page.getByText('Máximo 8 letras o números')).toBeVisible()
    await page.getByRole('button', { name: /^Siguiente/ }).click()
    await expect(page.getByText('Escriba la marca o las placas, o quite este vehículo.')).toBeVisible()
    await expect(page.getByLabel(/^Marca y modelo del vehículo 1/)).toBeFocused()
    await sinViolacionesGraves(page)
    await page.getByRole('button', { name: 'Quitar vehículo 1' }).click()
    await expect(page.getByRole('button', { name: 'Agregar vehículo' })).toBeFocused()

    // Con la marca y sin placas sí avanza; la ficha lo marca.
    await page.keyboard.press('Enter')
    await expect(page.getByLabel(/^Marca y modelo del vehículo 1/)).toBeFocused()
    await page.keyboard.type('Auto Demo')
    await page.getByRole('button', { name: /^Siguiente/ }).click()
    await expect(page.getByRole('heading', { name: 'TAGs de Rosa Pendiente' })).toBeVisible()
    await page.getByRole('button', { name: /^Siguiente/ }).click()
    await expect(page.getByText('Placas:')).toContainText('Falta dato')
    await page.getByRole('button', { name: /^Guardar/ }).click()
    await expect(page).toHaveURL(/\/titular\/nuevo-1$/)
    expect(api.altas[0]).toMatchObject({ vehiculos: [{ marcaModelo: 'Auto Demo' }] })
    await expect(page.getByRole('list', { name: 'Vehículos' })).toContainText('Placas: Falta dato')
  })

  test('Q-43: agregar un departamento sin su edificio da error junto al campo y no llama a la API', async ({ page }) => {
    const api = await entrar(page)
    await page.goto('/alta')
    await page.getByLabel('Edificio o torre').fill('Torre B')
    await page.getByRole('option', { name: 'No está en la lista: agregar «Torre B»' }).click()
    const dialogo = page.getByRole('dialog', { name: 'Agregar un edificio' })
    await dialogo.getByLabel('Edificio o torre').fill('')
    await dialogo.getByLabel('Departamento o casa').fill('102')
    await dialogo.getByRole('button', { name: 'Agregar y usar' }).click()
    await expect(dialogo.getByText('Escribe el edificio o torre.')).toBeVisible()
    await expect(dialogo.getByLabel('Edificio o torre')).toBeFocused()
    expect(api.domicilios!.creadas).toEqual([])
  })

  test('un teléfono de 9 dígitos y un correo sin formato se rechazan junto al campo', async ({ page }) => {
    await entrar(page)
    await page.goto('/alta')
    await page.getByLabel('Nombre', { exact: true }).fill('Rosa Pendiente')
    await page.getByLabel('Teléfono').fill('871000006')
    await page.getByLabel('Correo (opcional)').fill('rosa@')
    await page.getByRole('combobox', { name: 'Tipo de residente' }).click()
    await page.getByRole('option', { name: 'Propietario' }).click()
    await elegirDomicilio(page)
    await page.getByRole('button', { name: /^Siguiente/ }).click()
    await expect(page.getByText('Escriba un teléfono de 10 dígitos')).toBeVisible()
    await expect(page.getByText('Escribe un correo como nombre@correo.example.')).toBeVisible()
    await expect(page.getByLabel('Teléfono')).toBeFocused()
  })
})

test.describe('importación con advertencias (AC-UX-79)', () => {
  test('errores y advertencias en secciones aparte, conteos y "Conservado"', async ({ page }) => {
    const api = await entrar(page, 'admin.demo')
    api.importacion = {
      id: 'imp1',
      conteos: { nuevas: 5, actualizadas: 2, sinCambios: 1, conError: 2, conAdvertencia: 3, conservados: 1 },
      errores: [
        { hoja: 'Tags', fila: 2, columna: 'numero', motivo: 'El TAG debe tener exactamente 8 dígitos.' },
        { hoja: 'Tags', fila: 5, columna: 'numero', motivo: 'El TAG está repetido en el archivo.' },
      ],
      advertencias: [
        { hoja: 'Titulares', fila: 14, columna: 'celular', motivo: '«87100000» no tiene 10 dígitos. Se importa sin celular.' },
        { hoja: 'Titulares', fila: 15, columna: 'correo', motivo: '«rosa@» no es un correo. Se importa sin correo.' },
        { hoja: 'Vehiculos', fila: 20, columna: 'marca_modelo', motivo: 'El vehículo no trae marca ni placas: no se importa.' },
        { hoja: 'Tags', fila: 7, columna: 'marca_modelo', motivo: 'La marca Aveo no identifica un solo vehículo sin placas del titular: el TAG se importa sin vehículo.' },
      ],
      unidadesNuevas: [],
      noNormalizadas: [],
      titularesNuevos: 2,
      tags: [
        { numero: '10000001', titular: 'María Ejemplo', pagadoHasta: '2026-12-01', estadoKeyloop: 'OK', estatusExcel: 'OK', diferencia: false, estadoAdmin: 'activo', accion: 'conservado' },
        { numero: '10000002', titular: 'Rosa Pendiente', pagadoHasta: null, estadoKeyloop: 'SIN_PAGO', estatusExcel: null, diferencia: false, estadoAdmin: 'activo', accion: 'nueva' },
      ],
      diferenciasEstatus: { porTag: 0, totales: { excel: { OK: 1 }, keyloop: { OK: 1, SIN_PAGO: 1 } } },
    }
    await page.goto('/configuracion/importar')
    await page.getByTestId('archivo-importacion').setInputFiles({ name: 'titulares.csv', mimeType: 'text/csv', buffer: Buffer.from('x') })

    await expect(page.getByRole('heading', { name: 'Errores (2): estas filas no se importan' })).toBeVisible()
    await expect(page.getByRole('heading', { name: 'Advertencias (4): estas filas sí se importan, con el ajuste que dice cada una' })).toBeVisible()
    await expect(page.getByText('Hoja Titulares · fila 14 · columna celular')).toBeVisible()
    await expect(page.getByText(/Se importa sin celular\.$/)).toBeVisible()
    const titulos = await page.getByRole('heading', { level: 2 }).allTextContents()
    expect(titulos.findIndex((t) => t.startsWith('Errores'))).toBeLessThan(titulos.findIndex((t) => t.startsWith('Advertencias')))

    await expect(page.getByRole('button', { name: /^Importar 8 filas válidas \(3 con advertencias\)/ })).toBeEnabled()
    await expect(page.getByText('con advertencia (sí entran)')).toBeVisible()
    await expect(page.getByText('conservados', { exact: true })).toBeVisible()
    const tabla = page.getByRole('table', { name: 'TAGs de la importación' })
    await expect(tabla.getByText('Conservado', { exact: true })).toHaveCount(1)
    await expect(tabla).toContainText('tiene cobros en InnovAccess: no cambia su pagado hasta')
    await sinViolacionesGraves(page)
  })
})
