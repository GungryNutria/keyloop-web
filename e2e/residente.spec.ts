import { expect, test, type Page } from '@playwright/test'
import { CELULARES, CODIGO, CONTRASENA_R, ResidenteFalso } from './residente-falsa'

// E2E del portal del residente (spec 020, F1) con la API simulada, a 360, 768 y 1366: entrar, primera vez, olvidé, inicio, tickets
// y perfil, sin scroll horizontal y sin "Keyloop" en pantalla. Solo local (no está en ci.yml). Con CAPTURAS=<carpeta> guarda capturas.

const MEDIDAS = [
  { nombre: '360', viewport: { width: 360, height: 740 }, movil: true },
  { nombre: '768', viewport: { width: 768, height: 1024 }, movil: false },
  { nombre: '1366', viewport: { width: 1366, height: 768 }, movil: false },
] as const

async function revisarPantalla(page: Page, captura?: string) {
  // Sin scroll horizontal en ninguna medida.
  await expect.poll(() => page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)).toBeLessThanOrEqual(0)
  // La marca visible es InnovAccess; "Keyloop" nunca aparece en pantalla.
  expect(await page.locator('body').innerText()).not.toMatch(/keyloop/i)
  if (captura && process.env.CAPTURAS) await page.screenshot({ path: `${process.env.CAPTURAS}/${captura}.png`, fullPage: true })
}

async function escribirCelular(page: Page, celular: string) {
  await page.getByLabel('Celular').fill(celular)
  await page.getByRole('button', { name: 'Continuar' }).click()
}

async function entrarComoAna(page: Page) {
  await page.goto('/residente')
  await expect(page).toHaveURL(/\/residente\/entrar$/)
  await escribirCelular(page, '55 1234 5678')
  await page.getByLabel('Contraseña', { exact: true }).fill(CONTRASENA_R)
  await page.getByRole('button', { name: 'Entrar', exact: true }).click()
  await expect(page.getByRole('heading', { level: 1, name: 'Hola, Ana' })).toBeVisible()
}

