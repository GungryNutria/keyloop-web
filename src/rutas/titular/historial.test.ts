import { describe, expect, it } from 'vitest'
import {
  autorizoTexto, conFiltro, conPagina, conVista, etiquetaTipo, filtroDe, motivoTexto, notaDeRegistro, paginaCorregida, paginaDe, paginas, quienLoHizo,
  textoConteo, textoPaginaMovil, textoVacio, vistaDe, type Movimiento,
} from './historial'

// Spec 016 (T-2): transformación de los movimientos y estado en la URL. Datos ficticios.

const mov = (cambios: Partial<Movimiento> = {}): Movimiento => ({
  id: 1, en: '2026-12-14T23:43:00.000Z', tipo: 'tags', accion: 'cancelar', frase: 'Se canceló el TAG 10000001 por reposición.',
  autor: 'usuario', usuario: { id: 'u1', nombre: 'Ana Prueba' }, autorizo: null, antes: {}, despues: {}, motivo: null, ...cambios,
})

describe('fila del historial', () => {
  it("autor 'residente' es la app del residente; si no, el nombre del usuario", () => {
    expect(quienLoHizo(mov({ autor: 'residente', usuario: null }))).toBe('App del residente')
    expect(quienLoHizo(mov())).toBe('Ana Prueba')
    expect(quienLoHizo(mov({ usuario: null }))).toBe('—')
  })

  it("autor 'sistema' (spec 017, fuera del contrato vigente) y autores desconocidos no rompen la fila", () => {
    // Forzado con `as never`: el contrato actual solo declara 'residente' | 'usuario'.
    expect(quienLoHizo(mov({ autor: 'sistema' as never, usuario: null }))).toBe('Sistema')
    expect(quienLoHizo(mov({ autor: 'integracion' as never, usuario: null }))).toBe('Origen no identificado')
    // Spec 021 (D-5): el job de avisos firma como 'recordatorios' y se lee «Sistema».
    expect(quienLoHizo(mov({ autor: 'recordatorios' as never, usuario: null }))).toBe('Sistema')
    expect(quienLoHizo(mov({ autor: 'integracion' as never }))).toBe('Origen no identificado')
  })

  it('autorizó y motivo solo si vienen', () => {
    expect(autorizoTexto(mov())).toBeNull()
    expect(autorizoTexto(mov({ autorizo: { id: 'u3', nombre: 'Luis Prueba' } }))).toBe('Autorizó: Luis Prueba')
    expect(motivoTexto(mov())).toBeNull()
    expect(motivoTexto(mov({ motivo: 'TAG dañado' }))).toBe('Motivo: TAG dañado')
  })

  it('etiqueta de tipo en singular', () => {
    expect(['titular', 'tags', 'tickets', 'documentos'].map((t) => etiquetaTipo(t as Movimiento['tipo']))).toEqual(['Titular', 'TAG', 'Ticket', 'Documento'])
  })

  it('vacío distingue "Todos" de un filtro', () => {
    expect(textoVacio('todos')).toBe('Este titular todavía no tiene movimientos.')
    expect(textoVacio('documentos')).toBe('Este titular no tiene movimientos de documentos.')
    expect(textoVacio('tags')).toBe('Este titular no tiene movimientos de TAGs.')
  })

  it('primer registro: día de la privada (instante ISO, no fecha sola)', () => {
    // 1 oct 2026 01:30 UTC es 30 sep 2026 en Monterrey.
    expect(notaDeRegistro('2026-10-01T01:30:00.000Z', 'America/Monterrey')).toBe('Registrado desde 30 sep 2026 · Hora de la privada')
    expect(notaDeRegistro(null, 'America/Monterrey')).toBe('Hora de la privada')
  })
})

describe('paginación (AC-3, UX-D8)', () => {
  it('páginas y conteo usan `cantidad`', () => {
    expect(paginas(0)).toBe(1)
    expect(paginas(25)).toBe(1)
    expect(paginas(48)).toBe(2)
    expect(textoConteo(1, 48)).toBe('1–25 de 48 movimientos')
    expect(textoConteo(2, 48)).toBe('26–48 de 48 movimientos')
    expect(textoConteo(1, 3)).toBe('3 movimientos')
    expect(textoConteo(1, 1)).toBe('1 movimiento')
    expect(textoPaginaMovil(1, 48)).toBe('Página 1 de 2 · 48 movimientos')
  })
})

describe('estado en la URL (UX-D3)', () => {
  const url = (q: string) => new URLSearchParams(q)

  it('sin permiso siempre es la ficha (AC-2)', () => {
    expect(vistaDe(url('vista=historial'), false)).toBe('ficha')
    expect(vistaDe(url('vista=historial'), true)).toBe('historial')
    expect(vistaDe(url(''), true)).toBe('ficha')
  })

  it('lee filtro y página con valores por omisión', () => {
    expect(filtroDe(url('tipo=tickets'))).toBe('tickets')
    expect(filtroDe(url('tipo=otro'))).toBe('todos')
    expect(paginaDe(url('pagina=3'))).toBe(3)
    expect(paginaDe(url('pagina=0'))).toBe(1)
    expect(paginaDe(url('pagina=abc'))).toBe(1)
  })

  it('cambiar de filtro reinicia la página 1 (AC-3)', () => {
    const p = conFiltro(url('vista=historial&pagina=2'), 'tags')
    expect(p.get('tipo')).toBe('tags')
    expect(paginaDe(p)).toBe(1)
    expect(p.get('vista')).toBe('historial')
    expect(conFiltro(url('vista=historial&tipo=tags&pagina=2'), 'todos').toString()).toBe('vista=historial')
  })

  it('pestañas y página', () => {
    expect(conVista(url('vista=historial&tipo=tags&pagina=2'), 'ficha').toString()).toBe('')
    expect(conVista(url(''), 'historial').toString()).toBe('vista=historial')
    expect(conPagina(url('vista=historial'), 2).toString()).toBe('vista=historial&pagina=2')
    expect(conPagina(url('vista=historial&pagina=2'), 1).toString()).toBe('vista=historial')
  })

  it('corrige ?pagina= inválido o fuera de rango escrito a mano', () => {
    expect(paginaCorregida(url('vista=historial'), 2)).toBeNull()
    expect(paginaCorregida(url('vista=historial&pagina=2'), 2)).toBeNull()
    expect(paginaCorregida(url('vista=historial&pagina=2'), null)).toBeNull()
    expect(paginaCorregida(url('vista=historial&pagina=abc'), null)?.toString()).toBe('vista=historial')
    expect(paginaCorregida(url('vista=historial&pagina=-3'), 2)?.toString()).toBe('vista=historial')
    expect(paginaCorregida(url('vista=historial&pagina=1'), 2)?.toString()).toBe('vista=historial')
    expect(paginaCorregida(url('vista=historial&pagina=02'), 2)?.toString()).toBe('vista=historial&pagina=2')
    expect(paginaCorregida(url('vista=historial&pagina=99'), 2)?.toString()).toBe('vista=historial&pagina=2')
    expect(paginaCorregida(url('vista=historial&pagina=99'), 1)?.toString()).toBe('vista=historial')
  })
})
