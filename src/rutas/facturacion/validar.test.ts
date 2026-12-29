import qrcode from 'qrcode-generator'
import jsQR from 'jsqr'
import { describe, expect, it } from 'vitest'
import { ErrorDeApi } from '../../api/errores'
import type { CatalogoFiscal, DatosFiscales } from './datos'
import { conDatosFiscales } from './datos'
import { rfcDelQr } from './qr'
import { ayudaDeRfc, capturarCodigoPostal, capturarRfc, errorDeCodigoPostal, errorDeRfc, erroresDeLaApi, MSG_RFC_FORMATO, personaDe, regimenesPara, revisarDatos, usosPara } from './validar'

const CATALOGO: CatalogoFiscal = {
  regimenes: [
    { clave: '601', nombre: 'General de Ley Personas Morales', fisica: false, moral: true },
    { clave: '605', nombre: 'Sueldos y salarios', fisica: true, moral: false },
    { clave: '612', nombre: 'Actividades empresariales y profesionales', fisica: true, moral: false },
    { clave: '626', nombre: 'Simplificado de Confianza', fisica: true, moral: true },
  ],
  usos: [
    { clave: 'G03', nombre: 'Gastos en general', regimenes: ['601', '612', '626'] },
    { clave: 'S01', nombre: 'Sin efectos fiscales', regimenes: ['601', '605', '612', '626'] },
  ],
}
const BUENOS: DatosFiscales = { rfc: 'EEMA800101AB1', razonSocial: ' MARÍA  EJEMPLO DEMO ', regimenFiscal: '612', codigoPostal: '64000', usoCfdi: 'G03', correo: ' Facturas@Ejemplo.test ' }

