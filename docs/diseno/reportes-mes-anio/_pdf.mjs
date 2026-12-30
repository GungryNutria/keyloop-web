// Maqueta del PDF de Mes y de Año (SCRUM-45 T1): carta horizontal, 792 × 612 pt. La app lo dibuja con pdfkit en keyloop-api; aquí, HTML con las mismas medidas.
//   npx rolldown docs/diseno/reportes-mes-anio/_pdf.mjs --platform node --external @playwright/test --file <archivo>.mjs && node <archivo>.mjs
import { chromium } from '@playwright/test'
import { writeFileSync } from 'node:fs'
import { comprobar, PERIODOS } from './_datos.ts'
import { grafica } from './_grafica.mjs'

comprobar()
const AQUI = 'docs/diseno/reportes-mes-anio'
const MES = ['ene', 'feb', 'mar', 'abr', 'may', 'jun', 'jul', 'ago', 'sep', 'oct', 'nov', 'dic']
const LARGO = ['Enero', 'Febrero', 'Marzo', 'Abril', 'Mayo', 'Junio', 'Julio', 'Agosto', 'Septiembre', 'Octubre', 'Noviembre', 'Diciembre']
const DIAS = ['dom', 'lun', 'mar', 'mié', 'jue', 'vie', 'sáb']
const METODO = { efectivo: 'Efectivo', tarjeta: 'Tarjeta', transferencia: 'Transferencia', en_linea: 'En línea' }
const CAMPO = { efectivo: 'efectivoCentavos', tarjeta: 'tarjetaCentavos', transferencia: 'transferenciaCentavos', en_linea: 'enLineaCentavos' }
const COLOR = { efectivo: '#203860', tarjeta: '#6E86AC', transferencia: 'repeating-linear-gradient(45deg,#CBD3DE 0 3px,#4A5361 3px 4px)', en_linea: '#385890' }
const $ = (c) => `${c < 0 ? '−' : ''}$${(Math.abs(c) / 100).toLocaleString('en-US', { minimumFractionDigits: 2 })}`
const menos = (c) => $(-Math.abs(c))
const o = (c) => (c === null ? '—' : $(c))
const signo = (c) => (c > 0 ? `+${$(c)}` : $(c))
const pct = (d) => (d === null ? '—' : `${(d / 10).toFixed(1)} %`)
const fecha = (f) => `${+f.slice(8)} ${MES[+f.slice(5, 7) - 1]} ${f.slice(0, 4)}`
const dia = (f) => `${DIAS[new Date(`${f}T00:00:00Z`).getUTCDay()]} ${+f.slice(8)}`
const nDias = (n) => `${n} ${n === 1 ? 'día' : 'días'}`
const nada = (f) => !f.tickets && !f.cobradoCentavos && !f.gastosCentavos && !f.devolucionesCentavos && !f.cortes

const CSS = `@page{size:11in 8.5in;margin:0}*{box-sizing:border-box}b{font-weight:700}body{margin:0;font:8.5pt/1.25 Helvetica,Arial,sans-serif;color:#161C26;-webkit-print-color-adjust:exact}
.hoja{width:792pt;height:612pt;padding:28pt 28pt 36pt;position:relative;overflow:hidden;break-after:page;background:#fff}.hoja:last-child{break-after:auto}
header{display:flex;justify-content:space-between;border-bottom:1pt solid;padding-bottom:6pt;margin-bottom:10pt}h1{font-size:14pt;margin:0 0 2pt}header p{margin:0}.der{text-align:right}.gris{color:#4A5361}
.res{display:flex;justify-content:space-between;border:.75pt solid #CBD3DE;padding:7pt 12pt;margin-bottom:10pt}.res b{display:block;font-size:15pt;line-height:1.2;font-weight:400}.res .neto,.res .neto b{font-weight:700}
.dos{display:grid;grid-template-columns:1.35fr 1fr;gap:18pt;margin-bottom:10pt}h2{font-size:10.5pt;margin:0 0 4pt;border-bottom:1pt solid;padding-bottom:2pt}
table{width:100%;border-collapse:collapse}th{background:#F3F5F8;font-weight:700;vertical-align:bottom}td,th{text-align:right;padding:0 4pt;height:13.2pt;border-bottom:.5pt solid #CBD3DE;white-space:nowrap}td:first-child,th:first-child,.i{text-align:left}
td.i,th.i{padding-left:16pt!important}.t td{font-weight:700;border-top:1.2pt solid #161C26}.z td{color:#4A5361}.n{font-size:7.5pt;color:#4A5361;margin:4pt 0 0}.p{margin:4pt 0 0}
.m{display:inline-block;width:7pt;height:7pt;margin-right:4pt}footer{position:absolute;left:28pt;right:28pt;bottom:16pt;font-size:7.5pt;color:#4A5361;display:flex;justify-content:space-between}`

