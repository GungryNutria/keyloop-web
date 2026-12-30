import { describe, expect, it } from 'vitest'
import { alOrdenar, conFiltros, consultaDe, filtrosDe, parteDe, resumenDe, sePuedeListar, textoDelPie, textoSinTag } from './lista'

const p = (s: string) => new URLSearchParams(s)

describe('dirección', () => {
  it('lo desconocido se ignora', () => {
    expect(filtrosDe(p('estado=raro&tipo=x&orden=tags&direccion=arriba'))).toEqual({ estado: null, tipo: null, orden: 'nombre', direccion: 'asc' })
    expect(filtrosDe(p('estado=moroso&tipo=escolar&orden=unidad&direccion=desc'))).toEqual({ estado: 'moroso', tipo: 'escolar', orden: 'unidad', direccion: 'desc' })
  })
  it('un cambio regresa a la página 1, conserva lo demás y no escribe lo de omisión ni lo ajeno', () => {
    expect(conFiltros(p('estado=moroso&pagina=3&q=ana'), { tipo: 'escolar' }).toString()).toBe('estado=moroso&tipo=escolar')
    expect(conFiltros(p('estado=moroso&orden=unidad'), { estado: null, orden: 'nombre' }).toString()).toBe('')
  })
  it('la misma columna invierte; otra empieza de menor a mayor', () => {
    const f = filtrosDe(p('orden=unidad'))
    expect(alOrdenar(f, 'unidad')).toEqual({ orden: 'unidad', direccion: 'desc' })
    expect(alOrdenar({ ...f, direccion: 'desc' }, 'unidad')).toEqual({ orden: 'unidad', direccion: 'asc' })
    expect(alOrdenar({ ...f, direccion: 'desc' }, 'estado')).toEqual({ orden: 'estado', direccion: 'asc' })
  })
  it('a la API va lo elegido y nada más', () => {
    expect(consultaDe(filtrosDe(p('estado=suspendido')), '', 2)).toEqual({ estado: 'suspendido', orden: 'nombre', direccion: 'asc', pagina: 2, tamano: 25 })
    expect(consultaDe(filtrosDe(p('')), 'ana', 99_999_999)).toMatchObject({ q: 'ana', pagina: 1_000_000 })
  })
  it('lo que la API no buscaría no se ofrece', () => {
    expect(['a', 'an', 'x'.repeat(100), 'x'.repeat(101)].map(sePuedeListar)).toEqual([false, true, true, false])
  })
})

describe('textos', () => {
  it('pie', () => {
    expect([textoDelPie(1, 248), textoDelPie(10, 248), textoDelPie(1, 25), textoDelPie(1, 1), textoDelPie(1, 0)]).toEqual(['1 a 25 de 248', '226 a 248 de 248', '25 titulares', '1 titular', '0 titulares'])
  })
  it('cuántos de sus TAGs activos, solo si no son todos', () => {
    const t = { tagsActivos: 2, tagsMorosos: 1, tagsSuspendidos: 1 }
    expect([parteDe({ ...t, estado: 'moroso' }), parteDe({ ...t, estado: 'suspendido' }), parteDe({ ...t, estado: 'moroso', tagsMorosos: 2 }), parteDe({ ...t, estado: 'al_corriente' })]).toEqual(['1 de 2', '1 de 2', null, null])
  })
  it('renglón y sin TAG', () => {
    expect(resumenDe({ tipo: 'residente', unidad: 'UNO-A-101', tagsTotal: 2 })).toBe('UNO-A-101 · 2 TAGs')
    expect(resumenDe({ tipo: 'escolar', unidad: null, tagsTotal: 1 })).toBe('Escolar · 1 TAG')
    expect(resumenDe({ tipo: 'residente', unidad: null, tagsTotal: 0 })).toBe('Residente')
    expect([textoSinTag({ tagsTotal: 0 }), textoSinTag({ tagsTotal: 1 })]).toEqual(['Sin TAG', 'Sin TAG activo'])
  })
})
