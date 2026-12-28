/* global P */
// Maquetas de la SPEC 047 (TAGs que cambian de persona al importar): la app de hoy, sin tocar src/, con la API simulada de e2e y lo propuesto
// pintado en el DOM. Personas, TAGs, casas y archivo inventados. No es código de la app: el frontend implementa lo que dice spec/.
// Importar es de escritorio: por debajo de 600 px no abre. Los frames de 360 se toman abriéndola a 1366 y angostando la ventana, como permite
// la app, y por eso llevan arriba su aviso «Esta pantalla es para escritorio».
// Uso, con las dependencias instaladas y `npx vite --port 5196` corriendo:
//   npx rolldown docs/diseno/047/_capturar.mjs --platform node --file <temporal>/capturar.mjs && node <temporal>/capturar.mjs [filtro]
import { createRequire } from 'node:module'
import { ApiFalsa, CONTRASENA, vistaPreviaImportacion } from '../../../e2e/api-falsa.ts'

const { chromium } = createRequire(`${process.env.WEB ?? process.cwd()}/package.json`)('@playwright/test')
const URL_BASE = process.env.URL_BASE ?? 'http://localhost:5196'
const filtro = process.argv[2] ?? ''
const fallos = []

/** Lo que se pinta en el navegador encima de la app, con los colores y medidas de PanelCambios.tsx. */
function pincel() {
  const movil = () => innerWidth < 600
  const GRIS = '#4A5361'
  const LINEA = '1px solid #CBD3DE'
  const icono = (n, c = 'currentColor') => `<svg aria-hidden="true" viewBox="0 0 24 24" style="width:${n}px;height:${n}px;flex:none;fill:${c}"><path d="M12 2C6.48 2 2 6.48 2 12s4.48 10 10 10 10-4.48 10-10S17.52 2 12 2m1 15h-2v-2h2zm0-4h-2V7h2z"/></svg>`
  const f = (t) => `<strong style="font-weight:700">${t}</strong>`
  const gris = (t) => `<div style="color:${GRIS}">${t}</div>`
  const TONO = { sin: ['#FFE2CC', '#8A3B00'], duda: ['#FFF1CC', '#6B4E00'], bloqueado: ['#2B3432', '#fff'] }
  const marca = (tono, t) => `<div style="margin-top:4px"><span style="display:inline-flex;align-items:center;gap:4px;padding:0 6px;border-radius:2px;background:${TONO[tono][0]};color:${TONO[tono][1]};font-weight:700;font-size:13px;line-height:22px">${icono(14)}${t}</span></div>`
  const mono = (t) => `<span style="font-family:'Atkinson Hyperlegible Mono',monospace;font-weight:700">${t}</span>`
  const panel = (id, titulo, cuerpo) => `<section data-${id} aria-label="${titulo}" style="background:#fff;border:${LINEA};border-radius:6px;padding:16px;margin-bottom:16px;max-width:1300px;box-sizing:border-box"><h2 style="margin:0 0 12px;font-size:15px;font-weight:700">${titulo}</h2>${cuerpo}</section>`
  /** Tabla en escritorio; en angosto, una tarjeta por TAG con las mismas etiquetas. */
  const lista = (nombre, columnas, anchos, filas) => {
    if (movil()) {
      return `<ul aria-label="${nombre}" style="list-style:none;margin:12px 0 0;padding:0">${filas.map((x) => `<li style="border-top:${LINEA};padding:12px 0">${x.map((c, i) => (i === 0 ? c : `<div style="margin-top:8px"><div style="font-size:13px;color:${GRIS}">${columnas[i]}</div>${c}</div>`)).join('')}</li>`).join('')}</ul>`
    }
    return `<div role="region" aria-label="${nombre}, desplazable" tabindex="0" style="margin-top:12px;max-height:384px;overflow:auto"><table aria-label="${nombre}" style="width:100%;border-collapse:collapse;table-layout:fixed"><colgroup>${anchos.map((a) => `<col style="width:${a}%">`).join('')}</colgroup><thead><tr>${columnas.map((c) => `<th scope="col" style="text-align:left;padding:8px 12px 8px 0;border-bottom:${LINEA};position:sticky;top:0;background:#fff">${c}</th>`).join('')}</tr></thead><tbody>${filas.map((x) => `<tr>${x.map((c) => `<td style="vertical-align:top;padding:10px 12px 10px 0;border-bottom:${LINEA};overflow-wrap:anywhere">${c}</td>`).join('')}</tr>`).join('')}</tbody></table></div>`
  }
  const tag = (x) => `${mono(x.tag)}${gris(`Fila ${x.fila}`)}`
  const FICHA = { nueva: 'Se le hace su ficha', suya: 'Ya tiene ficha: va a la suya', duda: 'Se le hace ficha aparte' }
  const P = {
    movil,
    boton: (t, lleno, extra = '') => `<button type="button" style="font:inherit;font-weight:600;${lleno ? 'color:#fff;background:#385890;border:1px solid #385890' : 'color:#385890;background:#fff;border:1px solid #38589080'};border-radius:6px;min-height:${movil() ? 44 : 36}px;padding:0 16px;${extra}">${t}</button>`,
    cambian({ movidos, total, delArchivo, sinTag, muchos }) {
      const n = total
      const tanda = movil() ? 20 : 100
      movidos = movidos.slice(0, tanda)
      const aviso = muchos
        ? `<div role="note" data-muchos style="border:2px solid #B3261E;border-radius:6px;padding:10px 12px;margin-bottom:12px;display:flex;gap:10px"><span style="color:#B3261E">${icono(24)}</span><div><div style="font-weight:700;color:#B3261E">Son muchos: ${n} de los ${delArchivo} TAGs del archivo cambian de persona</div><div>Revisa que sea el Excel correcto y que los números no se hayan recorrido de renglón.</div></div></div>`
        : ''
      const resumen = sinTag ? `<div style="margin-top:8px;display:flex;align-items:center;gap:6px;font-weight:700;color:#7A4F00">${icono(20)}<span>${sinTag === 1 ? '1 persona se queda' : `${sinTag} personas se quedan`} sin TAG: ${sinTag === 1 ? 'va' : 'van'} primero.</span></div>` : ''
      const filas = movidos.map((x) => [
        tag(x),
        `${f(x.de)}${x.sinTag ? marca('sin', 'Se queda sin TAG') : gris(`Le ${x.quedan === 1 ? 'queda 1 TAG' : `quedan ${x.quedan} TAGs`}`)}`,
        `${f(x.a)}${gris(FICHA[x.ficha])}${x.ficha === 'duda' ? `${marca('duda', 'Puede ser la misma persona')}` : ''}`,
        `<div><span style="color:${GRIS}">Antes:</span> ${x.antes}</div><div><span style="color:${GRIS}">Después:</span> ${f(x.despues)}</div>`,
      ])
      const pie = n > movidos.length ? `<div style="margin-top:12px;display:flex;align-items:center;gap:12px;flex-wrap:wrap">${P.boton(`Ver ${Math.min(tanda, n - movidos.length)} más`)}<span style="color:${GRIS}">Se ven ${movidos.length} de ${n}.</span></div>` : ''
      return panel('cambian', `TAGs que cambian de persona (${n})`, `${aviso}<div>Cada TAG pasa a la persona que dice el Excel, en su propia ficha. La persona de antes conserva todos sus datos.</div><div style="margin-top:4px">${f('Los meses pagados no pasan:')} para la persona nueva cuenta lo del Excel.</div>${resumen}${lista('TAGs que cambian de persona', ['TAG', 'Lo tiene hoy', 'Pasa a', 'Pagado hasta'], [16, 29, 32, 23], filas)}${pie}`)
    },
    noSeMueven(filas) {
      return panel('quietos', `TAGs que no se mueven (${filas.length})`, `<div>Se quedan como están. Estas filas no se importan; las demás sí.</div>${lista('TAGs que no se mueven', ['TAG', 'Hoy', 'El Excel dice', 'Por qué no se mueve'], [16, 22, 20, 42], filas.map((x) => [tag(x), x.hoy, x.excel, `${f(x.porque)}<div>${x.que}</div>`]))}`)
    },
    poner(html) {
      const h = [...document.querySelectorAll('main h2')].find((x) => x.textContent.startsWith('Personas que van a cambiar'))
      h.closest('section').parentElement.insertAdjacentHTML('beforebegin', html)
    },
    errores(n) {
      const s = [...document.querySelectorAll('main h2')].find((x) => x.textContent.startsWith('Errores ('))
      const nodo = [...s.childNodes].find((x) => x.nodeType === 3 && x.data.includes('Errores')) ?? s.lastChild
      if (nodo.nodeType === 3 && s.childNodes.length > 2) { nodo.data = `Errores (${n}): estas filas no se importan`; [...s.childNodes].slice([...s.childNodes].indexOf(nodo) + 1).forEach((x) => { if (x.nodeType === 3) x.data = '' }) } else nodo.textContent = `Errores (${n}): estas filas no se importan`
      const t = [...document.querySelectorAll('main p')].find((x) => x.textContent === 'Ninguna fila trae errores.')
      t.textContent = `Las ${n} están arriba, en «TAGs que no se mueven».`
    },
    dialogo({ total, sinTag, quietos, muchos, delArchivo }) {
      const d = document.querySelector('[role="dialog"]')
      const texto = [...d.querySelectorAll('p')].find((x) => x.textContent.startsWith('Se guardan todas'))
      texto.insertAdjacentHTML('beforebegin', `<div data-conteo style="margin-bottom:12px;border:${muchos ? '2px solid #B3261E' : '1px solid #161C26'};border-radius:6px;padding:10px 12px"><div style="font-weight:700;${muchos ? 'color:#B3261E' : ''}">${total}${muchos ? ` de los ${delArchivo}` : ''} TAGs cambian de persona</div>${muchos ? '<div>Son muchos. Si no lo esperabas, vuelve y revisa el Excel.</div>' : ''}<ul style="margin:6px 0 0;padding-left:20px"><li>${sinTag} personas se quedan sin TAG.</li><li>Los meses que tenían pagados no pasan.</li>${quietos ? `<li>${quietos} TAGs no se mueven.</li>` : ''}</ul></div>`)
      const b = [...d.querySelectorAll('button')].at(-1)
      b.textContent = `Importar y mover ${total} TAGs`
    },
  }
  window.P = P
}

