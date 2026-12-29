import AxeBuilder from '@axe-core/playwright'
import { expect, test, type Page } from '@playwright/test'
import { ApiFalsa, CONTRASENA, vistaPreviaImportacion } from './api-falsa'
import { asignacion } from './inventario-falso'
import { elegirMetodo } from './metodo'

// Spec 041 (docs/diseno/041): el inventario de TAGs y lo que dice la caja de cada número. API simulada y datos ficticios. Con
// CAPTURAS_041=<carpeta> guarda cada pantalla con el número de su frame.

const MEDIDAS = [[1366, 768], [360, 740]] as const

/** Dos bloques de 150 y 100, con uno de cada estado al principio. */
function llenar(api: ApiFalsa) {
  api.inventario.exige = true
  api.inventario.ponerBloque('b1', '10000001', 150, '2026-11-01T18:00:00.000Z').ponerBloque('b2', '10000151', 100, '2026-11-02T18:00:00.000Z')
  const poner = (n: string, x: object) => Object.assign(api.inventario.tags.get(n)!, x)
  poner('10000001', { estado: 'en_uso', desde: '2026-11-05T18:00:00.000Z', asignaciones: [asignacion('maria', 'María Ejemplo', '2026-11-05')] })
  poner('10000002', {
    estado: 'no_devuelto', desde: '2026-11-12T18:00:00.000Z',
    asignaciones: [asignacion('jose', 'José Muestra', '2026-03-03', { hasta: '2026-11-12T18:00:00.000Z', fin: 'CANCELADO', motivo: 'vendió el auto' }), asignacion('laura', 'Laura Muestra', '2025-01-09', { hasta: '2026-02-20T18:00:00.000Z', fin: 'DEVUELTO', motivo: 'baja' })],
  })
  poner('10000004', {
    estado: 'bloqueado', motivo: 'perdido', desde: '2026-11-20T18:00:00.000Z', cambio: { nombre: 'super.norte', en: '2026-11-20T18:00:00.000Z' },
    asignaciones: [asignacion('pedro', 'Pedro Prueba', '2026-05-08', { hasta: '2026-11-20T18:00:00.000Z', fin: 'CANCELADO', motivo: 'reposición' })],
  })
  for (let i = 151; i <= 190; i++) poner(`10000${i}`, { estado: 'en_uso', asignaciones: [asignacion(`p${i}`, `Persona Ficticia ${i}`, '2026-11-06')] })
}

