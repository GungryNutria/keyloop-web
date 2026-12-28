import { describe, expect, it } from 'vitest'
import { avisoDe, botonDeAgregar, comoTermino, consultaDe, erroresDeBloque, registrados, situacion, textoDePagina, urlDe, type Detalle } from './textos'

// Spec 041 (docs/diseno/041). Datos ficticios.

const tag = (x: Partial<Detalle>): Detalle => ({
  numero: '10000002', estado: 'libre', motivoBloqueo: null, persona: null, desde: '2026-12-05T18:00:00.000Z', cambio: null, origen: 'bloque', generadoEn: null, acciones: [], asignaciones: [], ...x,
})
const asignacion = (x: Partial<Detalle['asignaciones'][number]>): Detalle['asignaciones'][number] => ({ tagId: 'g1', titularId: 'jose', nombre: 'José Muestra', desde: '2026-03-03T18:00:00.000Z', hasta: null, fin: 'LO_TIENE', motivo: null, ...x })

describe('la lista', () => {
  it('lee la URL, ignora lo que no existe y la vuelve a escribir igual', () => {
    expect(consultaDe(new URLSearchParams('estado=no_devuelto&q=0004&pagina=3'))).toEqual({ estado: 'no_devuelto', q: '0004', pagina: 3 })
    expect(consultaDe(new URLSearchParams('estado=retirado&q=a1b2&pagina=-1'))).toEqual({ estado: null, q: '12', pagina: 1 })
    expect(urlDe({ estado: 'no_devuelto', q: '0004', pagina: 3 })).toBe('estado=no_devuelto&q=0004&pagina=3')
    expect(urlDe({ estado: null, q: '', pagina: 1 })).toBe('')
  })
  it('dice qué parte se ve', () => {
    expect(textoDePagina({ cantidad: 1, pagina: 1, tamano: 50 })).toBe('1 TAG')
    expect(textoDePagina({ cantidad: 6364, pagina: 128, tamano: 50 })).toBe('6,351–6,364 de 6,364 TAGs')
  })
})

describe('el detalle', () => {
  it('uno generado que sigue Libre pide confirmar que se tiene', () => {
    expect(situacion(tag({ origen: 'generado', generadoEn: '2026-12-28T18:00:00.000Z' }))).toBe('Se puede vender. Se generó con el inventario base el 28 dic 2026: antes de venderlo, confirma que lo tienes.')
    // La API deja de mandar la fecha en cuanto se entrega o lo toma un paquete.
    expect(situacion(tag({ origen: 'generado', generadoEn: null }))).toBe('Se puede vender. Está libre desde el 5 dic 2026.')
  })
  it('dice en qué está cada uno', () => {
    expect(situacion(tag({ estado: 'en_uso', persona: { titularId: 'maria', nombre: 'María Ejemplo' } }))).toBe('Lo tiene María Ejemplo desde el 5 dic 2026.')
    expect(situacion(tag({ estado: 'no_devuelto', persona: { titularId: 'jose', nombre: 'José Muestra' } }))).toBe('Lo tuvo José Muestra. Nadie ha marcado que lo devolvió.')
    expect(situacion(tag({ estado: 'bloqueado', motivoBloqueo: 'danado', cambio: { nombre: 'super.norte', en: '2026-11-20T18:00:00.000Z' } }))).toBe('Dañado. Lo bloqueó super.norte el 20 nov 2026.')
  })
  it('cómo terminó cada persona, y a quién regresa uno marcado por error', () => {
    expect([asignacion({}), asignacion({ fin: 'DEVUELTO', motivo: 'baja' }), asignacion({ fin: 'CANCELADO', motivo: 'vendió el auto' }), asignacion({ fin: 'CANCELADO' })].map(comoTermino))
      .toEqual(['Lo tiene', 'Devuelto', 'Cancelado: vendió el auto', 'Cancelado'])
    expect(avisoDe('no_devuelto', tag({ asignaciones: [asignacion({ fin: 'DEVUELTO' }), asignacion({ nombre: 'Laura Muestra' })] }))).toBe('TAG 10000002 corregido. Queda No devuelto, de José Muestra.')
  })
})

describe('un bloque', () => {
  it('pide 8 dígitos y de 1 a 1,000', () => {
    expect(erroresDeBloque('', '')).toEqual({ primero: 'Escribe el primer número.', cantidad: 'Escribe cuántos son.' })
    expect(erroresDeBloque('1000025', '0')).toEqual({ primero: 'Faltan dígitos: un TAG tiene 8.', cantidad: 'De 1 a 1,000.' })
    expect(erroresDeBloque('10000251', '1001')).toEqual({ cantidad: 'De 1 a 1,000.' })
    expect(erroresDeBloque('00000001', '1000')).toEqual({})
  })
  it('los ya registrados: los que manda la API y cuántos más', () => {
    expect(registrados({ numerosRegistrados: ['10000260', '10000261'], yaRegistrados: 2 })).toBe('10000260, 10000261')
    expect(registrados({ numerosRegistrados: ['10000260'], yaRegistrados: 1201 })).toBe('10000260 y 1,200 más')
  })
  it('el botón dice cuántos se agregan; sin nuevos, cuántos se registran', () => {
    expect([botonDeAgregar({ nuevos: 48, generados: 0, enUsoSinRegistrar: 2 }), botonDeAgregar({ nuevos: 1, generados: 0, enUsoSinRegistrar: 0 }), botonDeAgregar({ nuevos: 0, generados: 0, enUsoSinRegistrar: 3 })]).toEqual(['Agregar 48 TAGs', 'Agregar 1 TAG', 'Registrar 3 TAGs'])
  })
})