describe('datos de facturación (spec 044)', () => {
  it('RFC como en keyloop-api: 13 de persona, 12 de empresa, con fecha válida', () => {
    expect(personaDe('EEMA800101AB1')).toBe('fisica')
    expect(personaDe('TDE200101AB2')).toBe('moral')
    expect(personaDe('Ñ&A200101AB2')).toBe('moral')
    for (const malo of ['EEMA801301AB1', 'EEMA800132AB1', 'EEMA80010', 'EEMA800101AB12', '']) expect(personaDe(malo)).toBeNull()
    expect(capturarRfc('', ' eema-800101 ab1').valor).toBe('EEMA800101AB1')
  })

  it('RFC: 13 como máximo; lo pegado se limpia y, si no cabe, no se corta: se rechaza y se avisa', () => {
    expect(capturarRfc('', 'eema800101ab1xyz')).toEqual({ valor: '', noCabe: true })
    expect(capturarRfc('TDE', 'TDE200101AB2 y algo más')).toEqual({ valor: 'TDE', noCabe: true })
    expect(capturarRfc('', 'EEMA-800101-AB1')).toEqual({ valor: 'EEMA800101AB1', noCabe: false })
    // Una tecla de más con el campo lleno no entra, esté donde esté el cursor.
    expect(capturarRfc('EEMA800101AB1', 'EEMAZ800101AB1')).toEqual({ valor: 'EEMA800101AB1', noCabe: false })
    expect(capturarRfc('EEMA800101AB1', 'EEMA800101AB1 ').valor).toBe('EEMA800101AB1')
    // Un valor de antes que ya pasaba del tope: borrar siempre se puede, de uno en uno o varios.
    expect(capturarRfc('EEMA800101AB1XY', 'EEMA800101AB1X')).toEqual({ valor: 'EEMA800101AB1X', noCabe: false })
    expect(capturarCodigoPostal('64000123', '640001')).toEqual({ valor: '640001', noCabe: false })
    expect(errorDeRfc('EEMA800101AB1X', 'escribe')).toBe('El RFC lleva 13 letras y números, o 12 si es empresa.')
    expect(errorDeCodigoPostal('640001', 'escribe')).toBe('Escribe los 5 números.')
  })

  it('código postal: solo números, 5 como máximo; lo pegado que no cabe no se corta', () => {
    expect(capturarCodigoPostal('', 'C.P. 64000')).toEqual({ valor: '64000', noCabe: false })
    // Cortarlo daría «51236»: un código postal válido y falso.
    expect(capturarCodigoPostal('', 'Calle 5 #123, CP 64000')).toEqual({ valor: '', noCabe: true })
    expect(capturarCodigoPostal('', '640001')).toEqual({ valor: '', noCabe: true })
    expect(capturarCodigoPostal('64000', '640009')).toEqual({ valor: '64000', noCabe: false })
    expect(capturarCodigoPostal('640', '64a0').valor).toBe('640')
  })

  it('RFC en el momento: incompleto no se marca; completo o al salir, sí', () => {
    expect(errorDeRfc('EEMA8001', 'escribe')).toBeUndefined()
    // 12 que no son de empresa pueden ser de una persona a la que le falta uno.
    expect(errorDeRfc('EEMA800101AB', 'escribe')).toBeUndefined()
    expect(errorDeRfc('EEMA800101AB', 'sale')).toBe(MSG_RFC_FORMATO)
    expect(errorDeRfc('EEMA801301AB1', 'escribe')).toBe(MSG_RFC_FORMATO)
    expect(errorDeRfc('XAXX010101000', 'escribe')).toBe('Ese RFC es genérico: escribe el de la persona.')
    expect(errorDeRfc('EEMA8001', 'sale')).toBe('El RFC lleva 13 letras y números, o 12 si es empresa.')
    expect(errorDeRfc('', 'sale')).toBeUndefined()
    expect(errorDeRfc('', 'guarda')).toBe('El RFC lleva 13 letras y números, o 12 si es empresa.')
    for (const bueno of ['EEMA800101AB1', 'TDE200101AB2']) for (const cuando of ['escribe', 'sale', 'guarda'] as const) expect(errorDeRfc(bueno, cuando)).toBeUndefined()
    expect([ayudaDeRfc('EEMA800101AB1'), ayudaDeRfc('TDE200101AB2'), ayudaDeRfc('EEMA80'), ayudaDeRfc('XAXX010101000')]).toEqual(['RFC de persona', 'RFC de empresa', undefined, undefined])
  })

  it('código postal en el momento', () => {
    expect(errorDeCodigoPostal('640', 'escribe')).toBeUndefined()
    expect(errorDeCodigoPostal('640', 'sale')).toBe('Escribe los 5 números.')
    expect(errorDeCodigoPostal('', 'sale')).toBeUndefined()
    expect(errorDeCodigoPostal('', 'guarda')).toBe('Escribe los 5 números.')
    expect(errorDeCodigoPostal('64000', 'escribe')).toBeUndefined()
  })

  it('correctos: salen limpios', () => {
    expect(revisarDatos(BUENOS, CATALOGO, [])).toEqual({ datos: { ...BUENOS, razonSocial: 'MARÍA EJEMPLO DEMO', correo: 'facturas@ejemplo.test' } })
  })

  it('vacíos y malos: cada campo con su error del diseño', () => {
    expect(revisarDatos({ rfc: '', razonSocial: ' ', regimenFiscal: '', codigoPostal: '640', usoCfdi: '', correo: '' }, CATALOGO, [])).toEqual({ errores: {
      rfc: 'El RFC lleva 13 letras y números, o 12 si es empresa.', codigoPostal: 'Escribe los 5 números.', razonSocial: 'Falta el nombre.',
      regimenFiscal: 'Elige el régimen.', usoCfdi: 'Elige el uso.', correo: 'Falta el correo para la factura.',
    } })
    expect(revisarDatos({ ...BUENOS, rfc: 'XAXX010101000', correo: 'algo@' }, CATALOGO, [])).toMatchObject({ errores: { rfc: 'Ese RFC es genérico: escribe el de la persona.', correo: expect.any(String) } })
    expect(revisarDatos({ ...BUENOS, regimenFiscal: '605' }, CATALOGO, [])).toEqual({ errores: { usoCfdi: 'No va con el régimen 605. Elige S01 · Sin efectos fiscales.' } })
    // El régimen de una persona no vale para una empresa.
    expect(revisarDatos({ ...BUENOS, rfc: 'TDE200101AB2' }, CATALOGO, [])).toMatchObject({ errores: { regimenFiscal: 'Elige el régimen.' } })
  })

  it('las listas: el régimen según la persona y la constancia; el uso, primero los que van', () => {
    const claves = (x: { clave: string }[]) => x.map((r) => r.clave)
    expect(claves(regimenesPara(CATALOGO, '', []))).toEqual(['601', '605', '612', '626'])
    expect(claves(regimenesPara(CATALOGO, 'EEMA800101AB1', []))).toEqual(['605', '612', '626'])
    expect(claves(regimenesPara(CATALOGO, 'EEMA800101AB1', ['605', '626']))).toEqual(['605', '626'])
    expect(claves(regimenesPara(CATALOGO, 'TDE200101AB2', ['605']))).toEqual(['601', '626'])
    expect(claves(usosPara(CATALOGO, '605'))).toEqual(['S01', 'G03'])
  })

  it('los errores de la API van a su campo; los de otra cosa, no', () => {
    const e = (campo: string) => new ErrorDeApi(400, { codigo: 'VALIDACION', mensaje: 'x', campos: [{ campo, codigo: 'invalido', mensaje: 'Mal.' }] })
    expect(erroresDeLaApi(e('rfc'))).toEqual({ rfc: 'Mal.' })
    expect(erroresDeLaApi(e('alta.titular.datosFiscales.usoCfdi'))).toEqual({ usoCfdi: 'Mal.' })
    expect(erroresDeLaApi(e('nombre'))).toEqual({})
    expect(erroresDeLaApi(new Error('x'))).toEqual({})
  })

  it('el alta sin datos de facturación manda lo de siempre', () => {
    const titular = { tipo: 'proveedor' as const, nombre: 'Rosa' }
    expect(conDatosFiscales(titular, null)).toBe(titular)
    expect(conDatosFiscales(titular, BUENOS)).toEqual({ ...titular, datosFiscales: BUENOS })
  })
})

