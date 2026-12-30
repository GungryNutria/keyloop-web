// Capturas de la SPEC 050 (F2, paso 5 «Firmas»), con `_servir.mjs` corriendo:
//   npx rolldown docs/diseno/050-f2/_capturar.mjs --platform node --external @playwright/test --external @axe-core/playwright --file <archivo>.mjs && node <archivo>.mjs [filtro]
// Personas, textos y firmas inventados (Demo Norte). Hoy ficticio: 29 dic 2026, 11:40.
import { BORRADOR, boton, correr, firma, PROVEEDOR, ESCOLAR, VISITA, rubrica, texto } from './_escena.mjs'

const abrir = (cual) => async (page) => { await boton(page, `Leer y firmar ${cual}`).click(); await texto(page).waitFor() }
const hastaFirmar = (cual, dibuja = true) => async (page) => {
  await abrir(cual)(page)
  await texto(page).evaluate((r) => { r.scrollTop = r.scrollHeight })
  await boton(page, 'Firmar').click()
  if (dibuja) await rubrica(page)
}
const qr = async (page) => {
  await boton(page, 'Firmar en su celular').click()
  await boton(page, 'Están bien, crear código').click()
  await page.getByRole('img', { name: 'Código para firmar en el celular' }).waitFor()
}
const FIRMADO = { firmas: [firma('aviso_privacidad'), firma('reglamento')] }
const impreso = (vale) => ({ reglamento: { id: 'i-reglamento', version: '2026-12-27', en: '2026-12-29T17:33:00.000Z', por: { id: 'u1', nombre: 'caja.norte' }, vale } })
const falla422 = (cuerpo) => (page) => page.route(/\/api\/v1\/(tickets|titulares)$/, (r) => (r.request().method() === 'POST'
  ? r.fulfill({ status: 422, contentType: 'application/json', body: JSON.stringify({ codigo: 'DOCUMENTOS_REQUERIDOS', mensaje: 'Faltan firmas del titular.', detalles: cuerpo }) }) : r.fallback()))

// { b: borrador, paso, docs: lo que ya hay, hacer, antes (rutas), caido, apagada, foto: 'ventana' si no se alarga }
await correr('docs/diseno/050-f2', 5195, {
  '01-pendientes': { paso: 'Firmas' },
  '02-una-firmada': { paso: 'Firmas', docs: { firmas: [firma('aviso_privacidad')] } },
  '03-completas': { paso: 'Firmas', docs: FIRMADO },
  '04-leer': { paso: 'Firmas', hacer: abrir('el aviso de privacidad') },
  '05-firmar': { paso: 'Firmas', hacer: hastaFirmar('el aviso de privacidad') },
  '06-firmado-y-sigue': { paso: 'Firmas', hacer: async (page) => { await hastaFirmar('el aviso de privacidad')(page); await boton(page, 'Aceptar y firmar').click(); await page.getByRole('heading', { name: 'Firmado', exact: true }).waitFor() } },
  '07-papel': { paso: 'Firmas', docs: { firmas: [firma('aviso_privacidad')] }, hacer: async (page) => { await abrir('el reglamento')(page); await boton(page, 'Firmar en papel').click(); await page.getByText('Que lo firme con pluma').waitFor() } },
  '08-papel-falta-subir': { paso: 'Firmas', docs: { firmas: [firma('aviso_privacidad')], impresos: impreso(true) } },
  '09-papel-subir-firmado': { paso: 'Firmas', docs: { firmas: [firma('aviso_privacidad')], impresos: impreso(true) }, hacer: async (page) => { await page.getByRole('button', { name: /^Subir el firmado/ }).click(); await page.getByText('Que lo firme con pluma').waitFor() } },
  '10-celular-confirmar': { paso: 'Firmas', hacer: async (page) => { await boton(page, 'Firmar en su celular').click(); await page.getByRole('dialog').getByText('Domicilio').waitFor(); await page.waitForTimeout(300) } },
  '11-celular-qr': { paso: 'Firmas', hacer: async (page, { docs }) => { await qr(page); docs.codigos[0].abiertoEn = '2026-12-29T17:41:00.000Z'; await page.getByText('Ya lo abrió en su celular.').waitFor() } },
  '12-celular-listo': { paso: 'Firmas', hacer: async (page, { docs }) => { await qr(page); docs.firmar('aviso_privacidad', 'residente', 'celular', 3); docs.firmar('reglamento', 'residente', 'celular', 3); docs.codigos[0].vivo = false; await page.getByText('Listo: ya firmó todo.').waitFor() } },
  '13-celular-vencido': { paso: 'Firmas', hacer: async (page) => { await qr(page); await page.clock.fastForward(31 * 60_000); await page.getByText('Este código ya venció. Pide uno nuevo.').waitFor() } },
  '14-celular-cerrado-esperando': { paso: 'Firmas', hacer: async (page) => { await qr(page); await page.getByRole('dialog').getByRole('button', { name: 'Cerrar' }).last().click(); await page.getByText(/Hay un código que sirve/).waitFor() } },
  '15-datos-cambiaron': { paso: 'Firmas', b: BORRADOR({ d: { nombre: 'María Ejemplo Demo' } }), impresoNombre: 'María Ejemplo Demo', docs: { firmas: [firma('aviso_privacidad', { alCorriente: false }), firma('reglamento', { alCorriente: false })] } },
  '16-error-sin-respuesta': { paso: 'Firmas', hacer: async (page, { docs }) => { await hastaFirmar('el aviso de privacidad')(page); docs.sigueFirma = 'cae'; await boton(page, 'Aceptar y firmar').click(); await page.getByRole('alert').waitFor() } },
  '17-error-no-se-guardo': { paso: 'Firmas', hacer: async (page, { docs }) => { await hastaFirmar('el aviso de privacidad')(page); docs.sigueFirma = { estado: 503, codigo: 'ALMACEN_NO_DISPONIBLE' }; await boton(page, 'Aceptar y firmar').click(); await page.getByRole('alert').waitFor() } },
  '18-almacen-caido': { paso: 'Firmas', caido: true, docs: { firmas: [firma('aviso_privacidad')] } },
  '19-almacen-apagado': { paso: 'TAGs', apagada: true },
  '20-proveedor': { paso: 'Firmas', b: PROVEEDOR },
  '21-escolar': { paso: 'Firmas', b: ESCOLAR, docs: { firmas: [firma('aviso_privacidad')] } },
  '22-visita-sin-firmas': { paso: 'Documentos', b: VISITA },
  '23-resumen': { paso: 'Resumen', docs: FIRMADO },
  '24-cobro-falta-firma': { cobro: true, docs: FIRMADO, antes: falla422({ faltan: [], firmas: [{ clase: 'reglamento' }] }) },
  '25-sin-tag-falta-firma': { paso: 'Resumen', b: BORRADOR({ tags: [] }), docs: FIRMADO, antes: falla422({ faltan: [], firmas: [{ clase: 'aviso_privacidad' }, { clase: 'reglamento' }] }), hacer: async (page) => { await page.getByRole('button', { name: /^Guardar/ }).last().click(); await page.getByRole('button', { name: 'Volver a Firmas' }).waitFor() } },
  '27-papel-firmado': { paso: 'Firmas', docs: { firmas: [firma('aviso_privacidad', { medio: 'celular' }), firma('reglamento', { medio: 'papel', paginas: 2 })] } },
  '26-vencieron': { paso: 'Firmas', b: PROVEEDOR, vencieron: true },
})
