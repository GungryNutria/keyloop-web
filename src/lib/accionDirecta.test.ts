import { expect, it, vi } from 'vitest'
import { comoErrorDeApi, errorDeRed } from '../api/errores'
import { enviarSinRepetir, esSinConexion } from './accionDirecta'

// Spec 035 (R5): nunca decir que algo se hizo, o que no, si no se sabe; y nunca mandarlo dos veces a ciegas.

const rechazo = (codigo: string, estado = 422) => comoErrorDeApi(estado, { codigo, mensaje: `mensaje de ${codigo}` })
const base = { yaHecha: ['YA'], habiaDuda: false }
const falla = (e: unknown) => vi.fn(() => Promise.reject(e))

it('con respuesta, no relee', async () => {
  const releer = vi.fn()
  expect(await enviarSinRepetir({ ...base, enviar: async () => 'hecha', releer })).toBe('hecha')
  expect(releer).not.toHaveBeenCalled()
})

it('respuesta perdida: si al releer ya quedó hecha, es el resultado; si no, no afirma nada', async () => {
  expect(await enviarSinRepetir({ ...base, enviar: falla(errorDeRed()), releer: async () => 'hecha' })).toBe('hecha')
  await expect(enviarSinRepetir({ ...base, enviar: falla(errorDeRed()), releer: async () => null })).rejects.toSatisfy(esSinConexion)
  await expect(enviarSinRepetir({ ...base, enviar: falla(errorDeRed()), releer: falla(errorDeRed()) })).rejects.toSatisfy(esSinConexion)
})

it('un rechazo de la API es un «no se hizo» y no relee', async () => {
  const releer = vi.fn()
  await expect(enviarSinRepetir({ ...base, enviar: falla(rechazo('DIA_CERRADO', 409)), releer })).rejects.toMatchObject({ error: { codigo: 'DIA_CERRADO' } })
  expect(releer).not.toHaveBeenCalled()
})

it('«ya se había hecho» (doble clic, o el primer envío sí se guardó): relee y muestra el estado real', async () => {
  expect(await enviarSinRepetir({ ...base, enviar: falla(rechazo('YA')), releer: async () => 'hecha' })).toBe('hecha')
  await expect(enviarSinRepetir({ ...base, enviar: falla(rechazo('YA')), releer: async () => null })).rejects.toMatchObject({ error: { codigo: 'YA' } })
  // Sin poder leer, tampoco se dice que no se hizo.
  await expect(enviarSinRepetir({ ...base, enviar: falla(rechazo('YA')), releer: falla(errorDeRed()) })).rejects.toSatisfy(esSinConexion)
})

it('un 5xx deja en duda: el de la API revirtió (rechazo); el del proxy, o sin poder releer, es «sin conexión»', async () => {
  const deLaApi = rechazo('ERROR_INTERNO', 500)
  const delProxy = comoErrorDeApi(504, '<html>')
  expect(await enviarSinRepetir({ ...base, enviar: falla(delProxy), releer: async () => 'hecha' })).toBe('hecha')
  await expect(enviarSinRepetir({ ...base, enviar: falla(deLaApi), releer: async () => null })).rejects.toMatchObject({ error: { codigo: 'ERROR_INTERNO' } })
  await expect(enviarSinRepetir({ ...base, enviar: falla(delProxy), releer: async () => null })).rejects.toSatisfy(esSinConexion)
  await expect(enviarSinRepetir({ ...base, enviar: falla(deLaApi), releer: falla(errorDeRed()) })).rejects.toSatisfy(esSinConexion)
})

it('Reintentar con duda relee antes: si ya quedó, no manda otra vez; si no puede leer, tampoco', async () => {
  const enviar = vi.fn(async () => 'otra vez')
  expect(await enviarSinRepetir({ ...base, habiaDuda: true, enviar, releer: async () => 'hecha' })).toBe('hecha')
  await expect(enviarSinRepetir({ ...base, habiaDuda: true, enviar, releer: falla(rechazo('SIN_PERMISO', 403)) })).rejects.toSatisfy(esSinConexion)
  expect(enviar).not.toHaveBeenCalled()
  expect(await enviarSinRepetir({ ...base, habiaDuda: true, enviar, releer: async () => null })).toBe('otra vez')
})
