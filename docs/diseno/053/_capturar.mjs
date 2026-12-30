// Capturas de la SPEC 053 (corte por denominación), con `_servir.mjs` corriendo:
//   npx rolldown docs/diseno/053/_capturar.mjs --platform node --external @playwright/test --external @axe-core/playwright --file <archivo>.mjs && node <archivo>.mjs [filtro]
// Axe sin label-content-name-mismatch: ya falla hoy en «Abrir menú» (celular), ajeno a este cambio.
// Personas y cifras inventadas (Demo Norte). Hoy ficticio: mar 29 dic 2026, 21:00.
//   Saldo inicial 1,215.50 + efectivo 9,850.00 − gastos 1,325.50 − devoluciones 300.00 = esperado 9,440.00
//   Contado 9,390.00 (faltan 50.00) − retiro 7,400.00 = saldo a continuar 1,990.00; con el ajuste de +1 billete de $50, 2,040.00
import AxeBuilder from '@axe-core/playwright'
import { chromium } from '@playwright/test'
import { ApiFalsa, CONTRASENA, PERSONAS } from '../../../e2e/api-falsa.ts'

const HOY = '2026-12-29'
const AYER = '2026-12-28'
const TAMANOS = [[1366, 768], [1180, 820], [390, 844]]
const TODAS = [100000, 50000, 20000, 10000, 5000, 2000, 1000, 500, 200, 100, 50]
const des = (...v) => Object.fromEntries(TODAS.map((d, i) => [d, v[i] ?? 0]))
const suma = (x) => TODAS.reduce((t, d) => t + Number(x?.[d] || 0) * d, 0)
const CONTADO = des(2, 10, 6, 7, 5, 4, 8, 11, 8, 7, 4)
const RETIRO = des(2, 10, 2)
const AJUSTE = des(0, 0, 0, 0, 1)
const RECIBE = 'Laura Muestra'
const OBS = 'Faltan $50; se revisa mañana con la caja.'
const MOTIVO = 'Apareció un billete de $50 atrás del cajón.'
const quien = (u) => ({ id: PERSONAS[u].id, nombre: u })
const pide = (cond, msj) => { if (!cond) throw new Error(`No cuadra: ${msj}`) }
pide(suma(CONTADO) === 939000 && suma(RETIRO) === 740000 && 121550 + 985000 - 132550 - 30000 === 944000, 'las cifras de los frames')
pide(suma({ 20000: 3, 500: 50 }) === 85000, 'AC-1')

