import { expect, test, type Page } from '@playwright/test'
import { AnclasConFirmas } from './firmas-alta-falsas'
import { ApiFalsa, CONTRASENA } from './api-falsa'
import { hoja, MEDIDAS, PDF, renglon, revisar as revisarPantalla } from './documentos-falsos'
import { elegirMetodo } from './metodo'
import { CODIGO, DATOS, esPrincipal, PreRegistrosFalsos } from './pre-registros-falsos'
import { conColonias, elegirDomicilio } from './domicilios-falsos'

// Spec 051 (T-2), el pre-registro en la caja (docs/diseno/051, frames 01 a 19). API simulada con las reglas de keyloop-api; personas, códigos y archivos
// inventados. Con CAPTURAS_051=<carpeta> guarda las pantallas con el número de su frame.

const DIALOGO = '[role=dialog]'
const boton = (page: Page, name: string) => page.getByRole('button', { name, exact: true })
const siguiente = (page: Page) => page.getByRole('button', { name: /^Siguiente/ })
const volver = (page: Page) => page.getByRole('button', { name: /^(Volver|Atrás)( Esc)?$/ })
const paso = (page: Page, p: string) => expect(page.getByText(new RegExp(`^Paso ${p}`))).toBeVisible()
const dialogo = (page: Page, name: string) => page.getByRole('dialog', { name: new RegExp(`^(Cerrar )?${name.replace(/[.?]/g, '\\$&')}$`) })
const campo = (page: Page) => page.getByLabel('Código de 6 dígitos')
const TAG = '10000881'

async function revisar(page: Page, frame: string, donde: string) {
  await revisarPantalla(page, frame, donde)
  const carpeta = process.env.CAPTURAS_051
  if (!carpeta) return
  const { width, height } = page.viewportSize()!
  const alto = donde === DIALOGO ? 0 : await page.evaluate(() => { const m = document.querySelector('main')!; return m.scrollHeight - m.clientHeight + window.innerHeight })
  await page.setViewportSize({ width, height: Math.max(height, Math.min(alto, 2600)) })
  await page.waitForTimeout(300)
  await page.screenshot({ path: `${carpeta}/${frame}-${width}.png` })
  await page.setViewportSize({ width, height })
}
/** Los datos no viajan en el historial (SCRUM-74): solo la referencia, y que es un pre-registro retomado. */
async function historialLimpio(page: Page) {
  const estado = await page.evaluate(() => (history.state as { usr?: Record<string, unknown> } | null)?.usr ?? {})
  expect(Object.keys(estado)).toEqual(new URL(page.url()).pathname === '/alta/cobrar' ? ['ref'] : ['restaurar', 'retomada'])
  expect(estado.ref ?? estado.restaurar).toMatch(/^[0-9a-f-]{36}$/)
  // El id del pre-registro, como en el QR.
  if (estado.retomada) expect(estado.retomada).toMatch(/^[0-9a-f-]{36}$/)
}
/** Todo lo que la página deja a la vista de otro: dirección, historial, almacenamiento y consola. */
function vigilar(page: Page) {
  const dicho: string[] = []
  page.on('console', (m) => dicho.push(m.text()))
  page.on('request', (r) => dicho.push(r.url()))
  return async (secretos: string[]) => {
    const visto = await page.evaluate(() => JSON.stringify([location.href, history.state, { ...sessionStorage }, { ...localStorage }, document.cookie]))
    for (const s of secretos) { expect(visto).not.toContain(s); expect(dicho.join('\n')).not.toContain(s) }
  }
}
async function entrar<A extends AnclasConFirmas>(page: Page, anclas: A) {
  const api = new ApiFalsa()
  api.solicitudesPendientes = 0
  await api.instalar(page)
  await anclas.instalar(page)
  await page.goto('/entrar')
  await page.getByLabel('Usuario').fill('caja.norte')
  await page.getByLabel('Contraseña').fill(CONTRASENA)
  await page.getByRole('button', { name: /^Entrar/ }).click()
  await expect(page.getByRole('heading', { level: 1, name: 'Caja' })).toBeVisible()
  return { api, anclas }
}
const conPre = (page: Page) => entrar(page, new PreRegistrosFalsos())
async function elegirResidente(page: Page) {
  await page.getByRole('button', { name: /^Dar de alta/ }).click()
  await boton(page, 'Por el residente').click()
}
async function elegirUnidad(page: Page) {
  await elegirDomicilio(page)
}
async function retomar(page: Page, codigo = CODIGO) {
  await boton(page, 'Retomar pre-registro').click()
  await campo(page).fill(codigo)
  await boton(page, 'Retomar').click()
}
async function retomado(page: Page, a: PreRegistrosFalsos, tipo: 'residente' | 'proveedor' | 'escolar' = 'residente') {
  const p = a.terminar(tipo)
  await retomar(page)
  await paso(page, '3 de 6 · TAGs')
  await historialLimpio(page)
  return p
}
async function conTag(page: Page) {
  await page.getByRole('button', { name: 'Agregar TAG' }).click()
  await page.getByLabel(/^Número de TAG 1/).fill(TAG)
}
async function hastaElResumen(page: Page) {
  for (const p of ['4 de 6 · Documentos', '5 de 6 · Firmas', '6 de 6 · Resumen']) { await siguiente(page).click(); await paso(page, p) }
}
async function reemplazar(page: Page, cual: string) {
  const elegir = page.waitForEvent('filechooser')
  await renglon(page, cual).getByRole('button', { name: /^Reemplazar/ }).click()
  await page.getByRole('menuitem', { name: 'Subir PDF' }).click()
  await (await elegir).setFiles({ name: 'uno.pdf', mimeType: 'application/pdf', buffer: PDF })
}
async function sinAviso(page: Page) {
  await page.mouse.move(1, 1)
  await expect(page.locator('.MuiSnackbar-root')).toHaveCount(0, { timeout: 10_000 })
}

