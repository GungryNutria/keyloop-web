import { describe, expect, it } from 'vitest'
import { cambiosDePromo, diaAnterior, ejemploDePromo, estadoHoy, fechasValidas, franjaHoy, listaDeMetodos, notaDeConfirmar } from './textosPromos'

const HOY = '2026-12-21'
const promo = (p: Partial<{ activa: boolean; inicio: string | null; fin: string | null; aplicaHoy: boolean }>) => ({ activa: true, inicio: null, fin: null, aplicaHoy: true, ...p })

describe('franja «Hoy» (spec 024, D-3)', () => {
  it('activa sin fechas: «Aplica hoy» y sin fecha de fin (frame 01)', () => {
    expect(franjaHoy('mes_regalo', promo({}), HOY)).toEqual({ estado: 'aplica', pildora: 'Aplica hoy', texto: 'Toda anualidad que se cobre en caja lleva 1 mes de regalo. Sin fecha de fin.' })
  })

  it('apagada (frame 02), aunque traiga fechas', () => {
    expect(franjaHoy('mes_regalo', promo({ activa: false, aplicaHoy: false, inicio: '2026-01-01' }), HOY)).toEqual({ estado: 'apagada', pildora: 'Apagada', texto: 'Las anualidades se cobran completas: 12 meses.' })
  })

  it('inicio futuro: «Empieza el …», hasta cuándo se cobran 12 y cuándo termina (frame 03)', () => {
    expect(franjaHoy('mes_regalo', promo({ aplicaHoy: false, inicio: '2027-01-01', fin: '2027-01-31' }), HOY)).toEqual({
      estado: 'empieza', pildora: 'Empieza el vie 1 ene 2027', texto: 'Hasta el jue 31 dic se cobran los 12 meses. Termina el dom 31 ene 2027.',
    })
  })

  it('fin vencido con el switch encendido: «Terminó el …» (frame 04, Q8)', () => {
    expect(franjaHoy('mes_regalo', promo({ aplicaHoy: false, inicio: '2026-11-01', fin: '2026-12-15' }), HOY)).toEqual({
      estado: 'termino', pildora: 'Terminó el mar 15 dic 2026',
      texto: 'Su último día fue el 15 dic. El switch sigue encendido, pero hoy las anualidades se cobran completas. Apágala o cambia las fechas.',
    })
  })

  it('porta TAG gratis (spec 033): los cuatro estados con sus textos', () => {
    const texto = (p: Parameters<typeof promo>[0]) => franjaHoy('porta_tag_gratis', promo(p), HOY).texto
    expect(texto({})).toBe('Todo TAG nuevo que se venda en caja lleva su porta TAG gratis. Sin fecha de fin.')
    expect(texto({ activa: false, aplicaHoy: false })).toBe('El porta TAG de un TAG nuevo se cobra a su precio.')
    expect(texto({ aplicaHoy: false, inicio: '2027-01-01' })).toBe('Hasta el jue 31 dic el porta TAG se cobra a su precio. Sin fecha de fin.')
    expect(texto({ aplicaHoy: false, fin: '2026-12-15' })).toBe('Su último día fue el 15 dic. El switch sigue encendido, pero hoy el porta TAG se cobra a su precio. Apágala o cambia las fechas.')
  })

  it('manda `aplicaHoy` de la API, no las fechas', () => {
    expect(estadoHoy(promo({ aplicaHoy: true, inicio: '2027-01-01' }), HOY)).toBe('aplica')
    expect(estadoHoy(promo({ aplicaHoy: false }), HOY)).toBe('termino')
  })

  it('el día anterior cruza meses y años sin zona horaria', () => {
    expect(diaAnterior('2027-01-01')).toBe('2026-12-31')
    expect(diaAnterior('2028-03-01')).toBe('2028-02-29')
  })
})

