import { describe, expect, it } from 'vitest'
import { crearCliente, ELEGIR_PRIVADA, eventosApi, NO_AUTENTICADO } from './cliente'

function respuesta(estado: number, cuerpo?: unknown) {
  return () =>
    Promise.resolve(
      new Response(cuerpo === undefined ? null : JSON.stringify(cuerpo), {
        status: estado,
        headers: { 'content-type': 'application/json' },
      }),
    )
}

// Anota qué eventos de sesión dispara una llamada.
async function eventosDe(llamada: (c: ReturnType<typeof crearCliente>) => Promise<unknown>, fetch: () => Promise<Response>) {
  const vistos: string[] = []
  const a = () => vistos.push(NO_AUTENTICADO)
  const b = () => vistos.push(ELEGIR_PRIVADA)
  eventosApi.addEventListener(NO_AUTENTICADO, a)
  eventosApi.addEventListener(ELEGIR_PRIVADA, b)
  try {
    await llamada(crearCliente('http://api.prueba', fetch))
  } finally {
    eventosApi.removeEventListener(NO_AUTENTICADO, a)
    eventosApi.removeEventListener(ELEGIR_PRIVADA, b)
  }
  return vistos
}

describe('cliente de la API: eventos de sesión', () => {
  it('401 en una llamada cualquiera avisa que la sesión venció', async () => {
    const v = await eventosDe((c) => c.GET('/api/v1/privadas'), respuesta(401, { codigo: 'NO_AUTENTICADO', mensaje: 'x' }))
    expect(v).toEqual([NO_AUTENTICADO])
  })

  it('401 al entrar (POST /sesion) es contraseña incorrecta, no sesión vencida', async () => {
    const v = await eventosDe(
      (c) => c.POST('/api/v1/sesion', { body: { usuario: 'a', contrasena: 'b' } }),
      respuesta(401, { codigo: 'NO_AUTENTICADO', mensaje: 'x' }),
    )
    expect(v).toEqual([])
  })

  it('409 ELEGIR_PRIVADA pide elegir privada', async () => {
    const v = await eventosDe((c) => c.GET('/api/v1/privadas'), respuesta(409, { codigo: 'ELEGIR_PRIVADA', mensaje: 'x' }))
    expect(v).toEqual([ELEGIR_PRIVADA])
  })

  it('otro 409 no dispara nada', async () => {
    const v = await eventosDe((c) => c.GET('/api/v1/privadas'), respuesta(409, { codigo: 'TAG_DUPLICADO', mensaje: 'x' }))
    expect(v).toEqual([])
  })

  it('403 SIN_PERMISO no cierra la sesión: lo muestra la pantalla', async () => {
    const v = await eventosDe((c) => c.GET('/api/v1/privadas'), respuesta(403, { codigo: 'SIN_PERMISO', mensaje: 'x' }))
    expect(v).toEqual([])
  })
})