// ---- datos ficticios ----
const persona = (fila, nombre, campos, despues) => {
  const antes = { nombre, celular: '5555550100', razonSocial: null, claveExterna: `A-${fila}`, casa: `Calle Uno, ${100 + fila}`, correo: null, tenencia: 'propietario' }
  return { titularId: `t${fila}`, fila, reconocidoPor: 'clave', tag: null, tagAjeno: null, otraPersona: false, enBaja: false, campos, otrosDatos: [], antes, despues: { ...antes, ...despues } }
}
const MOVIDOS = [
  { tag: '10000009', fila: 9, de: 'Jorge Muestra', sinTag: true, a: 'Luisa Inventada', ficha: 'nueva', antes: 'jun 2027', despues: 'dic 2026' },
  { tag: '10000014', fila: 14, de: 'Elena Prueba', sinTag: true, a: 'Mario Ficticio', ficha: 'suya', antes: 'dic 2026', despues: 'ene 2027' },
  { tag: '10000021', fila: 21, de: 'J. Demo', quedan: 1, a: 'Julia Demo Ejemplo', ficha: 'duda', antes: 'nov 2026', despues: 'dic 2026' },
  { tag: '10000033', fila: 33, de: 'Rosa Ficticia', quedan: 2, a: 'Pablo Inventado', ficha: 'nueva', antes: 'Sin pagos', despues: 'dic 2026' },
]
const QUIETOS = [
  { tag: '10000040', fila: 40, hoy: 'Nadie. Era de José Muestra', excel: 'Clara Inventada', porque: 'Está bloqueado: perdido.', que: 'Si ya apareció, quítale el bloqueo en Inventario y vuelve a subir el archivo.' },
  { tag: '10000047', fila: 47, hoy: 'Nadie. Era de Pedro Demo', excel: 'Pedro Demo', porque: 'Se repuso con el TAG 10000052.', que: 'Importar no reactiva uno repuesto. Corrige el número en el Excel.' },
  { tag: '10000058', fila: 58, hoy: 'Ana Prueba', excel: 'Tomás Ficticio', porque: 'Ana Prueba tiene una solicitud por autorizar.', que: 'Cuando se resuelva, vuelve a subir el archivo.' },
]
const NOMBRES = ['Alba', 'Bruno', 'Celia', 'Darío', 'Eva', 'Fabián', 'Gloria', 'Hugo', 'Inés', 'Julio', 'Karla', 'Leo']
const RECIBEN = ['Mónica', 'Néstor', 'Olga', 'Pablo', 'Quetzal', 'Raúl', 'Sara', 'Tomás', 'Úrsula', 'Víctor', 'Ximena', 'Yolanda']
const APELLIDOS = ['Muestra', 'Ejemplo', 'Ficticio', 'Prueba', 'Demo', 'Inventado', 'Supuesto', 'Modelo', 'Ensayo']
const nombreDe = (i) => `${NOMBRES[i % 12]} ${APELLIDOS[Math.floor(i / 12) % 9]}`
const MUCHOS = Array.from({ length: 100 }, (_, i) => ({ tag: String(10000100 + i), fila: 101 + i, de: nombreDe(i), sinTag: true, a: `${RECIBEN[i % 12]} ${APELLIDOS[Math.floor(i / 12) % 9]}`, ficha: 'suya', antes: i % 3 ? 'dic 2026' : 'mar 2027', despues: 'dic 2026' }))
const POCOS = { movidos: MOVIDOS, total: 4, delArchivo: 312, sinTag: 2, muchos: false }
const TANTOS = { movidos: MUCHOS, total: 137, delArchivo: 312, sinTag: 128, muchos: true }

