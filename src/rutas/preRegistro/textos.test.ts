import { describe, expect, it } from 'vitest'
import { ErrorDeApi } from '../../api/errores'
import type { BorradorAlta } from '../alta/datos'
import { filasDelSubido, quienLoSubio, type Documento } from '../documentos/textos'
import { borradorDe, desdeCuando, esperaDe, perdidaDe, porQueNo, porQueNoSeEnvio, qrDe, soloDeLaCaja, soloDigitos, textoDeEspera, textoDePerdida, tomadoDe, type Retomado } from './textos'

const e = (estado: number, codigo: string, detalles?: Record<string, unknown>) => new ErrorDeApi(estado, { codigo, mensaje: 'De la API.', detalles })

describe('perdido: quién lo tiene', () => {
  it('otra caja, el mismo usuario en otro equipo y suelto dicen cosas distintas', () => {
    const texto = (motivo: string, tomadoPor: object | null) => textoDePerdida(perdidaDe(e(409, 'PRE_REGISTRO_PERDIDO', { motivo, tomadoPor, desde: null }))!)
    expect(texto('OTRA_CAJA', { nombre: 'caja.sur' })).toEqual({ titulo: 'Otra caja tomó este pre-registro.', texto: 'Lo tiene caja.sur. Aquí ya no se guarda.' })
    expect(texto('OTRA_CAJA', { nombre: '' }).texto).toContain('Lo tiene otra persona.')
    expect(texto('OTRA_SESION', { nombre: 'caja.norte' }).titulo).toBe('Este pre-registro se abrió en otro equipo con tu usuario.')
    expect(texto('SIN_TOMAR', null).titulo).toBe('Este pre-registro ya no está abierto en esta caja.')
  })
  it('cualquier otro error no es esto', () => {
    for (const x of [null, new Error('x'), e(409, 'PRE_REGISTRO_TOMADO'), e(409, 'ALTA_YA_REGISTRADA')]) expect(perdidaDe(x)).toBeNull()
  })
})

describe('retomar', () => {
  it('tomado por otra caja: desde qué hora, y el día si no fue hoy', () => {
    expect(tomadoDe(e(409, 'PRE_REGISTRO_TOMADO', { por: { nombre: 'caja.sur' }, desde: '2026-12-29T17:32:00.000Z' }))).toEqual({ por: 'caja.sur', desde: '2026-12-29T17:32:00.000Z' })
    const ZONA = 'America/Monterrey'
    expect(desdeCuando('2026-12-29T17:32:00.000Z', ZONA, new Date('2026-12-30T05:00:00.000Z'))).toBe(' desde las 11:32')
    expect(desdeCuando('2026-12-29T17:32:00.000Z', ZONA, new Date('2026-12-30T17:00:00.000Z'))).toBe(' desde el 29 dic 2026, 11:32')
    expect(desdeCuando(null, ZONA)).toBe('')
  })
  it('la espera sale de la respuesta, en minutos hacia arriba', () => {
    expect([290, 60, 1].map(textoDeEspera)).toEqual(['Espera 5 minutos y vuelve a intentar.', 'Espera 1 minuto y vuelve a intentar.', 'Espera 1 minuto y vuelve a intentar.'])
    expect(esperaDe(e(429, 'DEMASIADOS_INTENTOS', { reintentarEn: 42 }))).toBe(42)
    expect(esperaDe(e(429, 'DEMASIADOS_INTENTOS'))).toBe(300)
    expect(esperaDe(e(404, 'CODIGO_NO_SIRVE'))).toBeNull()
  })
  it('por qué no se pudo: la red, la espera o lo que diga la API', () => {
    expect(porQueNo(e(0, 'SIN_CONEXION'))).toBe('No se pudo conectar. Reintenta.')
    expect(porQueNo(e(429, 'DEMASIADOS_INTENTOS', { reintentarEn: 61 }))).toBe('Espera 2 minutos y vuelve a intentar.')
    expect(porQueNo(e(503, 'ALMACEN_NO_DISPONIBLE'))).toBe('De la API.')
  })
  it('manda solo dígitos', () => expect(soloDigitos(' 482-913 ')).toBe('482913'))
})

