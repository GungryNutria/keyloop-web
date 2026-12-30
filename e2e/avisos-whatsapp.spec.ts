import AxeBuilder from '@axe-core/playwright'
import { expect, test, type Page } from '@playwright/test'
import { ApiFalsa, CONTRASENA, fichaDeMaria } from './api-falsa'
import { CELULARES, CODIGO, CONTRASENA_R, ResidenteFalso } from './residente-falsa'
import { quieto } from './quieto'

// Spec 021 (T-5): avisos de pago por WhatsApp en la web, con la API simulada (contrato keyloop-api@5ca2e5b). Datos ficticios de las
// maquetas de docs/diseno/021/: Demo Norte, día 15, 9 días para pagar, periodo dic 2026. Solo local (el e2e no corre en Actions).
// Con CAPTURAS_021=<carpeta> guarda las capturas con los nombres de las maquetas.

const MEDIDAS = { compu: { width: 1366, height: 768 }, tableta: { width: 768, height: 1024 }, celular: { width: 360, height: 740 } } as const

async function entrar(page: Page, usuario: string, preparar?: (api: ApiFalsa) => void) {
  const api = new ApiFalsa()
  api.hoyPrivada = '2026-12-17'
  api.cobranza = { mesesGracia: 0, diasAviso: 7, diaInicioPeriodo: 15, diasParaPagar: 9 }
  preparar?.(api)
  await api.instalar(page)
  await page.goto('/entrar')
  await page.getByLabel('Usuario').fill(usuario)
  await page.getByLabel('Contraseña').fill(CONTRASENA)
  await page.getByRole('button', { name: /^Entrar/ }).click()
  if (usuario === 'admin.demo') await page.getByRole('button', { name: /^Entrar a/ }).click()
  await expect(page).toHaveURL('/')
  return api
}

async function sinViolacionesGraves(page: Page) {
  await quieto(page)
  const r = await new AxeBuilder({ page }).analyze()
  expect(r.violations.filter((v) => v.impact === 'serious' || v.impact === 'critical'), JSON.stringify(r.violations.map((v) => v.id))).toEqual([])
}

async function sinScrollHorizontal(page: Page) {
  await expect.poll(() => page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)).toBeLessThanOrEqual(0)
}

async function captura(page: Page, nombre: string, completa = false) {
  const carpeta = process.env.CAPTURAS_021
  if (carpeta) await page.screenshot({ path: `${carpeta}/${nombre}.png`, fullPage: completa })
}

const tarjeta = (page: Page) => page.getByRole('region', { name: 'Avisos por WhatsApp' })
const datos = (page: Page) => page.getByRole('region', { name: 'Datos' })
const interruptorFicha = (page: Page) => datos(page).getByRole('switch', { name: 'Avisos por WhatsApp' })