describe('QR de la constancia (spec 044)', () => {
  const RUTA = 'https://siat.sat.gob.mx/app/qr/faces/pages/mobile/validadorqr.jsf'
  it('sale solo el RFC, leído de la imagen', () => {
    const qr = qrcode(0, 'M')
    qr.addData(`${RUTA}?D1=10&D2=1&D3=99887766554_EEMA800101AB1`)
    qr.make()
    const [lado, margen] = [4, 4]
    const n = (qr.getModuleCount() + margen * 2) * lado
    const data = new Uint8ClampedArray(n * n * 4).fill(255)
    for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) {
      const [f, c] = [Math.floor(y / lado) - margen, Math.floor(x / lado) - margen]
      if (f >= 0 && c >= 0 && f < qr.getModuleCount() && c < qr.getModuleCount() && qr.isDark(f, c)) data.fill(0, (y * n + x) * 4, (y * n + x) * 4 + 3)
    }
    expect(rfcDelQr(jsQR(data, n, n)!.data)).toBe('EEMA800101AB1')
  })

  it.each([['A&B200101AB2'], ['ÑOÑ200101AB2']])('empresas con «&» y «Ñ»: %s', (rfc) => {
    expect(rfcDelQr(`${RUTA}?D1=10&D2=1&D3=1_${rfc}`)).toBe(rfc)
    expect(rfcDelQr(`${RUTA}?D1=10&D2=1&D3=1_${encodeURIComponent(rfc)}`)).toBe(rfc)
    expect(rfcDelQr(`${RUTA}?D1=10&D2=1&D3=1_${rfc.replaceAll('Ñ', '%D1')}`)).toBe(rfc)
  })

  const D = '?D1=10&D2=1&D3=1_EEMA800101AB1'
  it.each([
    ['otro host', `https://siat.sat.gob.mx.ejemplo.test/app/qr/faces/pages/mobile/validadorqr.jsf${D}`],
    ['un subdominio', RUTA.replace('siat.', 'x.siat.') + D],
    ['otro puerto', RUTA.replace('.mx/', '.mx:8443/') + D],
    ['usuario en la dirección', RUTA.replace('https://', 'https://siat.sat.gob.mx@ejemplo.test/') + D],
    ['con usuario', RUTA.replace('https://', 'https://a:b@') + D],
    ['sin https', RUTA.replace('https:', 'http:') + D],
    ['otra ruta', RUTA.replace('validadorqr', 'otra') + D],
    ['ruta con «..»', RUTA.replace('/mobile/', '/mobile/../') + D],
    ['otro documento del SAT', RUTA + D.replace('D1=10', 'D1=26')],
    ['RFC genérico', RUTA + D.replace('EEMA800101AB1', 'XAXX010101000')],
    ['algo después del RFC', `${RUTA}${D}&otra=1`],
    ['javascript', `javascript:alert(1)//${RUTA}${D}`],
    ['texto', 'EEMA800101AB1'],
    ['nada', ''],
  ])('se rechaza %s', (_, texto) => { expect(rfcDelQr(texto)).toBeNull() })
})
