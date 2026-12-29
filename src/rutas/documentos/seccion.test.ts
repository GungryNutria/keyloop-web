import { describe, expect, it } from 'vitest'
import { contenidoDeDocumentos, llevaDocumentos } from './seccion'
import type { ListaDeDocumentos } from './textos'

// Spec 048: cuándo tiene columna «Documentos». Datos inventados.
const lista = (x: Partial<ListaDeDocumentos> = {}): ListaDeDocumentos => ({ habilitado: true, acepta: [], requeridos: [], faltan: [], documentos: [], firmas: [], firmasPendientes: [], ...x })
const PIDE = lista({ requeridos: ['ine'], faltan: ['ine'] })
const VIEJA = lista({ firmas: [{ id: 'f', documentoId: 'd', clase: 'reglamento', titulo: 'Reglamento de residentes', tipoPersona: 'residente', version: '1', firmadoEn: '2026-12-05T17:30:00.000Z', medio: 'caja', paginas: null, atendio: { id: 'u', nombre: 'caja.norte' }, alCorriente: false }] })
const lleva = (vigente: ListaDeDocumentos | null, x: { isPending?: boolean; fallo?: Error; rol?: string; activo?: boolean } = {}) =>
  llevaDocumentos({ q: { isPending: x.isPending ?? false }, vigente, fallo: x.fallo ?? null }, 'residente', x.rol ?? 'cajero', x.activo ?? true)

describe('la columna de Documentos', () => {
  it('sí: hay algo que pedir, no se pudo leer o se está leyendo', () => {
    expect([lleva(PIDE), lleva(null, { fallo: new Error() }), lleva(null, { isPending: true })]).toEqual([true, true, true])
  })
  it('no: función apagada, o un tipo sin documentos ni firmas', () => {
    expect([lleva(null), lleva(lista())]).toEqual([false, false])
  })
  it('de baja ya no se pide nada; solo queda lo que tenga', () => {
    expect(lleva(PIDE, { activo: false })).toBe(false)
    expect(contenidoDeDocumentos({ ...PIDE, documentos: [{ clase: 'ine' } as never] }, 'residente', 'cajero', false)).toMatchObject({ requeridos: [], faltan: [] })
  })
  it('spec 050: un proveedor con solo adicionales no hace una tarjeta vacía (la ficha aún no los muestra)', () => {
    expect(lleva(lista({ documentos: [{ clase: 'adicional', descripcion: 'Carta poder' } as never] }))).toBe(false)
  })
  it('una firma de antes solo la ve quien supervisa', () => {
    expect([lleva(VIEJA), lleva(VIEJA, { rol: 'supervisor' })]).toEqual([false, true])
  })
})