test.describe('Configuración › Cobranza: tarjeta Avisos por WhatsApp (D-2, D-3)', () => {
  test('ejemplo con el periodo en curso; encender el segundo aviso pide confirmar y manda solo lo que cambió', async ({ page }) => {
    const api = await entrar(page, 'admin.demo', (a) => { a.recordatorios.recordatoriosActivos = true })
    await page.goto('/configuracion/cobranza')
    await expect(tarjeta(page)).toBeVisible()
    await expect(tarjeta(page).getByRole('switch', { name: 'Enviar avisos' })).toBeChecked()
    await expect(tarjeta(page)).toContainText('Ejemplo con dic 2026, que vence el mar 15 dic: el primer aviso sale el sáb 12 dic a las 9:00, 3 días antes, a quien tenga un TAG o la casa que vence ese periodo.')
    await expect(tarjeta(page)).toContainText('Con 9 días para pagar, su último día es el jue 24 dic. Sin segundo aviso: después del primero ya no se le escribe.')
    // Sin cambios no hay «Revisar cambio» en la tarjeta (el de Cobranza sigue siendo el único de la pantalla).
    await expect(tarjeta(page).getByRole('button', { name: 'Revisar cambio' })).toHaveCount(0)
    await expect(tarjeta(page).getByRole('spinbutton', { name: 'Días antes del último día para pagar' })).toBeDisabled()
    await tarjeta(page).scrollIntoViewIfNeeded()
    await captura(page, '01-config-avisos-1366')

    await tarjeta(page).getByRole('switch', { name: 'Segundo aviso, antes del último día para pagar' }).check()
    const plazo = tarjeta(page).getByRole('spinbutton', { name: 'Días antes del último día para pagar' })
    await plazo.fill('10')
    await expect(tarjeta(page)).toContainText('Escribe de 1 a 9 días.')
    await expect(tarjeta(page).getByRole('button', { name: 'Revisar cambio' })).toHaveCount(0)
    await plazo.fill('3')
    await expect(tarjeta(page)).toContainText('Quien siga sin pagar recibe el segundo aviso el lun 21 dic a las 9:00, 3 días antes.')
    await tarjeta(page).getByRole('button', { name: 'Revisar cambio' }).click()
    const confirmar = page.getByRole('region', { name: 'Confirmar 2 cambios' })
    await expect(confirmar).toContainText('Segundo aviso')
    await expect(confirmar).toContainText('de apagado a encendido')
    await expect(confirmar).toContainText('de 2 a 3')
    await expect(confirmar).toContainText('Empieza en la próxima corrida. Los avisos que ya se enviaron no se repiten. Solo cambia esta privada.')
    await sinViolacionesGraves(page)
    await confirmar.scrollIntoViewIfNeeded()
    await captura(page, '02-config-segundo-aviso-1366')
    await confirmar.getByRole('button', { name: /^Confirmar/ }).click()
    await expect(confirmar).toHaveCount(0)
    expect(api.parchesConfig).toEqual([{ avisoPlazoActivo: true, avisoPlazoDias: 3 }])
    await expect(page.getByText('Avisos por WhatsApp guardados. Solo cambia esta privada.')).toBeVisible()
  })

  test('la hora cambia el ejemplo y el texto de los avisos se ve en un diálogo de solo lectura', async ({ page }) => {
    const api = await entrar(page, 'admin.demo', (a) => { a.recordatorios = { ...a.recordatorios, recordatoriosActivos: true, avisoPlazoActivo: true } })
    await page.goto('/configuracion/cobranza')
    await tarjeta(page).getByRole('combobox', { name: 'Hora de envío' }).click()
    await page.getByRole('option', { name: '18:00' }).click()
    await expect(tarjeta(page)).toContainText('sáb 12 dic a las 18:00')
    await expect(tarjeta(page)).toContainText('mar 22 dic a las 18:00, 2 días antes.')
    await tarjeta(page).getByRole('button', { name: 'Ver el texto de los avisos' }).click()
    const dialogo = page.getByRole('dialog', { name: 'Texto de los avisos' })
    await expect(dialogo.getByRole('region', { name: 'Aviso de vencimiento' })).toContainText('Aviso de pago · Demo Norte')
    await expect(dialogo.getByRole('region', { name: 'Aviso de vencimiento' })).toContainText('Tu pago vence el 15 dic 2026.')
    await expect(dialogo.getByRole('region', { name: 'Aviso de último día' })).toContainText('Tu último día para pagar es el 24 dic 2026.')
    // Decisión 2 del Chief (2026-12-19).
    await expect(dialogo.getByText('Paga en la caja de tu privada.')).toHaveCount(2)
    await expect(dialogo.getByRole('textbox')).toHaveCount(0)
    await sinViolacionesGraves(page)
    await captura(page, '04-texto-avisos-1366')
    await dialogo.getByRole('button', { name: 'Cerrar', exact: true }).click()
    await expect(dialogo).toHaveCount(0)
    expect(api.parchesConfig).toEqual([])
  })

  test('sin WhatsApp en el servidor: todo deshabilitado, el interruptor apagado aunque esté guardado encendido', async ({ page }) => {
    await page.setViewportSize(MEDIDAS.tableta)
    await entrar(page, 'admin.demo', (a) => { a.recordatorios.recordatoriosActivos = true; a.recordatoriosDisponibles = false })
    await page.goto('/configuracion/cobranza')
    await expect(tarjeta(page).getByRole('note')).toContainText('WhatsApp todavía no está listo en este servidor.')
    await expect(tarjeta(page).getByRole('switch', { name: 'Enviar avisos' })).not.toBeChecked()
    await expect(tarjeta(page).getByRole('switch', { name: 'Enviar avisos' })).toBeDisabled()
    await expect(tarjeta(page).getByRole('spinbutton', { name: 'Avisar días antes del vencimiento' })).toBeDisabled()
    await expect(tarjeta(page).getByRole('button', { name: 'Ver el texto de los avisos' })).toBeEnabled()
    await sinScrollHorizontal(page)
    await sinViolacionesGraves(page)
    await tarjeta(page).scrollIntoViewIfNeeded()
    await captura(page, '03-config-no-disponible-768')
  })
})

