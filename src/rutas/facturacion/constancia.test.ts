import { describe, expect, it } from 'vitest'
import { leerConstancia, renglonesDe, type Trozo } from './constancia'

// Constancias inventadas: no se ha visto una real. Se prueba lo que se sabe del acomodo y, sobre todo, que lo dudoso quede vacío.

const RFC = 'EEMA800101AB1'
const CURP = 'EEMA800101MNLJMR09'
const BASE = [
  'CÉDULA DE IDENTIFICACIÓN FISCAL\tCONSTANCIA DE SITUACIÓN FISCAL', RFC, 'Registro Federal de Contribuyentes', 'idCIF: 99887766554',
  'Datos de Identificación del Contribuyente:', `RFC:\t${RFC}`, `CURP:\t${CURP}`, 'Nombre (s):\tMARÍA', 'Primer Apellido:\tEJEMPLO', 'Segundo Apellido:\tDEMO',
  'Fecha inicio de operaciones:\t01 DE ENERO DE 2015', 'Estatus en el padrón:\tACTIVO', 'Nombre Comercial:',
  'Datos del domicilio registrado', 'Código Postal:64000\tTipo de Vialidad: CALLE', 'Nombre de Vialidad: CALLE INVENTADA\tNúmero Exterior: 4321',
  'Regímenes:', 'Régimen\tFecha Inicio\tFecha Fin', 'Régimen de las Personas Físicas con Actividades Empresariales y Profesionales\t01/01/2015',
  'Obligaciones:', 'Pago mensual por arrendamiento',
]
const COMPLETA = { rfc: RFC, razonSocial: 'MARÍA EJEMPLO DEMO', codigoPostal: '64000', regimenes: ['612'] }
/** Cambia el renglón que empieza así (o lo quita, con `null`). */
const con = (...cambios: [empieza: string, nuevo: string | string[] | null][]) =>
  BASE.flatMap((r) => { const c = cambios.find(([e]) => r.startsWith(e)); return !c ? [r] : c[1] === null ? [] : [c[1]].flat() })

describe('leerConstancia (spec 044)', () => {
  it('persona: RFC, nombre completo, código postal y régimen; nada más sale', () => {
    expect(leerConstancia(BASE)).toEqual(COMPLETA)
    expect(JSON.stringify(leerConstancia(BASE))).not.toMatch(/INVENTADA|4321|99887766554|MNLJMR/)
  })

  it('empresa: la razón social sin el régimen de capital', () => {
    const r = leerConstancia(['CONSTANCIA DE SITUACIÓN FISCAL', 'RFC: TDE200101AB2', 'Denominación/Razón Social: TRANSPORTES DEMO 3 HERMANOS', 'Régimen Capital: SA DE CV', 'Código Postal: 64000',
      'Regímenes:', 'Régimen General de Ley Personas Morales 01/01/2020', 'Obligaciones:'])
    expect(r).toEqual({ rfc: 'TDE200101AB2', razonSocial: 'TRANSPORTES DEMO 3 HERMANOS', codigoPostal: '64000', regimenes: ['601'] })
  })

  it('sin acentos, en mayúsculas o con las palabras pegadas también se lee', () => {
    const raro = BASE.map((r) => (/^(RFC|CURP|Nombre \(|Primer|Segundo|C[óo]digo|EEMA)/.test(r) ? r.replace(/^[^:]+:/, (e) => e.replace(/ /g, '').toUpperCase()) : r.normalize('NFD').replace(/[\u0300-\u036f]/g, '')))
    expect(leerConstancia(raro)).toEqual(COMPLETA)
  })

  it.each([
    ['otro documento con RFC', ['Opinión del cumplimiento de obligaciones fiscales', `RFC: ${RFC}`]],
    ['un escaneo, sin texto', []],
    ['una constancia sin nada que reconocer', ['CONSTANCIA DE SITUACIÓN FISCAL', 'Hoja en blanco']],
  ])('%s: null', (_, renglones) => { expect(leerConstancia(renglones)).toBeNull() })

  it.each<[string, string[], Partial<typeof COMPLETA>]>([
    ['dos RFC distintos', [...BASE, 'RFC: MUJO790202CD3'], { rfc: '' }],
    ['RFC genérico', con(['RFC:', 'RFC: XAXX010101000']), { rfc: '' }],
    ['RFC cortado', con(['RFC:', 'RFC: EEMA80010']), { rfc: '' }],
    ['código postal de 4 números', con(['Código', 'Código Postal: 6400']), { codigoPostal: '' }],
    ['dos códigos postales distintos', [...BASE, 'Código Postal: 66200'], { codigoPostal: '' }],
    ['falta la etiqueta de un apellido', con(['Segundo', null]), { razonSocial: '' }],
    ['el nombre sigue en otro renglón', con(['Nombre (s)', ['Nombre (s):\tMARÍA DE LOS', 'ÁNGELES']]), { razonSocial: '' }],
    ['el nombre pegado a otra etiqueta', con(['Nombre (s)', 'Nombre (s): MARÍA CURP: X']), { razonSocial: '' }],
    ['una CURP donde va el nombre', con(['Nombre (s)', `Nombre (s): ${CURP}`]), { razonSocial: '' }],
    ['un régimen que no se conoce', con(['Régimen de las', 'Régimen Nuevo del Futuro\t01/01/2026']), { regimenes: [] }],
    ['uno conocido y otro que no', con(['Régimen de las', ['Régimen de Incorporación Fiscal\t01/01/2015', 'Régimen Nuevo del Futuro\t01/01/2026']]), { regimenes: [] }],
    ['sin la tabla de regímenes', con(['Regímenes', null]), { regimenes: [] }],
  ])('ante la duda, vacío: %s', (_, renglones, cambio) => { expect(leerConstancia(renglones)).toEqual({ ...COMPLETA, ...cambio }) })

  it('sin segundo apellido, el nombre va con uno', () => {
    expect(leerConstancia(con(['Segundo', 'Segundo Apellido:']))!.razonSocial).toBe('MARÍA EJEMPLO')
    expect(leerConstancia(con(['Segundo', 'Segundo Apellido:\tFecha de algo: 1']))!.razonSocial).toBe('MARÍA EJEMPLO')
  })

  it('varios regímenes: salen los vigentes; el que ya terminó, no', () => {
    expect(leerConstancia(con(['Régimen de las', [
      'Régimen de Sueldos y Salarios e Ingresos Asimilados a Salarios\t01/01/2010', 'Régimen de Arrendamiento\t01/01/2012\t31/12/2014',
      'Régimen de las Actividades Empresariales con ingresos a través de\t01/06/2020', 'Plataformas Tecnológicas',
    ]]))!.regimenes).toEqual(['605', '625'])
  })
})

describe('renglonesDe', () => {
  const t = (texto: string, x: number, y: number, ancho = texto.length * 5): Trozo => ({ texto, x, fin: x + ancho, y, alto: 9 })
  it('ordena por altura, junta lo pegado y separa las celdas con un tabulador', () => {
    expect(renglonesDe([t('64000', 200, 100), t('Abajo', 60, 80), t('Código', 60, 100.6, 30), t('Postal:', 93, 100), t(' ', 150, 100)])).toEqual(['Código Postal:\t64000', 'Abajo'])
  })
  it('una palabra partida en pedazos no gana espacios', () => {
    expect(renglonesDe([t('RF', 60, 10), t('C:', 70.5, 10)])).toEqual(['RFC:'])
  })
})