describe('el borrador que abre el alta', () => {
  const r: Retomado = {
    id: 'pre-1', venceEn: '2026-12-31T17:40:00.000Z', terminadoEn: '2026-12-29T17:35:00.000Z', tipo: 'residente', unidad: { id: 'u1', clave: 'UNO-A-102' }, nombre: 'María Ejemplo', tenencia: 'propietario',
    celular: '5555550100', correo: null, razonSocial: null, puesto: null, alumno: null, nivel: null, escuela: null, vehiculos: [{ placas: 'ABC1234' }], documentos: {} as Retomado['documentos'],
  }
  it('abre en TAGs, con la ancla del pre-registro y sin nada de la caja', () => {
    const b = borradorDe(r, null)
    expect(b).toMatchObject({ altaId: 'pre-1', preRegistro: { id: 'pre-1', venceEn: r.venceEn }, paso: 'TAGs', tipo: 'residente', tags: [], fiscales: null, vehiculos: [{ marcaModelo: '', placas: 'ABC1234' }] })
    expect(b.d).toMatchObject({ nombre: 'María Ejemplo', correo: '', nota: '' })
  })
  it('si esta caja lo perdió y lo vuelve a tomar, siguen los TAGs, la nota y la factura; de otro pre-registro, no', () => {
    const previo = { ...borradorDe(r, null), tags: [{ numero: '10000881', vehiculo: '0' }], fiscales: { rfc: 'XAXX010101000' } } as unknown as BorradorAlta
    previo.d = { ...previo.d, nota: 'Nota inventada', nombre: 'Otro nombre' }
    const b = borradorDe(r, previo)
    expect([b.tags, b.d.nota, b.fiscales, b.d.nombre]).toEqual([previo.tags, 'Nota inventada', previo.fiscales, 'María Ejemplo'])
    expect(borradorDe({ ...r, vehiculos: [] }, previo).tags).toEqual([{ numero: '10000881', vehiculo: '' }])
    expect(borradorDe({ ...r, id: 'pre-2' }, previo)).toMatchObject({ tags: [], fiscales: null, d: { nota: '' } })
    expect(borradorDe(r, { ...previo, preRegistro: undefined }).tags).toEqual([])
  })
  it('perdido, solo queda lo de la caja: ni nombre, teléfono, unidad o placas; al retomarlo siguen los TAGs, la nota y la factura', () => {
    const lleno = { ...borradorDe(r, null), tags: [{ numero: '10000881', vehiculo: '0' }], fiscales: { rfc: 'XAXX010101000' }, cobro: { nombre: 'María Ejemplo', tags: [] } } as unknown as BorradorAlta
    lleno.d = { ...lleno.d, nota: 'Nota inventada' }
    const queda = soloDeLaCaja(lleno)
    expect(JSON.stringify(queda)).not.toMatch(/María|5555550100|UNO-A-102|ABC1234/)
    expect(borradorDe(r, queda)).toMatchObject({ tags: [{ numero: '10000881', vehiculo: '' }], fiscales: { rfc: 'XAXX010101000' }, d: { nombre: 'María Ejemplo', nota: 'Nota inventada' } })
  })
})

const doc: Documento = { id: 'd1', clase: 'ine', descripcion: null, origen: 'fotos', paginas: 2, bytes: 1, subidoEn: '2026-12-29T17:28:00.000Z', subidoPor: { id: 'u1', nombre: 'caja.norte' }, enSuCelular: true }
it('lo que subió la persona en su celular nunca dice quién hizo el QR', () => {
  expect(quienLoSubio(doc)).toBe('en su celular')
  expect(JSON.stringify(filasDelSubido(doc))).not.toContain('caja.norte')
  expect(filasDelSubido({ ...doc, enSuCelular: false })).toContainEqual(['Lo subió', 'caja.norte'])
})

describe('el enlace por correo', () => {
  it('sin respuesta o con un 502 no se afirma que no salió; con un rechazo, sí', () => {
    for (const x of [e(502, 'CORREO_NO_ENVIADO'), e(0, 'SIN_CONEXION'), new Error('x')]) expect(porQueNoSeEnvio(x)).toEqual({ titulo: 'No pudimos confirmar el envío.', texto: 'Pregúntale si le llegó. Si no, revisa que el correo esté bien escrito e intenta otra vez, o usa el QR.' })
    expect(porQueNoSeEnvio(e(429, 'CORREOS_AGOTADOS', { reintentarEn: 90000 }))).toEqual({ titulo: 'No se envió el correo.', texto: 'De la API.' })
  })
  it('en el historial solo va el id', () => expect([{ qr: 'pre-1' }, { qr: 3 }, { retomada: 'x' }, null].map(qrDe)).toEqual(['pre-1', null, null, null]))
})