test.describe('Ficha: consentimiento de avisos (D-4)', () => {
  const conCelular = (cambios: Record<string, unknown> = {}) => (api: ApiFalsa) => { api.titulares.set('maria', { ...fichaDeMaria(), celular: '8187654321', ...cambios }) }

  test('cajero: encender pide confirmar que dijo que sí; apagar no pide nada', async ({ page }) => {
    const api = await entrar(page, 'caja.norte', conCelular())
    await page.goto('/titular/maria')
    await expect(interruptorFicha(page)).not.toBeChecked()
    await expect(datos(page)).toContainText('Pregúntale si quiere avisos de pago cuando empiecen.')
    await interruptorFicha(page).click()
    const dialogo = page.getByRole('dialog', { name: '¿Acepta avisos por WhatsApp?' })
    await expect(dialogo).toContainText('«Todavía no enviamos avisos. Cuando empiecen, ¿quieres que te mandemos uno por WhatsApp, al 81 8765 4321, antes de que venza tu pago?»')
    await expect(dialogo.getByRole('button', { name: 'Cancelar' })).toBeFocused()
    await sinViolacionesGraves(page)
    await captura(page, '06-ficha-confirmar-1366')
    await dialogo.getByRole('button', { name: 'Cancelar' }).click()
    expect(api.avisosCambiados).toEqual([])
    await expect(interruptorFicha(page)).not.toBeChecked()

    await interruptorFicha(page).click()
    await dialogo.getByRole('button', { name: 'Sí, aceptó' }).click()
    await expect(dialogo).toHaveCount(0)
    await expect(interruptorFicha(page)).toBeChecked()
    await expect(datos(page)).toContainText('Acepta')
    await expect(page.getByText('Guardamos su permiso.')).toBeVisible()
    await expect(datos(page)).toContainText('Se marcó en la caja · 2 dic 2026, 19:21')
    await captura(page, '05-ficha-acepta-1366')

    await interruptorFicha(page).click()
    await expect(page.getByText('Quitamos su permiso.')).toBeVisible()
    await expect(interruptorFicha(page)).not.toBeChecked()
    expect(api.avisosCambiados).toEqual([{ id: 'maria', cuerpo: { acepta: true } }, { id: 'maria', cuerpo: { acepta: false } }])
  })

  test('sin teléfono o con el provisional: deshabilitado, con la razón junto al interruptor', async ({ page }) => {
    await entrar(page, 'caja.norte')
    await page.goto('/titular/maria')
    await expect(interruptorFicha(page)).toBeDisabled()
    await expect(datos(page)).toContainText('Sin teléfono: regístralo con Editar para poder activarlos.')
    await datos(page).scrollIntoViewIfNeeded()
    await captura(page, '08-ficha-sin-celular-1366')
  })

  test('422 SIN_CELULAR (otra caja quitó el teléfono) muestra el mensaje de la API y relee la ficha', async ({ page }) => {
    const api = await entrar(page, 'caja.norte', conCelular())
    api.fallaAvisos = { estado: 422, cuerpo: { codigo: 'SIN_CELULAR', mensaje: 'El titular no tiene celular: captúralo antes de activar los avisos por WhatsApp.' } }
    await page.goto('/titular/maria')
    await interruptorFicha(page).click()
    const dialogo = page.getByRole('dialog', { name: '¿Acepta avisos por WhatsApp?' })
    await dialogo.getByRole('button', { name: 'Sí, aceptó' }).click()
    await expect(dialogo.getByRole('alert')).toHaveText('El titular no tiene celular: captúralo antes de activar los avisos por WhatsApp.')
    await dialogo.getByRole('button', { name: 'Cancelar' }).click()
    await expect(interruptorFicha(page)).not.toBeChecked()
  })

  test('409 TITULAR_EN_BAJA al apagar muestra el mensaje de la API', async ({ page }) => {
    const api = await entrar(page, 'caja.norte', conCelular({ avisosWhatsapp: { acepta: true, actualizadoEn: '2026-11-28T18:00:00.000Z', origen: 'portal' } }))
    api.fallaAvisos = { estado: 409, cuerpo: { codigo: 'TITULAR_EN_BAJA', mensaje: 'El titular está dado de baja: no se pueden cambiar sus avisos.' } }
    await page.goto('/titular/maria')
    await expect(datos(page)).toContainText('Lo marcó el residente en el portal · 28 nov 2026')
    await interruptorFicha(page).click()
    await expect(datos(page).getByRole('alert')).toHaveText('El titular está dado de baja: no se pueden cambiar sus avisos.')
  })

  test('visita programada no tiene la fila', async ({ page }) => {
    await entrar(page, 'caja.norte', conCelular({ tipo: 'visita_programada' }))
    await page.goto('/titular/maria')
    await expect(datos(page)).toBeVisible()
    await expect(interruptorFicha(page)).toHaveCount(0)
  })

  test('supervisor, Editar: cambiar el teléfono de quien acepta avisa que se quita la aceptación', async ({ page }) => {
    await entrar(page, 'super.norte', conCelular({ avisosWhatsapp: { acepta: true, actualizadoEn: '2026-12-03T01:21:00.000Z', origen: 'caja' } }))
    await page.goto('/titular/maria')
    await page.getByRole('button', { name: 'Editar', exact: true }).click()
    const dialogo = page.getByRole('dialog', { name: 'Editar a María Ejemplo' })
    await expect(dialogo.getByRole('status')).toHaveCount(0)
    await dialogo.getByLabel('Teléfono').fill('81 5555 0192')
    await expect(dialogo.getByRole('status')).toHaveText('Al cambiar el teléfono se quita su aceptación de avisos por WhatsApp. Después de guardar, pregúntale otra vez.')
    await captura(page, '09-editar-telefono-1366')
    await dialogo.getByRole('button', { name: 'Guardar' }).click()
    await expect(dialogo).toHaveCount(0)
    await expect(interruptorFicha(page)).not.toBeChecked()
  })

  test('a 360 px la fila cabe sin scroll horizontal', async ({ page }) => {
    await page.setViewportSize(MEDIDAS.celular)
    await entrar(page, 'caja.norte', conCelular({ avisosWhatsapp: { acepta: true, actualizadoEn: '2026-12-03T01:21:00.000Z', origen: 'caja' } }))
    await page.goto('/titular/maria')
    await expect(interruptorFicha(page)).toBeChecked()
    await sinScrollHorizontal(page)
    await datos(page).scrollIntoViewIfNeeded()
    await captura(page, '05-ficha-acepta-360')
  })
})

