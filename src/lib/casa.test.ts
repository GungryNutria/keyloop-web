import { describe, expect, it } from 'vitest'
import { advertenciaPorCasa, casaDebe, esPorCasa, textoDeCobertura, textoDeTagEnConfirmacion, textoDeTagNuevoEnCasa } from './casa'
import { textoDeCuotas, textoDeRenglon } from './renglones'

describe('cobro por casa (spec 008)', () => {
  it('la modalidad sale de la configuración; sin el dato es por TAG', () => {
    expect(esPorCasa({ modalidadCobro: 'por_unidad' })).toBe(true)
    expect(esPorCasa({ modalidadCobro: 'por_tag' })).toBe(false)
    expect(esPorCasa({})).toBe(false)
    expect(esPorCasa(undefined)).toBe(false)
  })

  it('la casa debe en MOROSO, SUSPENDER y SIN PAGO', () => {
    expect(['OK', 'AVISAR', 'MOROSO', 'SUSPENDER', 'SIN_PAGO'].map(casaDebe)).toEqual([false, false, true, true, true])
  })

  it('el pie de la cuota cuenta los TAGs por titular', () => {
    expect(textoDeCobertura(['Laura', 'Laura', 'Jorge'])).toBe('Cubre 3 TAGs: 2 de Laura y 1 de Jorge.')
    expect(textoDeCobertura(['Laura', 'Jorge', 'Ana'])).toBe('Cubre 3 TAGs: 1 de Laura, 1 de Jorge y 1 de Ana.')
    expect(textoDeCobertura(['Laura'])).toBe('Cubre 1 TAG de Laura.')
    expect(textoDeCobertura(['Laura', 'Laura'])).toBe('Cubre 2 TAGs de Laura.')
    expect(textoDeCobertura([])).toBe('Todavía no cubre ningún TAG.')
  })

  it('la advertencia de P-13 cambia con el conteo de casas disparejas', () => {
    expect(advertenciaPorCasa(12).titulo).toBe('12 casas tienen TAGs con pagos distintos; cada casa arrancará con el más reciente.')
    expect(advertenciaPorCasa(1).titulo).toBe('1 casa tiene TAGs con pagos distintos; arrancará con el más reciente.')
    expect(advertenciaPorCasa(0)).toEqual({
      titulo: 'Cada casa arranca pagada hasta el mes de sus TAGs.',
      cuerpo: 'Al guardar, cada casa queda pagada hasta el mes más reciente entre los TAGs de sus residentes y todos esos TAGs toman esa fecha. Desde ese momento la caja cobra la cuota de la casa y los TAGs de residentes ya no pagan mensualidad propia.',
    })
    expect(advertenciaPorCasa(12).cuerpo).toContain('toman esa fecha: los que iban atrasados quedan al corriente con su casa.')
    expect(advertenciaPorCasa(null).titulo).toBe('Algunas casas pueden tener TAGs con pagos distintos; cada casa arrancará con el más reciente.')
    expect(advertenciaPorCasa('contando').titulo).toBe('Contando las casas con TAGs disparejos…')
  })

  it('el TAG nuevo nace con su casa (P-4, P-7)', () => {
    expect(textoDeTagNuevoEnCasa('OK', '2027-02')).toBe('Se cobra solo el plástico. Nace pagado hasta feb 2027 con su casa y entra en la siguiente carga.')
    expect(textoDeTagNuevoEnCasa('MOROSO', '2026-10')).toBe('Se cobra solo el plástico. Nace con el estado de su casa (Al corriente) y entra en la siguiente carga.')
    expect(textoDeTagNuevoEnCasa('SUSPENDER', '2026-08')).toBe('Se cobra solo el plástico. Nace como Moroso, igual que su casa, y no entra en la carga hasta que se pague la cuota.')
  })

  it('cada TAG de la casa en la Confirmación dice qué pasa en la carga', () => {
    expect(textoDeTagEnConfirmacion('MOROSO', 'OK', '2027-02')).toBe('Pagado hasta feb 2027 · sigue en la carga')
    expect(textoDeTagEnConfirmacion('SUSPENDER', 'OK', '2027-02')).toBe('Pagado hasta feb 2027 · vuelve a la siguiente carga')
    // Spec 036
    expect(textoDeTagEnConfirmacion('MOROSO', 'OK', '2027-02', { reanudada: true })).toBe('Pagado hasta feb 2027 · vuelve a la siguiente carga')
    expect(textoDeTagEnConfirmacion('MOROSO', 'OK', '2027-02', { reanudada: true, reabierto: true })).toBe('Pagado hasta feb 2027')
    expect(textoDeTagEnConfirmacion(null, 'OK', '2027-02')).toBe('Pagado hasta feb 2027 · entra en la siguiente carga')
    expect(textoDeTagEnConfirmacion('SUSPENDER', 'SUSPENDER', '2026-08')).toBe('Pagado hasta ago 2026 · sale en la siguiente carga')
  })

  it('el renglón de la cuota: "N cuotas de la casa <clave>" con su periodo', () => {
    const r = {
      tipo: 'cuota_unidad' as const, tagId: null, numero: null, sinNumero: false, desdeMes: '2026-12', hastaMes: '2027-02', mesesCubiertos: 3, mesesCobrados: 3, mesesRegalo: 0, cantidadRegalo: 0,
      vigenteHasta: null, cantidad: 1, precioUnitarioCentavos: 60000, importeCentavos: 180000, unidadId: 'u', unidadClave: 'UNO-A-102', pagadoHastaAnterior: '2026-11',
    }
    expect(textoDeCuotas(r)).toBe('3 cuotas de la casa UNO-A-102')
    expect(textoDeRenglon(r)).toBe('3 cuotas de la casa UNO-A-102 · dic 2026–feb 2027')
    expect(textoDeRenglon({ ...r, hastaMes: '2026-12', mesesCubiertos: 1, mesesCobrados: 1 })).toBe('1 cuota de la casa UNO-A-102 · dic 2026')
  })
})