async function abrir(page, conError, muchos) {
  const api = new ApiFalsa()
  api.importacion = vistaPreviaImportacion({
    conteos: { nuevas: 6, actualizadas: muchos ? 140 : 38, sinCambios: muchos ? 166 : 268, conError, conAdvertencia: 0, conservados: 0 },
    titularesQueCambian: { total: 2, otraPersona: 0, lista: [persona(2, 'María Ejemplo', ['celular'], { celular: '5555550199' }), persona(5, 'Andrés Demo', ['casa'], { casa: 'Calle Dos, 7' })] },
  })
  await api.instalar(page)
  await page.goto(`${URL_BASE}/entrar`)
  await page.getByLabel('Usuario').fill('admin.demo')
  await page.getByLabel('Contraseña').fill(CONTRASENA)
  await page.getByRole('button', { name: /^Entrar/ }).click()
  await page.waitForURL((u) => u.pathname !== '/entrar')
  api.activa = 'norte'
  await page.goto(`${URL_BASE}/configuracion/importar`)
  await page.getByTestId('archivo-importacion').setInputFiles({ name: 'demo-norte.xlsx', mimeType: 'text/csv', buffer: Buffer.from('x') })
  await page.getByRole('heading', { name: /^Personas que van a cambiar/ }).waitFor()
}

