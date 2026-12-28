// @vitest-environment jsdom
import { ThemeProvider } from '@mui/material/styles'
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { tema } from '../../tema/tema'
import { PanelCambianDePersona, PanelNoSeMueven } from './PanelesTagsMovidos'
import type { CambianDePersona, TagQueCambia, TagQueNoSeMueve } from './textosTagsMovidos'

// Spec 047, frames 01 a 03. Personas y TAGs inventados.
const tag = (fila: number, x: Partial<TagQueCambia> = {}): TagQueCambia => ({ fila, numero: String(10_000_000 + fila), loTiene: 'Jorge Muestra', leQuedan: 0, pasaA: 'Luisa Inventada', ficha: 'nueva', parecidaA: null, pagadoAntes: '2027-06', pagadoDespues: '2026-12', ...x })
const cambian = (lista: TagQueCambia[], x: Partial<CambianDePersona> = {}): CambianDePersona => ({ total: lista.length, personasSinTag: lista.filter((t) => t.leQuedan === 0).length, tagsDelArchivo: 312, resaltar: false, lista, ...x })
const no = (fila: number, x: Partial<TagQueNoSeMueve> = {}): TagQueNoSeMueve => ({ fila, numero: String(10_000_000 + fila), loTiene: null, loTuvo: 'José Muestra', enElArchivo: 'Clara Inventada', motivo: 'BLOQUEADO', bloqueo: 'perdido', repuestoPor: null, ...x })
let ancho = 1366
beforeEach(() => { ancho = 1366; vi.stubGlobal('matchMedia', (q: string) => { const m = /max-width:\s*([\d.]+)px/.exec(q); return { matches: !!m && ancho <= Number(m[1]), media: q, addEventListener() {}, removeEventListener() {}, addListener() {}, removeListener() {} } }) })
afterEach(() => { cleanup(); vi.unstubAllGlobals() })
const montar = (n: React.ReactNode) => render(<ThemeProvider theme={tema}>{n}</ThemeProvider>)
const filas = () => within(screen.getByRole('table')).getAllByRole('row').slice(1).map((r) => [...r.children].map((c) => c.textContent))

describe('TAGs que cambian de persona', () => {
  it('quién lo tiene, a quién y a qué ficha pasa, y hasta cuándo estaba pagado', () => {
    montar(<PanelCambianDePersona cambian={cambian([tag(9), tag(14, { ficha: 'existente', pasaA: 'Mario Ficticio' }), tag(21, { leQuedan: 1, ficha: 'aparte', parecidaA: 'Jorge Muestra' }), tag(33, { leQuedan: 2, pagadoAntes: null })])} />)
    expect(screen.getByRole('heading', { level: 2, name: 'TAGs que cambian de persona (4)' })).toBeTruthy()
    const t = screen.getByRole('table', { name: 'TAGs que cambian de persona' })
    expect(within(t).getAllByRole('columnheader').map((x) => [x.textContent, x.getAttribute('scope')])).toEqual([['TAG', 'col'], ['Lo tiene hoy', 'col'], ['Pasa a', 'col'], ['Pagado hasta', 'col']])
    expect(filas()).toEqual([
      ['10000009Fila 9', 'Jorge MuestraSe queda sin TAG', 'Luisa InventadaSe le hace su ficha', 'Antes: jun 2027Después: dic 2026'],
      ['10000014Fila 14', 'Jorge MuestraSe queda sin TAG', 'Mario FicticioYa tiene ficha: va a la suya', 'Antes: jun 2027Después: dic 2026'],
      ['10000021Fila 21', 'Jorge MuestraLe queda 1 TAG', 'Luisa InventadaSe le hace ficha apartePuede ser la misma persona', 'Antes: jun 2027Después: dic 2026'],
      ['10000033Fila 33', 'Jorge MuestraLe quedan 2 TAGs', 'Luisa InventadaSe le hace su ficha', 'Antes: Sin pagosDespués: dic 2026'],
    ])
    expect(screen.getByText('Cada TAG pasa a la persona que dice el Excel, en su propia ficha. La persona de antes conserva todos sus datos.')).toBeTruthy()
    expect(document.body.textContent).toContain('Los meses pagados no pasan: para la persona nueva cuenta lo del Excel.')
    expect(screen.getByText('2 personas se quedan sin TAG: van primero.')).toBeTruthy()
    expect(document.body.textContent).not.toMatch(/Son muchos|Revisa/)
    const r = screen.getByRole('region', { name: 'TAGs que cambian de persona, desplazable' })
    expect(r.tabIndex).toBe(0)
  })
  it('si se parece a otra ficha y no a quien lo tiene, dice a cuál', () => {
    montar(<PanelCambianDePersona cambian={cambian([tag(21, { ficha: 'aparte', parecidaA: 'Luisa Inventada' })])} />)
    expect(filas()[0]![2]).toBe('Luisa InventadaSe le hace ficha apartePuede ser la misma personaYa hay una ficha a nombre de Luisa Inventada.')
  })
  it('respeta el orden de la API: ella sabe quién se queda sin TAG con todo el archivo', () => {
    montar(<PanelCambianDePersona cambian={cambian([tag(90), tag(2, { leQuedan: 3 })])} />)
    expect(filas().map((f) => f[0])).toEqual(['10000090Fila 90', '10000002Fila 2'])
  })
  it('son muchos', () => {
    montar(<PanelCambianDePersona cambian={cambian([tag(9)], { total: 137, resaltar: true })} />)
    expect(screen.getByText('Son muchos: 137 de los 312 TAGs del archivo cambian de persona')).toBeTruthy()
    expect(screen.getByText('Revisa que sea el Excel correcto y que los números no se hayan recorrido de renglón.')).toBeTruthy()
  })
  it('por tandas de 100; al ver más, el foco pasa al primero nuevo', async () => {
    montar(<PanelCambianDePersona cambian={cambian(Array.from({ length: 137 }, (_, i) => tag(i + 1)))} />)
    expect(filas()).toHaveLength(100)
    expect(screen.getByText('Se ven 100 de 137.')).toBeTruthy()
    fireEvent.click(screen.getByRole('button', { name: 'Ver 37 más' }))
    expect(filas()).toHaveLength(137)
    await waitFor(() => expect(document.activeElement).toBe(within(screen.getByRole('table')).getAllByRole('row')[101]))
    expect(screen.queryByRole('button')).toBeNull()
  })
  it('la API manda hasta 500: dice cuántos no se muestran', () => {
    montar(<PanelCambianDePersona cambian={cambian(Array.from({ length: 500 }, (_, i) => tag(i + 1)), { total: 1_234, resaltar: true })} />)
    expect(screen.getByRole('heading', { level: 2, name: 'TAGs que cambian de persona (1,234)' })).toBeTruthy()
    expect(screen.getByText('Se ven 100 de 1,234.')).toBeTruthy()
    for (let i = 0; i < 4; i++) fireEvent.click(screen.getByRole('button', { name: 'Ver 100 más' }))
    expect(screen.getByText('Se ven 500 de 1,234. Los otros 734 no se muestran, pero también cambian de persona.')).toBeTruthy()
    expect(screen.queryByRole('button')).toBeNull()
  })
  it('en 0 no se muestra; sin el dato, pide volver a subir el archivo', () => {
    const { container } = montar(<PanelCambianDePersona cambian={cambian([])} />)
    expect(container.textContent).toBe('')
    cleanup()
    montar(<PanelCambianDePersona cambian={undefined} />)
    expect(screen.getByRole('note').textContent).toBe('Esta vista previa no dice qué TAGs cambian de persona. Vuelve a subir el archivo para verlo.')
  })
  it('por debajo de 600 px, tarjetas de 20 en 20 con el nombre de cada dato', () => {
    ancho = 360
    montar(<PanelCambianDePersona cambian={cambian(Array.from({ length: 30 }, (_, i) => tag(i + 1)))} />)
    expect(screen.queryByRole('table')).toBeNull()
    const l = within(screen.getByRole('list', { name: 'TAGs que cambian de persona' })).getAllByRole('listitem')
    expect(l).toHaveLength(20)
    expect(l[0]!.textContent).toBe('10000001Fila 1Lo tiene hoyJorge MuestraSe queda sin TAGPasa aLuisa InventadaSe le hace su fichaPagado hastaAntes: jun 2027Después: dic 2026')
    expect(screen.getByRole('button', { name: 'Ver 10 más' })).toBeTruthy()
  })
})