const gasto = (folio, montoCentavos, concepto, hora, usuario) => ({ id: `g${folio}`, folio, montoCentavos, concepto, autorizo: null, estado: 'registrado', registradoPor: quien(usuario), creadoEn: `${HOY}T${hora}:00.000Z`, cancelacion: null, dia: HOY })
const GASTOS = [gasto(41, 18000, 'Garrafones de agua', '15:12', 'caja.norte'), gasto(42, 64550, 'Material de limpieza', '18:05', 'caja.norte'), gasto(43, 50000, 'Reparación de la pluma', '22:40', 'super.norte')]
const GASTO_DE_AYER = { ...gasto(40, 16450, 'Focos para la caseta', '16:20', 'caja.norte'), dia: AYER, creadoEn: `${AYER}T16:20:00.000Z` }
const REEMBOLSOS = [{ id: 'r1', tipo: 'sobrante', en: `${HOY}T17:20:00.000Z`, hora: '11:20', concepto: 'Sobrante del ticket 98', titularNombre: 'María Ejemplo', autorizoPor: quien('caja.norte'), metodo: 'efectivo', montoCentavos: 30000, ticketFolios: [98], ticketFecha: AYER }]
const ANULADOS = {
  filas: [
    { hora: '11:20', usuario: quien('caja.norte'), motivo: 'Se cobraron 5 meses y solo eran 2', anulado: { ticketId: 't98', folio: 98, dia: AYER, totalCentavos: 50000, metodo: 'efectivo' }, nuevo: { ticketId: 't101', folio: 101, totalCentavos: 20000 }, diferenciaCentavos: -30000, diferenciaMetodo: 'efectivo' },
    { hora: '12:05', usuario: quien('caja.norte'), motivo: 'Faltó cobrar dos meses', anulado: { ticketId: 't99', folio: 99, dia: HOY, totalCentavos: 50000, metodo: 'tarjeta' }, nuevo: { ticketId: 't102', folio: 102, totalCentavos: 70000 }, diferenciaCentavos: 20000, diferenciaMetodo: 'tarjeta' },
  ],
  porUsuario: [{ usuario: quien('caja.norte'), veces: 2, devueltoCentavos: 30000, cobradoCentavos: 20000 }],
  total: { veces: 2, devueltoCentavos: 30000, cobradoCentavos: 20000 },
}
const VACIO = { ticketsConSaldo: [], dineroRetenido: [], movimientosPosteriores: [], efectoPosteriorCentavos: 0, saldoConMovimientosCentavos: null, ajustePendiente: null, hoy: HOY, primerCierreFecha: '2026-12-01' }
const arrastre = (centavos, desdeCierre) => ({ centavos, origen: 'arrastre', desdeCierre, diasSinCerrar: [] })
const abierto = (x = {}) => ({
  ...VACIO, fecha: HOY, estado: 'abierto', requiereSaldoInicial: false, saldoInicial: arrastre(121550, AYER), efectivoCobradoCentavos: 985000, gastosEfectivoCentavos: 132550, reembolsosEfectivoCentavos: 30000,
  reembolsos: REEMBOLSOS, anuladosSinAutorizacion: ANULADOS, esperadoCentavos: 944000, ticketsEfectivo: 14, gastosRegistrados: 3, gastosCancelados: 0, cierre: null, esUltimoCierre: false, ultimoCierreFecha: AYER, ...x,
})
const cerrado = (c = {}, x = {}) => {
  const contado = c.contadoDesglose ?? CONTADO
  const retiro = c.retiroDesglose === undefined ? RETIRO : c.retiroDesglose
  const ajuste = c.ajusteDesglose ?? null
  return abierto({
    estado: 'cerrado', esUltimoCierre: true, ultimoCierreFecha: HOY,
    cierre: {
      id: 'c29', fecha: HOY, contadoCentavos: suma(contado), diferenciaCentavos: suma(contado) - 944000, retiroBancoCentavos: suma(retiro), saldoCalculadoCentavos: suma(contado) - suma(retiro),
      ajusteSaldoCentavos: suma(ajuste), saldoAContinuarCentavos: suma(contado) - suma(retiro) + suma(ajuste), observaciones: OBS, cerradoPor: quien('super.norte'), cerradoEn: '2026-12-30T03:03:00.000Z', ajuste: null,
      contadoDesglose: contado, retiroDesglose: retiro, retiroRecibe: retiro ? RECIBE : null, ajusteDesglose: ajuste, ...c,
    }, ...x,
  })
}
const AJUSTADO = { ajusteDesglose: AJUSTE, ajuste: { motivo: MOTIVO, solicitadoPor: quien('super.norte'), autorizoPor: quien('admin.demo'), en: '2026-12-30T14:10:00.000Z' } }
// El 28, con la fórmula de antes: saldo calculado = esperado − retiro.
const DE_ANTES = {
  ...abierto(), fecha: AYER, estado: 'cerrado', saldoInicial: arrastre(98000, '2026-12-27'), efectivoCobradoCentavos: 740000, gastosEfectivoCentavos: 16450, reembolsosEfectivoCentavos: 0, reembolsos: [],
  anuladosSinAutorizacion: { filas: [], porUsuario: [], total: { veces: 0, devueltoCentavos: 0, cobradoCentavos: 0 } }, esperadoCentavos: 821550, ticketsEfectivo: 11, gastosRegistrados: 1, esUltimoCierre: true,
  cierre: { id: 'c28', fecha: AYER, contadoCentavos: 820000, diferenciaCentavos: -1550, retiroBancoCentavos: 700000, saldoCalculadoCentavos: 121550, ajusteSaldoCentavos: 0, saldoAContinuarCentavos: 121550, observaciones: 'Faltan $15.50 de cambio.', cerradoPor: quien('super.norte'), cerradoEn: '2026-12-29T03:10:00.000Z', ajuste: null },
}
const MANANA = '2026-12-30'
const DIA_30 = { ...abierto(), fecha: MANANA, hoy: MANANA, saldoInicial: arrastre(199000, HOY), efectivoCobradoCentavos: 0, gastosEfectivoCentavos: 0, reembolsosEfectivoCentavos: 0, reembolsos: [], anuladosSinAutorizacion: DE_ANTES.anuladosSinAutorizacion, esperadoCentavos: 199000, ticketsEfectivo: 0, gastosRegistrados: 0, ultimoCierreFecha: HOY }
const PRIMERO = abierto({ requiereSaldoInicial: true, saldoInicial: null, esperadoCentavos: null, ultimoCierreFecha: null, primerCierreFecha: null })
const DE_OTRO = cerrado({ contadoDesglose: des(2, 10, 6, 7, 6, 4, 8, 11, 8, 7, 4), retiroDesglose: null, observaciones: null })