const FRAMES = [
  ['01-cambian-de-persona', { x: POCOS }],
  ['02-no-se-mueven', { x: POCOS, quietos: true }],
  ['03-son-muchos', { x: TANTOS }],
  ['04-confirmar', { x: POCOS, quietos: true, dialogo: true }],
  ['05-confirmar-son-muchos', { x: TANTOS, dialogo: true }],
]

const navegador = await chromium.launch()
for (const ancho of [1366, 360]) {
  for (const [nombre, { x, quietos, dialogo }] of FRAMES) {
    if (filtro && !new RegExp(filtro).test(nombre)) continue
    const ctx = await navegador.newContext({ viewport: { width: 1366, height: 768 }, deviceScaleFactor: ancho === 360 ? 2 : 1, locale: 'es-MX', timezoneId: 'America/Monterrey', reducedMotion: 'reduce' })
    await ctx.addInitScript(pincel)
    const page = await ctx.newPage()
    page.on('pageerror', (e) => fallos.push(String(e)))
    try {
      await abrir(page, quietos ? QUIETOS.length : 0, x.muchos)
      if (ancho === 360) await page.setViewportSize({ width: 360, height: 740 })
      await page.waitForTimeout(400)
      await page.evaluate(([x, q]) => { P.poner(P.cambian(x) + (q ? P.noSeMueven(q) : '')); if (q) P.errores(q.length) }, [x, quietos ? QUIETOS : null])
      if (dialogo) {
        await page.getByRole('button', { name: /^Importar \d/ }).click()
        await page.getByRole('dialog').waitFor()
        await page.evaluate((d) => P.dialogo(d), { ...x, quietos: quietos ? QUIETOS.length : 0 })
      } else {
        const alto = await page.evaluate(() => {
          let e = 0
          for (let n = document.querySelector('main'); n; n = n.parentElement) e = Math.max(e, n.scrollHeight - n.clientHeight)
          return innerHeight + e
        })
        await page.setViewportSize({ width: ancho, height: Math.min(alto + 4, 9000) })
      }
      await page.waitForTimeout(250)
      const r = await page.evaluate(() => ({
        desborde: document.documentElement.scrollWidth - document.documentElement.clientWidth,
        chicos: innerWidth > 600 ? [] : [...document.querySelectorAll('[data-cambian] button, [data-quietos] button, [role="dialog"] button')].filter((b) => b.getBoundingClientRect().height < 43.5).map((b) => `${b.textContent} ${Math.round(b.getBoundingClientRect().height)}`),
      }))
      if (r.desborde > 0) fallos.push(`${nombre}-${ancho}: desborda ${r.desborde}px`)
      await page.screenshot({ path: `docs/diseno/047/${nombre}-${ancho}.png` })
      console.log('ok', nombre, ancho, r.chicos.join(' | '))
    } catch (e) {
      fallos.push(`${nombre}-${ancho}: ${String(e).slice(0, 400)}`)
    }
    await ctx.close()
  }
}
await navegador.close()
if (fallos.length > 0) {
  console.log(`FALLOS\n${fallos.join('\n')}`)
  process.exitCode = 1
}
