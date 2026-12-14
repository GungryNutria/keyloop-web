import { describe, expect, it } from 'vitest'
import { ErrorDeApi } from '../../api/errores'
import { avisoMovidas, conflictosDe, introMover, lineasConflicto, resumenMover, textoBotonMover, tituloConflicto } from './textosCalles'

const conflicto = (i: number) => ({ unidadId: `u${i}`, clave: `NOR-A-${i}`, claveDestino: `SUR-A-${i}` })

describe('textos de Mover unidades (SPEC 009, R-5)', () => {
  it('intro, resumen y botón en plural y con 1 unidad', () => {
    expect(introMover(3, 'Norte')).toBe('Las 3 unidades de Norte pasan a otra calle. Conservan sus titulares, TAGs, pagos y tickets; solo cambia su clave.')
    expect(introMover(1, 'Norte')).toBe('La única unidad de Norte pasa a otra calle. Conserva sus titulares, TAGs, pagos y tickets; solo cambia su clave.')
    expect(resumenMover(3, 'Norte', null, false)).toBe('Elige la calle a la que pasan las 3 unidades.')
    expect(resumenMover(3, 'Norte', 'Sur', false)).toBe('Se moverán 3 unidades de Norte a Sur.')
    expect(resumenMover(3, 'Norte', 'Sur', true)).toBe('Se moverán 3 unidades de Norte a Sur y se eliminará la calle Norte.')
    expect(resumenMover(1, 'Norte', 'Sur', false)).toBe('Se moverá 1 unidad de Norte a Sur.')
    expect(textoBotonMover(3)).toBe('Mover 3 unidades')
    expect(textoBotonMover(1)).toBe('Mover 1 unidad')
  })

  it('aviso de éxito con y sin baja', () => {
    const sur = { nombre: 'Sur', claveCorta: 'SUR' }
    expect(avisoMovidas(3, 'Norte', sur, false)).toBe('3 unidades movidas a Sur. Ahora sus claves empiezan con SUR-.')
    expect(avisoMovidas(3, 'Norte', sur, true)).toBe('3 unidades movidas a Sur. Calle Norte eliminada.')
  })

  it('409 UNIDADES_EN_CONFLICTO: lista, lista vacía (D-1) y otros errores', () => {
    const con = new ErrorDeApi(409, { codigo: 'UNIDADES_EN_CONFLICTO', mensaje: 'x', detalles: { conflictos: [conflicto(1)] } })
    expect(conflictosDe(con)).toEqual([conflicto(1)])
    expect(conflictosDe(new ErrorDeApi(409, { codigo: 'UNIDADES_EN_CONFLICTO', mensaje: 'x', detalles: { conflictos: [] } }))).toEqual([])
    expect(conflictosDe(new ErrorDeApi(409, { codigo: 'UNIDADES_EN_CONFLICTO', mensaje: 'x' }))).toEqual([])
    expect(conflictosDe(new ErrorDeApi(404, { codigo: 'NO_ENCONTRADO', mensaje: 'x' }))).toBeUndefined()
    expect(tituloConflicto(2, 'Sur')).toBe('No se movió nada: 2 unidades chocan con claves que ya existen en Sur.')
    expect(tituloConflicto(1, 'Sur')).toBe('No se movió nada: 1 unidad choca con una clave que ya existe en Sur.')
  })

  it('más de 8 choques: las 8 primeras y "y K−8 más."', () => {
    const diez = Array.from({ length: 10 }, (_, i) => conflicto(i))
    expect(lineasConflicto(diez).visibles).toHaveLength(8)
    expect(lineasConflicto(diez).mas).toBe('y 2 más.')
    expect(lineasConflicto(diez.slice(0, 8)).mas).toBeNull()
  })
})