describe('TAGs que no se mueven', () => {
  it('quién lo tiene, qué dice el Excel, por qué y qué hacer', () => {
    montar(<PanelNoSeMueven noSeMueven={{ total: 2, lista: [no(40), no(58, { motivo: 'SOLICITUD_PENDIENTE', bloqueo: null, loTiene: 'Ana Prueba', loTuvo: null, enElArchivo: 'Tomás Ficticio' })] }} />)
    expect(screen.getByRole('heading', { level: 2, name: 'TAGs que no se mueven (2)' })).toBeTruthy()
    expect(screen.getByText('Se quedan como están. Estas filas no se importan; las demás sí.')).toBeTruthy()
    expect(filas()).toEqual([
      ['10000040Fila 40', 'Nadie. Era de José Muestra', 'Clara Inventada', 'Está bloqueado: perdido.Si ya apareció, quítale el bloqueo en Inventario y vuelve a subir el archivo.'],
      ['10000058Fila 58', 'Ana Prueba', 'Tomás Ficticio', 'Ana Prueba tiene una solicitud por autorizar.Cuando se resuelva, vuelve a subir el archivo.'],
    ])
  })
  it.each(['REPUESTO', 'VENTA_ANULADA'] as const)('%s de la misma persona: no parece que cambie de persona', (motivo) => {
    montar(<PanelNoSeMueven noSeMueven={{ total: 1, lista: [no(47, { motivo, bloqueo: null, loTiene: 'Pedro Demo', loTuvo: null, enElArchivo: 'Pedro Demo' })] }} />)
    expect(screen.getByText('Se queda como está. Esta fila no se importa; las demás sí.')).toBeTruthy()
    expect(filas()[0]!.slice(1, 3)).toEqual(['Pedro Demo', 'La misma persona'])
    expect(document.body.textContent).not.toMatch(/cambia de persona|pasa a/i)
  })
  it('más de los que manda la API', () => {
    montar(<PanelNoSeMueven noSeMueven={{ total: 501, lista: Array.from({ length: 1 }, () => no(40)) }} />)
    expect(screen.getByText('Se ven 1 de 501. Los otros 500 no se muestran, pero tampoco se mueven.')).toBeTruthy()
  })
  it('en 0, o sin el dato, no se muestra', () => {
    for (const x of [undefined, { total: 0, lista: [] }]) { const { container } = montar(<PanelNoSeMueven noSeMueven={x} />); expect(container.textContent).toBe(''); cleanup() }
  })
})