for (const m of MEDIDAS) {
  test.describe(`residente a ${m.nombre} px`, () => {
    test.use({ viewport: m.viewport, hasTouch: m.movil, isMobile: m.movil })

    let api: ResidenteFalso
    test.beforeEach(async ({ page }) => {
      api = new ResidenteFalso()
      await api.instalar(page)
    })

    test('entrar con contraseña, inicio, detalle, tickets, vehículos, perfil y salir', async ({ page }) => {
      await page.goto('/residente/entrar')
      await expect(page.getByRole('heading', { level: 1, name: 'Entrar' })).toBeVisible()
      await expect(page.getByRole('img', { name: 'InnovAccess' }).first()).toBeVisible()
      await revisarPantalla(page, `entrar-${m.nombre}`)

      // Contraseña incorrecta: el mensaje de la API y la salida a "Olvidé".
      await escribirCelular(page, '+52 55 1234 5678')
      expect(api.llamadas.find((l) => l.ruta === '/acceso/celular')?.cuerpo).toEqual({ celular: CELULARES.ana })
      await page.getByLabel('Contraseña', { exact: true }).fill('otra-cosa-1')
      await page.getByRole('button', { name: 'Entrar', exact: true }).click()
      await expect(page.getByText('La contraseña no es correcta. Revísala o usa «Olvidé mi contraseña».')).toBeVisible()
      await page.getByLabel('Contraseña', { exact: true }).fill(CONTRASENA_R)
      await page.getByRole('button', { name: 'Entrar', exact: true }).click()

      // Inicio: lo que debes con desglose, aviso de la caja y los TAGs con su estatus.
      await expect(page).toHaveURL(/\/residente$/)
      await expect(page.getByRole('heading', { level: 1, name: 'Hola, Ana' })).toBeVisible()
      const debes = page.getByRole('region', { name: 'Lo que debes' })
      await expect(debes.getByText('$1,200.00').first()).toBeVisible()
      await expect(debes.getByText('Para pagar, acércate a la caja.')).toBeVisible()
      await expect(debes.getByRole('list', { name: 'Desglose por TAG' }).getByRole('listitem')).toHaveCount(3)
      await expect(page.getByRole('button', { name: /pagar/i })).toHaveCount(0) // sin "Pagar" deshabilitado hasta la F2
      const tags = page.getByRole('list', { name: 'Tus TAGs' })
      await expect(tags.getByRole('listitem')).toHaveCount(4)
      await expect(tags.getByRole('listitem').nth(0)).toContainText('Moroso')
      await expect(tags.getByRole('listitem').nth(0)).toContainText('No abre la pluma. Paga en la caja para reactivarlo.')
      // MOROSO dentro de plazo: "Al corriente" y "a más tardar el 25 dic" (nunca "antes del").
      await expect(tags.getByRole('listitem').nth(1)).toContainText('Al corriente')
      await expect(tags.getByRole('listitem').nth(1)).toContainText('Paga dic 2026 a más tardar el 25 dic.')
      await expect(tags.getByRole('listitem').nth(3)).toContainText('Suspendido desde oct 2026')
      await expect(page.getByText(/antes del 25/)).toHaveCount(0)
      await revisarPantalla(page, `inicio-${m.nombre}`)

      // Detalle de TAG
      // La tarjeta entera es el enlace: su nombre es su contenido, más "ver detalle" para el lector.
      const primera = tags.getByRole('link', { name: /^0002 7781 Moroso .*No abre la pluma.*, ver detalle$/ })
      await expect(primera).toBeVisible()
      await primera.click()
      await expect(page.getByRole('heading', { level: 1, name: '0002 7781' })).toBeVisible()
      await expect(page.getByText('oct, nov y dic 2026 · $300.00 c/u')).toBeVisible()
      await expect(page.getByText('Pagó hasta sep 2026')).toBeVisible()
      await revisarPantalla(page)

      // Tickets: 20 por página, el anulado marcado y tachado, PDF descargable.
      await page.getByRole('navigation', { name: 'Secciones' }).getByRole('link', { name: 'Tickets' }).click()
      await expect(page.getByRole('heading', { level: 1, name: 'Mis tickets' })).toBeVisible()
      const pdfs = page.getByRole('button', { name: /^Descargar el PDF del ticket/ })
      await expect(pdfs).toHaveCount(20)
      await expect(page.getByText('Anulado', { exact: true })).toHaveCount(1)
      const tachado = await page.getByText('$300.00 (anulado, no suma)').evaluate((e) => getComputedStyle(e).textDecorationLine)
      expect(tachado).toContain('line-through')
      const descarga = page.waitForEvent('download')
      await pdfs.first().click()
      expect((await descarga).suggestedFilename()).toBe('ticket-1342.pdf')
      await revisarPantalla(page, `tickets-${m.nombre}`)
      if (m.movil) {
        await page.getByRole('button', { name: 'Ver más' }).click()
        await expect(pdfs).toHaveCount(23)
        await expect(page.getByRole('button', { name: 'Ver más' })).toHaveCount(0)
      } else {
        await expect(page.getByText('1-20 de 23')).toBeVisible()
        await page.getByRole('button', { name: 'Ir a la página 2' }).click()
        await expect(page.getByText('21-23 de 23')).toBeVisible()
      }

      // Vehículos: completar solo lo que falta.
      await page.getByRole('navigation', { name: 'Secciones' }).getByRole('link', { name: 'Vehículos' }).click()
      await expect(page.getByRole('heading', { level: 1, name: 'Mis vehículos' })).toBeVisible()
      await expect(page.getByText('Falta dato')).toHaveCount(1)
      await page.getByRole('button', { name: 'Completar' }).click()
      await page.getByRole('dialog').getByLabel('Placas').fill('AVE-777')
      await page.getByRole('dialog').getByRole('button', { name: 'Guardar' }).click()
      await expect(page.getByText('Placas guardadas')).toBeVisible()
      await expect(page.getByText('AVE-777')).toBeVisible()
      await revisarPantalla(page)

      // Perfil: el celular se ve pero no se edita; completar la tenencia.
      await page.getByRole('navigation', { name: 'Secciones' }).getByRole('link', { name: 'Perfil' }).click()
      await expect(page.getByRole('heading', { level: 1, name: 'Perfil' })).toBeVisible()
      await expect(page.getByText('55 1234 5678')).toBeVisible()
      await expect(page.getByText('Para cambiarlo, acércate a la caja.')).toBeVisible()
      await expect(page.getByRole('textbox')).toHaveCount(0)
      await revisarPantalla(page)
      await page.getByRole('link', { name: 'Completar' }).click()
      await page.getByRole('radio', { name: 'Propietario' }).check()
      await page.getByRole('button', { name: 'Guardar' }).click()
      await expect(page.getByText('Tenencia guardada')).toBeVisible()
      await expect(page.getByText('Propietario')).toBeVisible()

      // El navegador solo guarda el celular y la marca de sesión abierta: nada de tokens ni datos.
      expect(await page.evaluate(() => ({ local: Object.keys(localStorage).sort(), sesion: Object.keys(sessionStorage) })))
        .toEqual({ local: ['residente.celular', 'residente.sesionAbierta'], sesion: [] })
      expect(api.cuerposDeMas).toEqual([])
      expect(api.llamadas.find((l) => l.ruta === '/completar')?.cuerpo).toEqual({ tenencia: 'propietario' })

      // Salir: vuelve a Entrar con el celular recordado y sin "Tu sesión venció".
      await page.getByRole('button', { name: 'Salir' }).click()
      await expect(page).toHaveURL(/\/residente\/entrar$/)
      await expect(page.getByLabel('Celular')).toHaveValue(CELULARES.ana)
      await expect(page.getByText('Tu sesión venció.')).toHaveCount(0)
    })

    test('primera vez: código por WhatsApp, código incorrecto y crear contraseña', async ({ page }) => {
      await page.goto('/residente/entrar')
      await escribirCelular(page, CELULARES.nuevo)
      await expect(page.getByRole('heading', { level: 1, name: 'Activa tu cuenta' })).toBeVisible()
      await expect(page.getByText(/Te enviamos un código de 6 dígitos por WhatsApp al ••• ••• 2222/)).toBeVisible()
      await expect(page.getByRole('button', { name: /^Reenviar código en 0:[0-9]{2}$/ })).toBeDisabled()
      await expect(page.getByRole('button', { name: 'Continuar' })).toBeDisabled()
      await revisarPantalla(page)

      const codigo = page.getByLabel('Código de 6 dígitos')
      await codigo.pressSequentially('111111')
      await page.getByRole('button', { name: 'Continuar' }).click()
      await expect(page.getByText('El código no coincide. Te quedan 2 intentos.')).toBeVisible()
      await codigo.fill('')
      await codigo.fill(CODIGO) // pegar el código completo avanza solo
      await expect(page.getByRole('heading', { level: 1, name: 'Crea tu contraseña' })).toBeVisible()
      const crear = page.getByRole('button', { name: 'Crear contraseña y entrar' })
      await page.getByLabel('Contraseña', { exact: true }).fill('sinnumero')
      await expect(crear).toBeDisabled()
      await page.getByLabel('Contraseña', { exact: true }).fill('Nueva-clave-9')
      // Spec 023: sin la casilla del aviso de privacidad no se crea la cuenta.
      await expect(crear).toBeDisabled()
      await page.getByRole('checkbox', { name: /^He leído y acepto el aviso de privacidad/ }).check()
      await page.getByRole('checkbox', { name: /^Acepto los términos y condiciones/ }).check()
      await revisarPantalla(page)
      await crear.click()
      await expect(page.getByRole('heading', { level: 1, name: 'Hola, Ana' })).toBeVisible()
      expect(api.llamadas.find((l) => l.ruta === '/acceso/contrasena')?.cuerpo).toEqual({ celular: CELULARES.nuevo, proposito: 'activar', verificacion: 'verif-demo', contrasena: 'Nueva-clave-9', avisoPrivacidad: api.avisoVigente, terminos: api.terminosCondiciones })
    })

    test('olvidé mi contraseña: código de recuperar y nueva contraseña', async ({ page }) => {
      await page.goto('/residente/entrar')
      await escribirCelular(page, CELULARES.ana)
      await page.getByRole('button', { name: 'Olvidé mi contraseña' }).click()
      await expect(page.getByRole('heading', { level: 1, name: 'Recupera tu contraseña' })).toBeVisible()
      await expect(page.getByText('••• ••• 5678')).toBeVisible()
      await revisarPantalla(page)

      // Pedirlo otra vez antes de 60 s: es la espera, no el límite. Cuenta regresiva y el campo sigue activo.
      await page.getByRole('button', { name: 'Cambiar' }).click()
      await escribirCelular(page, CELULARES.ana)
      await page.getByRole('button', { name: 'Olvidé mi contraseña' }).click()
      await expect(page.getByRole('button', { name: /^Reenviar código en 0:[0-9]{2}$/ })).toBeDisabled()
      await expect(page.getByLabel('Código de 6 dígitos')).toBeEnabled()
      await expect(page.getByText(/Podrás pedir otro/)).toHaveCount(0)
      await page.getByLabel('Código de 6 dígitos').fill(CODIGO)
      await expect(page.getByRole('heading', { level: 1, name: 'Nueva contraseña' })).toBeVisible()
      await page.getByLabel('Contraseña', { exact: true }).fill('Otra-clave-7')
      await page.getByRole('button', { name: 'Guardar contraseña y entrar' }).click()
      await expect(page.getByRole('heading', { level: 1, name: 'Hola, Ana' })).toBeVisible()
      expect(api.llamadas.find((l) => l.ruta === '/acceso/codigo')?.cuerpo).toEqual({ celular: CELULARES.ana, proposito: 'recuperar' })
    })

    test('celular no registrado, sesión vencida, elegir titular y error por bloque', async ({ page }) => {
      await page.goto('/residente/entrar')
      await escribirCelular(page, CELULARES.ajeno)
      await expect(page.getByText('Tu celular no está registrado. Pídelo en la caja.')).toBeVisible()
      await revisarPantalla(page)

      // Sesión vencida al recargar: había una sesión abierta y la API ya no la reconoce.
      await entrarComoAna(page)
      api.sesion = null
      await page.reload()
      await expect(page.getByText('Tu sesión venció.')).toBeVisible()

      // Con sesión viva, /residente/entrar lleva a Inicio.
      await entrarComoAna(page)
      await page.goto('/residente/entrar')
      await expect(page.getByRole('heading', { level: 1, name: 'Hola, Ana' })).toBeVisible()
      // Que Inicio termine de cargar antes de vencer la sesión (si no, el 401 llega por inicio o adeudo, no por tickets).
      await expect(page.getByRole('list', { name: 'Tus TAGs' })).toBeVisible()
      await expect(page.getByRole('region', { name: 'Lo que debes' })).toBeVisible()

      // Vence sin recargar: un 401 en una llamada de datos (tickets) lleva a "Tu sesión venció".
      api.sesion = null
      await page.getByRole('navigation', { name: 'Secciones' }).getByRole('link', { name: 'Tickets' }).click()
      await expect(page.getByText('Tu sesión venció.')).toBeVisible()
      await expect(page).toHaveURL(/\/residente\/entrar$/)
      expect(api.llamadas.filter((l) => l.ruta === '/tickets').length).toBeGreaterThan(0)

      // Vence sin recargar con dos 401 en paralelo (Inicio pide inicio y adeudo): el aviso no se apaga.
      await entrarComoAna(page)
      await page.getByRole('navigation', { name: 'Secciones' }).getByRole('link', { name: 'Perfil' }).click()
      await expect(page.getByRole('heading', { level: 1, name: 'Perfil' })).toBeVisible()
      await expect(page.getByText('Tus datos')).toBeVisible()
      api.sesion = null
      await page.getByRole('navigation', { name: 'Secciones' }).getByRole('link', { name: 'Inicio' }).click()
      await expect(page).toHaveURL(/\/residente\/entrar$/)
      expect(api.llamadas.filter((l) => l.ruta === '/inicio' || l.ruta === '/adeudo').length).toBeGreaterThanOrEqual(2)
      await expect(page.getByText('Tu sesión venció.')).toBeVisible()
      await page.waitForTimeout(500) // que lleguen las dos respuestas
      await expect(page.getByText('Tu sesión venció.')).toBeVisible()
      await expect(page.getByLabel('Celular')).toHaveValue(CELULARES.ana)
      await revisarPantalla(page)

      // El mismo celular en dos fichas.
      await escribirCelular(page, CELULARES.dos)
      await page.getByLabel('Contraseña', { exact: true }).fill(CONTRASENA_R)
      await page.getByRole('button', { name: 'Entrar', exact: true }).click()
      await expect(page.getByRole('heading', { level: 1, name: 'Elige qué ver' })).toBeVisible()
      await revisarPantalla(page)
      api.fallarAdeudo = true
      await page.getByRole('button', { name: /Demo Sur · Unidad SR-210/ }).click()
      await expect(page.getByRole('heading', { level: 1, name: 'Hola, Ana' })).toBeVisible()
      // Falla el adeudo: los TAGs siguen y "Reintentar" lo recupera.
      await expect(page.getByText('No pudimos cargar lo que debes. Revisa tu conexión y reintenta.')).toBeVisible()
      await expect(page.getByRole('list', { name: 'Tus TAGs' }).getByRole('listitem')).toHaveCount(4)
      await page.getByRole('button', { name: 'Reintentar' }).click()
      await expect(page.getByRole('region', { name: 'Lo que debes' })).toBeVisible()
    })
  })
}

test('la sesión del panel y la del residente no se mezclan', async ({ page }) => {
  const api = new ResidenteFalso()
  await api.instalar(page)
  // Un 401 del panel (sin sesión de personal) no toca al residente, y el residente nunca llama a la sesión del panel.
  await page.route('**/api/v1/sesion', (r) => r.fulfill({ status: 401, contentType: 'application/json', body: JSON.stringify({ codigo: 'NO_AUTENTICADO', mensaje: 'Inicia sesión.' }) }))
  const delPanel: string[] = []
  page.on('request', (r) => {
    const p = new URL(r.url()).pathname
    if (p.startsWith('/api/') && !p.startsWith('/api/v1/residente/')) delPanel.push(p)
  })
  await entrarComoAna(page)
  await page.getByRole('navigation', { name: 'Secciones' }).getByRole('link', { name: 'Tickets' }).click()
  await expect(page.getByRole('heading', { level: 1, name: 'Mis tickets' })).toBeVisible()
  expect(delPanel).toEqual([])
  // Y el panel sigue mandando a su propio Entrar.
  await page.goto('/')
  await expect(page).toHaveURL(/\/entrar$/)
  await expect(page.getByLabel('Usuario')).toBeVisible()
})
