import AxeBuilder from '@axe-core/playwright'
import { expect, test, type Locator, type Page } from '@playwright/test'
import { ApiFalsa, CONTRASENA, fichaDeMaria } from './api-falsa'
import { CELULARES, CONTRASENA_R, ResidenteFalso } from './residente-falsa'

// Spec 031 (T-5 a T-7): acceso al portal sin código, cambiar la contraseña y restablecerla desde la caja, con la API simulada (contrato
// keyloop-api PR #125). Maquetas en docs/diseno/031/. El flujo con código lo cubren residente, avisos-whatsapp y aviso-privacidad. Solo
// local (el e2e no corre en Actions). Con CAPTURAS_031=<carpeta> guarda las capturas con los nombres de las maquetas.

const MEDIDAS = [
  ['360', { width: 360, height: 740 }],
  ['1366', { width: 1366, height: 768 }],
] as const

const NUEVA = 'Nueva-clave-9'
const RUTAS_CON_CODIGO = ['/acceso/codigo', '/acceso/verificar', '/acceso/contrasena']

async function captura(page: Page, nombre: string, completa = true) {
  const carpeta = process.env.CAPTURAS_031
  // `animations: 'disabled'` termina las transiciones de MUI: sin eso, un botón recién habilitado sale gris en la captura.
  if (carpeta) await page.screenshot({ path: `${carpeta}/${nombre}.png`, fullPage: completa, animations: 'disabled' })
}

async function revisar(page: Page) {
  await expect.poll(() => page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)).toBeLessThanOrEqual(0)
  // A media transición de un diálogo o un botón, axe mide colores mezclados.
  await page.evaluate(() => Promise.allSettled(document.getAnimations().map((x) => x.finished)))
  const r = await new AxeBuilder({ page }).analyze()
  expect(r.violations.filter((v) => v.impact === 'serious' || v.impact === 'critical'), JSON.stringify(r.violations.map((v) => `${v.id}: ${v.nodes.map((n) => n.target).join(' | ')}`))).toEqual([])
}

/** Todo lo que se toca mide 44 px o más por lado, también a 1366. Una casilla se mide por su área (el `span` de MUI), no por el input. */
async function miden44(zona: Locator) {
  const chicos = await zona.locator('button, input:not([type="checkbox"]), .MuiCheckbox-root').evaluateAll((es) =>
    es.map((e) => {
      const caja = (e.matches('input') ? e.closest('.MuiInputBase-root')! : e).getBoundingClientRect()
      return { que: e.getAttribute('aria-label') ?? e.textContent ?? e.tagName, ancho: caja.width, alto: caja.height }
    }).filter((c) => c.ancho < 44 || c.alto < 44))
  expect(chicos).toEqual([])
}

const contrasena = (page: Page) => page.getByLabel('Contraseña', { exact: true })
const repetida = (page: Page) => page.getByLabel('Repite la contraseña', { exact: true })
const terminos = (page: Page) => page.getByRole('checkbox', { name: /^Acepto los términos y condiciones/ })
const crear = (page: Page) => page.getByRole('button', { name: 'Crear contraseña y entrar' })
const titulo = (page: Page, nombre: string) => page.getByRole('heading', { level: 1, name: nombre, exact: true })

async function escribirCelular(page: Page, celular: string) {
  await page.goto('/residente/entrar')
  await page.getByLabel('Celular').fill(celular)
  await page.getByRole('button', { name: 'Continuar' }).click()
}

