// @vitest-environment jsdom
import { ThemeProvider } from '@mui/material/styles'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { act, cleanup, render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { createMemoryRouter, RouterProvider } from 'react-router-dom'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { tema } from '../tema/tema'
import { claves, type Yo } from './api'
import { AVISO_VIGENTE } from './aviso-privacidad/versiones'
import { rutasResidente } from './rutas'
import { TERMINOS_CONDICIONES_VIGENTES } from './terminos/versiones'

// Spec 031 (AC-14 a AC-17): la entrada sin código y «Cambiar contraseña» del Perfil, con el router y el cliente de la API de verdad;
// solo el `fetch` es simulado. Datos ficticios.

type Respuesta = [estado: number, cuerpo?: unknown]
const falso = vi.hoisted(() => {
  const estado = { llamadas: [] as { ruta: string; cuerpo: unknown }[], respuestas: {} as Record<string, unknown> }
  // `apiR` toma `fetch` al cargar el módulo, y en la app usa rutas relativas (mismo origen), que `Request` de Node no acepta.
  const Base = globalThis.Request
  globalThis.Request = class extends Base { constructor(url: string, init?: RequestInit) { super(new URL(url, 'http://localhost'), init) } } as typeof Request
  globalThis.fetch = (async (r: Request) => {
    const ruta = `${r.method} ${new URL(r.url).pathname.replace('/api/v1/residente', '')}`
    estado.llamadas.push({ ruta, cuerpo: r.method === 'GET' ? null : await r.clone().json().catch(() => null) })
    const [codigo, cuerpo] = (estado.respuestas[ruta] ?? [404, { codigo: 'NO_ENCONTRADO', mensaje: 'x' }]) as [number, unknown]
    if (codigo === 0) throw new TypeError('sin red')
    return new Response(cuerpo === undefined ? null : JSON.stringify(cuerpo), { status: codigo, headers: { 'content-type': 'application/json' } })
  }) as typeof fetch
  return estado
})
const responde = (r: Record<string, Respuesta>) => { Object.assign(falso.respuestas, r) }
const cuerposDe = (ruta: string) => falso.llamadas.filter((l) => l.ruta === ruta).map((l) => l.cuerpo)

const YO: Yo = {
  celular: '5512345678',
  titulares: [{ id: 't1', nombre: 'Ana López Ruiz', privada: { id: 'p1', nombre: 'Demo Norte' }, unidad: 'CN-031' }],
  titularActivoId: 't1',
  avisoPrivacidad: { vigente: AVISO_VIGENTE.version, aceptado: true },
  terminos: { vigente: TERMINOS_CONDICIONES_VIGENTES.version, aceptado: true },
}
const NUEVA = 'Nueva-clave-9'
const CREAR = 'POST /acceso/crear'
const CAMBIAR = 'POST /cuenta/contrasena'

beforeEach(() => {
  localStorage.clear()
  falso.llamadas = []
  falso.respuestas = {}
})
afterEach(() => {
  cleanup()
  vi.useRealTimers()
})

function abrir(ruta: string, yo: Yo | null) {
  const clientes = new QueryClient({ defaultOptions: { queries: { retry: false } } })
  clientes.setQueryData(claves.yo, yo)
  const router = createMemoryRouter([rutasResidente], { initialEntries: [ruta] })
  render(
    <ThemeProvider theme={tema}>
      <QueryClientProvider client={clientes}><RouterProvider router={router} /></QueryClientProvider>
    </ThemeProvider>,
  )
  return { router, clientes }
}

const campo = (etiqueta: string) => screen.getByLabelText<HTMLInputElement>(etiqueta, { exact: true, selector: 'input' })
const boton = (nombre: string) => screen.getByRole<HTMLButtonElement>('button', { name: nombre })
const aviso = () => screen.getByRole<HTMLInputElement>('checkbox', { name: /^He leído y acepto el aviso de privacidad/ })
const terminos = () => screen.getByRole<HTMLInputElement>('checkbox', { name: /^Acepto los términos y condiciones/ })

async function continuar(respuesta: unknown) {
  responde({ 'POST /acceso/celular': [200, respuesta] })
  const r = abrir('/residente/entrar', null)
  await userEvent.type(campo('Celular'), '5512345678')
  await userEvent.click(boton('Continuar'))
  return r
}

async function llenarCrear(repetida = NUEVA) {
  await screen.findByRole('heading', { name: 'Crea tu contraseña' })
  await userEvent.type(campo('Contraseña'), NUEVA)
  await userEvent.type(campo('Repite la contraseña'), repetida)
  await userEvent.click(aviso())
  await userEvent.click(terminos())
}

/** Lo que nunca debe quedar en el navegador ni en la caché de consultas. */
function sinRastro(clientes: QueryClient, secreto: string) {
  const guardado = JSON.stringify([{ ...localStorage }, { ...sessionStorage }, clientes.getQueryCache().getAll().map((q) => q.state.data), clientes.getMutationCache().getAll().map((m) => m.state)])
  expect(guardado).not.toContain(secreto)
}

describe('AC-14: primera vez sin código', () => {
  it('crea la cuenta con el aviso y los términos vigentes y entra, sin pasar por la pantalla del código', async () => {
    const { router, clientes } = await continuar({ siguiente: 'crear' })
    responde({ [CREAR]: [200, { ...YO, requiereElegirTitular: false }] })
    await screen.findByRole('heading', { name: 'Crea tu contraseña' })
    expect(screen.getByText('Es tu primera vez aquí. Con ella entrarás la próxima vez.')).toBeTruthy()
    expect(document.activeElement).toBe(campo('Contraseña'))
    expect(boton('Crear contraseña y entrar').disabled).toBe(true)
    await llenarCrear()
    await userEvent.click(boton('Crear contraseña y entrar'))
    await waitFor(() => expect(router.state.location.pathname).toBe('/residente'))
    expect(cuerposDe(CREAR)).toEqual([{ celular: '5512345678', contrasena: NUEVA, avisoPrivacidad: { version: AVISO_VIGENTE.version, sha256: AVISO_VIGENTE.sha256 }, terminos: { version: TERMINOS_CONDICIONES_VIGENTES.version, sha256: TERMINOS_CONDICIONES_VIGENTES.sha256 } }])
    expect(falso.llamadas.some((l) => l.ruta === 'POST /acceso/codigo')).toBe(false)
    sinRastro(clientes, NUEVA)
  })

  it('la casilla de WhatsApp llega desmarcada, no bloquea y marcada manda aceptaAvisos', async () => {
    await continuar({ siguiente: 'crear' })
    responde({ [CREAR]: [500, { codigo: 'ERROR', mensaje: 'Algo salió mal. Reintenta.' }] })
    await llenarCrear()
    const whatsapp = screen.getByRole<HTMLInputElement>('checkbox', { name: /^Acepto recibir notificaciones vía WhatsApp/ })
    expect(whatsapp.checked).toBe(false)
    expect(boton('Crear contraseña y entrar').disabled).toBe(false)
    await userEvent.click(whatsapp)
    await userEvent.click(boton('Crear contraseña y entrar'))
    expect(await screen.findByText('Algo salió mal. Reintenta.')).toBeTruthy()
    expect(cuerposDe(CREAR)[0]).toHaveProperty('aceptaAvisos', true)
    expect(campo('Contraseña').value).toBe(NUEVA)
  })

  it('contraseñas distintas: sale al dejar el campo, no mientras escribe, y no llama a la API', async () => {
    await continuar({ siguiente: 'crear' })
    await screen.findByRole('heading', { name: 'Crea tu contraseña' })
    await userEvent.type(campo('Contraseña'), NUEVA)
    await userEvent.type(campo('Repite la contraseña'), 'Nueva')
    expect(screen.queryByText('Las contraseñas no coinciden.')).toBeNull()
    await userEvent.tab()
    expect(screen.getByRole('alert').textContent).toBe('Las contraseñas no coinciden.')
    await userEvent.click(aviso())
    await userEvent.click(terminos())
    await userEvent.click(boton('Crear contraseña y entrar'))
    const repetida = campo('Repite la contraseña')
    expect(document.activeElement).toBe(repetida)
    expect(repetida.getAttribute('aria-invalid')).toBe('true')
    expect(document.getElementById(repetida.getAttribute('aria-describedby')!)?.textContent).toBe('Las contraseñas no coinciden.')
    expect(cuerposDe(CREAR)).toEqual([])
  })

  it('las casillas van en orden: aviso, términos (spec 025, maqueta 11) y WhatsApp, y llegan sin marcar', async () => {
    await continuar({ siguiente: 'crear' })
    await screen.findByRole('heading', { name: 'Crea tu contraseña' })
    const casillas = screen.getAllByRole<HTMLInputElement>('checkbox')
    expect(casillas).toEqual([aviso(), terminos(), screen.getByRole('checkbox', { name: /^Acepto recibir notificaciones vía WhatsApp/ })])
    expect(casillas.map((c) => c.checked)).toEqual([false, false, false])
    expect(screen.getByRole('link', { name: /^términos y condiciones/ }).getAttribute('href')).toBe('/residente/terminos')
  })

  it.each([['el aviso', aviso], ['los términos', terminos]])('sin marcar %s no se envía, ni con Enter', async (_, casilla) => {
    await continuar({ siguiente: 'crear' })
    await llenarCrear()
    await userEvent.click(casilla()) // la desmarca
    expect(boton('Crear contraseña y entrar').disabled).toBe(true)
    await userEvent.type(campo('Repite la contraseña'), '{Enter}')
    expect(cuerposDe(CREAR)).toEqual([])
  })

  it('409 CUENTA_YA_EXISTE: pasa a la contraseña con el campo vacío y no intenta entrar', async () => {
    const { clientes } = await continuar({ siguiente: 'crear' })
    responde({ [CREAR]: [409, { codigo: 'CUENTA_YA_EXISTE', mensaje: 'x' }] })
    await llenarCrear()
    await userEvent.click(boton('Crear contraseña y entrar'))
    await screen.findByRole('heading', { name: 'Escribe tu contraseña' })
    expect(screen.getByRole('status').textContent).toBe('Este celular ya tiene cuenta.Entra con tu contraseña.')
    expect(campo('Contraseña').value).toBe('')
    expect(document.activeElement).toBe(campo('Contraseña'))
    expect(cuerposDe('POST /sesion')).toEqual([])
    sinRastro(clientes, NUEVA)
  })

  it('401 SIN_TITULARES regresa al celular con «no registrado»', async () => {
    await continuar({ siguiente: 'crear' })
    responde({ [CREAR]: [401, { codigo: 'SIN_TITULARES', mensaje: 'x' }] })
    await llenarCrear()
    await userEvent.click(boton('Crear contraseña y entrar'))
    expect(await screen.findByText('Tu celular no está registrado. Pídelo en la caja.')).toBeTruthy()
  })

  it.each([
    ['AVISO_DESACTUALIZADO', 'Actualizamos el aviso de privacidad. Recarga la página.'],
    ['TERMINOS_DESACTUALIZADOS', 'Actualizamos los términos y condiciones. Recarga la página.'],
  ])('409 %s ofrece Recargar en lugar del botón', async (codigo, titulo) => {
    await continuar({ siguiente: 'crear' })
    responde({ [CREAR]: [409, { codigo, mensaje: 'x' }] })
    await llenarCrear()
    await userEvent.click(boton('Crear contraseña y entrar'))
    expect(await screen.findByRole('button', { name: 'Recargar' })).toBeTruthy()
    expect(screen.getByText(titulo)).toBeTruthy()
    expect(screen.queryByRole('button', { name: 'Crear contraseña y entrar' })).toBeNull()
  })

  it('«Cambiar» regresa al celular y borra las contraseñas y las casillas', async () => {
    await continuar({ siguiente: 'crear' })
    await llenarCrear()
    await userEvent.click(boton('Cambiar'))
    await userEvent.click(boton('Continuar'))
    await screen.findByRole('heading', { name: 'Crea tu contraseña' })
    expect([campo('Contraseña').value, campo('Repite la contraseña').value, aviso().checked, terminos().checked]).toEqual(['', '', false, false])
  })
})

describe('AC-15: la contraseña cuando la restablece la caja', () => {
  it('ofrece la caja y nunca el código; incorrecta: el error va en el campo, con el foco', async () => {
    await continuar({ siguiente: 'contrasena', recuperacion: 'caja' })
    responde({ 'POST /sesion': [401, { codigo: 'CONTRASENA_INCORRECTA', mensaje: 'La contraseña no es correcta.' }] })
    expect(await screen.findByText('¿La olvidaste o no la creaste tú?')).toBeTruthy()
    expect(screen.queryByRole('button', { name: /Olvidé/ })).toBeNull()
    await userEvent.type(campo('Contraseña'), 'otra-cosa-1')
    await userEvent.click(boton('Entrar'))
    expect((await screen.findByRole('alert')).textContent).toBe('La contraseña no es correcta. Revísala.')
    expect(document.activeElement).toBe(campo('Contraseña'))
    expect(campo('Contraseña').value).toBe('otra-cosa-1')
    await userEvent.type(campo('Contraseña'), 'x')
    expect(screen.queryByRole('alert')).toBeNull()
    expect(falso.llamadas.some((l) => l.ruta === 'POST /acceso/codigo')).toBe(false)
  })

  it('sin `recuperacion` sigue «Olvidé mi contraseña» con código', async () => {
    await continuar({ siguiente: 'contrasena' })
    responde({ 'POST /acceso/codigo': [200, { celularEnmascarado: '••• ••• 5678', reenviarEnSegundos: 60, venceEnSegundos: 600 }] })
    await userEvent.click(await screen.findByRole('button', { name: 'Olvidé mi contraseña' }))
    await screen.findByRole('heading', { name: 'Recupera tu contraseña' })
    expect(screen.queryByText('¿La olvidaste o no la creaste tú?')).toBeNull()
    expect(cuerposDe('POST /acceso/codigo')).toEqual([{ celular: '5512345678', proposito: 'recuperar' }])
  })

  it('429: sin el mensaje de la API, frena el botón y lo habilita solo a la hora, con lo escrito', async () => {
    await continuar({ siguiente: 'contrasena', recuperacion: 'caja' })
    responde({ 'POST /sesion': [429, { codigo: 'DEMASIADOS_INTENTOS', mensaje: 'Espera o recupera tu contraseña.', detalles: { reintentarEnSegundos: 2 } }] })
    await screen.findByRole('heading', { name: 'Escribe tu contraseña' })
    await userEvent.type(campo('Contraseña'), 'otra-cosa-1')
    await userEvent.click(boton('Entrar'))
    const alerta = await screen.findByRole('alert')
    expect(alerta.textContent).toMatch(/^Demasiados intentos\.Podrás intentar de nuevo a las \d{2}:\d{2}\.$/)
    expect(boton('Entrar').disabled).toBe(true)
    await waitFor(() => expect(boton('Entrar').disabled).toBe(false), { timeout: 5_000 })
    expect(screen.queryByRole('alert')).toBeNull()
    expect(campo('Contraseña').value).toBe('otra-cosa-1')
  })

  it('sin red: el mensaje de siempre junto al botón', async () => {
    await continuar({ siguiente: 'contrasena', recuperacion: 'caja' })
    responde({ 'POST /sesion': [0] })
    await screen.findByRole('heading', { name: 'Escribe tu contraseña' })
    await userEvent.type(campo('Contraseña'), 'otra-cosa-1')
    await userEvent.click(boton('Entrar'))
    expect((await screen.findByRole('alert')).textContent).toBe('No se pudo conectar con el servidor. Revisa la conexión y reintenta.')
  })
})

describe('AC-16: nada promete un código donde no lo hay', () => {
  it('Eliminar mi cuenta y la pantalla de crear', async () => {
    responde({ 'GET /perfil': [200, { nombre: 'Ana López Ruiz', correo: null, celular: '5512345678', unidad: 'CN-031', tenencia: 'propietario', privada: { nombre: 'Demo Norte' } }] })
    abrir('/residente/perfil', YO)
    await userEvent.click(await screen.findByRole('button', { name: 'Eliminar mi cuenta' }))
    expect(screen.getByRole('dialog').textContent).toContain('Para volver a entrar, tendrás que activar tu cuenta otra vez.')
    expect(screen.getByRole('dialog').textContent).not.toMatch(/código/)
    cleanup()
    await continuar({ siguiente: 'crear' })
    await screen.findByRole('heading', { name: 'Crea tu contraseña' })
    expect(document.body.textContent).not.toMatch(/código/)
  })
})

describe('AC-17: cambiar la contraseña desde el Perfil', () => {
  async function llenar(actual = 'Clave-demo-1', nueva = NUEVA, repetida = nueva) {
    await screen.findByRole('heading', { name: 'Cambiar contraseña' })
    await userEvent.type(campo('Contraseña actual'), actual)
    await userEvent.type(campo('Contraseña nueva'), nueva)
    await userEvent.type(campo('Repite la contraseña nueva'), repetida)
  }

  it('la actual incorrecta muestra el error en su campo y no saca de la sesión', async () => {
    responde({ [CAMBIAR]: [401, { codigo: 'CONTRASENA_INCORRECTA', mensaje: 'x' }] })
    const { router, clientes } = abrir('/residente/perfil/contrasena', YO)
    await llenar()
    await userEvent.click(boton('Guardar contraseña'))
    expect((await screen.findByRole('alert')).textContent).toBe('La contraseña actual no es correcta.')
    expect(document.activeElement).toBe(campo('Contraseña actual'))
    expect(campo('Contraseña nueva').value).toBe(NUEVA)
    expect(router.state.location.pathname).toBe('/residente/perfil/contrasena')
    expect(clientes.getQueryData(claves.yo)).toEqual(YO)
  })

  it('un 401 por sesión vencida en la misma ruta sí lleva a Entrar', async () => {
    responde({ [CAMBIAR]: [401, { codigo: 'NO_AUTENTICADO', mensaje: 'x' }] })
    const { router } = abrir('/residente/perfil/contrasena', YO)
    await llenar()
    await userEvent.click(boton('Guardar contraseña'))
    await waitFor(() => expect(router.state.location.pathname).toBe('/residente/entrar'))
  })

  it('al guardar manda actual y nueva, regresa a Perfil y avisa', async () => {
    responde({ [CAMBIAR]: [204] })
    const { router, clientes } = abrir('/residente/perfil/contrasena', YO)
    await llenar()
    await userEvent.click(boton('Guardar contraseña'))
    await waitFor(() => expect(router.state.location.pathname).toBe('/residente/perfil'))
    expect(await screen.findByText('Contraseña cambiada.')).toBeTruthy()
    expect(cuerposDe(CAMBIAR)).toEqual([{ actual: 'Clave-demo-1', nueva: NUEVA }])
    sinRastro(clientes, NUEVA)
    sinRastro(clientes, 'Clave-demo-1')
  })

  it.each([
    ['Contraseña nueva', NUEVA, NUEVA, NUEVA, 'La contraseña nueva debe ser distinta de la actual.'],
    ['Repite la contraseña nueva', 'Clave-demo-1', NUEVA, 'Nueva-clave-8', 'Las contraseñas no coinciden.'],
  ])('valida en la web el campo «%s» sin llamar a la API', async (etiqueta, actual, nueva, repetida, mensaje) => {
    abrir('/residente/perfil/contrasena', YO)
    await llenar(actual, nueva, repetida)
    await userEvent.click(boton('Guardar contraseña'))
    expect(screen.getByRole('alert').textContent).toBe(mensaje)
    expect(document.activeElement).toBe(campo(etiqueta))
    expect(cuerposDe(CAMBIAR)).toEqual([])
  })

  it('el 400 de la nueva va en su campo', async () => {
    responde({ [CAMBIAR]: [400, { codigo: 'VALIDACION', mensaje: 'x', campos: [{ campo: 'nueva', codigo: 'larga', mensaje: 'Usa 128 caracteres o menos.' }] }] })
    abrir('/residente/perfil/contrasena', YO)
    await llenar()
    await userEvent.click(boton('Guardar contraseña'))
    expect((await screen.findByRole('alert')).textContent).toBe('Usa 128 caracteres o menos.')
    expect(document.activeElement).toBe(campo('Contraseña nueva'))
  })

  it('409 CONTRASENA_CAMBIADA invita a reintentar, con la sesión y lo escrito', async () => {
    const mensaje = 'Tu contraseña cambió mientras la actualizabas. Vuelve a intentarlo.'
    responde({ [CAMBIAR]: [409, { codigo: 'CONTRASENA_CAMBIADA', mensaje }] })
    const { router } = abrir('/residente/perfil/contrasena', YO)
    await llenar()
    await userEvent.click(boton('Guardar contraseña'))
    expect((await screen.findByRole('alert')).textContent).toBe(mensaje)
    expect(boton('Guardar contraseña').disabled).toBe(false)
    expect(campo('Contraseña actual').value).toBe('Clave-demo-1')
    expect(router.state.location.pathname).toBe('/residente/perfil/contrasena')
  })

  it('429 sin hora: pide esperar y no deja el botón trabado', async () => {
    responde({ [CAMBIAR]: [429, { codigo: 'DEMASIADOS_INTENTOS', mensaje: 'x' }] })
    abrir('/residente/perfil/contrasena', YO)
    await llenar()
    await userEvent.click(boton('Guardar contraseña'))
    expect((await screen.findByRole('alert')).textContent).toBe('Demasiados intentos.Espera unos minutos y vuelve a intentar.')
    expect(boton('Guardar contraseña').disabled).toBe(false)
  })

  it('/residente/recuperar con sesión lleva a esta pantalla, sin pedir código', async () => {
    const { router } = abrir('/residente/recuperar', YO)
    await screen.findByRole('heading', { name: 'Cambiar contraseña' })
    await act(async () => {})
    expect(router.state.location.pathname).toBe('/residente/perfil/contrasena')
    expect(falso.llamadas.some((l) => l.ruta === 'POST /acceso/codigo')).toBe(false)
  })
})
