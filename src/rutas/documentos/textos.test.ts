import { describe, expect, it } from 'vitest'
import { comoErrorDeApi, errorDeRed } from '../../api/errores'
import { falloDeSubida, renglones, textoDelSubido } from './textos'

// Spec 045 (diseño, sección 4): cada error del contrato dice qué hacer. «Tus fotos siguen aquí» solo cuando son fotos.
const de = (estado: number, codigo: string, detalles?: object) => comoErrorDeApi(estado, { codigo, mensaje: 'De la API.', ...(detalles ? { detalles } : {}) })

describe('por qué no se subió', () => {
  it.each([
    [413, 'ARCHIVO_DEMASIADO_GRANDE', 'El archivo pesa más de 10 MB. Prueba con «Tomar fotos».', false],
    [422, 'PDF_CON_CONTRASENA', 'El PDF está protegido con contraseña. Prueba con «Tomar fotos».', false],
    [422, 'PDF_INVALIDO', 'El archivo no se puede leer. Prueba con «Tomar fotos».', false],
    [400, 'DEMASIADAS_FOTOS', 'Son más de 20 fotos. Quita algunas o sube un PDF.', false],
    [429, 'SUBIDAS_OCUPADAS', 'Se están subiendo otros documentos. Intenta en un momento.', true],
    [409, 'DOCUMENTO_YA_EXISTE', 'Otra persona ya lo subió. La lista está al día.', false],
    [409, 'DOCUMENTO_CAMBIO', 'El que ibas a reemplazar ya no está. La lista está al día.', false],
    [422, 'DOCUMENTO_NO_APLICA', 'De la API.', false],
    [409, 'TITULAR_EN_BAJA', 'De la API.', false],
    [409, 'DOCUMENTOS_APAGADOS', 'De la API.', false],
    [403, 'SIN_PERMISO', 'De la API.', false],
  ])('%i %s', (estado, codigo, texto, reintenta) => {
    expect(falloDeSubida(de(estado, codigo), 'pdf')).toEqual({ texto, reintenta, foto: null, dudoso: false })
  })
  it('almacén caído: no se guardó; se reintenta y no se pierde nada', () => {
    const e = de(503, 'ALMACEN_NO_DISPONIBLE')
    expect(falloDeSubida(e, 'pdf')).toEqual({ texto: 'No se pudo subir.', reintenta: true, foto: null, dudoso: false })
    expect(falloDeSubida(e, 'fotos')).toEqual({ texto: 'No se pudo subir. Tus fotos siguen aquí.', reintenta: true, foto: null, dudoso: false })
  })
  it('se perdió la respuesta: no se sabe si se guardó, y repetir es seguro', () => {
    for (const e of [errorDeRed(), comoErrorDeApi(504, undefined), de(500, 'ERROR_INTERNO')]) {
      expect(falloDeSubida(e, 'pdf')).toEqual({ texto: 'Reintenta: no se sube dos veces.', reintenta: true, foto: null, dudoso: true })
      expect(falloDeSubida(e, 'fotos')).toEqual({ texto: 'Tus fotos siguen aquí. Reintenta: no se sube dos veces.', reintenta: true, foto: null, dudoso: true })
    }
  })
  it('un 413 del proxy, sin el formato de la API, dice lo mismo que el de la API', () => {
    expect(falloDeSubida(comoErrorDeApi(413, undefined), 'pdf').texto).toContain('más de 10 MB')
  })
  it('una foto ilegible dice cuál', () => {
    expect(falloDeSubida(de(422, 'FOTO_INVALIDA', { foto: 3 }), 'fotos')).toEqual({ texto: 'La foto 3 no se puede leer. Repítela para poder subir.', reintenta: false, foto: 3, dudoso: false })
  })
})

describe('la lista', () => {
  const doc = (clase: 'ine' | 'contrato_arrendamiento', x: object = {}) => ({ id: clase, clase, descripcion: null, origen: 'fotos' as const, paginas: 2, bytes: 1, subidoEn: '2026-12-27T17:28:00.000Z', subidoPor: { id: 'u', nombre: 'caja.norte' }, enSuCelular: false, ...x })
  it('lo que se pide, y también lo que ya tiene aunque hoy no se le pida', () => {
    const d = { habilitado: true, acepta: [], requeridos: ['ine' as const, 'comprobante_domicilio' as const], faltan: ['comprobante_domicilio' as const], documentos: [doc('contrato_arrendamiento'), doc('ine')], firmas: [], firmasPendientes: [] }
    expect(renglones(d).map((r) => [r.clase, r.doc?.id ?? null, r.falta])).toEqual([['ine', 'ine', false], ['comprobante_domicilio', null, true], ['contrato_arrendamiento', 'contrato_arrendamiento', false]])
  })
  it('cuándo y quién, sin el nombre del archivo', () => {
    expect(textoDelSubido(doc('ine'))).toBe('2 fotos · 27 dic 2026, 11:28 · caja.norte')
    expect(textoDelSubido(doc('ine', { paginas: 1 }))).toMatch(/^1 foto ·/)
    expect(textoDelSubido(doc('ine', { origen: 'pdf', paginas: null }))).toMatch(/^PDF ·/)
  })
})