describe('validación y confirmación (D-4, D-5)', () => {
  it('«Hasta» antes de «Desde» no es válido; los bordes iguales y las vacías sí', () => {
    expect(fechasValidas('2027-02-01', '2027-01-15')).toBe(false)
    expect(fechasValidas('2027-01-15', '2027-01-15')).toBe(true)
    expect(fechasValidas(null, '2027-01-15')).toBe(true)
    expect(fechasValidas('2027-01-15', null)).toBe(true)
  })

  it('los cambios con su antes y después (frame 06)', () => {
    expect(cambiosDePromo({ activa: false, inicio: null, fin: null }, { activa: true, inicio: '2027-01-01', fin: '2027-01-31' })).toEqual([
      { etiqueta: 'Promo', antes: 'apagada', despues: 'activa' },
      { etiqueta: 'Desde', antes: 'vacío', despues: 'vie 1 ene 2027' },
      { etiqueta: 'Hasta', antes: 'vacío', despues: 'dom 31 ene 2027' },
    ])
    expect(cambiosDePromo({ activa: true, inicio: null, fin: null }, { activa: true, inicio: null, fin: null })).toEqual([])
  })

  it('la nota dice desde cuándo aplica según «Desde»', () => {
    expect(notaDeConfirmar('mes_regalo', '2027-01-01', HOY)).toBe('Aplica a los cobros en caja desde el vie 1 ene 2027. Los tickets ya emitidos no cambian. El pago en línea sigue cobrando 12 meses. Solo cambia esta privada.')
    expect(notaDeConfirmar('mes_regalo', null, HOY)).toMatch(/^Aplica a los cobros en caja desde que confirmes\./)
    expect(notaDeConfirmar('mes_regalo', '2026-12-01', HOY)).toMatch(/desde que confirmes/)
    expect(notaDeConfirmar('mes_regalo', HOY, HOY)).toMatch(/desde que confirmes/)
  })

  it('el ejemplo usa la mensualidad de residente vigente', () => {
    expect(ejemploDePromo(50000)).toEqual({ mensualidad: '$500.00', conPromo: '$5,500.00', sinPromo: '$6,000.00' })
  })
})

describe('métodos de pago de la promo', () => {
  it('la lista sale en el orden de las casillas', () => {
    expect(listaDeMetodos(['tarjeta', 'efectivo', 'transferencia'])).toBe('efectivo, transferencia y tarjeta')
    expect(listaDeMetodos(['transferencia', 'efectivo'], 'o')).toBe('efectivo o transferencia')
    expect(listaDeMetodos(['tarjeta'])).toBe('tarjeta')
  })

  it('la franja dice con qué métodos aplica solo si no son todos', () => {
    expect(franjaHoy('mes_regalo', { ...promo({}), metodos: ['efectivo', 'transferencia'] }, HOY).texto).toBe('Toda anualidad que se cobre en caja lleva 1 mes de regalo. Solo con efectivo o transferencia. Sin fecha de fin.')
    expect(franjaHoy('mes_regalo', { ...promo({}), metodos: ['efectivo', 'tarjeta', 'transferencia'] }, HOY).texto).toBe('Toda anualidad que se cobre en caja lleva 1 mes de regalo. Sin fecha de fin.')
  })

  it('el cambio de métodos se revisa como los demás; sin métodos (API anterior) no cuenta', () => {
    const base = { activa: true, inicio: null, fin: null }
    expect(cambiosDePromo({ ...base, metodos: ['efectivo', 'transferencia'] }, { ...base, metodos: ['efectivo'] })).toEqual([
      { etiqueta: 'Métodos de pago', antes: 'efectivo y transferencia', despues: 'efectivo' },
    ])
    expect(cambiosDePromo({ ...base, metodos: ['transferencia', 'efectivo'] }, { ...base, metodos: ['efectivo', 'transferencia'] })).toEqual([])
    expect(cambiosDePromo(base, base)).toEqual([])
  })
})