test.describe('Portal del residente: tarjeta Avisos del Perfil (D-7)', () => {
  for (const [nombre, viewport] of [['360', MEDIDAS.celular], ['1366', MEDIDAS.compu]] as const) {
    test(`a ${nombre} px: cambia al tocar, sin Guardar, y avisa al apagar`, async ({ page }) => {
      await page.setViewportSize(viewport)
      const api = new ResidenteFalso()
      await api.instalar(page)
      await page.goto('/residente/entrar')
      await page.getByLabel('Celular').fill('55 1234 5678')
      await page.getByRole('button', { name: 'Continuar' }).click()
      await page.getByLabel('Contraseña', { exact: true }).fill(CONTRASENA_R)
      await page.getByRole('button', { name: 'Entrar', exact: true }).click()
      await expect(page.getByRole('heading', { level: 1, name: 'Hola, Ana' })).toBeVisible()
      await page.goto('/residente/perfil')
      const avisos = page.getByRole('region', { name: 'Avisos' })
      const interruptor = avisos.getByRole('switch', { name: 'Recibir avisos de pago por WhatsApp' })
      await expect(interruptor).toBeChecked()
      await expect(avisos).toContainText('Guardamos tu permiso. Todavía no enviamos avisos.')
      await expect(avisos.getByRole('button')).toHaveCount(0)
      await sinScrollHorizontal(page)
      await sinViolacionesGraves(page)
      await captura(page, `13-perfil-avisos-${nombre}`, true)
      await interruptor.click()
      await expect(page.getByText('Listo. Quitamos tu permiso.')).toBeVisible()
      await expect(interruptor).not.toBeChecked()
      await expect(avisos).toContainText('Todavía no enviamos avisos. Puedes dejar tu permiso desde ahora.')
      expect(api.llamadas.filter((l) => l.ruta === '/avisos' && l.metodo === 'PUT').map((l) => l.cuerpo)).toEqual([{ acepta: false }])
      await captura(page, `14-perfil-sin-avisos-${nombre}`, true)
      await interruptor.click()
      await expect(page.getByText('Listo. Guardamos tu permiso.')).toBeVisible()
    })
  }
})

