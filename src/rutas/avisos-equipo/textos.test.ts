import { describe, expect, it } from 'vitest'
import { cuerpoDelAviso, hastaCuando, horaLocal, largo, paraQuien, porLeer, recortar, validarAviso, type Captura, type MiAviso } from './textos'

const AHORA = '2026-12-29T17:20'
const captura = (x: Partial<Captura> = {}): Captura => ({
  titulo: ' Hoy cerramos ', texto: 'Uno\nDos ', roles: ['cajero'], programar: false, inicio: { fecha: '', hora: '' }, fin: { fecha: '2026-12-29', hora: '19:00' }, ...x,
})
const aviso = (id: string, x: Partial<MiAviso> = {}): MiAviso => ({ id, titulo: id, texto: id, autor: 'admin.demo', roles: ['cajero'], inicio: '', fin: '', entendido: false, ...x })

it('cuenta y recorta por caracteres, como la API: un emoji es uno y no se parte', () => {
  expect(largo('a🙂b')).toBe(3)
  expect(recortar('🙂'.repeat(61), 60)).toBe('🙂'.repeat(60))
  expect(recortar('corto', 60)).toBe('corto')
})

it('para quién y hasta cuándo, en la hora de la privada', () => {
  expect(paraQuien(['administrador', 'cajero', 'supervisor'])).toBe('todos')
  expect(paraQuien(['supervisor', 'cajero'])).toBe('cajeros y supervisores')
  expect(hastaCuando('2026-12-30T01:00:00.000Z', '2026-12-29', 'America/Monterrey')).toBe('hasta hoy, 19:00')
  expect(hastaCuando('2027-01-02T05:59:00.000Z', '2026-12-29', 'America/Monterrey')).toBe('hasta 1 ene 2027, 23:59')
  expect(horaLocal(new Date('2026-12-30T06:05:00.000Z'), 'America/Monterrey')).toBe('2026-12-30T00:05')
  expect(horaLocal(new Date('2026-12-30T06:05:00.000Z'), 'America/Tijuana')).toBe('2026-12-29T22:05')
})

it('por leer: en su orden, sin lo entendido, lo ya tocado aquí ni lo propio', () => {
  const lista = [aviso('a'), aviso('b', { entendido: true }), aviso('c'), aviso('d', { autor: 'yo' }), aviso('e')]
  expect(porLeer(lista, new Set(['c']), 'yo').map((x) => x.id)).toEqual(['a', 'e'])
  expect(porLeer(undefined, new Set(), 'yo')).toEqual([])
})

describe('captura', () => {
  it('«ahora» no manda inicio; programado, la hora de pared', () => {
    expect(cuerpoDelAviso(captura())).toEqual({ titulo: 'Hoy cerramos', texto: 'Uno\nDos', roles: ['cajero'], fin: '2026-12-29T19:00' })
    expect(cuerpoDelAviso(captura({ programar: true, inicio: { fecha: '2027-01-02', hora: '09:00' }, fin: { fecha: '2027-01-15', hora: '23:59' } }))).toMatchObject({ inicio: '2027-01-02T09:00', fin: '2027-01-15T23:59' })
  })
  it('lo que falta, lo que ya pasó y lo que termina antes de empezar', () => {
    expect(validarAviso(captura(), AHORA)).toEqual({})
    expect(validarAviso(captura({ titulo: ' ', texto: '\n', roles: [], fin: { fecha: '', hora: '19:00' } }), AHORA)).toEqual({ titulo: 'Escribe el título.', texto: 'Escribe el texto.', roles: 'Elige al menos un rol.', fin: 'Elige la fecha y la hora.' })
    const programado = (fecha: string, hora: string) => validarAviso(captura({ programar: true, inicio: { fecha, hora } }), AHORA)
    expect(programado('2026-12-29', '')).toEqual({ inicio: 'Elige la fecha y la hora.' })
    expect(programado('2026-12-29', '17:19')).toEqual({ inicio: 'Esa hora ya pasó. Elige otra o publícalo ahora.' })
    expect(programado('2026-12-29', '19:00')).toEqual({ fin: 'Termina antes de empezar. Cambia la fecha o la hora.' })
    // El fin de uno que empieza ahora lo juzga la API con su reloj.
    expect(validarAviso(captura({ fin: { fecha: '2020-01-01', hora: '00:00' } }), AHORA)).toEqual({})
  })
})
