// Capturas de la SPEC 051 (pre-registro), con `_servir.mjs` corriendo:
//   npx rolldown docs/diseno/051/_capturar.mjs --platform node --external @playwright/test --external @axe-core/playwright --file <archivo>.mjs && node <archivo>.mjs [filtro]
// Personas, códigos y firmas inventados (Demo Norte). Hoy ficticio: 29 dic 2026, 11:40. 01 a 19 son de la caja; 20 en adelante, de la página pública.
import { BORRADOR, correr, firma, rubrica } from '../050-f2/_escena.mjs'

const UNIDAD = { id: 'u102', clave: 'UNO-A-102' }
const pre = (x) => ({ ruta: '/alta', maqueta: { pre: { modo: 'residente', unidad: UNIDAD, ...x } } })
const retomar = (x = {}) => ({ ruta: '/', maqueta: { pre: { retomar: x } } })
const RETOMADO = { horas: 48, maqueta: { pre: { retomado: true } } }
const CELULAR = { firmas: [firma('aviso_privacidad', { medio: 'celular' }), firma('reglamento', { medio: 'celular' })] }
const publica = (pantalla, x = {}, hacer) => ({ maqueta: { tipo: 'residente', pantalla, ...x }, publica: async (page) => { await page.goto('/registro'); await page.locator('header').waitFor(); await page.waitForTimeout(500); await hacer?.(page) } })
const D = { nombre: 'María Ejemplo', celular: '5555550100', tenencia: 'propietario', correo: 'maria@correo.example' }
const INE = { clase: 'ine', estado: 'listo', detalle: '2 fotos · 29 dic 2026, 11:28' }
const COMP = { clase: 'comprobante_domicilio', estado: 'listo', detalle: 'PDF · 29 dic 2026, 11:29' }
const como = (x, estado) => ({ ...x, estado })
const firmas = (a, b) => ({ firmas: [{ clase: 'aviso_privacidad', estado: a, hora: '29 dic 2026, 11:34' }, { clase: 'reglamento', estado: b, hora: '29 dic 2026, 11:36' }] })

await correr('docs/diseno/051', 5196, {
  '01-por-caja': { ruta: '/alta', maqueta: { pre: {} } },
  '02-por-el-residente': pre(),
  '03-falta-la-unidad': pre({ unidad: null, sinUnidad: true }),
  '04-proveedor': pre({ tipo: 'proveedor', unidad: null }),
  '05-no-se-pudo-crear': pre({ error: true }),
  '06-qr': pre({ vista: 'nuevo' }),
  '07-qr-abierto': pre({ vista: 'abierto' }),
  '08-ya-termino': pre({ vista: 'terminado' }),
  '09-qr-nuevo': pre({ vista: 'abierto', confirmar: 'nuevo' }),
  '10-cancelar': pre({ vista: 'abierto', confirmar: 'cancelar' }),
  '11-retomar': retomar({ codigo: '482 913' }),
  '12-codigo-equivocado': retomar({ codigo: '482 931', error: 'Ese código no sirve. Revísalo con la persona. Si pasaron 48 horas, hay que empezar otro.' }),
  '13-demasiados-intentos': retomar({ codigo: '482 931', espera: 5 }),
  '14-tomado-por-otra-caja': retomar({ codigo: '482 913', tomado: true }),
  '15-retomado-tags': { ...RETOMADO, paso: 'TAGs', b: BORRADOR({ tags: [] }), docs: CELULAR },
  '16-retomado-titular': { ...RETOMADO, paso: 'Titular', docs: CELULAR },
  '17-retomado-documentos': { ...RETOMADO, paso: 'Documentos', docs: CELULAR },
  '18-retomado-firmas': { ...RETOMADO, paso: 'Firmas', docs: CELULAR },
  '19-retomado-volver-a-firmar': { ...RETOMADO, paso: 'Firmas', b: BORRADOR({ d: { nombre: 'María Ejemplo Demo' } }), docs: { firmas: CELULAR.firmas.map((f) => ({ ...f, alCorriente: false })) } },
  '20-datos': publica('datos'),
  '21-datos-errores': publica('datos', { d: { celular: '55555501' }, errores: { nombre: 'Falta tu nombre.', celular: 'Escribe los 10 dígitos de tu teléfono.', tenencia: 'Elige una opción.' } }),
  '22-datos-proveedor': publica('datos', { tipo: 'proveedor', d: { nombre: 'Transportes Demo', celular: '5555550100' } }),
  '23-datos-escolar': publica('datos', { tipo: 'escolar', d: { nombre: 'Laura Ejemplo', celular: '5555550100', puesto: 'padre de familia', alumno: 'Diego Ejemplo', nivel: 'primaria' } }),
  '24-no-se-guardo': publica('datos', { d: D, errorAlGuardar: 'Revisa tu internet y toca Siguiente otra vez.' }),
  '25-vehiculos': publica('vehiculos', { vehiculos: [{ marcaModelo: 'Nissan Versa', placas: 'ABC-123-D' }] }),
  '26-documentos': publica('documentos', { filas: [como(INE, 'falta'), como(COMP, 'falta')] }),
  '27-documentos-subiendo': publica('documentos', { filas: [INE, como(COMP, 'subiendo')] }),
  '28-documentos-error': publica('documentos', { filas: [INE, como(COMP, 'error')] }),
  '29-documentos-completos': publica('documentos', { filas: [INE, COMP] }),
  '30-almacen-caido': publica('documentos', { filas: [INE, como(COMP, 'falta')], caido: true }),
  '31-tope-de-archivos': publica('documentos', { filas: [INE, como(COMP, 'falta')], tope: true }),
  '32-firmas': publica('firmas', firmas('falta', 'falta')),
  '33-leer': publica('leer'),
  '34-firmar': publica('firmar', {}, rubrica),
  '35-firmas-completas': publica('firmas', firmas('listo', 'listo')),
  '36-nombre-ya-firmado': publica('datos', { d: D, yaFirmo: true }),
  '37-volver-a-firmar': publica('firmas', firmas('cambio', 'cambio')),
  '38-listo': publica('listo'),
  '39-seguir-despues': publica('vehiculos', { despues: true, copiado: true }),
  '40-enlace-no-vigente': publica('no vigente'),
  '41-sin-enlace': publica('sin enlace'),
  '42-demasiados-intentos': publica('intentos'),
  '43-sin-conexion': publica('sin red'),
  '44-e4-correo': pre({ vista: 'nuevo', correo: { valor: 'maria@correo.example' } }),
  '45-e4-correo-enviado': pre({ vista: 'nuevo', correo: { valor: 'maria@correo.example', enviado: true } }),
  '46-e4-correo-error': pre({ vista: 'nuevo', correo: { valor: 'maria@correo.example', error: true } }),
})