// ---------- Acciones: se captura de verdad, con el teclado de la pantalla en iPad ----------
const casilla = (p, id) => p.locator(`#${id}`)
const teclear = async (p, valor) => {
  const teclado = p.getByRole('group', { name: 'Teclado para contar' })
  if (await teclado.count()) {
    for (const k of String(valor)) await teclado.getByRole('button', { name: k, exact: true }).click()
    await teclado.getByRole('button', { name: 'Siguiente' }).click()
  } else { await p.keyboard.type(String(valor)); await p.keyboard.press('Enter') }
}
const contar = async (p, x = CONTADO, hasta = 11) => { await casilla(p, 'c-100000').focus(); for (const d of TODAS.slice(0, hasta)) await teclear(p, x[d]) }
const retirar = async (p, { nombre = RECIBE, quinientos = '10' } = {}) => {
  await p.getByRole('button', { name: 'Agregar retiro' }).click()
  await p.waitForFunction(() => document.activeElement?.id === 'r-100000')
  await teclear(p, '2'); await teclear(p, quinientos); await teclear(p, '2')
  if (nombre) await p.getByLabel('Nombre de quien lo recibe').fill(nombre)
}
const observar = (p) => p.locator('#cierre-observaciones').fill(OBS)
const revisar = (p) => p.getByRole('button', { name: 'Revisar cierre' }).click()
const todo = async (p) => { await contar(p); await retirar(p); await observar(p); await revisar(p); await p.getByRole('dialog').waitFor() }
const cerrar = (p) => p.getByRole('dialog').getByRole('button', { name: 'Cerrar el día' }).click()
const ajustar = (boton) => async (p) => { await p.getByRole('button', { name: boton }).click(); await p.locator('#a-5000').fill('6'); await p.getByLabel('Motivo (obligatorio)').fill(MOTIVO) }
const sinFoco = (p) => p.evaluate(() => document.activeElement?.blur())

