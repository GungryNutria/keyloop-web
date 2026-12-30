import { describe, expect, it } from 'vitest'
import type { ListaDeDocumentos } from '../documentos/textos'
import { detalleDeFirma, detalleDePendiente, FALTA_DATO, otraVez, renglonesDeFirma } from './textos'

// Spec 045 (diseño, secciones 1, 3 y 6). Personas, versiones y privadas inventadas.
type Lista = ListaDeDocumentos
type Firma = Lista['firmas'][number]
type Pendiente = Lista['firmasPendientes'][number]
const ZONA = 'America/Monterrey'
const firma = (x: Partial<Firma> = {}): Firma => ({ id: 'f1', documentoId: 'd1', clase: 'reglamento', titulo: 'Reglamento de residentes', tipoPersona: 'residente', version: '2026-12-27', firmadoEn: '2026-12-27T17:30:00.000Z', medio: 'caja', paginas: 3, atendio: { id: 'u1', nombre: 'caja.norte' }, alCorriente: true, ...x })
const pendiente = (x: Partial<Pendiente> = {}): Pendiente => ({ clase: 'reglamento', titulo: 'Reglamento de residentes', version: '2026-12-27', borrador: false, volverAFirmar: false, faltanDatos: [], impreso: null, ...x })
const lista = (firmas: Firma[], firmasPendientes: Pendiente[]): Lista => ({ habilitado: true, acepta: [], requeridos: [], faltan: [], documentos: [], firmas, firmasPendientes })
const impreso = (vale: boolean, version = vale ? '2026-12-27' : '2026-01-10') => ({ id: 'i1', version, en: '2026-12-27T17:40:00.000Z', por: { id: 'u1', nombre: 'caja.norte' }, vale })

describe('qué le falta a la privada', () => {
  // Los reglamentos llevan el nombre de la privada: no hay nada que capturar. La API de antes todavía puede detener la firma por un dato.
  it('se dice sin mandar a un campo que no existe', () => {
    expect(FALTA_DATO).toEqual({ titulo: 'Falta actualizar el sistema.', resto: 'No es un dato que se capture aquí.', pide: 'Avisa a soporte.' })
  })
})

describe('los renglones', () => {
  it('primero el aviso; lo que falta gana a lo que ya se firmó de otra versión', () => {
    const r = renglonesDeFirma(lista([firma({ id: 'vieja', version: '2025-01-01', alCorriente: false }), firma({ id: 'a', clase: 'aviso_privacidad', titulo: 'Aviso de privacidad' })], [pendiente({ volverAFirmar: true })]), 'residente')
    expect(r.actuales.map((x) => [x.clase, x.pendiente?.version ?? null, x.firma?.id ?? null])).toEqual([['aviso_privacidad', null, 'a'], ['reglamento', '2026-12-27', null]])
    expect(r.anteriores.map((x) => x.id)).toEqual(['vieja'])
  })
  it('el reglamento de cuando era proveedor no cuenta como el suyo de hoy, pero ahí está', () => {
    const suya = firma({ id: 'hoy' })
    const otra = firma({ id: 'antes', tipoPersona: 'proveedor', titulo: 'Reglamento de proveedores', firmadoEn: '2026-12-28T17:30:00.000Z' })
    const r = renglonesDeFirma(lista([otra, suya], []), 'residente')
    expect([r.actuales.map((x) => x.firma?.id), r.anteriores.map((x) => x.id)]).toEqual([['hoy'], ['antes']])
  })
  it('a quien no se le pide nada, nada', () => expect(renglonesDeFirma(lista([], []), 'visita_programada')).toEqual({ actuales: [], anteriores: [] }))
})

describe('qué dice cada uno', () => {
  const de = (x: Partial<Pendiente>, firmas: Firma[] = []) => detalleDePendiente(pendiente(x), firmas, ZONA)
  it('lo pendiente', () => {
    expect(de({})).toBe('Por firmar')
    expect(de({ volverAFirmar: true }, [firma({ version: '2026-01-10', alCorriente: false })])).toBe('Firmó la versión 2026-01-10. Hay una nueva.')
    expect(de({ volverAFirmar: true, impreso: impreso(true) }, [firma()])).toBe('Impreso el 27 dic 2026. Falta subir el firmado.')
    expect(de({ impreso: impreso(false) })).toBe('Hay una versión nueva del reglamento. Imprímela otra vez.')
    expect(de({ clase: 'aviso_privacidad', impreso: impreso(false) })).toBe('Hay una versión nueva del aviso de privacidad. Imprímela otra vez.')
    expect(de({ faltanDatos: ['fraccionamientoNombre'] })).toBe('Todavía no se puede firmar.')
    // Ya se imprimió con sus datos: se puede subir aunque después los hayan borrado.
    expect(de({ faltanDatos: ['fraccionamientoNombre'], impreso: impreso(true) })).toBe('Impreso el 27 dic 2026. Falta subir el firmado.')
  })
  it('en el alta (spec 050, F2): por qué hay que firmar o imprimir otra vez', () => {
    const cambiaron = { volverAFirmar: true, motivo: 'DATOS_CAMBIARON' } as const
    expect([otraVez(pendiente(cambiaron), true), de(cambiaron)]).toEqual(['Volver a firmar', 'Cambió el nombre o la unidad después de firmar. Esa firma ya no sirve.'])
    // Salió una versión nueva: no trae la firma anterior, así que no se dice cuál era.
    expect([otraVez(pendiente({ volverAFirmar: true, motivo: 'VERSION_NUEVA' }), false), de({ volverAFirmar: true, motivo: 'VERSION_NUEVA' })]).toEqual([null, 'Firmó una versión anterior. Hay una nueva.'])
    expect(otraVez(pendiente({ motivo: 'SIN_FIRMAR' }), true)).toBe('Venció')
    expect(detalleDePendiente(pendiente({ motivo: 'SIN_FIRMAR' }), [], ZONA, true)).toBe('Las firmas se guardan 24 horas y se borraron. Hay que firmar otra vez.')
    // Se imprimió con los datos de antes; la versión es la misma.
    expect(de({ motivo: 'SIN_FIRMAR', impreso: impreso(false, '2026-12-27') })).toBe('Cambiaron los datos impresos. Imprímelo otra vez.')
    // Ya se imprimió con los de ahora: solo falta subirlo.
    expect([otraVez(pendiente({ ...cambiaron, impreso: impreso(true) }), false), de({ ...cambiaron, impreso: impreso(true) })]).toEqual([null, 'Impreso el 27 dic 2026. Falta subir el firmado.'])
  })
  it('lo firmado: en papel no se dice la hora de la firma, sino cuándo se subió', () => {
    expect(detalleDeFirma(firma(), false, ZONA)).toEqual({ fuerte: '', resto: 'Firmado el 27 dic 2026, 11:30' })
    expect(detalleDeFirma(firma({ medio: 'celular' }), true, ZONA)).toEqual({ fuerte: '', resto: 'Firmado en su celular el 27 dic 2026' })
    const papel = firma({ medio: 'papel' })
    expect(detalleDeFirma(papel, false, ZONA)).toEqual({ fuerte: 'Firmado en papel', resto: ' · 3 fotos · 27 dic 2026, 11:30 · caja.norte' })
    expect(detalleDeFirma({ ...papel, paginas: null }, false, ZONA).resto).toContain(' · PDF · ')
    expect(detalleDeFirma(papel, true, ZONA)).toEqual({ fuerte: '', resto: 'Firmado en papel · subido el 27 dic 2026' })
  })
})
