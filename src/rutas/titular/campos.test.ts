import { describe, expect, it } from 'vitest'
import { camposDeEscolar, validarCampo } from './campos'

describe('validarCampo (completar un dato vacío)', () => {
  it('pide el dato si viene en blanco', () => {
    expect(validarCampo('placas', '   ')).toEqual({ error: 'Escribe el dato o cancela.' })
  })
  it('valida el celular y lo entrega sin espacios', () => {
    expect(validarCampo('celular', '871000006')).toEqual({ error: 'Escriba un teléfono de 10 dígitos' })
    expect(validarCampo('celular', '871 000 0060')).toEqual({ valor: '8710000060' })
  })
  it('valida y normaliza el correo', () => {
    expect(validarCampo('correo', 'rosa@')).toHaveProperty('error')
    expect(validarCampo('correo', ' Rosa@Correo.Example ')).toEqual({ valor: 'rosa@correo.example' })
  })
  it('recorta el texto libre', () => {
    expect(validarCampo('placas', ' QWE-111-A ')).toEqual({ valor: 'QWE-111-A' })
  })
})

describe('camposDeEscolar (spec 040, A7 y A8)', () => {
  it('padre: alumno y nivel; personal escolar: la escuela; sin la relación, nada', () => {
    expect(camposDeEscolar('padre de familia')).toEqual(['alumno', 'nivel'])
    expect(camposDeEscolar('docente')).toEqual(['escuela'])
    expect(camposDeEscolar(null)).toEqual([])
    expect(camposDeEscolar('')).toEqual([])
  })
})