const CONTAR = `/corte/contar?dia=${HOY}`
// caso: [usuario, ruta, lo que da GET /cierres/dia, hacer, textos que tienen que salir, respuesta del POST /cierres]
const CASOS = {
  '01-corte-abierto-supervisor': ['super.norte', '/corte', abierto(), null, ['$9,440.00', 'Contar y cerrar el día']],
  '02-contar-vacio': ['super.norte', CONTAR, abierto(), null, ['Primero termina de contar.']],
  '03-contar-a-medias': ['super.norte', CONTAR, abierto(), async (p) => { await contar(p, CONTADO, 4); await casilla(p, 'c-1000').focus(); await teclear(p, '8') }, ['Faltan por contar: $50, $20, $5, $2, $1 y 50¢.', '6 sin contar']],
  '04-contado-con-diferencia': ['super.norte', CONTAR, abierto(), async (p) => { await contar(p); await sinFoco(p) }, ['Faltan $50.00', '$9,390.00', 'Si no, déjalo así.']],
  '05-retiro': ['super.norte', CONTAR, abierto(), async (p) => { await contar(p); await retirar(p); await observar(p); await sinFoco(p) }, ['$7,400.00', '$1,990.00']],
  '06-errores-del-retiro': ['super.norte', CONTAR, abierto(), async (p) => { await contar(p); await retirar(p, { nombre: '', quinientos: '12' }); await revisar(p) }, ['Solo hay 10', 'Escribe el nombre de quien lo recibe.', 'Escribe observaciones: el efectivo contado no coincide con el esperado.']],
  '07-confirmar': ['super.norte', CONTAR, abierto(), todo, ['Lo recibe Laura Muestra', 'Mañana arranca con $1,990.00']],
  '08-confirmar-sin-red': ['super.norte', CONTAR, abierto(), async (p) => { await todo(p); await cerrar(p); await p.getByRole('alert').waitFor() }, ['No se pudo conectar con el servidor.', 'Tu conteo sigue aquí y el día no se cerrará dos veces.', 'Reintentar'], 'red'],
  '09-ya-lo-cerro-otra-persona': ['caja.norte', CONTAR, abierto(), async (p) => { await todo(p); await cerrar(p); await p.getByText('cerró este día mientras contabas').waitFor() }, ['super.norte cerró este día mientras contabas.', 'Contaste $9,390.00 y el cierre dice $9,440.00.'], DE_OTRO],
  '10-dia-cerrado': ['super.norte', '/corte', cerrado(), null, ['Lo recibió Laura Muestra', '$1,990.00', 'Pedir ajuste de saldo']],
  '11-cierre-sin-desglose': ['super.norte', `/corte?dia=${AYER}`, { ...DE_ANTES, esUltimoCierre: false }, null, ['Sin desglose', '$1,215.50', 'Saldo calculado']],
  '12-pedir-ajuste-supervisor': ['super.norte', '/corte', cerrado(), async (p) => { await ajustar('Pedir ajuste de saldo')(p); await sinFoco(p) }, ['+$50.00', '$2,040.00', 'Cuando se autorice']],
  '13-ajustar-administrador': ['admin.demo', '/corte', cerrado(), async (p) => { await ajustar('Ajustar saldo')(p); await sinFoco(p) }, ['+$50.00', '$2,040.00', 'Aplicar ajuste']],
  '14-solicitud-del-ajuste': ['admin.demo', '/solicitudes', cerrado(), null, ['Cambia: +1 billete de $50.', '$1,990.00 → $2,040.00']],
  '15-dia-cerrado-con-ajuste': ['super.norte', '/corte', cerrado(AJUSTADO, { esUltimoCierre: true }), null, ['$2,040.00', 'Autorizó admin.demo']],
  '16-cajero-abierto': ['caja.norte', '/corte', abierto(), null, ['Contar y cerrar el día', 'Anulados y cobrados de nuevo sin autorización (2)']],
  '17-cajero-cerrado': ['caja.norte', '/corte', cerrado({ cerradoPor: quien('caja.norte') }), null, ['Cerró caja.norte', '$1,990.00']],
  '18-primer-cierre-administrador': ['admin.demo', CONTAR, PRIMERO, async (p) => { await p.getByLabel('Saldo inicial (solo en el primer cierre)').fill('1215.50'); await contar(p); await sinFoco(p) }, ['$9,440.00', 'Faltan $50.00']],
  '19-primer-cierre-cajero': ['caja.norte', '/corte', PRIMERO, null, ['lo hace un administrador']],
  '20-dia-siguiente': ['super.norte', '/corte', DIA_30, null, ['$1,990.00', 'Saldo a continuar del cierre del mar 29 dic 2026.']],
  // Solo comprobación, sin captura.
  'x-cuadra-sin-retiro': ['caja.norte', CONTAR, abierto(), async (p) => { await contar(p, DE_OTRO.cierre.contadoDesglose); await revisar(p); await p.getByRole('dialog').waitFor() }, ['Cuadra', 'Sin retiro', 'Mañana arranca con $9,440.00']],
  'x-ac1': ['super.norte', CONTAR, abierto(), async (p) => { await casilla(p, 'c-20000').focus(); await teclear(p, '3'); await casilla(p, 'c-500').focus(); await teclear(p, '50'); await p.getByRole('button', { name: 'Poner 0 en las vacías' }).click() }, ['$850.00', 'Faltan $8,590.00']],
  'x-corregir': ['super.norte', CONTAR, abierto(), async (p) => { await contar(p); await casilla(p, 'c-5000').click(); await teclear(p, '6') }, ['Cuadra', '$9,440.00']],
  'x-guardar-conteo': ['super.norte', CONTAR, abierto(), async (p) => { await contar(p, CONTADO, 3); await p.goto('/corte') }, ['Tienes un conteo sin terminar', 'Seguir contando']],
  'x-teclado-fijo': ['super.norte', CONTAR, abierto(), async (p) => { await contar(p); await retirar(p); await casilla(p, 'r-50').focus(); await teclear(p, '1') }, ['$7,400.50']],
  'x-cerrar': ['caja.norte', CONTAR, abierto(), async (p) => { await todo(p); await cerrar(p); await p.getByText('Solo lectura').waitFor() }, ['Día 29 dic 2026 cerrado. Saldo a continuar: $1,990.00.'], cerrado()],
}

