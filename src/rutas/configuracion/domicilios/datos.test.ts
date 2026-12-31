import { afterEach, describe, expect, it, vi } from 'vitest'
import { api } from '../../../api/cliente'
import { ErrorDeApi } from '../../../api/errores'
import { bajaDeVacios, darDeBaja, porQueNo, type Fila } from './datos'

const calle: Fila = { nivel: 'calle', id: 'c', nombre: 'Farol', domicilios: 5, residentes: 0 }
const vacios = { calles: 0, edificios: 1, domicilios: 5 }
const error = (estado: number, codigo: string, detalles?: Record<string, unknown>) => new ErrorDeApi(estado, { codigo, mensaje: 'x', ...(detalles ? { detalles } : {}) } as never)
const no409 = (detalles: unknown) => ({ error: { codigo: 'DOMICILIO_CON_VACIOS', mensaje: 'x', detalles }, response: new Response(null, { status: 409 }) }) as never
const bien = { data: {}, response: new Response(null, { status: 200 }) } as never
afterEach(() => vi.restoreAllMocks())

describe('dar de baja', () => {
  it('manda siempre `incluirVacios`, y `true` solo si adentro está lo que se vio', async () => {
    const post = vi.spyOn(api, 'POST').mockResolvedValueOnce(no409(vacios)).mockResolvedValue(bien)
    await darDeBaja(calle, vacios)
    expect(post.mock.calls.map((c) => (c[1] as { body: unknown }).body)).toEqual([{ incluirVacios: false }, { incluirVacios: true }])
  })
  it('si cambió lo de adentro, no insiste', async () => {
    const post = vi.spyOn(api, 'POST').mockResolvedValue(no409({ ...vacios, domicilios: 6 }))
    await expect(darDeBaja(calle, vacios)).rejects.toMatchObject({ estado: 409 })
    expect(post).toHaveBeenCalledTimes(1)
  })
  it('los vacíos en grupo van de mil en mil', async () => {
    const post = vi.spyOn(api, 'POST').mockResolvedValue(bien)
    await bajaDeVacios(Array.from({ length: 2001 }, (_, i) => String(i)))
    expect(post.mock.calls.map((c) => (c[1] as { body: { unidadIds: string[] } }).body.unidadIds.length)).toEqual([1000, 1000, 1])
  })
})

it('explica por qué no se guardó', () => {
  expect(porQueNo(error(0, 'SIN_CONEXION'))).toContain('no se sabe si se guardó')
  expect(porQueNo(error(404, 'NO_ENCONTRADO'))).toContain('Ya no está')
  expect(porQueNo(error(409, 'EDIFICIO_DUPLICADO', { existente: { id: 'e', nombre: 'Torre 4' } }))).toBe('Ya existe «Torre 4». Escribe otro nombre.')
  expect(porQueNo(error(409, 'UNIDADES_EN_CONFLICTO', { conflictos: ['A', 'B', 'C', 'D', 'E', 'F'].map((claveDestino) => ({ claveDestino })) }))).toContain('(A, B, C, D, E y 1 más)')
})