function documento(p, generado) {
  const mes = p.tipo === 'mes'
  const c = p.cortes
  const dev = p.resultados.reembolsos
  const [cobrado, gastos] = p.resultados.totalesColumna
  const periodo = mes ? `${LARGO[+p.periodo.slice(5) - 1]} ${p.periodo.slice(0, 4)}` : p.periodo
  const titulo = mes ? 'Reporte del mes' : 'Reporte del año'
  const pie = (n, de) => `<footer><span>${titulo} · ${p.privada.nombre} · ${periodo} · Generado el ${generado} por super.norte</span><span>Página ${n} de ${de}</span></footer>`
  const limite = p.datosDesde.slice(0, p.filas[0].clave.length)
  const antes = p.filas.filter((f) => f.clave < limite)
  const cabeza = `<header><div><h1>${titulo} · ${periodo}</h1><p>${p.empresa} · ${p.privada.nombre} · 1 ${mes ? '' : 'ene '}al ${fecha(p.hasta)}${p.enCurso ? ` · <b>${mes ? 'Mes' : 'Año'} en curso</b>` : ''}${c.diasSinCerrar ? ` · <b>${nDias(c.diasSinCerrar)} sin cerrar</b>` : ''}</p>${p.datosDesde > p.desde ? `<p class="gris">Datos registrados desde el ${fecha(p.datosDesde)}; no incluye lo anterior.</p>` : ''}</div><p class="der">Generado el<br><b>${generado}</b></p></header>`
  const resumen = `<div class="res"><div>Cobrado<b>${$(cobrado)}</b><span class="gris">${p.tickets.toLocaleString('en-US')} tickets</span></div><div>− Gastos<b>${$(-gastos)}</b><span class="gris">en efectivo</span></div>${dev ? `<div>− Devoluciones<b>${$(-dev.totalCentavos)}</b></div>` : ''}<div class="neto">= Neto<b>${$(p.resultados.granTotal)}</b></div></div>`
  const metodos = `<div><h2>Por forma de pago</h2><table><tr><th>Método</th><th>Cobrado</th><th>%</th><th>Gastos</th><th>Neto</th></tr>${p.resultados.filas.map((f, i) => `<tr><td><span class="m" style="background:${COLOR[f.etiqueta]}"></span>${METODO[f.etiqueta]}</td><td>${$(f.valores[0])}</td><td>${pct(p.formaDePago.segmentos[i].porcentajeDecimas)}</td><td>${f.etiqueta === 'efectivo' ? menos(f.valores[1]) : '—'}</td><td>${$(f.total)}</td></tr>`).join('')}${dev ? `<tr><td>− Devoluciones</td><td colspan="3" class="gris">${dev.porMetodo.filter((x) => x.centavos).map((x) => `${METODO[x.metodo]} ${menos(x.centavos)}`).join(' · ')}</td><td>${menos(dev.totalCentavos)}</td></tr>` : ''}<tr class="t"><td>Total</td><td>${$(cobrado)}</td><td>100.0 %</td><td>${menos(gastos)}</td><td>${$(p.resultados.granTotal)}</td></tr></table><p class="n">Todos los gastos son en efectivo.</p></div>`
  const cortes = `<div><h2>Cortes de caja</h2><table>${[['Retiros para corte', c.retiroCentavos], ['Faltantes', c.faltantesCentavos], ['Sobrantes', c.sobrantesCentavos]].map(([k, v]) => `<tr><td>${k}</td><td>${o(v)}</td></tr>`).join('')}</table><p class="p">Lo que se guardó al cerrar ${c.diasCerrados} días.${c.diasSinCerrar ? ` <b>${nDias(c.diasSinCerrar)} sin cerrar</b>; lo cobrado y los gastos sí están sumados.` : ''}</p>${c.diasConCambios ? `<p class="p"><b>${nDias(c.diasConCambios)} con cambios después del cierre</b>: ${signo(c.efectoPosteriorCentavos)} en efectivo, ya en el neto.</p>` : ''}<p class="n">Un retiro puede llevar efectivo de ${mes ? 'meses' : 'años'} anteriores: no se resta del neto.</p></div>`
  const nv = p.metodos.length + 4 + (dev ? 1 : 0)
  const vivas = (f) => [...p.metodos.map((m) => $(f[CAMPO[m]])), `<b>${$(f.cobradoCentavos)}</b>`, menos(f.gastosCentavos), ...(dev ? [menos(f.devolucionesCentavos)] : []), `<b>${$(f.netoCentavos)}</b>`, f.tickets.toLocaleString('en-US')]
  const corte = (f) => (nada(f) ? '—' : !mes ? f.cortes : f.cortes ? 'Cerrado' : f.clave === p.hoy ? 'En curso' : f.efectivoCentavos > 0 || f.gastosCentavos > 0 ? '<b>Sin cerrar</b>' : '—')
  const tr = (k, v, g, clase = '') => `<tr class="${clase}"><td>${k}</td>${v.map((x) => `<td>${x}</td>`).join('')}<td class="${mes ? 'i' : ''}">${g}</td></tr>`
  const suma = (k) => p.filas.reduce((s, f) => s + f[k], 0)
  const total = { ...Object.fromEntries([...Object.values(CAMPO), 'gastosCentavos', 'devolucionesCentavos'].map((k) => [k, suma(k)])), cobradoCentavos: cobrado, netoCentavos: p.resultados.granTotal, tickets: p.tickets }
  const tabla = `<h2>${mes ? `Día por día · ${periodo}` : 'Mes por mes'}</h2><table><tr><th>${mes ? 'Día' : 'Mes'}</th>${[...p.metodos.map((m) => METODO[m]), 'Cobrado', 'Gastos', ...(dev ? ['Devoluciones'] : []), 'Neto', 'Tickets'].map((k) => `<th>${k}</th>`).join('')}<th class="${mes ? 'i' : ''}">${mes ? 'Corte' : 'Días cerrados'}</th></tr>
${antes.length ? tr(mes ? `1 al ${antes.length}` : `${LARGO[0]} a ${LARGO[antes.length - 1].toLowerCase()}`, Array(nv).fill('—'), '—', 'z') : ''}
${p.filas.slice(antes.length).map((f) => tr(mes ? dia(f.clave) : LARGO[+f.clave.slice(5) - 1], nada(f) ? Array(nv).fill('—') : vivas(f), corte(f), nada(f) ? 'z' : '')).join('')}${tr('Total', vivas(total), mes ? `${c.diasCerrados} cerrados` : c.diasCerrados, 't')}</table>
<p class="n">Estas cifras se calcularon al generar este PDF. «—» es que no hubo movimientos.</p>`
  const chart = `<div><h2>Cobrado por día y forma de pago</h2>${grafica(p, { ancho: 981, alto: 200, letra: 11, nombre: 'Cobrado por día y forma de pago' })}<p class="n">De abajo hacia arriba: ${p.metodos.map((m) => METODO[m].toLowerCase()).join(', ')}. Domingos con fondo gris.</p></div>`
  const hojas = mes ? [cabeza + resumen + `<div class="dos">${metodos}${cortes}</div>` + chart, tabla] : [cabeza + resumen + `<div class="dos">${metodos}${cortes}</div>` + tabla]
  return `<!doctype html><html lang="es-MX"><meta charset="utf-8"><title>${titulo} ${p.privada.nombre} ${p.periodo}</title><style>${CSS}</style>${hojas.map((h, i) => `<div class="hoja">${h}${pie(i + 1, hojas.length)}</div>`).join('')}</html>`
}

