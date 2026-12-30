import { expect, test, type Page } from '@playwright/test'
import { ApiFalsa, CONTRASENA } from './api-falsa'
import { MEDIDAS, revisar as revisarPantalla } from './documentos-falsos'
import { esPrincipal, PreRegistrosFalsos } from './pre-registros-falsos'

// Spec 051 (E4, SCRUM-61): el enlace del QR por correo (docs/diseno/051, frames 44 a 46). API simulada; correos inventados. Con CAPTURAS_051=<carpeta>
// guarda las pantallas con el número de su frame.

const CORREO = 'maria@correo.example'
const boton = (page: Page, name: string) => page.getByRole('button', { name, exact: true })
const campo = (page: Page) => page.getByLabel('Correo del residente')
const qr = (page: Page) => page.getByRole('img', { name: /^QR/ })
const bloque = (page: Page) => page.getByRole('form', { name: 'O envíalo por correo' })

async function revisar(page: Page, frame: string) {
  await revisarPantalla(page, frame, 'main .MuiPaper-root')
  const carpeta = process.env.CAPTURAS_051
  if (!carpeta) return
  const { width, height } = page.viewportSize()!
  const alto = await page.evaluate(() => { const m = document.querySelector('main')!; return m.scrollHeight - m.clientHeight + window.innerHeight })
  await page.setViewportSize({ width, height: Math.max(height, Math.min(alto, 2600)) })
  await page.waitForTimeout(300)
  await page.screenshot({ path: `${carpeta}/${frame}-${width}.png` })
  await page.setViewportSize({ width, height })
}
async function conQr(page: Page, correo: boolean | 'sin campo' = true, tipo?: 'Proveedor' | 'Escolar') {
  const a = new PreRegistrosFalsos()
  a.correo = correo === 'sin campo' ? undefined : correo
  const api = new ApiFalsa()
  api.solicitudesPendientes = 0
  await api.instalar(page)
  await a.instalar(page)
  await page.goto('/entrar')
  await page.getByLabel('Usuario').fill('caja.norte')
  await page.getByLabel('Contraseña').fill(CONTRASENA)
  await page.getByRole('button', { name: /^Entrar/ }).click()
  await page.getByRole('button', { name: /^Dar de alta/ }).click()
  await boton(page, 'Por el residente').click()
  if (tipo) await boton(page, tipo).click()
  else {
    await page.getByLabel('Unidad (obligatoria)').fill('uno')
    await page.getByRole('option', { name: /UNO-A-102/ }).click()
  }
  await boton(page, 'Crear QR').click()
  await expect(qr(page)).toBeVisible()
  await expect(page.getByText('Todavía no lo abre.')).toBeVisible()
  return a
}
async function qrNuevo(page: Page) {
  await boton(page, 'QR nuevo').click()
  await expect(page.getByText('El QR de antes y los correos enviados dejan de servir. Lo que ya llenó se conserva: sigue con el nuevo.')).toBeVisible()
  await boton(page, 'Crear QR nuevo').click()
  await expect(page.getByRole('dialog')).toHaveCount(0)
  await expect(qr(page)).toBeVisible()
}