test.describe('Portal del residente: casilla al activar la cuenta (cambio del Chief, 2026-12-19)', () => {
  for (const [nombre, viewport] of [['360', MEDIDAS.celular], ['1366', MEDIDAS.compu]] as const) {
    test(`a ${nombre} px: llega desmarcada, no bloquea y, marcada, manda aceptaAvisos`, async ({ page }) => {
      await page.setViewportSize(viewport)
      const api = new ResidenteFalso()
      await api.instalar(page)
      await page.goto('/residente/entrar')
      await page.getByLabel('Celular').fill(CELULARES.nuevo)
      await page.getByRole('button', { name: 'Continuar' }).click()
      await page.getByLabel('Código de 6 dígitos').fill(CODIGO)
      await expect(page.getByRole('heading', { level: 1, name: 'Crea tu contraseña' })).toBeVisible()
      const casilla = page.getByRole('checkbox', { name: 'Acepto recibir notificaciones vía WhatsApp' })
      await expect(casilla).not.toBeChecked()
      await expect(casilla).toHaveAccessibleDescription('Opcional. Todavía no enviamos avisos. Si aceptas, te escribiremos cuando empiecen. Lo quitas cuando quieras en Perfil.')
      await page.getByLabel('Contraseña', { exact: true }).fill('Nueva-clave-9')
      // Spec 023: la del aviso de privacidad es la obligatoria; la de WhatsApp no bloquea.
      await page.getByRole('checkbox', { name: /^He leído y acepto el aviso de privacidad/ }).check()
      await page.getByRole('checkbox', { name: /^Acepto los términos y condiciones/ }).check()
      await expect(page.getByRole('button', { name: 'Crear contraseña y entrar' })).toBeEnabled()
      await casilla.check()
      await sinScrollHorizontal(page)
      await sinViolacionesGraves(page)
      await captura(page, `15-activar-casilla-${nombre}`, true)
      await page.getByRole('button', { name: 'Crear contraseña y entrar' }).click()
      await expect(page.getByRole('heading', { level: 1, name: 'Hola, Ana' })).toBeVisible()
      expect(api.llamadas.find((l) => l.ruta === '/acceso/contrasena')?.cuerpo).toEqual({
        celular: CELULARES.nuevo, proposito: 'activar', verificacion: 'verif-demo', contrasena: 'Nueva-clave-9', aceptaAvisos: true, avisoPrivacidad: api.avisoVigente, terminos: api.terminosCondiciones,
      })
    })
  }

  test('no sale en «Olvidé mi contraseña»', async ({ page }) => {
    const api = new ResidenteFalso()
    await api.instalar(page)
    await page.goto('/residente/entrar')
    await page.getByLabel('Celular').fill('55 1234 5678')
    await page.getByRole('button', { name: 'Continuar' }).click()
    await page.getByRole('button', { name: /Olvidé mi contraseña/ }).click()
    await page.getByLabel('Código de 6 dígitos').fill(CODIGO)
    await expect(page.getByRole('heading', { level: 1, name: 'Nueva contraseña' })).toBeVisible()
    await expect(page.getByRole('checkbox')).toHaveCount(0)
  })
})

