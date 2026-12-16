import { describe, expect, it } from 'vitest'
import type { components } from '../../api/tipos'
import {
  agregadoDialogoAmbos,
  celdasQueEntran,
  celdasQueNoEntran,
  cuerpoDialogoHistorial,
  esSoloHistorial,
  modoImportacion,
  NOTA_CELDAS,
  notaArranque,
  renglonesNoEntran,
  textoBotonImportar,
  textoFinalHistorial,
  textoMesesDelArchivo,
  textoNadaQueImportar,
  textoSeGuardan,
  textoTagsInexistentes,
  tituloDialogo,
  type Historial,
} from './textosHistorial'

const historial = (cambios: Partial<Historial> = {}): Historial => ({
  rango: { desde: '2022-03', hasta: '2026-11' },
  arranque: { mes: '2026-10', tickets: 37 },
  hastaGuardado: '2026-09',
  diaInicio: 1,
  zonaHoraria: 'America/Monterrey',
  nuevas: 1284,
  actualizadas: 37,
  aCero: 5,
  sinCambios: 912,
  omitidas: { traslape: 74, tagInexistente: 4, valorInvalido: 1, anteriorA2022: 0, tagRepetido: 0, tagInvalido: 1, mesInvalido: 1 },
  tagsInexistentes: ['90004417'],
  tagsInexistentesTotal: 1,
  ...cambios,
})

const resumen = (conteos: Partial<components['schemas']['ConteosDto']>, h?: Historial) =>
  ({ conteos: { nuevas: 0, actualizadas: 0, sinCambios: 0, conError: 0, conAdvertencia: 0, conservados: 0, ...conteos }, historial: h }) as components['schemas']['ResumenImportacionDto']

describe('conteos del historial (SPEC 015, D-11)', () => {
  it('entran incluye a cero y sin cambios; no entran suma los 7 motivos y celda inválida agrupa 3', () => {
    const h = historial()
    expect(celdasQueEntran(h)).toBe(2238)
    expect(celdasQueEntran(undefined)).toBe(0)
    expect(celdasQueNoEntran(h)).toBe(81)
    expect(renglonesNoEntran(h).find((r) => r.etiqueta === 'Celda inválida')?.n).toBe(3)
    expect(renglonesNoEntran(h).reduce((a, r) => a + r.n, 0)).toBe(81)
  })

  it('solo historial: conteos en 0 (con error incluido) y historial presente', () => {
    expect(esSoloHistorial(resumen({}, historial()))).toBe(true)
    expect(esSoloHistorial(resumen({ conError: 1 }, historial()))).toBe(false)
    expect(esSoloHistorial(resumen({}))).toBe(false)
  })

  it('confirmar se habilita con filas válidas o con celdas que entran', () => {
    expect(modoImportacion(6, historial())).toBe('ambos')
    expect(modoImportacion(0, historial())).toBe('historial')
    expect(modoImportacion(6, undefined)).toBe('filas')
    expect(modoImportacion(0, historial({ nuevas: 0, actualizadas: 0, aCero: 0, sinCambios: 0 }))).toBe('nada')
    expect(modoImportacion(0, historial({ nuevas: 0, actualizadas: 0, aCero: 1, sinCambios: 0 }))).toBe('historial')
  })
})