for (const [ancho, alto, dedo] of MEDIDAS) {
  test.describe(`a ${ancho}`, () => {
    test.use({ viewport: { width: ancho, height: alto }, ...(dedo ? { hasTouch: true, isMobile: true } : {}) })

    test('enviar, enviar otra vez y sin confirmar el envío (44 a 46)', async ({ page }) => {
      const dicho: string[] = []
      page.on('console', (m) => dicho.push(m.text()))
      page.on('request', (r) => dicho.push(r.url()))
      const a = await conQr(page)
      await campo(page).fill(CORREO)
      await revisar(page, '44-correo')
      a.sigue.correo = { estado: 502, codigo: 'CORREO_NO_ENVIADO' }
      await boton(page, 'Enviar enlace').click()
      await expect(bloque(page).getByRole('alert')).toHaveText('No pudimos confirmar el envío.Pregúntale si le llegó. Si no, revisa que el correo esté bien escrito e intenta otra vez, o usa el QR.')
      await expect(page.getByText('No se envió')).toHaveCount(0)
      await expect(qr(page)).toBeVisible()
      await revisar(page, '46-correo-sin-confirmar')
      await boton(page, 'Enviar enlace').click()
      await expect(bloque(page).getByRole('status')).toHaveText(`Enviado a ${CORREO}, 11:42. Si no le llega, que revise su correo no deseado.`)
      await expect(boton(page, 'Enviar otra vez')).toBeEnabled()
      await revisar(page, '45-correo-enviado')
      expect(a.correos).toEqual([{ id: [...a.pres.keys()][0], correo: CORREO, token: a.tokens[0] }])
      // Ni el correo ni el token salen de la memoria.
      const visto = await page.evaluate(() => JSON.stringify([location.href, history.state, { ...sessionStorage }, { ...localStorage }, document.cookie]))
      for (const s of [CORREO, ...a.tokens]) { expect(visto).not.toContain(s); expect(dicho.join('\n')).not.toContain(s) }
    })

    test('al recargar: sin QR ni correo, solo QR nuevo', async ({ page }) => {
      await conQr(page)
      await page.reload()
      await expect(page.getByRole('heading', { name: 'El QR ya no está a la vista' })).toBeVisible()
      await expect(page.getByText('Todavía no lo abre.')).toBeVisible()
      await expect(page.getByText('Si no, crea un QR nuevo: el QR y los correos de antes dejan de servir. Lo que ya llenó se conserva.')).toBeVisible()
      await expect(qr(page)).toHaveCount(0)
      await expect(bloque(page)).toHaveCount(0)
      await revisar(page, '44b-recargado')
      await qrNuevo(page)
      await expect(bloque(page)).toBeVisible()
    })

    test('otra caja hizo un QR nuevo: el de esta pantalla ya no se enseña', async ({ page }) => {
      const a = await conQr(page)
      a.tokens.push('de-otra-caja')
      await campo(page).fill(CORREO)
      await boton(page, 'Enviar enlace').click()
      await expect(page.getByRole('heading', { name: 'Hay un QR más reciente' })).toBeVisible()
      await expect(page.getByRole('alert')).toHaveText('Este QR ya no sirve.Se creó otro en su lugar y no se envió el correo. Si la persona ya tiene el nuevo, puede seguir. Si no, crea otro.')
      await expect(qr(page)).toHaveCount(0)
      await expect(bloque(page)).toHaveCount(0)
      // El nuevo ya puede estar en uso: otro más le quitaría el enlace.
      await esPrincipal(page, 'Volver a Caja', 'QR nuevo')
      await revisar(page, '46b-hay-otro-qr')
      await qrNuevo(page)
      await expect(page.getByText('Este QR ya no sirve.')).toHaveCount(0)
    })

    test('envíos agotados: se dice con el QR nuevo y al confirmarlo', async ({ page }) => {
      const a = await conQr(page)
      await campo(page).fill(CORREO)
      await boton(page, 'Enviar enlace').click()
      for (let i = 2; i <= 3; i++) { await boton(page, 'Enviar otra vez').click(); await expect.poll(() => a.correos.length).toBe(i) }
      await expect(page.getByText('Ya no se puede enviar más veces. También puede usar el QR.')).toBeVisible()
      await boton(page, 'QR nuevo').click()
      await expect(page.getByText('Ya no quedan envíos por correo: tendrá que escanearlo.')).toBeVisible()
      if (process.env.CAPTURAS_051) await page.waitForTimeout(400)
      if (process.env.CAPTURAS_051) await page.screenshot({ path: `${process.env.CAPTURAS_051}/09c-qr-nuevo-sin-envios-${ancho}.png` })
      await boton(page, 'Crear QR nuevo').click()
      await expect(page.getByText('Ya no se puede enviar por correo. Usa el QR.')).toBeVisible()
      await expect(page.getByText(/^Ya no se puede enviar más/)).toHaveCount(0)
      await expect(campo(page)).toBeDisabled()
      await expect(qr(page)).toBeVisible()
      await revisar(page, '45b-envios-agotados')
    })
  })
}

test('apagado mientras envía: un doble clic manda uno solo y no se puede cambiar el QR', async ({ page }) => {
  const a = await conQr(page)
  a.demoraCorreo = 800
  await campo(page).fill(` ${CORREO.toUpperCase()} `)
  await boton(page, 'Enviar enlace').dblclick()
  await expect(bloque(page).getByRole('button')).toBeDisabled()
  await expect(boton(page, 'QR nuevo')).toBeDisabled()
  await expect(boton(page, 'Enviar otra vez')).toBeEnabled()
  await expect(boton(page, 'QR nuevo')).toBeEnabled()
  expect(a.correos.map((c) => c.correo)).toEqual([CORREO])
})

test('mal escrito no se manda; se corrige y sale', async ({ page }) => {
  const a = await conQr(page)
  for (const x of ['', 'maria@']) {
    await campo(page).fill(x)
    await campo(page).press('Enter')
    await expect(page.getByText('Escribe un correo como nombre@correo.example.')).toBeVisible()
    await expect(campo(page)).toBeFocused()
  }
  expect(a.correos).toEqual([])
  a.sigue.correo = { estado: 400, codigo: 'VALIDACION' }
  await campo(page).fill(CORREO)
  await campo(page).press('Enter')
  await expect(page.getByText('Escribe un correo como nombre@correo.example.')).toBeVisible()
  await campo(page).press('Enter')
  await expect(boton(page, 'Enviar otra vez')).toBeVisible()
})