for (const [ancho, alto, dedo] of MEDIDAS) {
  test.describe(`a ${ancho}`, () => {
    test.use({ viewport: { width: ancho, height: alto }, ...(dedo ? { hasTouch: true, isMobile: true } : {}) })
    test.slow()

    test('elegir quién llena, crear el QR, seguir cómo va, otro QR y cancelar (01 a 10)', async ({ page }) => {
      const limpio = vigilar(page)
      const { anclas: a } = await conPre(page)
      await page.getByRole('button', { name: /^Dar de alta/ }).click()
      await expect(boton(page, 'Por caja')).toHaveAttribute('aria-pressed', 'true')
      await paso(page, '1 de 6 · Titular')
      await revisar(page, '01-por-caja', '#nada')
      await page.getByLabel('Nombre', { exact: true }).fill('Rosa Ejemplo')
      await boton(page, 'Visita programada').click()
      await boton(page, 'Por el residente').click()
      await expect(page.getByRole('status').filter({ hasText: 'Pre-registro · Lo llena en su celular' })).toBeVisible()
      await expect(boton(page, 'Residente')).toHaveAttribute('aria-pressed', 'true')
      await expect(boton(page, 'Visita programada')).toHaveCount(0)
      await boton(page, 'Crear QR').click()
      await expect(page.getByText('Falta elegir el domicilio.')).toBeVisible()
      await expect(page.getByRole('combobox', { name: 'Departamento o casa' })).toBeFocused()
      await revisar(page, '03-falta-la-unidad', '#nada')
      expect(a.creados).toEqual([])
      await elegirUnidad(page)
      await revisar(page, '02-por-el-residente', '#nada')
      // Regresar a «Por caja» conserva la unidad y lo escrito.
      await boton(page, 'Por caja').click()
      await expect(page.getByLabel('Nombre', { exact: true })).toHaveValue('Rosa Ejemplo')
      await expect(page.getByText('Torre A, depto 102')).toBeVisible()
      await boton(page, 'Por el residente').click()

      a.sigue.crear = 'cae'
      await boton(page, 'Crear QR').click()
      await expect(page.getByText('No se pudo crear el pre-registro.')).toBeVisible()
      await expect(page.getByText('No se pudo conectar. Reintenta.')).toBeVisible()
      await revisar(page, '05-no-se-pudo-crear', '#nada')
      await boton(page, 'Crear QR').click()
      await expect(page.getByRole('heading', { name: 'Que escanee este QR' })).toBeVisible()
      await expect(page.getByText('Residente · UNO-A-102 · Sirve hasta el 31 dic 2026, 11:40')).toBeVisible()
      await expect(page.getByText('Todavía no lo abre.')).toBeVisible()
      await expect(page.getByText(/[Cc]orreo/)).toHaveCount(0)
      expect(a.creados).toEqual([{ tipo: 'residente', unidadId: 'u102' }])
      await revisar(page, '06-qr', 'main .MuiPaper-root')
      const [pre] = [...a.pres.values()]
      pre!.abierto = true
      await expect(page.getByText('Ya lo abrió en su celular. Falta que termine.')).toBeVisible({ timeout: 10_000 })
      await revisar(page, '07-qr-abierto', 'main .MuiPaper-root')
      const qr = await page.getByRole('img', { name: /^QR/ }).innerHTML()
      await boton(page, 'QR nuevo').click()
      await expect(dialogo(page, '¿Crear un QR nuevo?')).toBeVisible()
      await revisar(page, '09-qr-nuevo', DIALOGO)
      await boton(page, 'Crear QR nuevo').click()
      await expect(page.getByText('Todavía no lo abre.')).toBeVisible()
      expect(await page.getByRole('img', { name: /^QR/ }).innerHTML()).not.toBe(qr)
      expect(a.tokens).toHaveLength(2)
      a.sinRed = true
      await expect(page.getByText('Sin conexión: no sabemos si ya lo abrió.')).toBeVisible({ timeout: 10_000 })
      await expect(page.getByRole('img', { name: /^QR/ })).toBeVisible()
      a.sinRed = false
      a.terminar('residente', { id: pre!.id })
      await expect(page.getByRole('heading', { name: 'Ya terminó' })).toBeVisible({ timeout: 10_000 })
      await expect(boton(page, 'QR nuevo')).toHaveCount(0)
      await expect(page.getByText(CODIGO)).toHaveCount(0)
      await revisar(page, '08-ya-termino', 'main .MuiPaper-root')
      await limpio([...a.tokens, CODIGO])
      await boton(page, 'Cancelar pre-registro').click()
      await expect(page.getByText('Su código deja de servir y se borra lo que ya llenó.')).toBeVisible()
      await expect(boton(page, 'Dejarlo')).toBeFocused()
      await revisar(page, '10-cancelar', DIALOGO)
      await boton(page, 'Dejarlo').click()
      expect(pre!.cancelado).toBe(false)
      await boton(page, 'Cancelar pre-registro').click()
      await boton(page, 'Sí, cancelar').click()
      await expect(page).toHaveURL('/')
      expect(pre!.cancelado).toBe(true)
      await limpio(a.tokens)
    })

    test('proveedor sin unidad, y un QR que vence con la pantalla abierta (04)', async ({ page }) => {
      const { anclas: a } = await conPre(page)
      await elegirResidente(page)
      await boton(page, 'Proveedor').click()
      await expect(page.getByLabel('Departamento o casa')).toHaveCount(0)
      await revisar(page, '04-proveedor', '#nada')
      await boton(page, 'Crear QR').click()
      await expect(page.getByText('En su celular llena sus datos y firma.')).toBeVisible()
      expect(a.creados).toEqual([{ tipo: 'proveedor' }])
      ;[...a.pres.values()][0]!.cancelado = true
      await expect(page.getByRole('heading', { name: 'Este pre-registro ya no sirve' })).toBeVisible({ timeout: 10_000 })
      await expect(page.getByText('Pasaron 48 horas o se canceló. Lo que se llenó se borra. Crea otro para empezar de nuevo.')).toBeVisible()
      await expect(page.getByRole('img', { name: /^QR/ })).toHaveCount(0)
      await revisar(page, '06b-vencido', 'main .MuiPaper-root')
      await boton(page, 'Crear otro').click()
      await expect(boton(page, 'Proveedor')).toHaveAttribute('aria-pressed', 'true')
    })

    test('al recargar: sin QR; si ya lo abrió, lo principal es dejarlo seguir', async ({ page }) => {
      const limpio = vigilar(page)
      const { anclas: a } = await conPre(page)
      await elegirResidente(page)
      await elegirUnidad(page)
      await boton(page, 'Crear QR').click()
      await expect(page.getByText('Todavía no lo abre.')).toBeVisible()
      const [p] = [...a.pres.values()]
      const qr = page.getByRole('img', { name: /^QR/ })
      const principal = (este: string, otro: string) => esPrincipal(page, este, otro)
      await page.reload()
      await expect(page.getByRole('heading', { name: 'El QR ya no está a la vista' })).toBeVisible()
      await expect(page.getByText('Si no, crea un QR nuevo: el de antes deja de servir. Lo que ya llenó se conserva.')).toBeVisible()
      await expect(qr).toHaveCount(0)
      await principal('QR nuevo', 'Volver a Caja')
      await revisar(page, '06c-recargado', 'main .MuiPaper-root')

      p!.abierto = true
      await page.reload()
      await expect(page.getByText('Ya lo abrió en su celular. Falta que termine.')).toBeVisible()
      const sigue = page.getByText('Puede seguir en su celular. Crea un QR nuevo solo si perdió su enlace: el de antes deja de servir.')
      await expect(sigue).toBeVisible()
      await principal('Volver a Caja', 'QR nuevo')
      await expect(page.getByText(/[Cc]orreo/)).toHaveCount(0)
      await revisar(page, '07b-recargado-abierto', 'main .MuiPaper-root')

      a.sinRed = true
      await expect(page.getByText('Sin conexión: no sabemos si ya lo abrió.')).toBeVisible({ timeout: 10_000 })
      await expect(sigue).toBeVisible()
      await principal('Volver a Caja', 'QR nuevo')
      a.sinRed = false
      await boton(page, 'QR nuevo').click()
      await boton(page, 'Crear QR nuevo').click()
      await expect(qr).toBeVisible()
      await principal('Volver a Caja', 'QR nuevo')
      await limpio(a.tokens)

      a.registrados.set(p!.id, 'maria')
      await expect(page.getByRole('heading', { name: 'Ya se dio de alta' })).toBeVisible({ timeout: 10_000 })
      await expect(page.getByText('Ya quedó registrado. Búscalo por su nombre.')).toBeVisible()
      await revisar(page, '08b-registrado', 'main .MuiPaper-root')
    })

    test('retomar: equivocado, demasiados intentos, tomado por otra caja y tomarlo (11 a 14)', async ({ page }) => {
      const limpio = vigilar(page)
      const { anclas: a } = await conPre(page)
      const p = a.terminar('residente')
      await boton(page, 'Retomar pre-registro').click()
      await expect(campo(page)).toHaveAttribute('inputmode', 'numeric')
      await expect(boton(page, 'Retomar')).toBeDisabled()
      await revisar(page, '11-retomar', DIALOGO)
      await campo(page).fill('482 914')
      expect(a.retomados).toEqual([])
      await page.keyboard.press('Enter')
      await expect(page.getByText('Ese código no sirve. Revísalo con la persona. Si pasaron 48 horas, hay que empezar otro.')).toBeVisible()
      expect(a.retomados).toEqual([{ codigo: '482914' }])
      await expect(campo(page)).toHaveValue('482 914')
      expect(await campo(page).evaluate((e: HTMLInputElement) => [e.selectionStart, e.selectionEnd])).toEqual([0, 7])
      await revisar(page, '12-codigo-equivocado', DIALOGO)
      a.sigue.retomar = { estado: 429, codigo: 'DEMASIADOS_INTENTOS', detalles: { reintentarEn: 290 } }
      await boton(page, 'Retomar').click()
      await expect(page.getByText('Espera 5 minutos y vuelve a intentar.')).toBeVisible()
      await expect(campo(page)).toBeDisabled()
      await expect(boton(page, 'Retomar')).toBeDisabled()
      await revisar(page, '13-demasiados-intentos', DIALOGO)
      await boton(page, 'Cerrar').last().click()

      a.quitar(p.id, 'otra')
      await retomar(page, '482-913')
      await expect(page.getByText(/^Lo está atendiendo caja\.sur desde (las 11:32|el 29 dic 2026, 11:32)\.$/)).toBeVisible()
      await expect(page.getByText('Si lo tomas aquí, esa caja ya no podrá guardarlo.')).toBeVisible()
      await revisar(page, '14-tomado-por-otra-caja', DIALOGO)
      expect(p.tomado).toBe('otra')
      await expect(boton(page, 'Cerrar').last()).toBeFocused()
      await boton(page, 'Tomarlo aquí').click()
      await paso(page, '3 de 6 · TAGs')
      expect(a.retomados.at(-1)).toEqual({ codigo: CODIGO, tomar: true })
      expect(p.tomado).toBe('aqui')
      await limpio([CODIGO, '482 913', '482-913'])
    })

    test('retomado: TAGs, titular, abrir y reemplazar documentos, volver a firmar y cobrar (15 a 19)', async ({ page }) => {
      const limpio = vigilar(page)
      const { api, anclas: a } = await conPre(page)
      const p = await retomado(page, a)
      await expect(page.getByRole('note').filter({ hasText: 'Pre-registro de UNO-A-102, llenado en su celular.' })).toBeVisible()
      await revisar(page, '15-retomado-tags', '#nada')
      await conTag(page)
      await volver(page).click()
      await volver(page).click()
      await paso(page, '1 de 6 · Titular')
      await expect(page.getByText('No se puede cambiar. Si está mal, hay que empezar otro.')).toBeVisible()
      await expect(page.getByLabel('Nombre', { exact: true })).toHaveValue('María Ejemplo')
      await expect(page.getByLabel('Teléfono')).toHaveValue('5555550100')
      await expect(page.getByText('Quién llena los datos')).toHaveCount(0)
      await expect(boton(page, 'Visita programada')).toHaveCount(0)
      await page.getByLabel('Nota (opcional)').fill('Nota inventada')
      await revisar(page, '16-retomado-titular', '#nada')
      await siguiente(page).click()
      await expect(page.getByLabel('Placas del vehículo 1 (opcional)')).toHaveValue('ABC1234')
      await siguiente(page).click()
      await expect(page.getByLabel(/^Número de TAG 1/)).toHaveValue(TAG)
      await siguiente(page).click()
      await paso(page, '4 de 6 · Documentos')
      expect(a.guardados.at(-1)!.cuerpo).toEqual({ nombre: 'María Ejemplo', celular: '5555550100', tenencia: 'propietario', unidadId: 'u102', vehiculos: [{ marcaModelo: 'Nissan Versa', placas: 'ABC1234' }] })
      await expect(renglon(page, 'INE')).toContainText('2 fotos · 29 dic 2026, 11:28 · en su celular')
      await expect(page.getByText('caja.norte', { exact: true })).toHaveCount(0)
      await expect(page.getByText(/se borran solos en 48 horas/)).toBeVisible()
      await revisar(page, '17-retomado-documentos', '#alta-form [role=group]')
      await boton(page, 'Abrir la INE').click()
      await expect(dialogo(page, 'INE')).toContainText('En su celular')
      await expect(dialogo(page, 'INE')).not.toContainText('Lo subió')
      expect(a.abiertos).toEqual(['d-ine'])
      await boton(page, 'Cerrar').click()
      await reemplazar(page, 'Comprobante de domicilio')
      await expect(renglon(page, 'Comprobante de domicilio')).toContainText('· caja.norte')
      await sinAviso(page)
      await siguiente(page).click()
      await paso(page, '5 de 6 · Firmas')
      await expect(renglon(page, 'Reglamento')).toContainText('Firmado en su celular el 29 dic 2026')
      await revisar(page, '18-retomado-firmas', '#alta-form [role=group]')

      // La caja corrige el nombre: las firmas se piden otra vez.
      for (let i = 0; i < 4; i++) await volver(page).click()
      await page.getByLabel('Nombre', { exact: true }).fill('María Ejemplo Demo')
      for (let i = 0; i < 4; i++) await siguiente(page).click()
      await paso(page, '5 de 6 · Firmas')
      await expect(renglon(page, 'Aviso de privacidad')).toContainText('Volver a firmar')
      await expect(siguiente(page)).toBeDisabled()
      await revisar(page, '19-retomado-volver-a-firmar', '#alta-form [role=group]')
      a.firmar(p.id, 'aviso_privacidad')
      a.firmar(p.id, 'reglamento')
      await volver(page).click()
      await siguiente(page).click()
      await siguiente(page).click()
      await paso(page, '6 de 6 · Resumen')
      await expect(page.getByRole('note').filter({ hasText: 'Pre-registro' })).toHaveCount(0)
      await limpio([CODIGO])
      await page.getByRole('button', { name: /^Cobrar el alta/ }).click()
      await elegirMetodo(page)
      await page.getByRole('button', { name: /^Confirmar/ }).click()
      await expect(page).toHaveURL(/\/ticket\//)
      expect(a.comparados.at(-1)!.alta).toEqual(a.comparados.at(-1)!.ancla)
      expect(a.soltados).toEqual([])
      expect(api.tickets.length).toBeGreaterThan(0)
      await limpio([CODIGO])
    })

    test('retomado con un teléfono en uso (SCRUM-84): lo dice al retomarlo, no avanza y se corrige sin perder nada', async ({ page }) => {
      const { api, anclas: a } = await conPre(page)
      api.celularesEnUso['5555550100'] = { titularId: 'rosa', titular: 'Rosa Prueba' }
      await retomado(page, a)
      await expect(page.getByText('El teléfono ya está en uso.')).toBeVisible()
      await expect(page.getByRole('link', { name: 'Ver ficha de Rosa Prueba' })).toHaveAttribute('target', '_blank')
      await revisar(page, '15b-retomado-telefono-en-uso', '#nada')
      await conTag(page)
      await siguiente(page).click()
      await paso(page, '1 de 6 · Titular')
      const telefono = page.getByLabel('Teléfono')
      await expect(telefono).toBeFocused()
      await expect(telefono).toHaveValue('5555550100')
      await expect(page.getByRole('alert')).toContainText('Ese número ya está en uso.')
      expect(a.guardados).toEqual([])
      await telefono.fill('5555550177')
      await expect(page.getByText('Ese número ya está en uso.')).toHaveCount(0)
      await siguiente(page).click()
      await siguiente(page).click()
      await expect(page.getByLabel(/^Número de TAG 1/)).toHaveValue(TAG)
      expect(a.guardados.at(-1)!.cuerpo).toMatchObject({ celular: '5555550177' })
    })

    test('salir pregunta y lo suelta; otra caja o el mismo usuario en otro equipo detienen el alta', async ({ page }) => {
      const { anclas: a } = await conPre(page)
      const p = await retomado(page, a)
      await conTag(page)
      await page.getByRole('navigation', { name: 'Ruta' }).getByRole('link', { name: /Caja/ }).click()
      const salir = dialogo(page, '¿Salir del alta?')
      await expect(salir).toContainText('El pre-registro se queda guardado hasta el 31 dic 2026, 11:40. Se retoma con el mismo código.')
      await expect(salir).toContainText('Los TAGs, la nota y la factura se capturan otra vez.')
      await revisar(page, '16b-salir', DIALOGO)
      await boton(page, 'Seguir aquí').click()
      await expect(page.getByLabel(/^Número de TAG 1/)).toHaveValue(TAG)
      expect(a.soltados).toEqual([])
      a.quitar(p.id, 'otra')
      await siguiente(page).click()
      const otra = dialogo(page, 'Otra caja tomó este pre-registro.')
      await expect(otra).toContainText('Lo tiene caja.sur. Aquí ya no se guarda.')
      await revisar(page, '14b-perdido', DIALOGO)
      expect(a.guardados).toEqual([])
      await boton(page, 'Volver a Caja').click()
      await expect(page).toHaveURL('/')
      expect(a.soltados).toEqual([])
      // Al volver a tomarlo en esta caja siguen los TAGs que ya se habían capturado.
      await boton(page, 'Retomar pre-registro').click()
      await campo(page).fill(CODIGO)
      await boton(page, 'Retomar').click()
      await boton(page, 'Tomarlo aquí').click()
      await expect(page.getByLabel(/^Número de TAG 1/)).toHaveValue(TAG)
      a.quitar(p.id, 'otraSesion')
      await siguiente(page).click()
      await expect(dialogo(page, 'Este pre-registro se abrió en otro equipo con tu usuario.')).toContainText('retómalo otra vez con su código')
      await revisar(page, '14c-otra-sesion', DIALOGO)
      await boton(page, 'Volver a Caja').click()
      await retomar(page)
      await page.getByRole('navigation', { name: 'Ruta' }).getByRole('link', { name: /Caja/ }).click()
      await dialogo(page, '¿Salir del alta?').getByRole('button', { name: 'Salir' }).click()
      await expect(page).toHaveURL('/')
      expect(a.soltados).toEqual([p.id])
      expect(p.tomado).toBeNull()
      await retomar(page)
      await paso(page, '3 de 6 · TAGs')
      await expect(page.getByLabel(/^Número de TAG 1/)).toHaveCount(0)
    })
  })
}

test.describe('con menos anchos', () => {
  test.use({ viewport: { width: 1366, height: 768 } })
  test.slow()

  for (const quien of ['otra', 'otraSesion', null] as const) {
    test(`perdido en el cobro (${quien ?? 'sin tomar'}): no cobra, no duplica y no pierde lo capturado`, async ({ page }) => {
      const { api, anclas: a } = await conPre(page)
      const antes = api.tickets.length
      const p = await retomado(page, a)
      await conTag(page)
      await hastaElResumen(page)
      await page.getByRole('button', { name: /^Cobrar el alta/ }).click()
      await elegirMetodo(page)
      a.quitar(p.id, quien)
      await page.getByRole('button', { name: /^Confirmar/ }).click()
      await expect(dialogo(page, quien === 'otra' ? 'Otra caja tomó este pre-registro.' : quien ? 'Este pre-registro se abrió en otro equipo con tu usuario.' : 'Este pre-registro ya no está abierto en esta caja.')).toBeVisible()
      expect(api.tickets.length).toBe(antes)
      await boton(page, 'Volver a Caja').click()
      await expect(page).toHaveURL('/')
      await retomar(page)
      if (quien === 'otra') await boton(page, 'Tomarlo aquí').click()
      await expect(page.getByLabel(/^Número de TAG 1/)).toHaveValue(TAG)
      await hastaElResumen(page)
      await page.getByRole('button', { name: /^Cobrar el alta/ }).click()
      await elegirMetodo(page)
      await page.getByRole('button', { name: /^Confirmar/ }).click()
      await expect(page).toHaveURL(/\/ticket\//)
      expect(api.tickets.length).toBe(antes + 1)
    })
  }

  test('se pierde la respuesta del cobro: Reintentar manda el mismo ticket y no se suelta', async ({ page }) => {
    const { api, anclas: a } = await conPre(page)
    await retomado(page, a)
    await conTag(page)
    await hastaElResumen(page)
    await page.getByRole('button', { name: /^Cobrar el alta/ }).click()
    await elegirMetodo(page)
    const llaves: (string | undefined)[] = []
    page.on('request', (r) => { if (r.method() === 'POST' && r.url().endsWith('/tickets')) llaves.push(r.headers()['idempotency-key']) })
    api.pierdeTicket = true
    await page.getByRole('button', { name: /^Confirmar/ }).click()
    await expect(page.getByRole('button', { name: /^Reintentar/ })).toBeVisible()
    api.pierdeTicket = false
    await page.getByRole('button', { name: /^Reintentar/ }).click()
    await expect(page).toHaveURL(/\/ticket\//)
    expect(llaves).toHaveLength(2)
    expect(new Set(llaves).size).toBe(1)
    expect(a.soltados).toEqual([])
  })

  for (const [que, hacer] of [
    ['al subir', async (page: Page) => { await reemplazar(page, 'INE') }],
    ['al abrir', async (page: Page) => { await boton(page, 'Abrir la INE').click() }],
    ['al seguir', async (page: Page) => { await siguiente(page).click() }],
  ] as const) {
    test(`perdido en Documentos ${que}`, async ({ page }) => {
      const { anclas: a } = await conPre(page)
      const p = await retomado(page, a)
      await siguiente(page).click()
      await paso(page, '4 de 6')
      a.quitar(p.id, 'otra')
      await hacer(page)
      await expect(dialogo(page, 'Otra caja tomó este pre-registro.')).toBeVisible()
      expect(a.abiertos).toEqual([])
    })
  }

  test('perdido al firmar, y mientras firma en su celular', async ({ page }) => {
    const { anclas: a } = await conPre(page)
    const p = await retomado(page, a)
    a.hechas.delete(p.id)
    for (const x of ['4 de 6', '5 de 6']) { await siguiente(page).click(); await paso(page, x) }
    await boton(page, 'Firmar en su celular').click()
    await boton(page, 'Están bien, crear código').click()
    await expect(page.getByRole('img', { name: 'Código para firmar en el celular' })).toBeVisible()
    a.quitar(p.id, 'otra')
    await expect(dialogo(page, 'Otra caja tomó este pre-registro.')).toBeVisible({ timeout: 10_000 })
  })

  test('sin TAG: se guarda sin cobro; perdido al guardar no da de alta', async ({ page }) => {
    const { anclas: a } = await conPre(page)
    const p = await retomado(page, a, 'proveedor')
    await expect(page.getByRole('note').filter({ hasText: 'Pre-registro, llenado en su celular.' })).toHaveCount(1)
    await hastaElResumen(page)
    a.quitar(p.id, 'otraSesion')
    await page.getByRole('button', { name: /^Guardar/ }).click()
    await expect(dialogo(page, 'Este pre-registro se abrió en otro equipo con tu usuario.')).toBeVisible()
    expect(a.altas).toEqual([])
    await boton(page, 'Volver a Caja').click()
    await retomar(page)
    await paso(page, '3 de 6')
    await hastaElResumen(page)
    await page.getByRole('button', { name: /^Guardar/ }).click()
    await expect(page).toHaveURL(/\/titular\//)
    expect(a.altas).toEqual([p.id])
    expect(a.comparados.at(-1)!.alta).toEqual({ tipo: 'proveedor', nombre: 'Transportes Demo', unidadId: null })
    expect(a.guardados.at(-1)!.cuerpo).toEqual({ nombre: 'Transportes Demo', celular: '5555550103', razonSocial: 'Transportes Demo SA', vehiculos: [] })
  })

  test('escolar: conserva su relación y se da de alta', async ({ page }) => {
    const { anclas: a } = await conPre(page)
    await retomado(page, a, 'escolar')
    await hastaElResumen(page)
    await expect(page.getByText('Escuela Demo')).toBeVisible()
    await page.getByRole('button', { name: /^Guardar/ }).click()
    await expect(page).toHaveURL(/\/titular\//)
    expect(a.guardados.at(-1)!.cuerpo).toEqual({ nombre: 'Laura Ejemplo', celular: '5555550104', puesto: 'docente', escuela: 'Escuela Demo', vehiculos: [] })
  })

  test('10 vehículos como máximo', async ({ page }) => {
    const { anclas: a } = await conPre(page)
    a.terminar('residente', { datos: { ...DATOS.residente, vehiculos: Array.from({ length: 9 }, (_, i) => ({ placas: `ABC100${i}` })) } })
    await retomar(page)
    await paso(page, '3 de 6')
    await volver(page).click()
    await page.getByRole('button', { name: 'Agregar vehículo' }).click()
    await expect(page.getByRole('button', { name: 'Agregar vehículo' })).toBeDisabled()
    await expect(page.getByText('Un pre-registro lleva 10 vehículos como máximo. Los demás se agregan después, en su ficha.')).toBeVisible()
    await page.getByLabel('Placas del vehículo 10 (opcional)').fill('ABC2000')
    await siguiente(page).click()
    await paso(page, '3 de 6')
    expect(a.guardados.at(-1)!.cuerpo.vehiculos).toHaveLength(10)
  })

  test('muchas subidas a la vez: el archivo se queda y Reintentar lo sube', async ({ page }) => {
    const { anclas: a } = await conPre(page)
    await retomado(page, a)
    await siguiente(page).click()
    a.sigueSubida = { estado: 429, codigo: 'SUBIDAS_OCUPADAS' }
    await reemplazar(page, 'INE')
    await expect(renglon(page, 'INE')).toContainText('Se están subiendo otros documentos. Intenta en un momento.')
    await renglon(page, 'INE').getByRole('button', { name: 'Reintentar' }).click()
    await expect(renglon(page, 'INE')).toContainText('PDF · 29 dic 2026, 11:28 · caja.norte')
    expect(a.subidas).toHaveLength(2)
    // Con fotos, igual: siguen en su diálogo.
    a.sigueSubida = { estado: 429, codigo: 'SUBIDAS_OCUPADAS' }
    await renglon(page, 'INE').getByRole('button', { name: /^Reemplazar/ }).click()
    const elegir = page.waitForEvent('filechooser')
    await page.getByRole('menuitem', { name: 'Tomar fotos' }).click()
    await (await elegir).setFiles([await hoja(page, 'INE', 600, 800)])
    await page.getByRole('dialog').getByRole('button', { name: /^Subir/ }).click()
    await expect(page.getByRole('dialog')).toContainText('Se están subiendo otros documentos.')
    await page.getByRole('dialog').getByRole('button', { name: 'Reintentar' }).click()
    await expect(renglon(page, 'INE')).toContainText('1 foto ·')
  })

  test('no se guardó por la red: se dice, se queda en el paso y Siguiente lo intenta otra vez', async ({ page }) => {
    const { anclas: a } = await conPre(page)
    await retomado(page, a)
    a.sigue.guardar = 'cae'
    await siguiente(page).click()
    await expect(page.getByText('No se guardó.')).toBeVisible()
    await paso(page, '3 de 6')
    await siguiente(page).click()
    await paso(page, '4 de 6')
    await expect(page.getByText('No se guardó.')).toHaveCount(0)
  })

  test('si no se guarda el nombre corregido no se sigue; guardado, pide volver a firmar y nunca prepara otra ancla', async ({ page }) => {
    const { anclas: a } = await conPre(page)
    const p = await retomado(page, a)
    const puts: string[] = []
    page.on('request', (r) => { if (r.method() === 'PUT' && r.url().includes('/altas-en-espera/')) puts.push(r.url()) })
    await volver(page).click()
    await volver(page).click()
    await page.getByLabel('Nombre', { exact: true }).fill('María Ejemplo Demo')
    a.sigue.guardar = 'cae'
    await siguiente(page).click()
    await expect(page.getByText('No se guardó.')).toBeVisible()
    await paso(page, '1 de 6 · Titular')
    for (const x of ['2 de 6', '3 de 6', '4 de 6', '5 de 6']) { await siguiente(page).click(); await paso(page, x) }
    await expect(renglon(page, 'Reglamento')).toContainText('Volver a firmar')
    await expect(siguiente(page)).toBeDisabled()
    a.firmar(p.id, 'aviso_privacidad')
    a.firmar(p.id, 'reglamento')
    await volver(page).click()
    await siguiente(page).click()
    await siguiente(page).click()
    await paso(page, '6 de 6')
    expect(puts).toEqual([])
    expect(a.anclas.size).toBe(1)
  })

  test('vence con el alta abierta: no se estrena otra ancla ni se cobra', async ({ page }) => {
    const { anclas: a } = await conPre(page)
    const p = await retomado(page, a)
    const puts = a.puts.length
    a.vencer(p.id)
    await siguiente(page).click()
    await expect(page.getByText('Este pre-registro ya venció.')).toBeVisible()
    await expect(siguiente(page)).toBeDisabled()
    expect(a.puts).toHaveLength(puts)
    await boton(page, 'Volver a Caja').click()
    await expect(page).toHaveURL('/')
  })

  test('recargar no pierde lo capturado ni lo corregido, y «Atrás» del cobro regresa al mismo', async ({ page }) => {
    const { anclas: a } = await conPre(page)
    await retomado(page, a)
    await conTag(page)
    await volver(page).click()
    await volver(page).click()
    await page.getByLabel('Nota (opcional)').fill('Nota inventada')
    await page.getByLabel('Correo (opcional)').fill('maria@correo.example')
    await siguiente(page).click()
    await paso(page, '2 de 6')
    await page.reload()
    // Abre donde se estaba corrigiendo.
    await paso(page, '2 de 6 · Vehículos')
    await siguiente(page).click()
    await paso(page, '3 de 6 · TAGs')
    await expect(page.getByLabel(/^Número de TAG 1/)).toHaveValue(TAG)
    await hastaElResumen(page)
    await expect(page.getByText('Nota inventada')).toBeVisible()
    await expect(page.getByText('maria@correo.example')).toBeVisible()
    await page.getByRole('button', { name: /^Cobrar el alta/ }).click()
    await expect(page).toHaveURL('/alta/cobrar')
    await historialLimpio(page)
    await page.reload()
    await expect(page.getByRole('heading', { level: 1, name: 'Alta y cobro de María Ejemplo' })).toBeVisible()
    await page.getByRole('navigation', { name: 'Ruta' }).getByRole('link', { name: 'Alta de titular' }).click()
    await paso(page, '6 de 6 · Resumen')
    await historialLimpio(page)
    await page.getByRole('button', { name: /^Cobrar el alta/ }).click()
    await page.getByRole('button', { name: /^Atrás/ }).first().click()
    await paso(page, '6 de 6 · Resumen')
    // Sin corregir nada, la flecha de adelante regresa al mismo cobro.
    await page.goForward()
    await expect(page.getByRole('heading', { level: 1, name: 'Alta y cobro de María Ejemplo' })).toBeVisible()
    await historialLimpio(page)
    // Cancelar el cobro también pregunta y lo suelta.
    await page.getByRole('button', { name: /^Cancelar/ }).first().click()
    await expect(dialogo(page, '¿Salir del alta?')).toBeVisible()
    await dialogo(page, '¿Salir del alta?').getByRole('button', { name: 'Salir' }).click()
    await expect(page).toHaveURL('/')
    expect(a.soltados).toHaveLength(1)
  })

  test('lo tiene otra caja: ni otro Enter ni un doble clic se lo quitan', async ({ page }) => {
    const { anclas: a } = await conPre(page)
    const p = a.terminar('residente')
    a.quitar(p.id, 'otra')
    const aviso = page.getByText('Si lo tomas aquí, esa caja ya no podrá guardarlo.')
    const abrir = async () => { await boton(page, 'Retomar pre-registro').click(); await campo(page).fill(CODIGO) }
    // Enter en el campo, con el aviso ya a la vista: no manda nada.
    await abrir()
    await page.keyboard.press('Enter')
    await expect(aviso).toBeVisible()
    await campo(page).press('Enter')
    await campo(page).press('Enter')
    await expect(aviso).toBeVisible()
    expect(a.retomados).toEqual([{ codigo: CODIGO }])
    // Dos Enter seguidos: el segundo cae en «Cerrar».
    await boton(page, 'Cerrar').last().focus()
    await page.keyboard.press('Enter')
    await expect(page.getByRole('dialog')).toHaveCount(0)
    // El segundo clic de un doble clic cae donde ahora dice «Tomarlo aquí».
    await abrir()
    const c = (await boton(page, 'Retomar').boundingBox())!
    const [x, y] = [c.x + c.width / 2, c.y + c.height / 2]
    await page.mouse.click(x, y)
    await expect(aviso).toBeVisible()
    await page.mouse.move(x, y)
    await page.mouse.down({ clickCount: 2 })
    await page.mouse.up({ clickCount: 2 })
    await page.waitForTimeout(300)
    await expect(aviso).toBeVisible()
    expect(a.retomados.filter((r) => 'tomar' in r)).toEqual([])
    expect(p.tomado).toBe('otra')
    // Con otro código a la vista, Enter vuelve a retomar.
    await campo(page).fill('482914')
    await campo(page).press('Enter')
    await expect(page.getByText(/^Ese código no sirve/)).toBeVisible()
    expect(a.retomados.filter((r) => 'tomar' in r)).toEqual([])
  })

  test('desde el QR: la persona termina y se retoma ahí mismo', async ({ page }) => {
    const { anclas: a } = await conPre(page)
    await elegirResidente(page)
    await elegirUnidad(page)
    await boton(page, 'Crear QR').click()
    await expect(page.getByText('Todavía no lo abre.')).toBeVisible()
    a.terminar('residente', { id: [...a.pres.keys()][0]! })
    await expect(page.getByRole('heading', { name: 'Ya terminó' })).toBeVisible({ timeout: 10_000 })
    await retomar(page)
    await paso(page, '3 de 6 · TAGs')
  })

  const pregunta = (page: Page) => dialogo(page, '¿Salir del alta?')
  const guardado = (page: Page) => page.evaluate(() => Object.entries(sessionStorage).filter(([k]) => k.startsWith('caja.altaEnCurso.')).map(([, v]) => v))
  const aCaja = (page: Page) => page.getByRole('navigation', { name: 'Ruta' }).getByRole('link', { name: /Caja/ }).click()
  const alCobro = async (page: Page) => {
    await conTag(page)
    await hastaElResumen(page)
    await page.getByRole('button', { name: /^Cobrar el alta/ }).click()
    await expect(page.getByRole('heading', { level: 1, name: 'Alta y cobro de María Ejemplo' })).toBeVisible()
  }
  /** Seguir no pierde nada; salir lo suelta y lo borra. */
  async function preguntaYSuelta(page: Page, a: PreRegistrosFalsos, id: string, salir: () => Promise<unknown>, sigue: () => Promise<unknown>) {
    await salir()
    await expect(pregunta(page)).toBeVisible()
    await boton(page, 'Seguir aquí').click()
    await expect(pregunta(page)).toHaveCount(0)
    await sigue()
    expect(a.soltados).toEqual([])
    await salir()
    await pregunta(page).getByRole('button', { name: 'Salir' }).click()
    await expect(page.getByRole('dialog')).toHaveCount(0)
    await expect.poll(() => a.soltados).toEqual([id])
    expect(await guardado(page)).toEqual([])
  }
  const altaNueva = async (page: Page) => {
    await expect(page).toHaveURL('/alta')
    await expect(page.getByText(/^Paso 1 de \d · Titular/)).toBeVisible()
    await expect(page.getByLabel('Nombre', { exact: true })).toHaveValue('')
  }

  test('Alt + N desde el alta pregunta y suelta; se abre un alta nueva', async ({ page }) => {
    const { anclas: a } = await conPre(page)
    const p = await retomado(page, a)
    await conTag(page)
    await preguntaYSuelta(page, a, p.id, () => page.keyboard.press('Alt+n'), () => expect(page.getByLabel(/^Número de TAG 1/)).toHaveValue(TAG))
    await altaNueva(page)
  })
  test('Alt + N desde el cobro pregunta y suelta; se abre un alta nueva', async ({ page }) => {
    const { anclas: a } = await conPre(page)
    const p = await retomado(page, a)
    await alCobro(page)
    await preguntaYSuelta(page, a, p.id, () => page.keyboard.press('Alt+n'), () => expect(page).toHaveURL('/alta/cobrar'))
    await altaNueva(page)
  })
  test('flecha de atrás tras retomar desde el QR: pregunta y suelta', async ({ page }) => {
    const { anclas: a } = await conPre(page)
    await elegirResidente(page)
    await elegirUnidad(page)
    await boton(page, 'Crear QR').click()
    await expect(page.getByText('Todavía no lo abre.')).toBeVisible()
    const id = [...a.pres.keys()][0]!
    a.terminar('residente', { id })
    await expect(page.getByRole('heading', { name: 'Ya terminó' })).toBeVisible({ timeout: 10_000 })
    await retomar(page)
    await paso(page, '3 de 6 · TAGs')
    await conTag(page)
    await preguntaYSuelta(page, a, id, () => page.goBack(), () => expect(page.getByLabel(/^Número de TAG 1/)).toHaveValue(TAG))
    // Regresa a cómo va ese pre-registro, que sigue vigente.
    await expect(page.getByRole('heading', { name: 'Ya terminó' })).toBeVisible()
    await expect(boton(page, 'Retomar pre-registro')).toBeVisible()
  })

  for (const [como, cerrar] of [['ya venció', (a: PreRegistrosFalsos, id: string) => { a.vencer(id) }], ['ya se dio de alta', (a: PreRegistrosFalsos, id: string) => { a.registrados.set(id, 'maria') }]] as const) {
    test(`${como}, sin que el alta lo sepa: salir no pregunta, no suelta y borra lo guardado`, async ({ page }) => {
      const { anclas: a } = await conPre(page)
      const p = await retomado(page, a)
      await conTag(page)
      expect(await guardado(page)).not.toEqual([])
      cerrar(a, p.id)
      await aCaja(page)
      await expect(page).toHaveURL('/')
      await expect(page.getByRole('dialog')).toHaveCount(0)
      expect(a.soltados).toEqual([])
      expect(await guardado(page)).toEqual([])
    })
    test(`${como} con el cobro abierto: cancelar no pregunta, no suelta y borra lo guardado`, async ({ page }) => {
      const { anclas: a } = await conPre(page)
      const p = await retomado(page, a)
      await alCobro(page)
      cerrar(a, p.id)
      await page.getByRole('button', { name: /^Cancelar/ }).first().click()
      await expect(page).toHaveURL('/')
      await expect(page.getByRole('dialog')).toHaveCount(0)
      expect(a.soltados).toEqual([])
      expect(await guardado(page)).toEqual([])
    })
  }
  test('el alta ya dice que venció: salir por el menú no pregunta ni suelta', async ({ page }) => {
    const { anclas: a } = await conPre(page)
    const p = await retomado(page, a)
    a.vencer(p.id)
    await siguiente(page).click()
    await expect(page.getByText('Este pre-registro ya venció.')).toBeVisible()
    await aCaja(page)
    await expect(page).toHaveURL('/')
    expect(a.soltados).toEqual([])
    expect(await guardado(page)).toEqual([])
  })

  test('Guardar sin TAG con la respuesta perdida: salir no pregunta, no suelta y borra lo guardado', async ({ page }) => {
    const { api, anclas: a } = await conPre(page)
    await retomado(page, a, 'proveedor')
    await hastaElResumen(page)
    api.pierdeRespuesta = /^POST \/api\/v1\/titulares$/
    await page.getByRole('button', { name: /^Guardar/ }).click()
    await expect(page.getByRole('alert').first()).toBeVisible()
    expect(await guardado(page)).not.toEqual([])
    await aCaja(page)
    await expect(page).toHaveURL('/')
    expect(a.soltados).toEqual([])
    expect(await guardado(page)).toEqual([])
  })
  /** Retomado desde su propio QR, como en la caja: la flecha de atrás regresa a él. */
  const desdeElQr = async (page: Page, a: PreRegistrosFalsos) => {
    await elegirResidente(page)
    await boton(page, 'Proveedor').click()
    await boton(page, 'Crear QR').click()
    await expect(page.getByText('Todavía no lo abre.')).toBeVisible()
    const id = [...a.pres.keys()][0]!
    a.terminar('proveedor', { id })
    await expect(page.getByRole('heading', { name: 'Ya terminó' })).toBeVisible({ timeout: 10_000 })
    await retomar(page)
    await paso(page, '3 de 6 · TAGs')
    return id
  }
  test('Guardar sin TAG en duda y ya guardado: con la flecha de atrás y la de adelante dice que ya se dio de alta', async ({ page }) => {
    const { api, anclas: a } = await conPre(page)
    const id = await desdeElQr(page, a)
    await hastaElResumen(page)
    api.pierdeRespuesta = /^POST \/api\/v1\/titulares$/
    await page.getByRole('button', { name: /^Guardar/ }).click()
    await expect(page.getByRole('alert').first()).toBeVisible()
    a.registrados.set(id, 'maria')
    const yaEsta = async () => {
      await expect(page.getByRole('heading', { name: 'Ya se dio de alta' })).toBeVisible()
      await expect(page.getByLabel('Nombre', { exact: true })).toHaveCount(0)
    }
    await page.goBack()
    await yaEsta()
    await page.goForward()
    await yaEsta()
    await page.goBack()
    await yaEsta()
  })
  test('al salir y regresar con la flecha de adelante, dice cómo va y se retoma', async ({ page }) => {
    const { anclas: a } = await conPre(page)
    await retomado(page, a)
    await page.goBack()
    await pregunta(page).getByRole('button', { name: 'Salir' }).click()
    await expect(page).toHaveURL('/')
    await page.goForward()
    await expect(page.getByRole('heading', { name: 'Ya terminó' })).toBeVisible()
    await retomar(page)
    await paso(page, '3 de 6 · TAGs')
  })
  test('venció con el cobro abierto: al confirmar dice que venció, no que faltan documentos', async ({ page }) => {
    const { api, anclas: a } = await conPre(page)
    const p = await retomado(page, a)
    await alCobro(page)
    await elegirMetodo(page)
    a.vencer(p.id)
    // El primer aviso, y no uno que luego se corrige.
    await page.evaluate(() => { const w = window as unknown as { dicho: string }; w.dicho = ''; new MutationObserver(() => { w.dicho += document.body.innerText }).observe(document.body, { childList: true, subtree: true, characterData: true }) })
    await page.getByRole('button', { name: /^Confirmar/ }).click()
    await expect(page.getByText('Este pre-registro ya venció. No se guardó el alta ni el ticket. Hay que empezar otro.').first()).toBeVisible()
    await expect(page.getByRole('button', { name: /^Volver a (Documentos|Firmas)/ })).toHaveCount(0)
    expect(await page.evaluate(() => (window as unknown as { dicho: string }).dicho)).not.toMatch(/faltan? |falta firmar/i)
    expect(api.tickets).toEqual([])
    if (process.env.CAPTURAS_051) await page.screenshot({ path: `${process.env.CAPTURAS_051}/47-vencio-en-el-cobro-1366.png` })
    await page.setViewportSize({ width: 360, height: 740 })
    await expect(page.getByText('Este pre-registro ya venció.', { exact: false }).last()).toBeInViewport()
    if (process.env.CAPTURAS_051) await page.screenshot({ path: `${process.env.CAPTURAS_051}/47-vencio-en-el-cobro-360.png` })
    await page.getByRole('button', { name: /^Cancelar/ }).first().click()
    await expect(page).toHaveURL('/')
    await expect(page.getByRole('dialog')).toHaveCount(0)
  })
  test('venció antes de guardar sin TAG: también dice que venció', async ({ page }) => {
    const { anclas: a } = await conPre(page)
    const p = await retomado(page, a, 'proveedor')
    await hastaElResumen(page)
    a.vencer(p.id)
    await page.getByRole('button', { name: /^Guardar/ }).click()
    await expect(page.getByText('Este pre-registro ya venció. No se guardó el alta', { exact: false }).first()).toBeVisible()
    await expect(page.getByRole('button', { name: /^Volver a (Documentos|Firmas)/ })).toHaveCount(0)
  })
  for (const tipo of ['residente', 'proveedor'] as const) {
    test(`se apaga el almacén a media alta (${tipo}): lo dice al salir de TAGs, no salta al Resumen, y Reintentar sigue`, async ({ page }) => {
      const { anclas: a } = await conPre(page)
      await retomado(page, a, tipo)
      await conTag(page)
      a.sinAlmacen = true
      await siguiente(page).click()
      await paso(page, '4 de 6 · Documentos')
      await expect(page.getByText('Los documentos no se pueden guardar ahora.', { exact: true })).toBeVisible()
      await expect(page.getByText('Sin ellos no se puede terminar este pre-registro.', { exact: false })).toBeVisible()
      await expect(siguiente(page)).toBeDisabled()
      await revisar(page, `48-almacen-apagado-${tipo}`, 'main .MuiPaper-root')
      await page.setViewportSize({ width: 360, height: 740 })
      await revisar(page, `48-almacen-apagado-${tipo}`, 'main .MuiPaper-root')
      await page.setViewportSize({ width: 1366, height: 768 })
      await boton(page, 'Reintentar').click()
      await expect(siguiente(page)).toBeDisabled()
      a.sinAlmacen = false
      await boton(page, 'Reintentar').click()
      await expect(siguiente(page)).toBeEnabled()
      // Entre Documentos y Firmas, lo mismo.
      a.sinAlmacen = true
      await siguiente(page).click()
      await expect(page.getByText('Los documentos no se pueden guardar ahora.', { exact: true })).toBeVisible()
      await paso(page, '4 de 6 · Documentos')
      a.sinAlmacen = false
      await boton(page, 'Reintentar').click()
      await siguiente(page).click()
      await paso(page, '5 de 6 · Firmas')
      a.sinAlmacen = true
      await siguiente(page).click()
      await expect(page.getByText('Las firmas no se pueden guardar ahora.', { exact: true })).toBeVisible()
      a.sinAlmacen = false
      await boton(page, 'Reintentar').click()
      await siguiente(page).click()
      await paso(page, '6 de 6 · Resumen')
    })
  }
  test('cobro con la respuesta perdida: salir por el menú solo deja guardado el envío en duda', async ({ page }) => {
    const consola: string[] = []
    page.on('console', (m) => consola.push(m.text()))
    const { api, anclas: a } = await conPre(page)
    await retomado(page, a)
    await alCobro(page)
    await elegirMetodo(page)
    api.pierdeTicket = true
    await page.getByRole('button', { name: /^Confirmar/ }).click()
    await expect(page.getByRole('button', { name: /^Reintentar/ })).toBeVisible()
    // Una sola pregunta, la del ticket en duda; no la de salir del alta, que lo soltaría.
    const duda = dialogo(page, '¿Salir sin saber si se guardó?')
    for (const salir of [() => aCaja(page), () => page.goBack(), () => page.keyboard.press('Alt+n')]) {
      await salir()
      await expect(duda).toBeVisible()
      await expect(page.getByRole('dialog')).toHaveCount(1)
      await boton(page, 'Seguir aquí').click()
      await expect(page.getByRole('dialog')).toHaveCount(0)
      await expect(page).toHaveURL('/alta/cobrar')
    }
    await aCaja(page)
    await boton(page, 'Salir del cobro').click()
    await expect(page).toHaveURL('/')
    await expect(page.getByRole('dialog')).toHaveCount(0)
    expect(a.soltados).toEqual([])
    // Solo queda el envío, para reintentarlo igual (SCRUM-76).
    expect(await claves(page)).toEqual([expect.stringContaining('.duda.alta.')])
    expect(consola.filter((x) => x.includes('blocker'))).toEqual([])
  })
  const claves = (page: Page) => page.evaluate(() => Object.keys(sessionStorage).filter((k) => k.startsWith('caja.altaEnCurso.')))
  /** Confirma y no se sabe si se guardó. `guardo`: la API sí lo hizo. */
  async function enDuda(page: Page, guardo = true) {
    const { api, anclas: a } = await conPre(page)
    const p = await retomado(page, a)
    await alCobro(page)
    await elegirMetodo(page)
    const llaves: (string | undefined)[] = []
    page.on('request', (r) => { if (r.method() === 'POST' && r.url().endsWith('/tickets')) llaves.push(r.headers()['idempotency-key']) })
    if (guardo) api.pierdeTicket = true
    else await page.route('**/api/v1/tickets', (r) => r.abort('failed'), { times: 1 })
    await page.getByRole('button', { name: /^Confirmar/ }).click()
    await expect(reintentar(page)).toBeEnabled()
    api.pierdeTicket = false
    return { api, a, p, llaves }
  }
  const reintentar = (page: Page) => page.getByRole('main').getByRole('button', { name: /^Reintentar/ })
  const salirDelCobro = (page: Page) => boton(page, 'Salir del cobro').click()
  const REGRESOS: Record<string, (page: Page) => Promise<unknown>> = {
    'dentro del cobro': async () => {},
    'al recargar': (page) => page.reload(),
    'con la flecha': async (page) => {
      await page.goBack()
      await salirDelCobro(page)
      await expect(page).toHaveURL('/alta')
      await page.goForward()
    },
    'al salir por el menú y regresar': async (page) => {
      await aCaja(page)
      await salirDelCobro(page)
      await expect(page.getByRole('heading', { level: 1, name: 'Caja' })).toBeVisible()
      await page.goBack()
    },
  }
  for (const [como, regresar] of Object.entries(REGRESOS)) {
    test(`pre-registro en duda, ${como}: Reintentar abre su ticket; uno solo, con un titular`, async ({ page }) => {
      const { api, a, llaves } = await enDuda(page)
      await regresar(page)
      await expect(reintentar(page)).toBeEnabled()
      await expect(page).toHaveURL('/alta/cobrar')
      await expect(page.getByRole('button', { name: /^Confirmar/ })).toHaveCount(0)
      expect(a.soltados).toEqual([])
      await reintentar(page).click()
      await expect(page).toHaveURL(/\/ticket\/t1$/)
      await expect(page.getByRole('dialog')).toHaveCount(0)
      expect(llaves).toHaveLength(2)
      expect(new Set(llaves).size).toBe(1)
      expect(api.tickets.map((t) => (t as { alta?: { titular?: { nombre: string } } }).alta?.titular?.nombre)).toEqual(['María Ejemplo'])
      expect(api.altas).toEqual([])
      expect(a.soltados).toEqual([])
      expect(await guardado(page)).toEqual([])
    })
    const nada = async (page: Page, x: Awaited<ReturnType<typeof enDuda>>) => {
      expect(new Set(x.llaves).size).toBe(1)
      expect(x.api.tickets).toEqual([])
      expect((await claves(page)).filter((k) => k.includes('.duda.'))).toEqual([])
    }
    test(`pre-registro en duda, ${como}: si se perdió, se dice y ya no hay duda`, async ({ page }) => {
      const x = await enDuda(page, false)
      await regresar(page)
      x.a.quitar(x.p.id, 'otra')
      await reintentar(page).click()
      await expect(dialogo(page, 'Otra caja tomó este pre-registro.')).toBeVisible()
      await nada(page, x)
      expect((await guardado(page)).join()).not.toMatch(/María|5555550100/)
      await boton(page, 'Volver a Caja').click()
      await expect(page).toHaveURL('/')
      await expect(page.getByRole('dialog')).toHaveCount(0)
      expect(x.a.soltados).toEqual([])
    })
    test(`pre-registro en duda, ${como}: si venció, se dice y ya no hay duda`, async ({ page }) => {
      const x = await enDuda(page, false)
      await regresar(page)
      x.a.vencer(x.p.id)
      await reintentar(page).click()
      await expect(page.getByText('Este pre-registro ya venció. No se guardó el alta ni el ticket. Hay que empezar otro.').first()).toBeVisible()
      await expect(page.getByRole('main')).not.toContainText(/faltan |falta firmar|Vuelve a (Documentos|Firmas)/i)
      await nada(page, x)
      await page.getByRole('main').getByRole('button', { name: /^(Cancelar|Volver a Caja)/ }).first().click()
      await expect(page).toHaveURL('/')
      await expect(page.getByRole('dialog')).toHaveCount(0)
      expect(x.a.soltados).toEqual([])
    })
    test(`pre-registro en duda, ${como}: si faltan firmas, se dice y se puede seguir`, async ({ page }) => {
      const x = await enDuda(page, false)
      await regresar(page)
      x.a.hechas.delete(x.p.id)
      await reintentar(page).click()
      await expect(page.getByText(/^No se guardó el alta ni el ticket: /).first()).toBeVisible()
      await nada(page, x)
      if (como === 'al salir por el menú y regresar') {
        // Al salir se borró lo capturado: se retoma con su código.
        await expect(page.getByText(/Para seguir, retoma el pre-registro con su código\.$/)).toBeVisible()
        await boton(page, 'Volver a Caja').click()
        await expect.poll(() => x.a.soltados).toEqual([x.p.id])
        await retomar(page)
        await paso(page, '3 de 6 · TAGs')
      } else {
        await page.getByRole('button', { name: 'Volver a Firmas' }).first().click()
        await paso(page, '5 de 6 · Firmas')
        expect(x.a.soltados).toEqual([])
      }
    })
  }
  test('pre-registro en duda: del cobro al alta y de ahí a Caja no se suelta', async ({ page }) => {
    const { a } = await enDuda(page, false)
    await page.goBack()
    await salirDelCobro(page)
    await expect(page).toHaveURL('/alta')
    await aCaja(page)
    await expect(page).toHaveURL('/')
    await expect(page.getByRole('dialog')).toHaveCount(0)
    expect(a.soltados).toEqual([])
    expect(await claves(page)).toEqual([expect.stringContaining('.duda.')])
  })
  test('a 360, «Caja» cabe en un renglón junto a «Retomar pre-registro»', async ({ page }) => {
    await page.setViewportSize({ width: 360, height: 740 })
    await conPre(page)
    await expect(boton(page, 'Retomar pre-registro')).toBeVisible()
    const renglones = await page.getByRole('heading', { level: 1, name: 'Caja' }).evaluate((h) => { const r = document.createRange(); r.selectNodeContents(h); return r.getClientRects().length })
    expect(renglones).toBe(1)
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(360)
  })
  for (const [ancho, alto] of [[1366, 768], [360, 740]] as const) {
    test(`a ${ancho}, el ticket de un pre-registro contesta cuando ya se retomó otro: el otro sigue igual, y el aviso no tapa su pregunta`, async ({ page }) => {
      const { api, anclas: a } = await conPre(page)
      await retomado(page, a)
      await alCobro(page)
      await elegirMetodo(page)
      let soltar = () => {}
      const espera = new Promise<void>((ok) => { soltar = ok })
      await page.route('**/api/v1/tickets', async (r) => { await espera; await r.fallback() }, { times: 1 })
      await page.getByRole('button', { name: /^Confirmar/ }).click()
      await aCaja(page)
      await salirDelCobro(page)
      const otro = a.terminar('residente', { id: '00000000-0000-4000-8000-0000000051bb', codigo: '482915', datos: { ...DATOS.residente, nombre: 'Rosa Ejemplo' } })
      await retomar(page, '482915')
      await paso(page, '3 de 6 · TAGs')
      await page.getByRole('button', { name: 'Agregar TAG' }).click()
      await page.getByLabel(/^Número de TAG 1/).fill('10000882')
      await page.setViewportSize({ width: ancho, height: alto })
      await page.goBack()
      await expect(pregunta(page)).toBeVisible()
      soltar()
      await expect(page.locator('.MuiSnackbar-root')).toContainText('El ticket 101 de María Ejemplo se guardó')
      await page.waitForTimeout(400)
      // «Salir» y «Seguir aquí» reciben el toque: el aviso está debajo.
      for (const name of ['Salir', 'Seguir aquí']) await pregunta(page).getByRole('button', { name, exact: true }).click({ trial: true })
      if (process.env.CAPTURAS_76) await page.screenshot({ path: `${process.env.CAPTURAS_76}/aviso-y-pregunta-${ancho}.png` })
      await boton(page, 'Seguir aquí').click()
      await expect(page.getByLabel(/^Número de TAG 1/)).toHaveValue('10000882')
      const queda = (await guardado(page)).join()
      expect(queda).toContain('Rosa Ejemplo')
      expect(queda).not.toContain('María Ejemplo')
      expect(a.soltados).toEqual([])
      // Salir de este todavía pregunta, y suelta este.
      await page.goBack()
      await pregunta(page).getByRole('button', { name: 'Salir' }).click()
      await expect.poll(() => a.soltados).toEqual([otro.id])
      expect(api.tickets).toHaveLength(1)
    })
  }
  test('pre-registro en duda: «Cancelar» y aceptar no deja nada, y no lo suelta', async ({ page }) => {
    const { a } = await enDuda(page, false)
    await page.getByRole('main').getByRole('button', { name: /^Cancelar/ }).click()
    await salirDelCobro(page)
    await expect(page).toHaveURL('/')
    expect(a.soltados).toEqual([])
    expect(await claves(page)).toEqual([])
  })
  test('ticket en duda que sí se rechazó con la pregunta abierta: se queda en el cobro, y salir ya pregunta lo del pre-registro', async ({ page }) => {
    const { api, anclas: a } = await conPre(page)
    const p = await retomado(page, a)
    await alCobro(page)
    await elegirMetodo(page)
    let contestar = () => {}
    await page.route(/\/api\/v1\/tickets$/, async (ruta) => {
      if (ruta.request().method() !== 'POST') return ruta.fallback()
      await new Promise<void>((listo) => { contestar = listo })
      return ruta.fulfill({ status: 422, contentType: 'application/json', body: JSON.stringify({ codigo: 'VALIDACION', mensaje: 'No se guardó.' }) })
    })
    await page.getByRole('button', { name: /^Confirmar/ }).click()
    await aCaja(page)
    await expect(dialogo(page, '¿Salir sin saber si se guardó?')).toContainText('El ticket se está guardando.')
    contestar()
    await expect(page.getByRole('dialog')).toHaveCount(0)
    await expect(page).toHaveURL('/alta/cobrar')
    await aCaja(page)
    await pregunta(page).getByRole('button', { name: 'Salir' }).click()
    await expect(page).toHaveURL('/')
    expect(a.soltados).toEqual([p.id])
    expect(await guardado(page)).toEqual([])
    expect(api.tickets).toEqual([])
  })
  for (const [como, regresa] of [['«Atrás»', (page: Page) => page.getByRole('button', { name: /^Atrás/ }).first().click()], ['la ruta «Alta de titular»', (page: Page) => page.getByRole('navigation', { name: 'Ruta' }).getByRole('link', { name: 'Alta de titular' }).click()]] as const) {
    test(`corregir el nombre tras ir al cobro con ${como}: la flecha no cobra lo de antes, y se vuelve a firmar`, async ({ page }) => {
      const { api, anclas: a } = await conPre(page)
      const p = await retomado(page, a)
      await alCobro(page)
      await regresa(page)
      await paso(page, '6 de 6 · Resumen')
      for (let i = 0; i < 5; i++) await volver(page).click()
      await page.getByLabel('Nombre', { exact: true }).fill('María Corregida')
      // Con «Atrás», el cobro queda adelante; con la ruta, atrás.
      if (como === '«Atrás»') await page.goForward(); else await page.goBack()
      await expect(page).toHaveURL('/alta')
      await paso(page, '1 de 6 · Titular')
      await expect(page.getByRole('dialog')).toHaveCount(0)
      await expect(page.getByLabel('Nombre', { exact: true })).toHaveValue('María Corregida')
      await historialLimpio(page)
      expect(api.tickets).toEqual([])
      for (const x of ['2 de 6', '3 de 6', '4 de 6', '5 de 6']) { await siguiente(page).click(); await paso(page, x) }
      await expect(page.getByText('Volver a firmar').first()).toBeVisible()
      await expect(siguiente(page)).toBeDisabled()
      expect(a.guardados.at(-1)).toMatchObject({ id: p.id, cuerpo: { nombre: 'María Corregida' } })
      expect(a.soltados).toEqual([])
    })
  }
  test('el cobro lo rechaza por las firmas, y «Corregir en Titular»: la flecha no cobra lo de antes', async ({ page }) => {
    const { api, anclas: a } = await conPre(page)
    const p = await retomado(page, a)
    await alCobro(page)
    await elegirMetodo(page)
    a.exige = true
    a.hechas.delete(p.id)
    await page.getByRole('button', { name: /^Confirmar/ }).click()
    await boton(page, 'Volver a Firmas').first().click()
    await paso(page, '5 de 6 · Firmas')
    await historialLimpio(page)
    await boton(page, 'Corregir en Titular').click()
    await paso(page, '1 de 6 · Titular')
    await page.getByLabel('Nombre', { exact: true }).fill('María Corregida')
    await page.goForward()
    await expect(page).toHaveURL('/alta')
    await paso(page, '1 de 6 · Titular')
    await expect(page.getByLabel('Nombre', { exact: true })).toHaveValue('María Corregida')
    await expect(page.getByRole('dialog')).toHaveCount(0)
    expect(api.tickets).toEqual([])
    expect(a.soltados).toEqual([])
  })

  /** En «Firmas», con el aviso por firmar y su recuadro abierto. */
  async function conUnaFirmaDibujada(page: Page, a: PreRegistrosFalsos) {
    const p = await retomado(page, a)
    a.hechas.delete(p.id)
    for (const x of ['4 de 6', '5 de 6']) { await siguiente(page).click(); await paso(page, x) }
    await boton(page, 'Leer y firmar el aviso de privacidad').click()
    await page.getByRole('region', { name: /^Texto de/ }).evaluate((r) => { r.scrollTop = r.scrollHeight })
    await boton(page, 'Firmar').click()
    const c = (await page.getByRole('img', { name: /^Recuadro para firmar/ }).boundingBox())!
    const puntos = Array.from({ length: 50 }, (_, i) => ({ x: c.x + c.width * (0.2 + 0.55 * (i / 49)), y: c.y + c.height * (0.45 + 0.25 * Math.sin(i / 3)) }))
    await page.mouse.move(puntos[0]!.x, puntos[0]!.y)
    await page.mouse.down()
    for (const x of puntos) await page.mouse.move(x.x, x.y)
    await page.mouse.up()
    return p
  }
  test('con una firma dibujada, salir pregunta una sola vez y lo suelta', async ({ page }) => {
    const consola: string[] = []
    page.on('console', (m) => consola.push(m.text()))
    const { anclas: a } = await conPre(page)
    const p = await conUnaFirmaDibujada(page, a)
    await page.goBack()
    await expect(pregunta(page)).toContainText('La firma que está puesta se borra.')
    await expect(page.getByText('¿Salir sin firmar?')).toHaveCount(0)
    await boton(page, 'Seguir aquí').click()
    await expect(boton(page, 'Aceptar y firmar')).toBeEnabled()
    await page.goBack()
    await pregunta(page).getByRole('button', { name: 'Salir' }).click()
    await expect(page).toHaveURL('/')
    await expect(page.getByRole('dialog')).toHaveCount(0)
    expect(a.soltados).toEqual([p.id])
    expect(await guardado(page)).toEqual([])
    expect(consola.filter((x) => x.includes('blocker'))).toEqual([])
  })
  test('perdido con una firma dibujada: «Volver a Caja» sale a la primera', async ({ page }) => {
    const { anclas: a } = await conPre(page)
    const p = await conUnaFirmaDibujada(page, a)
    a.quitar(p.id, 'otra')
    await boton(page, 'Aceptar y firmar').click()
    await expect(dialogo(page, 'Otra caja tomó este pre-registro.')).toBeVisible()
    await boton(page, 'Volver a Caja').click()
    await expect(page).toHaveURL('/')
    await expect(page.getByRole('dialog')).toHaveCount(0)
    expect(a.soltados).toEqual([])
  })
  test('recién firmado, salir también pregunta y lo suelta', async ({ page }) => {
    const { anclas: a } = await conPre(page)
    const p = await conUnaFirmaDibujada(page, a)
    await boton(page, 'Aceptar y firmar').click()
    await expect(page.getByRole('heading', { name: 'Firmado' })).toBeVisible()
    await page.goBack()
    await expect(pregunta(page)).not.toContainText('se borra')
    await pregunta(page).getByRole('button', { name: 'Salir' }).click()
    await expect(page).toHaveURL('/')
    expect(a.soltados).toEqual([p.id])
  })
  test('con fotos sin subir, salir pregunta una sola vez y lo suelta', async ({ page }) => {
    const { anclas: a } = await conPre(page)
    const p = await retomado(page, a)
    await siguiente(page).click()
    await paso(page, '4 de 6')
    const elegir = page.waitForEvent('filechooser')
    await renglon(page, 'INE').getByRole('button', { name: /^Reemplazar/ }).click()
    await page.getByRole('menuitem', { name: 'Tomar fotos' }).click()
    await (await elegir).setFiles([await hoja(page, 'INE', 600, 800)])
    await expect(boton(page, 'Subir 1 foto')).toBeEnabled()
    await page.goBack()
    await expect(pregunta(page)).toContainText('Se pierde la foto que tomaste.')
    await expect(page.getByText('¿Salir sin subir?')).toHaveCount(0)
    await pregunta(page).getByRole('button', { name: 'Salir' }).click()
    await expect(page).toHaveURL('/')
    expect(a.soltados).toEqual([p.id])
  })

  test('«QR nuevo» con la respuesta perdida: el de antes ya no se enseña', async ({ page }) => {
    const { anclas: a } = await conPre(page)
    await elegirResidente(page)
    await elegirUnidad(page)
    await boton(page, 'Crear QR').click()
    const qr = page.getByRole('img', { name: /^QR/ })
    await expect(qr).toBeVisible()
    a.pierdeEnlace = true
    await boton(page, 'QR nuevo').click()
    await boton(page, 'Crear QR nuevo').click()
    await expect(page.getByText('No sabemos si se creó el QR nuevo.')).toBeVisible()
    await expect(qr).toHaveCount(0)
    await boton(page, 'Volver').click()
    await expect(page.getByRole('heading', { name: 'Falta crear el QR nuevo' })).toBeVisible()
    await expect(page.getByText('No sabemos si el QR de antes todavía sirve.')).toBeVisible()
    await expect(qr).toHaveCount(0)
    await revisar(page, '09b-qr-en-duda', 'main .MuiPaper-root')
    a.pierdeEnlace = false
    await boton(page, 'QR nuevo').click()
    await boton(page, 'Crear QR nuevo').click()
    await expect(qr).toBeVisible()
    await expect(page.getByRole('heading', { name: 'Que escanee este QR' })).toBeVisible()
  })

  for (const donde of ['alta', 'cobro'] as const) {
    test(`perdido en el ${donde}: en la caja solo quedan los TAGs, la nota y la factura`, async ({ page }) => {
      const { anclas: a } = await conPre(page)
      const p = await retomado(page, a)
      if (donde === 'cobro') { await alCobro(page); await elegirMetodo(page) } else await conTag(page)
      expect((await guardado(page)).join()).toContain('María Ejemplo')
      a.quitar(p.id, 'otra')
      await (donde === 'cobro' ? page.getByRole('button', { name: /^Confirmar/ }) : siguiente(page)).click()
      await expect(dialogo(page, 'Otra caja tomó este pre-registro.')).toBeVisible()
      const queda = (await guardado(page)).join()
      for (const x of ['María', '5555550100', 'ABC1234', 'UNO-A-102']) expect(queda).not.toContain(x)
      expect(queda).toContain(TAG)
      await boton(page, 'Volver a Caja').click()
      await expect(page).toHaveURL('/')
      expect(a.soltados).toEqual([])
    })
  }

  for (const [que, preparar] of [['una API sin pre-registro', (a: PreRegistrosFalsos) => { a.sinRutas = true }], ['la privada sin almacén', (a: PreRegistrosFalsos) => { a.apagada = true }]] as const) {
    test(`con ${que} no se ofrece y el alta sigue igual`, async ({ page }) => {
      const a = new PreRegistrosFalsos()
      preparar(a)
      await entrar(page, a)
      await expect.poll(() => a.sondas).toBe(1)
      await expect(boton(page, 'Retomar pre-registro')).toHaveCount(0)
      await page.getByRole('button', { name: /^Dar de alta/ }).click()
      await expect(page.getByLabel('Nombre', { exact: true })).toBeVisible()
      await expect(page.getByText('Quién llena los datos')).toHaveCount(0)
      expect(a.sondas).toBe(1)
    })
  }
})

// Lo que contesta la API cuando la cajera ya está en otra cosa no navega, no avanza y no toca lo que se está capturando.
test.describe('una respuesta tardía no mueve la pantalla', () => {
  /** Detiene la siguiente petición hasta `soltar`. */
  async function retener(page: Page, ruta: RegExp, metodo: string) {
    let soltar!: () => void
    const suelta = new Promise<void>((ok) => { soltar = ok })
    const e = { n: 0, soltar: async () => { const llego = page.waitForResponse((r) => ruta.test(r.url()) && r.request().method() === metodo); soltar(); await llego; await page.waitForTimeout(300) } }
    await page.route(ruta, async (r) => {
      if (r.request().method() !== metodo) return r.fallback()
      if (++e.n === 1) await suelta
      return r.fallback()
    })
    return e
  }
  const nombre = (page: Page) => page.getByLabel('Nombre', { exact: true })

  test('mientras guarda lo corregido no se puede volver', async ({ page }) => {
    const { anclas: a } = await conPre(page)
    await retomado(page, a)
    const put = await retener(page, /pre-registros\/[^/]+$/, 'PUT')
    await siguiente(page).click()
    await expect.poll(() => put.n).toBe(1)
    await expect(volver(page)).toBeDisabled()
    await put.soltar()
    await paso(page, '4 de 6 · Documentos')
    await expect(volver(page)).toBeEnabled()
  })

  test('si vuelve mientras se comprueban los documentos, se queda donde está', async ({ page }) => {
    const { anclas: a } = await conPre(page)
    await retomado(page, a)
    await siguiente(page).click()
    await paso(page, '4 de 6 · Documentos')
    await expect(siguiente(page)).toBeEnabled()
    const get = await retener(page, /altas-en-espera\/[^/]+$/, 'GET')
    await siguiente(page).click()
    await expect.poll(() => get.n).toBe(1)
    await volver(page).click()
    await paso(page, '3 de 6 · TAGs')
    await get.soltar()
    await paso(page, '3 de 6 · TAGs')
  })

  test('si vuelve mientras se revisa el TAG, tampoco avanza', async ({ page }) => {
    const { anclas: a } = await conPre(page)
    await retomado(page, a)
    await conTag(page)
    await expect(siguiente(page)).toBeEnabled()
    await page.waitForLoadState('networkidle')
    const get = await retener(page, /disponibilidad/, 'GET')
    await siguiente(page).click()
    await expect.poll(() => get.n).toBe(1)
    await volver(page).click()
    await paso(page, '2 de 6 · Vehículos')
    await get.soltar()
    await paso(page, '2 de 6 · Vehículos')
  })

  test('«Crear QR» que contesta tarde no quita el cobro de otra alta', async ({ page }) => {
    const { anclas: a } = await conPre(page)
    a.exige = false
    await elegirResidente(page)
    await elegirUnidad(page)
    const post = await retener(page, /pre-registros$/, 'POST')
    await boton(page, 'Crear QR').click()
    await expect.poll(() => post.n).toBe(1)
    await boton(page, 'Cancelar').click()
    await page.getByRole('button', { name: /^Dar de alta/ }).click()
    await boton(page, 'Visita programada').click()
    await nombre(page).fill('Visita Demo')
    await page.getByLabel(/^Teléfono/).first().fill('5555550199')
    await siguiente(page).click()
    await paso(page, '2 de')
    await siguiente(page).click()
    await paso(page, '3 de')
    await conTag(page)
    await siguiente(page).click()
    await paso(page, '4 de')
    await siguiente(page).click()
    await page.getByRole('button', { name: /^(Cobrar el alta|Ir a la entrega)/ }).click()
    await expect(page).toHaveURL('/alta/cobrar')
    await post.soltar()
    await expect(page).toHaveURL('/alta/cobrar')
    await expect(page.getByRole('img', { name: /^QR/ })).toHaveCount(0)
  })

  test('retomar que contesta tarde no quita el alta que ya se empezó', async ({ page }) => {
    const { anclas: a } = await conPre(page)
    a.terminar('residente')
    // Un diálogo abierto apaga los atajos: se sale con la flecha del navegador, a un alta que ya estaba en el historial.
    await page.keyboard.press('Alt+n')
    await expect(nombre(page)).toBeVisible()
    await page.getByRole('link', { name: 'Caja' }).last().click()
    await expect(page).toHaveURL('/')
    const post = await retener(page, /pre-registros\/retomar$/, 'POST')
    await retomar(page)
    await expect.poll(() => post.n).toBe(1)
    await page.goBack()
    await nombre(page).fill('Capturando Otra')
    await post.soltar()
    await paso(page, '1 de')
    await expect(nombre(page)).toHaveValue('Capturando Otra')
  })

  test('Guardar que contesta tarde no abre la ficha ni borra el alta que ya se empezó', async ({ page }) => {
    const { anclas: a } = await conPre(page)
    a.exige = false
    await page.getByRole('button', { name: /^Dar de alta/ }).click()
    await boton(page, 'Visita programada').click()
    await nombre(page).fill('Visita Demo')
    await page.getByLabel(/^Teléfono/).first().fill('5555550199')
    for (const p of ['2 de', '3 de', '4 de', '5 de']) { await siguiente(page).click(); await paso(page, p) }
    const post = await retener(page, /\/api\/v1\/titulares$/, 'POST')
    await page.getByRole('button', { name: /^Guardar/ }).click()
    await expect.poll(() => post.n).toBe(1)
    await page.getByRole('navigation', { name: 'Ruta' }).getByRole('link', { name: 'Caja' }).click()
    await page.getByRole('button', { name: /^Dar de alta/ }).click()
    await nombre(page).fill('Capturando Otra')
    await post.soltar()
    await expect(page).toHaveURL('/alta')
    await expect(nombre(page)).toHaveValue('Capturando Otra')
  })

  test('cancelar que contesta tarde no regresa a Caja', async ({ page }) => {
    await conPre(page)
    await elegirResidente(page)
    await elegirUnidad(page)
    await boton(page, 'Crear QR').click()
    await expect(page.getByText('Todavía no lo abre.')).toBeVisible()
    const quitar = await retener(page, /pre-registros\/[^/]+$/, 'DELETE')
    await boton(page, 'Cancelar pre-registro').click()
    await boton(page, 'Sí, cancelar').click()
    await expect.poll(() => quitar.n).toBe(1)
    await page.goBack()
    await expect(page).toHaveURL('/')
    await page.keyboard.press('Alt+t')
    await expect(page).toHaveURL(/\/corte/)
    await quitar.soltar()
    await expect(page.getByText('Pre-registro cancelado')).toBeVisible()
    await expect(page).toHaveURL(/\/corte/)
  })
})

test.describe('al recargar con un QR, si no se sabe si hay pre-registro', () => {
  async function conQr(page: Page) {
    const x = await conPre(page)
    await elegirResidente(page)
    await elegirUnidad(page)
    await boton(page, 'Crear QR').click()
    await expect(page.getByText('Todavía no lo abre.')).toBeVisible()
    return x
  }
  test('se dice y se reintenta: nunca un alta vacía', async ({ page }) => {
    await conQr(page)
    let falla = true
    await page.route(/pre-registros\/disponible$/, (r) => (falla ? r.fulfill({ status: 502, contentType: 'text/html', body: 'x' }) : r.fallback()))
    await page.reload()
    await expect(page.getByRole('heading', { level: 1, name: 'Alta de titular' })).toBeVisible()
    await expect(page.getByRole('alert')).toHaveText('No pudimos mostrar el pre-registro.Si ya lo escaneó, puede seguir en su celular.')
    await expect(page.getByLabel('Nombre', { exact: true })).toHaveCount(0)
    await expect(page.getByText(/^Paso /)).toHaveCount(0)
    await revisar(page, '06d-recargado-sin-respuesta', 'main .MuiPaper-root')
    falla = false
    await boton(page, 'Reintentar').click()
    await expect(page.getByRole('heading', { name: 'El QR ya no está a la vista' })).toBeVisible()
  })
  test('si ya no se ofrece, queda el alta por caja y sí avanza', async ({ page }) => {
    const { anclas: a } = await conQr(page)
    a.sinRutas = true
    await page.reload()
    await paso(page, '1 de 6 · Titular')
    await boton(page, 'Proveedor').click()
    await page.getByLabel('Nombre', { exact: true }).fill('Otra Persona')
    await page.getByLabel(/^Teléfono/).first().fill('5555550199')
    await siguiente(page).click()
    await paso(page, '2 de 6')
    await siguiente(page).click()
    await paso(page, '3 de 6')
    await siguiente(page).click()
    await paso(page, '4 de 6 · Documentos')
    await expect(siguiente(page)).toBeEnabled()
  })
})

// Spec 058: el QR se crea con el mismo domicilio que el alta.
for (const width of [1366, 360]) {
  test(`el domicilio del pre-registro se elige con las listas y se puede agregar, a ${width}`, async ({ page }) => {
    await page.setViewportSize({ width, height: 768 })
    const { api } = await conPre(page)
    api.domicilios = conColonias()
    await elegirResidente(page)
    const nivel = (n: string) => page.getByRole('combobox', { name: n, exact: true })
    await nivel('Colonia').fill('azul')
    await page.keyboard.press('Enter')
    await expect(nivel('Calle')).toBeFocused()
    // «Usar» una calle desde el diálogo deja abierta solo la lista que sigue.
    await page.keyboard.type('Brisas')
    await expect(page.getByRole('option')).toHaveText('No está en la lista: agregar «Brisas»')
    await page.keyboard.press('Enter')
    await page.getByRole('button', { name: 'Usar Brisa' }).click()
    await expect(page.getByRole('dialog')).toHaveCount(0)
    await expect(page.getByRole('listbox')).toHaveCount(1)
    await expect(nivel('Departamento o casa')).toBeFocused()
    await page.keyboard.type('15')
    await expect(page.getByRole('option')).toHaveText('No está en la lista: agregar «15»')
    await page.keyboard.press('Enter')
    const agregar = page.getByRole('dialog')
    await expect(agregar.getByLabel('Departamento o casa')).toHaveValue('15')
    // El diálogo está dentro del formulario del pre-registro: agregar no crea también el QR.
    await agregar.getByRole('button', { name: 'Agregar y usar' }).click()
    await expect(page.getByText('Casa 15', { exact: true })).toBeVisible()
    await expect(page.getByRole('img', { name: /QR/ })).toHaveCount(0)
    expect(api.domicilios.creadas).toEqual([{ calleId: 'brisa', interior: '15' }])
    if (process.env.CAPTURAS) await page.screenshot({ path: `${process.env.CAPTURAS}/pre-registro-${width}.png` })
    await page.getByRole('button', { name: /^Crear/ }).click()
    await expect(page.getByRole('img', { name: /QR/ })).toBeVisible()
  })
}