for (const [px, viewport] of MEDIDAS) {
  test.describe(`acceso sin código a ${px} px`, () => {
    test.use({ viewport })
    let api: ResidenteFalso
    test.beforeEach(async ({ page }) => {
      api = new ResidenteFalso()
      api.modo = 'ninguno'
      await api.instalar(page)
    })
    test.afterEach(() => {
      expect(api.llamadas.filter((l) => RUTAS_CON_CODIGO.includes(l.ruta))).toEqual([])
      expect(api.cuerposDeMas).toEqual([])
    })

    test('AC-14: primera vez, de la pantalla vacía a Inicio', async ({ page }) => {
      await page.goto('/residente/entrar')
      await page.getByLabel('Celular').fill('55 1111 2222')
      await captura(page, `01-entrar-celular-${px}`)
      await page.getByRole('button', { name: 'Continuar' }).click()
      await expect(titulo(page, 'Crea tu contraseña')).toBeVisible()
      await expect(contrasena(page)).toBeFocused()
      await expect(crear(page)).toBeDisabled()
      await revisar(page)
      await miden44(page.locator('form'))
      await captura(page, `06-crear-vacia-${px}`)

      await contrasena(page).fill(NUEVA)
      await repetida(page).fill('Nueva-cl')
      await page.getByRole('checkbox', { name: /^He leído y acepto el aviso de privacidad/ }).check()
      await expect(crear(page)).toBeDisabled() // falta la de los términos (spec 025)
      await captura(page, `11-terminos-pendiente-${px}`)
      await terminos(page).check()
      await expect(page.getByText('Las contraseñas no coinciden.')).toBeVisible()
      await crear(page).click()
      await expect(repetida(page)).toBeFocused()
      await expect(repetida(page)).toHaveAttribute('aria-invalid', 'true')
      expect(api.llamadas.some((l) => l.ruta === '/acceso/crear')).toBe(false)
      await revisar(page)
      await captura(page, `08-crear-no-coinciden-${px}`)

      await repetida(page).fill(NUEVA)
      await expect(page.getByText('Las contraseñas no coinciden.')).toHaveCount(0)
      await page.getByRole('button', { name: 'Mostrar la contraseña repetida' }).click()
      await expect(repetida(page)).toHaveAttribute('type', 'text')
      await expect(contrasena(page)).toHaveAttribute('type', 'password')
      await page.getByRole('button', { name: 'Ocultar la contraseña repetida' }).click()
      await captura(page, `07-crear-lista-${px}`)
      await crear(page).click()
      await expect(titulo(page, 'Hola, Ana')).toBeVisible()
      expect(api.llamadas.find((l) => l.ruta === '/acceso/crear')?.cuerpo).toEqual({ celular: CELULARES.nuevo, contrasena: NUEVA, avisoPrivacidad: api.avisoVigente, terminos: api.terminosCondiciones })
      expect(await page.evaluate(() => JSON.stringify([{ ...localStorage }, { ...sessionStorage }]))).not.toContain(NUEVA)
    })

    test('spec 055: el tope por red de hasta 24 horas no se dice en minutos ni con cuenta regresiva, ni al escribir el celular ni al crear', async ({ page }) => {
      const tope: [number, string, string, object] = [429, 'DEMASIADOS_INTENTOS', 'Demasiados intentos. Espera 1440 minutos.', { detalles: { reintentarEnSegundos: 86_400 } }]
      const dice = async () => {
        await expect(page.getByRole('alert')).toHaveText('Demasiados intentos.Intenta de nuevo más tarde o pide ayuda en la caja.')
        await expect(page.locator('main')).not.toContainText(/1440|minutos|\d{1,2}:\d{2}/)
        await revisar(page)
      }
      api.fallas.set('POST /acceso/celular', tope)
      await page.goto('/residente/entrar')
      await page.getByLabel('Celular').fill(CELULARES.nuevo)
      await page.getByRole('button', { name: 'Continuar' }).click()
      await dice()
      await captura(page, `055-celular-tope-${px}`)
      // Puede volver a intentar, por ejemplo con sus datos en vez del WiFi.
      await page.getByRole('button', { name: 'Continuar' }).click()
      await expect(titulo(page, 'Crea tu contraseña')).toBeVisible()
      await contrasena(page).fill(NUEVA)
      await repetida(page).fill(NUEVA)
      await page.getByRole('checkbox', { name: /^He leído y acepto/ }).check()
      await terminos(page).check()
      api.fallas.set('POST /acceso/crear', tope)
      await crear(page).click()
      await dice()
      await captura(page, `055-crear-tope-${px}`)
      await expect(crear(page)).toBeEnabled()
      await expect(contrasena(page)).toHaveValue(NUEVA)
      await crear(page).click()
      await expect(titulo(page, 'Hola, Ana')).toBeVisible()
    })

    test('AC-14: demasiados intentos al crear, y la cuenta que ya existe', async ({ page }) => {
      await escribirCelular(page, CELULARES.nuevo)
      await contrasena(page).fill(NUEVA)
      await repetida(page).fill(NUEVA)
      await page.getByRole('checkbox', { name: /^He leído y acepto/ }).check()
      await terminos(page).check()
      api.fallas.set('POST /acceso/crear', [429, 'DEMASIADOS_INTENTOS', 'Demasiados intentos. Espera unos minutos.', { detalles: { reintentarEnSegundos: 5 } }])
      await crear(page).click()
      await expect(page.getByRole('alert')).toContainText(/Demasiados intentos\.\s*Podrás intentar de nuevo a las \d{2}:\d{2}\./)
      await expect(crear(page)).toBeDisabled()
      await captura(page, `10-crear-limite-${px}`)
      await expect(crear(page)).toBeEnabled({ timeout: 10_000 })
      await expect(contrasena(page)).toHaveValue(NUEVA)

      api.conContrasena.add(CELULARES.nuevo) // alguien la creó mientras tanto
      await crear(page).click()
      await expect(titulo(page, 'Escribe tu contraseña')).toBeVisible()
      await expect(page.getByRole('status').filter({ hasText: 'Este celular ya tiene cuenta.' })).toContainText('Entra con tu contraseña.')
      await expect(contrasena(page)).toHaveValue('')
      await expect(contrasena(page)).toBeFocused()
      expect(api.llamadas.some((l) => l.ruta === '/sesion')).toBe(false)
      await revisar(page)
      await captura(page, `09-crear-ya-existe-${px}`)
    })

    test('AC-14: celular no registrado', async ({ page }) => {
      await escribirCelular(page, CELULARES.ajeno)
      await expect(page.getByText('Tu celular no está registrado. Pídelo en la caja.')).toBeVisible()
      await captura(page, `05-no-registrado-${px}`)
    })

    test('AC-15: contraseña con la ayuda de la caja, incorrecta y demasiados intentos', async ({ page }) => {
      await escribirCelular(page, CELULARES.ana)
      await expect(titulo(page, 'Escribe tu contraseña')).toBeVisible()
      await expect(page.getByText('¿La olvidaste o no la creaste tú?')).toBeVisible()
      await expect(page.getByText('Pide en la caja de tu privada que la restablezcan.')).toBeVisible()
      await expect(page.getByRole('button', { name: /Olvidé/ })).toHaveCount(0)
      await revisar(page)
      await miden44(page.locator('form'))
      await captura(page, `02-entrar-contrasena-${px}`)

      await contrasena(page).fill('otra-cosa-1')
      await page.getByRole('button', { name: 'Entrar', exact: true }).click()
      await expect(page.getByRole('alert')).toHaveText('La contraseña no es correcta. Revísala.')
      await expect(contrasena(page)).toBeFocused()
      await revisar(page)
      await captura(page, `03-contrasena-incorrecta-${px}`)

      api.fallas.set('POST /sesion', [429, 'DEMASIADOS_INTENTOS', 'Demasiados intentos. Espera o recupera tu contraseña.', { detalles: { reintentarEnSegundos: 900 } }])
      await page.getByRole('button', { name: 'Entrar', exact: true }).click()
      await expect(page.getByText(/Podrás intentar de nuevo a las \d{2}:\d{2}\./)).toBeVisible()
      await expect(page.getByText(/recupera tu contraseña/)).toHaveCount(0)
      await expect(page.getByRole('button', { name: 'Entrar', exact: true })).toBeDisabled()
      await captura(page, `04-contrasena-limite-${px}`)

      // «Cambiar» y «Continuar»: quien fue restablecido en la caja llega a crearla.
      api.conContrasena.delete(CELULARES.ana)
      await page.getByRole('button', { name: 'Cambiar' }).click()
      await expect(page.getByLabel('Celular')).toBeFocused()
      await page.getByRole('button', { name: 'Continuar' }).click()
      await expect(titulo(page, 'Crea tu contraseña')).toBeVisible()
    })

    test('AC-16 y AC-17: cambiar la contraseña desde el Perfil', async ({ page }) => {
      await escribirCelular(page, CELULARES.ana)
      await contrasena(page).fill(CONTRASENA_R)
      await page.getByRole('button', { name: 'Entrar', exact: true }).click()
      await expect(titulo(page, 'Hola, Ana')).toBeVisible()
      await page.getByRole('navigation', { name: 'Secciones' }).getByRole('link', { name: 'Perfil' }).click()
      await page.getByRole('link', { name: 'Cambiar contraseña' }).click()
      await expect(page).toHaveURL(/\/residente\/perfil\/contrasena$/)
      await expect(titulo(page, 'Cambiar contraseña')).toBeVisible()
      const actual = page.getByLabel('Contraseña actual', { exact: true })
      const guardar = page.getByRole('button', { name: 'Guardar contraseña' })
      await expect(actual).toBeFocused()
      await expect(guardar).toBeDisabled()
      await revisar(page)
      await miden44(page.getByRole('main'))
      await captura(page, `12-perfil-contrasena-${px}`)

      await actual.fill('otra-cosa-1')
      await page.getByLabel('Contraseña nueva', { exact: true }).fill(NUEVA)
      await page.getByLabel('Repite la contraseña nueva', { exact: true }).fill(NUEVA)
      await guardar.click()
      await expect(page.getByRole('alert')).toHaveText('La contraseña actual no es correcta.')
      await expect(actual).toBeFocused()
      await expect(page).toHaveURL(/\/residente\/perfil\/contrasena$/)
      await revisar(page)
      await captura(page, `13-perfil-actual-incorrecta-${px}`)

      api.fallas.set('POST /cuenta/contrasena', [429, 'DEMASIADOS_INTENTOS', 'Demasiados intentos.', { detalles: { reintentarEnSegundos: 3 } }])
      await actual.fill(CONTRASENA_R)
      await guardar.click()
      await expect(page.getByText(/Podrás intentar de nuevo a las \d{2}:\d{2}\./)).toBeVisible()
      await expect(guardar).toBeDisabled()
      await captura(page, `14-perfil-limite-${px}`)
      await expect(guardar).toBeEnabled({ timeout: 10_000 })
      await guardar.click()
      await expect(page).toHaveURL(/\/residente\/perfil$/)
      await expect(page.getByText('Contraseña cambiada.')).toBeVisible()
      await expect(page.getByText('Tus datos')).toBeVisible()
      await captura(page, `15-perfil-guardada-${px}`, false)

      await page.getByRole('button', { name: 'Eliminar mi cuenta' }).click()
      const dialogo = page.getByRole('dialog', { name: 'Eliminar mi cuenta' })
      await expect(dialogo).toContainText('Para volver a entrar, tendrás que activar tu cuenta otra vez.')
      await expect(dialogo).not.toContainText(/código/)
      await captura(page, `16-perfil-eliminar-${px}`, false)
      await dialogo.getByRole('button', { name: 'Cancelar' }).click()

      // La sesión sigue; al salir, solo entra la nueva.
      await page.getByRole('button', { name: 'Salir' }).click()
      await page.getByRole('button', { name: 'Continuar' }).click()
      await contrasena(page).fill(NUEVA)
      await page.getByRole('button', { name: 'Entrar', exact: true }).click()
      await expect(titulo(page, 'Hola, Ana')).toBeVisible()
    })
  })

  test.describe(`AC-18: el portal en la ficha a ${px} px`, () => {
    test.use({ viewport })

    async function abrirFicha(page: Page, usuario: string, portal: { activadoEn: string | null } | undefined) {
      const api = new ApiFalsa()
      const ficha = { ...fichaDeMaria(), nombre: 'Mariana Robles Ibarra', celular: '8187654321', ...(portal ? { portal } : {}) }
      api.titulares.set('maria', ficha)
      await api.instalar(page)
      await page.goto('/entrar')
      await page.getByLabel('Usuario').fill(usuario)
      await page.getByLabel('Contraseña').fill(CONTRASENA)
      await page.getByRole('button', { name: /^Entrar/ }).click()
      if (usuario === 'admin.demo') await page.getByRole('button', { name: /^Entrar a/ }).click()
      await expect(page).toHaveURL('/')
      await page.goto('/titular/maria')
      return { api, datos: page.getByRole('region', { name: 'Datos' }) }
    }
    const ACTIVADO = { activadoEn: '2026-12-04T01:21:00.000Z' }

    test('la caja identifica al titular, restablece y la fila pasa a «Sin activar»', async ({ page }) => {
      const { api, datos } = await abrirFicha(page, 'caja.norte', ACTIVADO)
      await expect(datos.getByText('Activado el 3 dic 2026, 19:21')).toBeVisible()
      const abrir = datos.getByRole('button', { name: 'Restablecer contraseña' })
      expect((await abrir.boundingBox())!.height).toBeGreaterThanOrEqual(44)
      await revisar(page)
      await datos.scrollIntoViewIfNeeded()
      await captura(page, `17-ficha-activado-${px}`)

      await abrir.click()
      const dialogo = page.getByRole('dialog', { name: 'Restablecer contraseña del portal' })
      const restablecer = dialogo.getByRole('button', { name: 'Restablecer', exact: true })
      await expect(dialogo.getByRole('button', { name: 'Cancelar' })).toBeFocused()
      await expect(restablecer).toBeDisabled()
      await revisar(page)
      await miden44(dialogo)
      await captura(page, `19-ficha-restablecer-${px}`, false)
      await dialogo.getByRole('checkbox', { name: 'Ya identifiqué a Mariana Robles Ibarra' }).check()
      await expect(restablecer).toBeEnabled()
      await captura(page, `20-ficha-restablecer-listo-${px}`, false)

      api.fallaPortal = { estado: 500, cuerpo: { codigo: 'ERROR', mensaje: 'Algo salió mal. Reintenta.' } }
      await restablecer.click()
      await expect(dialogo.getByRole('alert')).toHaveText('Algo salió mal. Reintenta.')
      await captura(page, `21-ficha-restablecer-error-${px}`, false)

      api.fallaPortal = null
      await restablecer.click()
      await expect(dialogo).toHaveCount(0)
      await expect(datos.getByText('Sin activar')).toBeVisible()
      await expect(page.getByText('Contraseña restablecida. Pídele que cree la nueva ahora.')).toBeVisible()
      await expect(page.getByRole('heading', { name: 'Datos', exact: true })).toBeFocused()
      await expect(datos.getByRole('button', { name: 'Restablecer contraseña' })).toHaveCount(0)
      await captura(page, `22-ficha-restablecida-${px}`, false)
      expect(api.portalesRestablecidos).toEqual(['maria', 'maria'])
    })

    test('supervisor y administrador también; sin activar no hay botón y sin `portal` no hay fila', async ({ page }) => {
      for (const usuario of ['super.norte', 'admin.demo']) {
        const { datos } = await abrirFicha(page, usuario, ACTIVADO)
        await expect(datos.getByRole('button', { name: 'Restablecer contraseña' })).toBeVisible()
        await page.unrouteAll()
      }
      const sin = await abrirFicha(page, 'caja.norte', { activadoEn: null })
      await expect(sin.datos.getByText('Se activa cuando entra con su celular y crea su contraseña.')).toBeVisible()
      await expect(sin.datos.getByRole('button', { name: 'Restablecer contraseña' })).toHaveCount(0)
      await captura(page, `18-ficha-sin-activar-${px}`)
      await page.unrouteAll()
      const nada = await abrirFicha(page, 'caja.norte', undefined)
      await expect(nada.datos.getByText('Teléfono')).toBeVisible()
      await expect(nada.datos.getByText('Portal')).toHaveCount(0)
    })
  })
}

test('con código, `acceso/crear` no existe y la pantalla de la contraseña sigue igual', async ({ page }) => {
  const api = new ResidenteFalso()
  await api.instalar(page)
  await escribirCelular(page, CELULARES.ana)
  await expect(page.getByRole('button', { name: 'Olvidé mi contraseña' })).toBeVisible()
  await expect(page.getByText('¿La olvidaste o no la creaste tú?')).toHaveCount(0)
  await escribirCelular(page, CELULARES.nuevo)
  await expect(titulo(page, 'Activa tu cuenta')).toBeVisible()
  expect(api.llamadas.some((l) => l.ruta === '/acceso/crear')).toBe(false)
})