test('QR nuevo: lo enviado ya no se dice, el siguiente lleva el token nuevo y los 3 envíos no se reinician', async ({ page }) => {
  const a = await conQr(page)
  await campo(page).fill(CORREO)
  await boton(page, 'Enviar enlace').click()
  await expect(page.getByText(/^Enviado a/)).toBeVisible()
  await qrNuevo(page)
  await expect(page.getByText(/^Enviado a/)).toHaveCount(0)
  await boton(page, 'Enviar enlace').click()
  await boton(page, 'Enviar otra vez').click()
  await expect(page.getByText('Ya no se puede enviar más veces. También puede usar el QR.')).toBeVisible()
  await expect(bloque(page).getByRole('button')).toBeDisabled()
  expect(a.correos.map((c) => c.token)).toEqual([a.tokens[0], a.tokens[1], a.tokens[1]])
  // Al recargar no se sabe cuántos van: lo dice la API.
  await page.reload()
  await qrNuevo(page)
  await campo(page).fill(CORREO)
  await boton(page, 'Enviar enlace').click()
  await expect(bloque(page).getByRole('alert')).toContainText('Ya se mandó este enlace las veces permitidas.')
  await expect(bloque(page).getByRole('button')).toBeDisabled()
  await boton(page, 'QR nuevo').click()
  await boton(page, 'Crear QR nuevo').click()
  await expect(bloque(page)).toContainText('Ya no se puede enviar por correo. Usa el QR.')
  await expect(bloque(page).getByRole('alert')).toHaveCount(0)
  await expect(qr(page)).toBeVisible()
})

for (const [codigo, estado, detalles, texto] of [
  ['CORREO_DIRECCION_LIMITE', 429, { reintentarEn: 90000 }, 'No se envió el correo.De la API.'],
  ['DEMASIADOS_INTENTOS', 429, { reintentarEn: 290 }, 'No se envió el correo.Espera 5 minutos y vuelve a intentar.'],
  ['DOCUMENTOS_APAGADOS', 409, undefined, 'No se envió el correo.De la API.'],
  ['NO_ENCONTRADO', 404, undefined, 'No se envió el correo.De la API.'],
] as const) {
  test(`${codigo}: se dice, el QR sigue y se puede intentar otra vez`, async ({ page }) => {
    const a = await conQr(page)
    a.sigue.correo = { estado, codigo, detalles }
    await campo(page).fill(CORREO)
    await boton(page, 'Enviar enlace').click()
    await expect(bloque(page).getByRole('alert')).toHaveText(texto)
    await expect(qr(page)).toBeVisible()
    await campo(page).fill('otra@correo.example')
    await expect(bloque(page).getByRole('alert')).toHaveCount(0)
    await expect(boton(page, 'Enviar enlace')).toBeEnabled()
  })
}

test('sin conexión no se afirma que no salió', async ({ page }) => {
  const a = await conQr(page)
  a.sigue.correo = 'cae'
  await campo(page).fill(CORREO)
  await boton(page, 'Enviar enlace').click()
  await expect(bloque(page).getByRole('alert')).toContainText('No pudimos confirmar el envío.')
})

for (const [que, codigo, estado, titulo, cambia] of [
  ['terminó', 'PRE_REGISTRO_TERMINADO', 409, 'Ya terminó', (a: PreRegistrosFalsos, id: string) => { a.terminar('residente', { id }) }],
  ['venció', 'ALTA_VENCIDA', 410, 'Este pre-registro ya no sirve', (a: PreRegistrosFalsos, id: string) => { a.pres.get(id)!.cancelado = true }],
] as const) {
  test(`${que} mientras tanto: la pantalla se pone al día sin esperar`, async ({ page }) => {
    const a = await conQr(page)
    cambia(a, [...a.pres.keys()][0]!)
    a.sigue.correo = { estado, codigo }
    await campo(page).fill(CORREO)
    await boton(page, 'Enviar enlace').click()
    await expect(page.getByRole('heading', { name: titulo })).toBeVisible()
    await expect(bloque(page)).toHaveCount(0)
  })
}

test('a un proveedor se le nombra como lo que es', async ({ page }) => {
  await conQr(page, true, 'Proveedor')
  await expect(page.getByLabel('Correo del proveedor')).toBeVisible()
})

test('en un escolar no se dice de quién es: puede ser la madre o el padre', async ({ page }) => {
  await conQr(page, true, 'Escolar')
  await expect(page.getByLabel('Correo de quien se registra')).toBeVisible()
})

for (const [que, correo] of [['apagado', false], ['una API sin el campo', 'sin campo']] as const) {
  test(`con ${que} no se pinta nada, tampoco al hacer otro QR ni al recargar`, async ({ page }) => {
    await conQr(page, correo)
    const nada = async () => { await expect(bloque(page)).toHaveCount(0); await expect(page.getByText(/correo/i)).toHaveCount(0) }
    await nada()
    await boton(page, 'QR nuevo').click()
    await expect(page.getByText('El enlace de antes deja de servir. Lo que ya llenó se conserva: sigue con el nuevo.')).toBeVisible()
    await nada()
    await boton(page, 'Crear QR nuevo').click()
    await expect(page.getByRole('dialog')).toHaveCount(0)
    await nada()
    await page.reload()
    await expect(page.getByText(/el de antes deja de servir/)).toBeVisible()
    await nada()
  })
}