test.describe('Caja: resumen diario de avisos (D-6, keyloop-api PR #80)', () => {
  const RESUMEN = {
    fecha: '2026-12-12',
    corrida: { iniciadaEn: '2026-12-12T15:00:00.000Z', terminadaEn: null, actualizadaEn: '2026-12-12T16:05:00.000Z' },
    enviados: 24, fallidos: 2, inciertos: 1, sinCelular: 5, noAceptan: 31,
    pendientes: [
      { titularId: 'jorge', nombre: 'Jorge Treviño Salas', celular: '••• ••• 4410', tipo: 'vence', estado: 'fallido', error: '400 (meta 131026)', intentos: 3, seReintenta: false },
      { titularId: 'lucia', nombre: 'Lucía Garza Peña', celular: '••• ••• 0937', tipo: 'plazo', estado: 'fallido', error: '400', intentos: 2, seReintenta: true },
      { titularId: 'oscar', nombre: 'Óscar Villarreal Ruiz', celular: '••• ••• 2286', tipo: 'vence', estado: 'incierto', error: 'timeout', intentos: 1, seReintenta: false },
    ],
  }
  const resumen = (page: Page) => page.getByRole('region', { name: 'Avisos por WhatsApp de hoy' })
  const encendidos = (a: ApiFalsa) => { a.recordatorios.recordatoriosActivos = true; a.resumenAvisos = RESUMEN }

  for (const [nombre, viewport] of [['1366', MEDIDAS.compu], ['768', MEDIDAS.tableta]] as const) {
    test(`supervisor a ${nombre} px: cifras, pendientes y enlaces`, async ({ page }) => {
      await page.setViewportSize(viewport)
      const avisosDeReact: string[] = []
      page.on('console', (m) => { if (m.text().includes('same key')) avisosDeReact.push(m.text()) })
      await entrar(page, 'super.norte', encendidos)
      await expect(resumen(page)).toContainText('Empezaron a salir a las 9:00 · actualizado 10:05')
      const cifras = resumen(page).getByRole('list', { name: 'Cifras de hoy' })
      for (const t of ['24Enviados', '2Fallidos', '1Sin confirmar', '5Sin celular', '31No aceptan avisos']) await expect(cifras).toContainText(t)
      await expect(resumen(page)).toContainText('El número no tiene WhatsApp.')
      await expect(resumen(page)).toContainText('2 de 3: se reintenta en la siguiente hora.')
      await expect(resumen(page)).toContainText('Último día')
      await expect(resumen(page)).toContainText('No se reintenta, para no mandarlo dos veces.')
      await expect(resumen(page)).toContainText('•••• 4410')
      // La búsqueda conserva el foco (FX-27).
      await expect(page.getByRole('combobox', { name: 'Buscar' })).toBeFocused()
      await sinScrollHorizontal(page)
      await sinViolacionesGraves(page)
      await captura(page, `11-caja-resumen-${nombre}`, true)
      expect(avisosDeReact).toEqual([])
      await resumen(page).getByRole('link', { name: 'Ver en Reportes' }).click()
      await expect(page).toHaveURL('/reportes/sin-telefono')
    })
  }

  test('sin corrida todavía: «Hoy salen a las 9:00.»', async ({ page }) => {
    await entrar(page, 'admin.demo', (a) => { a.recordatorios.recordatoriosActivos = true })
    await expect(resumen(page)).toContainText('Hoy salen a las 9:00.')
    await captura(page, '12-caja-resumen-estados-1366')
  })

  // Pide el resumen solo después de leer la configuración: se espera a esa respuesta para que «no se pidió» no dependa del tiempo.
  async function sinResumen(page: Page, usuario: string, preparar: (a: ApiFalsa) => void) {
    const pedidos: string[] = []
    page.on('request', (r) => { if (r.url().includes('/recordatorios/resumen')) pedidos.push(r.url()) })
    const config = page.waitForResponse((r) => r.url().endsWith('/api/v1/configuracion') && r.request().method() === 'GET')
    await entrar(page, usuario, preparar)
    await config
    await expect(page.getByRole('heading', { level: 1, name: 'Caja' })).toBeVisible()
    await expect(resumen(page)).toHaveCount(0)
    expect(pedidos).toEqual([])
  }

  test('cajero con los avisos ENCENDIDOS y WhatsApp listo: no lo ve ni lo pide (recordatorios.ver)', async ({ page }) => {
    await sinResumen(page, 'caja.norte', encendidos)
  })

  test('supervisor con los avisos apagados: no lo ve ni lo pide', async ({ page }) => {
    await sinResumen(page, 'super.norte', (a) => { a.resumenAvisos = RESUMEN })
  })

  test('administrador sin WhatsApp en el servidor: no lo ve ni lo pide', async ({ page }) => {
    await sinResumen(page, 'admin.demo', (a) => { encendidos(a); a.recordatoriosDisponibles = false })
  })
})