describe('textos del panel', () => {
  it('meses del archivo y meses que se guardan', () => {
    expect(textoMesesDelArchivo(historial())).toBe('mar 2022–nov 2026 (57 meses)')
    expect(textoSeGuardan(historial())).toBe('mar 2022–sep 2026 (55 meses)')
    expect(textoSeGuardan(historial({ hastaGuardado: null }))).toBe('Ningún mes: todos son de tickets')
    expect(textoMesesDelArchivo(historial({ rango: null, hastaGuardado: null }))).toBe('Ninguna celda válida')
  })

  it('nota del arranque con y sin tickets', () => {
    expect(notaArranque(historial(), 'Demo Norte')).toContain('los meses del archivo de oct 2026 en adelante no se guardan.')
    expect(notaArranque(historial({ arranque: null }), 'Demo Norte')).toBe('Todavía no hay tickets de servicio: se guarda todo el archivo.')
    // Sin arranque ni celdas válidas no hay archivo que guardar (C-2 del ux-lead).
    expect(notaArranque(historial({ arranque: null, rango: null, hastaGuardado: null }), 'Demo Norte')).toBe('Todavía no hay tickets de servicio.')
  })

  it('la ayuda de celda inválida no trata el 0 como inválido', () => {
    expect(NOTA_CELDAS).toContain('mayor que 120')
    expect(NOTA_CELDAS).not.toMatch(/inválida[^.]*\b0\b/)
  })

  it('TAGs inexistentes: singular, plural y lista truncada con "y N más"', () => {
    expect(textoTagsInexistentes(historial({ tagsInexistentes: [], tagsInexistentesTotal: 0 }), 'Demo Norte')).toBeNull()
    expect(textoTagsInexistentes(historial(), 'Demo Norte')).toEqual({
      encabezado: '1 TAG no existe en Demo Norte:',
      lista: '90004417',
      accion: 'Dalo de alta en la hoja Tags o corrígelo en el Excel.',
    })
    expect(textoTagsInexistentes(historial({ tagsInexistentes: ['1', '2', '3'], tagsInexistentesTotal: 3 }), 'X')).toMatchObject({ lista: '1, 2 y 3', accion: 'Dalos de alta en la hoja Tags o corrígelos en el Excel.' })
    const cien = Array.from({ length: 100 }, (_, i) => String(90000000 + i))
    const t = textoTagsInexistentes(historial({ tagsInexistentes: cien, tagsInexistentesTotal: 130 }), 'Demo Norte')
    expect(t?.encabezado).toBe('130 TAGs no existen en Demo Norte:')
    expect(t?.lista).toMatch(/^90000000, .*, 90000019 y 110 más$/)
    expect(t?.lista.split(', ')).toHaveLength(20)
  })
})

describe('botón, diálogo y mensaje final', () => {
  it('texto del botón por modo', () => {
    expect(textoBotonImportar('filas', 6, 1, false)).toBe('Importar 6 filas válidas (1 con advertencia)')
    expect(textoBotonImportar('ambos', 6, 1, false)).toBe('Importar 6 filas válidas (1 con advertencia) y el historial')
    expect(textoBotonImportar('historial', 0, 0, true)).toBe('Importar el historial de pagos')
    expect(textoBotonImportar('nada', 0, 0, false)).toBe('Importar 0 filas válidas')
    expect(textoNadaQueImportar(historial())).toBe('No hay filas ni celdas válidas: corrige el archivo y súbelo de nuevo.')
    expect(textoNadaQueImportar(undefined)).toBe('No hay filas válidas: corrige el archivo y súbelo de nuevo.')
  })

  it('diálogo de solo historial: celdas, rango guardado y solo los motivos > 0', () => {
    const h = historial({ nuevas: 1402, actualizadas: 0, aCero: 0, sinCambios: 0, omitidas: { traslape: 74, tagInexistente: 4, valorInvalido: 3, anteriorA2022: 0, tagRepetido: 0, tagInvalido: 0, mesInvalido: 0 } })
    expect(tituloDialogo('historial', 0, 'Demo Norte')).toBe('Importar el historial de pagos a Demo Norte')
    expect(cuerpoDialogoHistorial(h, 0)).toBe('Se guardan 1,402 celdas de mar 2022 a sep 2026, todas juntas o ninguna. 81 no entran: 74 por traslape con tickets, 4 de un TAG que no existe y 3 inválidas. Desde InnovAccess no se deshace.')
    expect(cuerpoDialogoHistorial(historial(), 0)).toContain('4 de un TAG que no existe y 3 inválidas.')
  })

  it('modo historial con filas con error: lo dice antes de "no se deshace" (C-3 del ux-lead)', () => {
    expect(cuerpoDialogoHistorial(historial(), 1)).toMatch(/ La fila con error tampoco entra\. Desde InnovAccess no se deshace\.$/)
    expect(cuerpoDialogoHistorial(historial(), 3)).toMatch(/ Las 3 filas con error tampoco entran\. Desde InnovAccess no se deshace\.$/)
    expect(cuerpoDialogoHistorial(historial(), 0)).not.toContain('con error')
  })

  it('diálogo de ambos y mensaje final', () => {
    expect(tituloDialogo('ambos', 6, 'Demo Norte')).toBe('Importar 6 filas válidas y el historial a Demo Norte')
    expect(agregadoDialogoAmbos(historial())).toBe(' El historial se guarda en la misma operación: 2,238 celdas de mar 2022 a sep 2026.')
    expect(textoFinalHistorial(historial())).toBe('Historial de pagos: 1,284 celdas nuevas, 37 actualizadas y 5 en cero, de mar 2022 a sep 2026.')
  })
})