const navegador = await chromium.launch()
const page = await navegador.newPage({ viewport: { width: 1056, height: 816 }, deviceScaleFactor: 1.5 })
for (const [nombre, clave, generado, hojas] of [
  ['pdf-mes-en-curso', 'A/mes/2026-12', '14 dic 2026, 21:40', 2],
  ['pdf-mes-terminado', 'B/mes/2027-10', '12 ene 2028, 10:05', 2],
  ['pdf-anio-en-curso', 'A/anio/2026', '14 dic 2026, 21:41', 1],
  ['pdf-anio-terminado', 'B/anio/2027', '12 ene 2028, 10:06', 1],
]) {
  await page.setContent(documento(PERIODOS[clave], generado))
  const sobra = await page.evaluate(() => [...document.querySelectorAll('.hoja')].map((h) => {
    const pie = h.querySelector('footer').getBoundingClientRect().top, caja = h.getBoundingClientRect()
    const dentro = [...h.querySelectorAll('*:not(footer):not(footer *):not(defs):not(defs *)')].map((x) => x.getBoundingClientRect())
    return { libreAbajo: Math.round(pie - Math.max(...dentro.map((r) => r.bottom))), libreDerecha: Math.round(caja.right - Math.max(...dentro.map((r) => r.right))) }
  }))
  const pdf = await page.pdf({ preferCSSPageSize: true, printBackground: true })
  writeFileSync(`${AQUI}/${nombre}.pdf`, pdf)
  const texto = pdf.toString('latin1')
  const n = (texto.match(/\/Type\s*\/Page[^s]/g) ?? []).length
  console.log(nombre, `${n} hojas`, texto.match(/\/MediaBox\s*\[[^\]]+\]/)?.[0], JSON.stringify(sobra))
  if (n !== hojas || sobra.some((s) => s.libreAbajo < 4 || s.libreDerecha < 36)) { console.log('FALLO', nombre); process.exitCode = 1 }
  for (const [i, h] of (await page.locator('.hoja').all()).entries()) await h.screenshot({ path: `${AQUI}/${nombre}-${i + 1}.png` })
}
await navegador.close()
