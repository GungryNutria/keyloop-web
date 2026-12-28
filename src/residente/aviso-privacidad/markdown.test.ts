import { describe, expect, it } from 'vitest'
import { leerEnLinea, leerMarkdown } from './markdown'
import { textoVigente } from './texto'

// Spec 023 (Q2 ⭐): el lector mínimo del aviso. Solo lo que usa el texto: encabezados, párrafos, citas, listas, negritas y ligas.

describe('leerMarkdown', () => {
  it('encabezados por nivel, párrafos que juntan sus líneas y líneas en blanco como separador', () => {
    expect(leerMarkdown('# Uno\n\n## Dos\nTexto que\nsigue.\n\nOtro.\n')).toEqual([
      { tipo: 'titulo', nivel: 1, hijos: [{ tipo: 'texto', texto: 'Uno' }] },
      { tipo: 'titulo', nivel: 2, hijos: [{ tipo: 'texto', texto: 'Dos' }] },
      { tipo: 'parrafo', hijos: [{ tipo: 'texto', texto: 'Texto que sigue.' }] },
      { tipo: 'parrafo', hijos: [{ tipo: 'texto', texto: 'Otro.' }] },
    ])
  })

  it('un número de más de 9 cifras no es una lista: la API lo lee igual', () => {
    expect(leerMarkdown('123456789. Uno')[0]!.tipo).toBe('lista')
    expect(leerMarkdown('1234567890. Uno')).toEqual([{ tipo: 'parrafo', hijos: [{ tipo: 'texto', texto: '1234567890. Uno' }] }])
  })
  it('listas con viñeta y numeradas; un párrafo pegado a la lista se corta antes de ella', () => {
    expect(leerMarkdown('Datos:\n- Nombre\n* Celular\n\n1. Uno\n2) Dos')).toEqual([
      { tipo: 'parrafo', hijos: [{ tipo: 'texto', texto: 'Datos:' }] },
      { tipo: 'lista', ordenada: false, elementos: [[{ tipo: 'texto', texto: 'Nombre' }], [{ tipo: 'texto', texto: 'Celular' }]] },
      { tipo: 'lista', ordenada: true, numeros: [1, 2], elementos: [[{ tipo: 'texto', texto: 'Uno' }], [{ tipo: 'texto', texto: 'Dos' }]] },
    ])
  })

  it('en un texto legal el número escrito se conserva, aunque salte o la lista venga partida', () => {
    const numeros = (t: string) => leerMarkdown(t).flatMap((b) => (b.tipo === 'lista' && b.ordenada ? [b.numeros] : []))
    expect(numeros('3. Tres\n5. Cinco')).toEqual([[3, 5]])
    expect(numeros('3. Tres\n\nUn párrafo.\n\n5. Cinco\n6. Seis')).toEqual([[3], [5, 6]])
  })

  it('una cita con negrita (la marca de borrador)', () => {
    expect(leerMarkdown('> **BORRADOR.** No está vigente.\n> Sigue.')).toEqual([
      { tipo: 'cita', bloques: [{ tipo: 'parrafo', hijos: [{ tipo: 'negrita', hijos: [{ tipo: 'texto', texto: 'BORRADOR.' }] }, { tipo: 'texto', texto: ' No está vigente. Sigue.' }] }] },
    ])
  })

  it('CRLF se lee igual que LF', () => {
    expect(leerMarkdown('# A\r\n\r\nB\r\n')).toEqual(leerMarkdown('# A\n\nB\n'))
  })

  it('el texto vigente: un h1, las secciones del aviso en h2, sin marca de borrador y con la fecha de actualización llena', () => {
    const bloques = leerMarkdown(textoVigente)
    expect(bloques[0]).toEqual({ tipo: 'titulo', nivel: 1, hijos: [{ tipo: 'texto', texto: 'AVISO DE PRIVACIDAD INTEGRAL' }] })
    expect(bloques.filter((b) => b.tipo === 'titulo' && b.nivel === 1)).toHaveLength(1)
    expect(bloques.filter((b) => b.tipo === 'titulo' && b.nivel === 2)).toHaveLength(11)
    expect(bloques.some((b) => b.tipo === 'cita')).toBe(false)
    expect(textoVigente).toContain('Versión 2026-12-20 · Última actualización: 20 de diciembre de 2026')
    expect(textoVigente).not.toContain('firma de conformidad')
    expect(textoVigente).not.toContain('____ de')
  })
})

describe('leerEnLinea', () => {
  it('negritas y ligas web, de correo y del sitio', () => {
    expect(leerEnLinea('Ve **esto**, [el sitio](https://ejemplo.com), [escribe](mailto:a@ejemplo.com) o [entra](/residente).')).toEqual([
      { tipo: 'texto', texto: 'Ve ' },
      { tipo: 'negrita', hijos: [{ tipo: 'texto', texto: 'esto' }] },
      { tipo: 'texto', texto: ', ' },
      { tipo: 'liga', texto: 'el sitio', href: 'https://ejemplo.com' },
      { tipo: 'texto', texto: ', ' },
      { tipo: 'liga', texto: 'escribe', href: 'mailto:a@ejemplo.com' },
      { tipo: 'texto', texto: ' o ' },
      { tipo: 'liga', texto: 'entra', href: '/residente' },
      { tipo: 'texto', texto: '.' },
    ])
  })

  it('una liga con otro esquema (javascript:, data:, //otro-sitio) queda como texto', () => {
    expect(leerEnLinea('[a](javascript:alert(1))')).toEqual([{ tipo: 'texto', texto: 'a' }, { tipo: 'texto', texto: ')' }])
    expect(leerEnLinea('[b](data:text/html,x)')).toEqual([{ tipo: 'texto', texto: 'b' }])
    expect(leerEnLinea('[c](//otro.ejemplo)')).toEqual([{ tipo: 'texto', texto: 'c' }])
    expect(leerEnLinea('[d](/\\otro.ejemplo)')).toEqual([{ tipo: 'texto', texto: 'd' }])
  })

  it('el HTML es texto: no se interpreta', () => {
    expect(leerEnLinea('<b>x</b>')).toEqual([{ tipo: 'texto', texto: '<b>x</b>' }])
  })
})