const filtro = new RegExp(process.argv[2] ?? '')
const navegador = await chromium.launch()
const falla = (...x) => { console.log('FALLO', ...x); process.exitCode = 1 }
const json = (r, estado, x) => r.fulfill({ status: estado, contentType: 'application/json', body: JSON.stringify(x) })
for (const [caso, [usuario, ruta, dia, hacer, textos, post]] of Object.entries(CASOS)) {
  // Las comprobaciones también a 820 y 744 (iPad vertical).
  for (const [width, height] of caso.startsWith('x-') ? [...TAMANOS, [820, 1180], [744, 1133]] : TAMANOS) {
    const nombre = `${caso}-${width}`
    if (!filtro.test(nombre)) continue
    const movil = width === 390
    const ctx = await navegador.newContext({ baseURL: 'http://localhost:5198', viewport: { width, height }, deviceScaleFactor: movil ? 2 : 1, isMobile: width !== 1366, hasTouch: width !== 1366, locale: 'es-MX', timezoneId: 'America/Monterrey', reducedMotion: 'reduce' })
    await ctx.addInitScript((m) => { window.MAQUETA = m }, { rol: PERSONAS[usuario].rol })
    const page = await ctx.newPage()
    await page.clock.setFixedTime(new Date(dia.hoy === MANANA ? '2026-12-30T15:00:00.000Z' : '2026-12-30T03:00:00.000Z'))
    page.on('pageerror', (e) => falla(nombre, String(e).slice(0, 300)))
    try {
      const api = new ApiFalsa()
      api.hoyPrivada = dia.hoy
      api.solicitudesPendientes = caso.startsWith('14') ? 1 : 0
      api.gastos = structuredClone([GASTO_DE_AYER, ...GASTOS])
      await api.instalar(page)
      let vale = dia
      await page.route(/\/api\/v1\/cierres\/dia/, (r) => json(r, 200, vale))
      await page.route(/\/api\/v1\/cierres$/, (r) => {
        if (post === 'red') return r.abort('internetdisconnected')
        vale = post
        return post === DE_OTRO ? json(r, 409, { codigo: 'DIA_CERRADO', mensaje: 'Ese día ya está cerrado.' }) : json(r, 201, post)
      })
      if (caso.startsWith('14')) {
        await page.route(/\/api\/v1\/solicitudes(\?.*)?$/, (r) => json(r, 200, { items: [{
          id: 'sa-c29', tipo: 'cierre_ajuste', estado: 'pendiente', ticketId: null, ticketFolio: null, tagId: null, tagNumero: null, ticketEstado: null, montoCentavos: 5000, motivo: MOTIVO, descuento: null, gasto: null, suspension: null, regresos: [],
          cierreAjuste: { cierreId: 'c29', cierreFecha: HOY, saldoCalculadoCentavos: 199000, ajusteCentavos: 5000, ajusteDesglose: AJUSTE },
          solicitadaPor: quien('super.norte'), autorizable: true, resueltaPor: null, resueltaEn: null, motivoRechazo: null, creadaEn: '2026-12-30T02:52:00.000Z',
        }], total: 1, pagina: 1, tamano: 50 }))
      }
      await page.goto('/entrar')
      await page.getByLabel('Usuario').fill(usuario)
      await page.getByLabel('Contraseña').fill(CONTRASENA)
      await page.getByRole('button', { name: /^Entrar/ }).click()
      if (usuario === 'admin.demo') await page.getByRole('button', { name: 'Entrar a Demo Norte' }).click()
      await page.waitForURL('/')
      await page.goto(ruta)
      if (ruta === CONTAR) await casilla(page, 'c-100000').waitFor()
      else await page.locator('main').getByRole('heading').first().waitFor()
      await page.waitForLoadState('networkidle')
      if (hacer) await hacer(page)
      await page.waitForTimeout(500)
      const r = await page.evaluate(() => {
        const visible = (e) => e.offsetParent && e.getBoundingClientRect().height > 0
        const area = document.querySelector('[role=dialog]') ?? document.querySelector('main')
        const cuenta = document.querySelector('section[aria-label="Cuenta del corte"]')?.getBoundingClientRect()
        return {
          texto: document.body.innerText.replace(/\s+/g, ' '),
          desborde: [document.documentElement, document.querySelector('main'), ...document.querySelectorAll('[role=dialog], .MuiDialogContent-root, main section')].map((e) => e.scrollWidth - e.clientWidth).filter((d) => d > 0),
          chicos: innerWidth > 1200 ? [] : [...area.querySelectorAll('button, a, input')].filter(visible).map((b) => [b, (b.closest('.MuiInputBase-root') ?? b).getBoundingClientRect()]).filter(([, q]) => q.height < 43.5 || q.width < 43.5).map(([b, q]) => `${b.textContent.trim() || b.id} ${Math.round(q.width)}x${Math.round(q.height)}`),
          cuentaCabe: cuenta && innerWidth >= 744 ? Math.round(cuenta.bottom) <= innerHeight && cuenta.top >= 0 : undefined,
          foco: document.activeElement?.id || document.activeElement?.textContent?.slice(0, 30),
        }
      })
      const { texto, ...medidas } = r
      console.log(nombre, JSON.stringify(medidas))
      for (const t of textos) if (!texto.includes(t)) falla(nombre, 'no sale:', t)
      if (/banco/i.test(texto)) falla(nombre, 'dice «banco»')
      if (PERSONAS[usuario].rol === 'cajero' && /ajust(e|ar) (de )?saldo/i.test(texto)) falla(nombre, 'el cajero ve un ajuste')
      if (r.cuentaCabe === false) falla(nombre, 'la cuenta y el teclado no quedan a la vista')
      if (r.desborde.length) falla(nombre, 'desborde', r.desborde.join())
      const graves = (await new AxeBuilder({ page }).disableRules(['label-content-name-mismatch']).analyze()).violations.filter((v) => v.impact === 'serious' || v.impact === 'critical').map((v) => `${v.id}: ${v.nodes.map((q) => q.target).join(', ')}`)
      if (graves.length) falla(nombre, 'axe', graves.join(' | '))
      if (!caso.startsWith('x-')) {
        // Página completa: la ventana crece hasta lo que mide el contenido (o el diálogo).
        const crece = await page.evaluate(() => {
          const c = document.querySelector('.MuiDialogContent-root')
          const m = document.querySelector('main')
          return Math.max(0, c ? (c.scrollHeight - c.clientHeight ? c.scrollHeight - c.clientHeight + 40 : 0) : Math.max(document.documentElement.scrollHeight - innerHeight, m.scrollHeight - m.clientHeight))
        })
        if (crece) { await page.setViewportSize({ width, height: Math.min(height + crece, 4000) }); await page.waitForTimeout(250) }
        await page.evaluate(() => { document.querySelector('main').scrollTop = 0; window.scrollTo(0, 0) })
        await page.screenshot({ path: `docs/diseno/053/${nombre}.png` })
      }
    } catch (e) { falla(nombre, String(e).slice(0, 500)) }
    await ctx.close()
  }
}
await navegador.close()