async function entrar(page: Page, usuario: string, preparar?: (api: ApiFalsa) => void) {
  const api = new ApiFalsa()
  api.solicitudesPendientes = 0
  llenar(api)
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

/** Sin violaciones graves de axe ni nada fuera de la pantalla, de lado; en el celular, lo que se toca mide 44 px. */
async function revisar(page: Page, nombre: string) {
  // Un botón que se acaba de encender cambia de color poco a poco: el contraste se mide cuando nada se mueve.
  await expect.poll(() => page.evaluate(() => document.getAnimations().filter((x) => x.playState === 'running').length)).toBe(0)
  const r = await new AxeBuilder({ page }).exclude('button[aria-controls="cajon-principal"]').analyze()
  const graves = r.violations.filter((v) => (v.impact === 'serious' || v.impact === 'critical') && !(v.id === 'scrollable-region-focusable' && v.nodes.every((n) => n.target.join() === 'main')))
  expect(graves.map((v) => `${v.id}: ${v.nodes.map((n) => n.target.join()).join(' | ')}`), nombre).toEqual([])
  expect(await page.evaluate(() => [document.documentElement, document.querySelector('main')!].map((e) => e.scrollWidth - e.clientWidth)), `${nombre}: desborde`).toEqual([0, 0])
  const { width, height } = page.viewportSize()!
  if (width === 360) {
    const chicos = await page.locator('main :is(button, a), [role=dialog] button').evaluateAll((es) => es.filter((e) => e.getClientRects().length > 0 && e.getBoundingClientRect().height < 43.5).map((e) => e.textContent))
    expect(chicos, `${nombre}: táctil`).toEqual([])
  }
  const carpeta = process.env.CAPTURAS_041
  if (!carpeta) return
  const alto = await page.evaluate(() => { const m = document.querySelector('main')!; return document.querySelector('[role=dialog]') ? 0 : m.scrollHeight - m.clientHeight + window.innerHeight })
  await page.setViewportSize({ width, height: Math.max(height, Math.min(alto, 2400)) })
  await page.screenshot({ path: `${carpeta}/${nombre}-${width}.png` })
  await page.setViewportSize({ width, height })
}
const numeros = (page: Page) => page.getByRole('main').getByRole('link', { name: /^\d{8}$/ })
const filtro = (page: Page, nombre: string) => page.getByRole('group', { name: 'Filtrar por estado' }).getByRole('button', { name: new RegExp(`^${nombre}`) })

for (const [ancho, alto] of MEDIDAS) {
  test.describe(`a ${ancho}`, () => {
    test.use({ viewport: { width: ancho, height: alto }, ...(ancho === 360 ? { hasTouch: true, isMobile: true } : {}) })

    test('01 a 03 · los totales filtran, se busca en todos los estados y la URL lo recuerda', async ({ page }) => {
      await entrar(page, 'super.norte')
      if (ancho === 360) await page.getByRole('button', { name: /^Abrir menú/ }).click()
      await page.getByRole('link', { name: 'Inventario' }).click()
      await expect(page).toHaveURL('/inventario')
      await expect(page.getByRole('heading', { level: 1 })).toHaveText('Inventario de TAGs')
      await expect(numeros(page)).toHaveCount(50)
      await expect(page.getByText('1–50 de 250 TAGs')).toBeVisible()
      await expect(filtro(page, 'Todos')).toHaveAttribute('aria-pressed', 'true')
      await revisar(page, '01-inventario')
      await page.getByRole('button', { name: 'Siguiente ›' }).click()
      await expect(page).toHaveURL('/inventario?pagina=2')
      await expect(numeros(page).first()).toHaveText('10000051')

      await filtro(page, 'No devueltos').click()
      await expect(page).toHaveURL('/inventario?estado=no_devuelto')
      await expect(numeros(page)).toHaveText(['10000002'])
      await expect(page.getByRole('main')).toContainText('José Muestra')
      await expect(page.getByText('1 TAG', { exact: true })).toBeVisible()
      await revisar(page, '02-inventario-filtro')

      const buscar = page.getByRole('textbox', { name: 'Buscar por número' })
      await buscar.pressSequentially('00a04')
      await expect(page).toHaveURL('/inventario?q=0004')
      await expect(filtro(page, 'Todos')).toHaveAttribute('aria-pressed', 'true')
      await expect(numeros(page)).toHaveText(['10000004'])
      await expect(page.getByRole('main')).toContainText('Perdido')
      await revisar(page, '03-inventario-busqueda')
      // Al volver del detalle, la lista está como se dejó.
      await numeros(page).click()
      await page.getByRole('navigation', { name: 'Ruta' }).getByRole('link', { name: 'Inventario' }).click()
      await expect(page).toHaveURL('/inventario?q=0004')
      await buscar.fill('9999')
      await expect(page.getByText('Ningún TAG con ese número.')).toBeVisible()
    })

    test('04 a 07 · vacío, agregar un bloque y seguir con el siguiente', async ({ page }) => {
      const api = await entrar(page, 'super.norte', (a) => { a.inventario.tags.clear(); a.inventario.bloques = [] })
      await page.goto('/inventario')
      await expect(page.getByText('Todavía no hay TAGs registrados')).toBeVisible()
      await revisar(page, '04-inventario-vacio')
      await page.getByRole('link', { name: 'Agregar TAGs' }).click()
      const primero = page.getByRole('textbox', { name: /^Primer número/ })
      await expect(primero).toBeFocused()
      await expect(primero).toHaveValue('')
      await expect(page.getByText('Sigue del último bloque')).toHaveCount(0)

      llenar(api)
      await page.reload()
      await expect(primero).toHaveValue('10000251')
      await expect(primero).toBeFocused()
      // Llega seleccionado: se escribe encima.
      expect(await primero.evaluate((e: HTMLInputElement) => e.selectionEnd! - e.selectionStart!)).toBe(8)
      await revisar(page, '05-agregar')
      await page.keyboard.press('Enter')
      await expect(page.getByText('Escribe cuántos son.')).toBeVisible()
      await expect(page.getByRole('textbox', { name: 'Cuántos TAGs' })).toBeFocused()

      api.inventario.poner('10000260').poner('10000261')
      await page.keyboard.type('50')
      await page.keyboard.press('Enter')
      const titulo = page.getByRole('heading', { name: 'Del 10000251 al 10000300' })
      await expect(titulo).toBeFocused()
      // Un Enter repetido no agrega.
      await page.keyboard.press('Enter')
      await page.keyboard.press('Enter')
      expect(api.inventario.altas).toEqual([])
      await expect(page.getByRole('main')).toContainText('2 ya estaban registrados. No cambian: 10000260, 10000261')
      await revisar(page, '06-agregar-revisar')
      await page.getByRole('button', { name: 'Agregar 48 TAGs' }).dblclick()
      const hecho = page.getByRole('status').filter({ hasText: 'Se agregaron 48 TAGs' })
      await expect(hecho).toBeFocused()
      await expect(hecho).toContainText('Del 10000251 al 10000300. Ya se pueden vender.')
      await expect(primero).toHaveValue('10000301')
      expect(api.inventario.altas).toHaveLength(1)
      await revisar(page, '07-agregar-listo')
    })

    test('08 · deshacer un bloque quita solo los libres que nadie ha tenido', async ({ page }) => {
      const api = await entrar(page, 'super.norte')
      await page.goto('/inventario/agregar')
      const deshacer = page.getByRole('button', { name: 'Deshacer el bloque 10000151 a 10000250' })
      await deshacer.click()
      const d = page.getByRole('dialog', { name: 'Deshacer el bloque 10000151 a 10000250' })
      await expect(d).toContainText('Se quitan 60 TAGs libres. Ya no se podrán vender.')
      await expect(d).toContainText('40 se quedan en el inventario')
      await expect(d.getByRole('button', { name: 'Volver' })).toBeFocused()
      await revisar(page, '08-deshacer-bloque')
      await page.keyboard.press('Escape')
      await expect(deshacer).toBeFocused()
      await deshacer.click()
      await d.getByRole('button', { name: 'Deshacer bloque' }).click()
      await expect(page.getByText('Se quitaron 60 TAGs.')).toBeVisible()
      await expect(page.getByText('Deshecho: se quitaron 60')).toBeVisible()
      await expect(deshacer).toHaveCount(0)
      expect(api.inventario.tags.size).toBe(190)
    })

    test('09 y 10 · marcar devuelto, y corregirlo con «No estaba devuelto»', async ({ page }) => {
      const api = await entrar(page, 'super.norte')
      await page.goto('/inventario/10000002')
      const m = page.getByRole('main')
      await expect(m).toContainText('Lo tuvo José Muestra. Nadie ha marcado que lo devolvió.')
      await expect(m).toContainText('Cancelado: vendió el auto')
      await revisar(page, '09-tag-no-devuelto')
      await page.getByRole('button', { name: 'Marcar devuelto' }).click()
      await revisar(page, '10-marcar-devuelto')
      await page.getByRole('dialog').getByRole('button', { name: 'Marcar devuelto' }).click()
      await expect(page.getByText('TAG 10000002 devuelto. Queda Libre.')).toBeVisible()
      await expect(page.getByRole('heading', { name: 'TAG 10000002' })).toBeFocused()
      await expect(page.getByRole('button', { name: 'Marcar devuelto' })).toHaveCount(0)
      await revisar(page, '20-tag-libre')
      await page.getByRole('button', { name: 'No estaba devuelto' }).click()
      await expect(page.getByRole('dialog')).toContainText('Regresa a José Muestra, como No devuelto.')
      await revisar(page, '21-no-estaba-devuelto')
      await page.getByRole('dialog').getByRole('button', { name: 'No estaba devuelto' }).click()
      await expect(page.getByText('TAG 10000002 corregido. Queda No devuelto, de José Muestra.')).toBeVisible()
      expect(api.inventario.cambios.map((x) => x.cuerpo)).toEqual([{ accion: 'devolver' }, { accion: 'no_devuelto' }])
    })

    test('11 a 14 · bloquear con motivo, quitar el bloqueo, y uno en uso no se toca', async ({ page }) => {
      await entrar(page, 'super.norte')
      await page.goto('/inventario/10000002')
      await page.getByRole('button', { name: 'Bloquear' }).click()
      const d = page.getByRole('dialog', { name: 'Bloquear el TAG 10000002' })
      await expect(d.getByRole('radio', { name: 'Perdido' })).toBeFocused()
      await expect(d.getByRole('radio', { checked: true })).toHaveCount(0)
      await expect(d.getByRole('button', { name: 'Bloquear TAG' })).toBeDisabled()
      await d.getByRole('radio', { name: 'Perdido' }).check()
      await revisar(page, '11-bloquear')
      await d.getByRole('button', { name: 'Bloquear TAG' }).click()
      await expect(page.getByText('TAG 10000002 bloqueado.')).toBeVisible()

      await page.goto('/inventario/10000004')
      await expect(page.getByRole('main')).toContainText('Perdido. Lo bloqueó super.norte el 20 nov 2026.')
      await revisar(page, '12-tag-bloqueado')
      await page.getByRole('button', { name: 'Quitar bloqueo' }).click()
      await revisar(page, '13-quitar-bloqueo')
      await page.getByRole('dialog').getByRole('button', { name: 'Quitar bloqueo' }).click()
      await expect(page.getByText('TAG 10000004 sin bloqueo. Queda Libre.')).toBeVisible()

      await page.goto('/inventario/10000001')
      const m = page.getByRole('main')
      await expect(m).toContainText('Para bloquearlo, primero cancélalo en la ficha de la persona.')
      await expect(m.getByRole('button')).toHaveCount(0)
      await revisar(page, '14-tag-en-uso')
      await m.getByRole('link', { name: 'María Ejemplo' }).click()
      await expect(page).toHaveURL('/titular/maria')
    })

    test('15 a 19 · la caja dice en qué está cada número, y solo vende los libres', async ({ page }) => {
      const api = await entrar(page, 'caja.norte', (a) => { a.deudaDePropuesta = [] })
      await page.goto('/titular/maria/cobrar')
      await page.getByRole('button', { name: /^Agregar TAG nuevo/ }).click()
      const campo = page.getByRole('combobox', { name: /^Número del TAG nuevo/ })
      const alerta = page.getByRole('main').getByRole('alert')
      for (const [numero, mensaje, frame] of [
        ['10000001', 'El TAG 10000001 ya existe y es de María Ejemplo.', '16-caja-en-uso'],
        ['77777777', 'El TAG 77777777 no está en el inventario. Pide a un supervisor que lo agregue.', '17-caja-no-registrado'],
        ['10000002', 'El TAG 10000002 lo tuvo José Muestra y no está marcado como devuelto. Si ya lo tienes, avisa a un supervisor.', '18-caja-no-devuelto'],
        ['10000004', 'El TAG 10000004 está bloqueado (perdido). Usa otro.', '19-caja-bloqueado'],
      ] as const) {
        await campo.fill(numero)
        await expect(alerta).toHaveText(mensaje)
        await expect(page.getByRole('button', { name: /^Confirmar/ }).last()).toBeDisabled()
        await expect(page.getByText('Ese TAG no se puede usar: mira el aviso junto a su número.').last()).toBeVisible()
        await revisar(page, frame)
      }
      // Con el método ya elegido tampoco se enciende.
      await elegirMetodo(page)
      await expect(page.getByRole('button', { name: /^Confirmar/ }).last()).toBeDisabled()
      expect(api.tickets).toEqual([])
      await campo.fill('10000003')
      await expect(page.getByRole('status').filter({ hasText: /^Libre$/ })).toBeVisible()
      await expect(alerta).toHaveCount(0)
      await expect(page.getByRole('button', { name: /^Confirmar/ }).last()).toBeEnabled()
      await revisar(page, '15-caja-libre')
    })
  })
}

test('el cajero no ve la sección ni entra por la URL', async ({ page }) => {
  const api = await entrar(page, 'caja.norte')
  await expect(page.getByRole('navigation', { name: 'Principal' }).getByRole('link', { name: 'Inventario' })).toHaveCount(0)
  await page.goto('/inventario')
  await expect(page.getByRole('main')).toContainText('supervisor y administrador')
  expect(api.peticiones.filter((x) => x.includes('/inventario'))).toEqual([])
})

test('reposición, alta y Agregar TAG también revisan el inventario; el supervisor lee qué hacer', async ({ page }) => {
  await entrar(page, 'super.norte')
  await page.goto('/titular/maria/cobrar')
  const tarjeta = page.getByRole('group', { name: 'TAG 10000002', exact: true })
  await tarjeta.getByRole('button', { name: 'Reponer', exact: true }).click()
  await tarjeta.getByRole('combobox', { name: /Número del TAG nuevo que repone/ }).fill('10000004')
  await expect(tarjeta.getByRole('alert')).toHaveText('El TAG 10000004 está bloqueado (perdido). Usa otro.')
  await tarjeta.getByRole('combobox', { name: /Número del TAG nuevo que repone/ }).fill('10000003')
  await expect(tarjeta.getByRole('status').filter({ hasText: 'Libre' })).toBeVisible()

  await page.goto('/titular/maria/agregar-tag')
  await page.getByRole('combobox', { name: /^Número de TAG 1/ }).fill('77777777')
  await expect(page.getByRole('main').getByRole('alert')).toHaveText('El TAG 77777777 no está en el inventario. Agrégalo en Inventario.')
  await expect(page.getByRole('button', { name: /^Cobrar/ })).toBeDisabled()
  await expect(page.getByText('Ese TAG no se puede usar: mira el aviso junto a su número.')).toBeVisible()

  await page.goto('/alta')
  await page.getByRole('button', { name: 'Proveedor' }).click()
  await page.getByLabel('Nombre', { exact: true }).fill('Proveedor Demo')
  await page.getByLabel('Teléfono (WhatsApp)').fill('5555550102')
  await page.getByRole('button', { name: /^Siguiente/ }).click()
  await page.getByRole('button', { name: /^Siguiente/ }).click()
  await page.getByRole('button', { name: 'Agregar TAG' }).click()
  await page.getByRole('combobox', { name: /^Número de TAG 1/ }).fill('10000002')
  await expect(page.getByRole('main').getByRole('alert')).toContainText('márcalo en Inventario.')
  await expect(page.getByRole('button', { name: /^Siguiente/ })).toBeDisabled()
  await page.keyboard.press('Enter')
  await expect(page.getByText(/Paso 3 de 4/)).toBeVisible()
  await page.getByRole('combobox', { name: /^Número de TAG 1/ }).fill('10000003')
  await expect(page.getByRole('status').filter({ hasText: /^Libre$/ })).toBeVisible()
  await page.getByRole('button', { name: /^Siguiente/ }).click()
  await expect(page.getByText(/Paso 4 de 4/)).toBeVisible()
})

test('ficha: un TAG que ya no es suyo sigue en sus bajas, sin Reactivar y con el porqué', async ({ page }) => {
  await entrar(page, 'super.norte', (a) => {
    const f = a.titulares.get('maria')!
    const [t] = f.tags as Record<string, unknown>[]
    ;(f.tags as unknown[]).push({ ...t, id: 'ts', numero: '10000900', estadoAdmin: 'cancelado', motivoEstado: 'vendió el auto', bajaEn: '2026-11-01T18:00:00.000Z', noReactivable: 'REASIGNADO' })
  })
  await page.goto('/titular/maria')
  await page.getByRole('button', { name: /^Dados de baja/ }).click()
  await expect(page.getByText('10000900')).toBeVisible()
  await expect(page.getByText('Se devolvió, se bloqueó o ya lo tiene otra persona.')).toBeVisible()
  await expect(page.getByRole('button', { name: 'Reactivar el TAG 10000900' })).toHaveCount(0)
  await revisar(page, '22-ficha-reasignado')
})

test('importación: avisos y rechazos tal como llegan, y lo que cambió después de la vista previa', async ({ page }) => {
  await entrar(page, 'admin.demo', (a) => {
    a.importacion = vistaPreviaImportacion({
      conteos: { nuevas: 3, actualizadas: 0, sinCambios: 0, conError: 1, conAdvertencia: 1, conservados: 0 },
      errores: [{ hoja: 'Tags', fila: 4, columna: 'numero', motivo: 'Está bloqueado (robado). Quita el bloqueo en Inventario.' }],
      advertencias: [{ hoja: 'Tags', fila: 5, columna: 'numero', motivo: 'El TAG 10000005 lo tuvo José Muestra y se devolvió: al importarlo queda asignado a esta persona.' }],
    })
    a.omitidos = [{ numero: '10000006', motivo: 'La caja lo entregó a Laura Muestra después de la vista previa.' }]
  })
  await page.goto('/configuracion/importar')
  await page.getByTestId('archivo-importacion').setInputFiles({ name: 'demo.xlsx', mimeType: 'application/octet-stream', buffer: Buffer.from('x') })
  await expect(page.getByText('Está bloqueado (robado). Quita el bloqueo en Inventario.')).toBeVisible()
  await expect(page.getByText('El TAG 10000005 lo tuvo José Muestra y se devolvió: al importarlo queda asignado a esta persona.')).toBeVisible()
  await page.getByRole('button', { name: /^Importar/ }).click()
  await page.getByRole('dialog').getByRole('button', { name: 'Importar' }).click()
  await expect(page.getByText('1 TAG no se importó: cambió después de la vista previa')).toBeVisible()
  await expect(page.getByRole('list', { name: 'TAGs que no se importaron' })).toHaveText('10000006 · La caja lo entregó a Laura Muestra después de la vista previa.')
  await revisar(page, '23-importacion-omitidos')
})
