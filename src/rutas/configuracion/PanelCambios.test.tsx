// @vitest-environment jsdom
import { ThemeProvider } from '@mui/material/styles'
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { afterEach, describe, expect, it } from 'vitest'
import { tema } from '../../tema/tema'
import { PanelCambios } from './PanelCambios'
import { POR_TANDA } from './Tandas'
import type { Cambios, PersonaQueCambia } from './textosCambios'

// Spec 046: a quién le cambiaría los datos la importación. Personas, TAGs y casas inventados.
type Persona = PersonaQueCambia
const DATOS = { nombre: 'María Ejemplo', celular: '5555550100', razonSocial: null, claveExterna: 'A-1', casa: 'Calle Uno, 101', correo: null, tenencia: 'propietario' }
const persona = (x: Partial<Omit<Persona, 'antes' | 'despues'>> & { despues?: Partial<Persona['despues']>; antes?: Partial<Persona['antes']> } = {}): Persona => {
  const antes = { ...DATOS, ...x.antes }
  return { titularId: `t${x.fila ?? 2}`, fila: 2, reconocidoPor: 'clave', tag: null, tagAjeno: null, otraPersona: false, enBaja: false, campos: [], otrosDatos: [], ...x, antes, despues: { ...antes, ...x.despues } }
}
const cambios = (lista: Persona[]): Cambios => ({ total: lista.length, otraPersona: lista.filter((p) => p.otraPersona).length, lista })
const montar = (c: Cambios | undefined) => render(<ThemeProvider theme={tema}><PanelCambios cambios={c} /></ThemeProvider>)
const grupos = () => screen.getAllByRole('rowgroup').slice(1)
afterEach(cleanup)

describe('Personas que van a cambiar', () => {
  it('cuántas son, y por persona cada dato de antes y después', () => {
    montar(cambios([persona({ campos: ['celular', 'casa', 'tenencia', 'correo'], otrosDatos: ['escuela', 'conFactura', 'comentarios'], despues: { celular: '5555550199', casa: 'Calle Dos 7', tenencia: 'inquilino', correo: 'maria@ejemplo.test' } })]))
    expect(screen.getByRole('heading', { level: 2, name: 'Personas que van a cambiar (1)' })).toBeTruthy()
    const t = screen.getByRole('table', { name: 'Personas que van a cambiar' })
    expect(within(t).getAllByRole('columnheader').map((x) => x.textContent)).toEqual(['Persona', 'Dato', 'Antes', 'Después'])
    const g = grupos()[0]!
    for (const [dato, antes, despues] of [['Teléfono', '5555550100', '5555550199'], ['Casa', 'Calle Uno, 101', 'Calle Dos 7'], ['Tipo de residente', 'Propietario', 'Inquilino'], ['Correo', 'Sin dato', 'maria@ejemplo.test']]) {
      const r = within(g).getByText(dato!, { exact: true }).closest('tr')!
      expect([...r.querySelectorAll('td')].slice(-2).map((x) => x.textContent)).toEqual([antes, despues])
    }
    expect(g.textContent).toContain('María Ejemplo')
    expect(g.textContent).toContain('Fila 2')
    // Lo que no cambia no se enseña.
    expect(g.textContent).not.toContain('A-1')
    expect(g.textContent).toContain('También cambian: escuela, si pide factura y comentarios.')
  })
  it('primero las que parecen otra persona, luego las de baja, y las marca con palabras', () => {
    montar(cambios([
      persona({ fila: 2, campos: ['celular'], antes: { nombre: 'Normal Dos' } }),
      persona({ fila: 3, campos: ['celular'], enBaja: true, antes: { nombre: 'Baja Tres' } }),
      persona({ fila: 9, campos: ['nombre'], otraPersona: true, reconocidoPor: 'tag', tag: '10000009', antes: { nombre: 'Otra Nueve' }, despues: { nombre: 'Distinta' } }),
      persona({ fila: 5, campos: ['celular'], tagAjeno: '10000005', antes: { nombre: 'Ajeno Cinco' } }),
    ]))
    expect(grupos().map((g) => /Normal Dos|Baja Tres|Otra Nueve|Ajeno Cinco/.exec(g.textContent)![0])).toEqual(['Ajeno Cinco', 'Otra Nueve', 'Baja Tres', 'Normal Dos'])
    const [ajeno, otra, baja, normal] = grupos().map((g) => g.textContent)
    expect(ajeno).toContain('Trae el TAG de otra persona')
    expect(ajeno).toContain('El TAG 10000005 de esa fila es de alguien más.')
    expect(otra).toContain('Parece otra persona')
    expect(otra).toContain('Se le reconoció por el TAG 10000009.')
    expect(baja).toContain('Dada de baja')
    expect(baja).toContain('Importar no la reactiva.')
    expect(normal).not.toMatch(/Parece|baja|TAG/)
    expect(screen.getByText('1 parece otra persona, 1 trae el TAG de otra persona y 1 está dada de baja: van primero. Revísalas antes de importar.')).toBeTruthy()
  })
  it('quien parece otra persona y además está de baja es una sola persona', () => {
    const doble = persona({ fila: 2, campos: ['nombre'], otraPersona: true, enBaja: true })
    montar(cambios([doble]))
    expect(screen.getByText('1 parece otra persona: va primero. Revísala antes de importar. También está dada de baja.')).toBeTruthy()
    cleanup()
    montar(cambios([doble, persona({ fila: 3, campos: ['nombre'], otraPersona: true }), persona({ fila: 4, campos: ['correo'], tagAjeno: '10000004', enBaja: true }), persona({ fila: 5, campos: ['correo'], enBaja: true })]))
    expect(screen.getByText('2 parecen otra persona, 1 trae el TAG de otra persona y 1 está dada de baja: van primero. Revísalas antes de importar. De las primeras, 2 también están dadas de baja.')).toBeTruthy()
  })
  it.each([
    ['Calle Uno, Torre B 204', 'Calle Uno, Torre B 204', 'Misma dirección, otra clave de calle'],
    // La coma separa el edificio: sin ella, «Torre B» es parte de la calle o del interior. Son casas distintas.
    ['Calle Uno, Torre B 204', 'Calle Uno Torre B 204', 'Calle Uno Torre B 204'],
    ['Calle Uno B 204', 'Calle Uno, B 204', 'Calle Uno, B 204'],
  ])('la casa: de «%s» a «%s» dice «%s»', (a, b, dice) => {
    montar(cambios([persona({ campos: ['casa'], antes: { casa: a }, despues: { casa: b } })]))
    expect([...grupos()[0]!.querySelectorAll('td')].map((x) => x.textContent)).toEqual(['Casa', a, dice])
  })
  it.each([
    [['firmas', 'datosFacturacion', 'documentos'], 'Conserva los datos de facturación, los documentos y las firmas de Ana Prueba.'],
    [['documentos'], 'Conserva los documentos de Ana Prueba.'],
    [['firmas', 'documentos'], 'Conserva los documentos y las firmas de Ana Prueba.'],
  ] as const)('si parece otra persona, dice lo que se queda de la de antes: %j', (conserva, dice) => {
    montar(cambios([persona({ campos: ['nombre'], otraPersona: true, conserva: [...conserva], antes: { nombre: 'Ana Prueba' }, despues: { nombre: 'Luisa Inventada' } })]))
    expect(screen.getByText(dice)).toBeTruthy()
  })
  it('sin nada que conservar, sin el dato, o si es la misma persona, no dice nada', () => {
    montar(cambios([persona({ fila: 2, campos: ['nombre'], otraPersona: true, conserva: [] }), persona({ fila: 3, campos: ['nombre'], otraPersona: true }), persona({ fila: 4, campos: ['celular'], conserva: ['documentos', 'firmas'] })]))
    expect(document.body.textContent).not.toContain('Conserva')
  })
  it('con miles no se pintan todas: van por tandas, sin perder la cuenta ni el foco', async () => {
    montar(cambios(Array.from({ length: 3_000 }, (_, i) => persona({ fila: i + 2, titularId: `t${i}`, campos: ['celular'], antes: { nombre: `Persona ${i}` }, despues: { celular: '5555550199' } }))))
    expect(screen.getByRole('heading', { level: 2, name: 'Personas que van a cambiar (3,000)' })).toBeTruthy()
    expect(grupos()).toHaveLength(POR_TANDA)
    expect(screen.getByText(`Se ven ${POR_TANDA} de 3,000.`)).toBeTruthy()
    fireEvent.click(screen.getByRole('button', { name: `Ver ${POR_TANDA} más` }))
    expect(grupos()).toHaveLength(POR_TANDA * 2)
    await waitFor(() => expect(document.activeElement).toBe(grupos()[POR_TANDA]))
  })
  it('la última tanda dice cuántas quedan, y luego ya no hay botón', () => {
    montar(cambios(Array.from({ length: POR_TANDA + 7 }, (_, i) => persona({ fila: i + 2, titularId: `t${i}`, campos: ['celular'] }))))
    fireEvent.click(screen.getByRole('button', { name: 'Ver 7 más' }))
    expect(grupos()).toHaveLength(POR_TANDA + 7)
    expect(screen.queryByRole('button')).toBeNull()
  })
  it('ninguna: lo dice', () => {
    montar(cambios([]))
    expect(screen.getByRole('status').textContent).toBe('A nadie que ya exista le cambian sus datos personales. Sus TAGs y vehículos se ven aparte.')
    expect(screen.queryByRole('table')).toBeNull()
  })
  it('una importación anterior no trae el dato: no se dice que no hay cambios', () => {
    montar(undefined)
    expect(screen.getByRole('heading', { level: 2, name: 'Personas que van a cambiar' })).toBeTruthy()
    expect(screen.getByRole('note').textContent).toBe('Esta vista previa no dice a quién le cambiarían los datos. Vuelve a subir el archivo para verlo.')
    expect(document.body.textContent).not.toMatch(/nadie|ninguna|sin cambios/i)
  })
  it('la lista se desplaza dentro de su tarjeta, con nombre y foco', () => {
    montar(cambios([persona({ campos: ['celular'] })]))
    const r = screen.getByRole('region', { name: 'Personas que van a cambiar, desplazable' })
    expect([r.tabIndex, getComputedStyle(r).overflow]).toEqual([0, 'auto'])
  })
  it('un dato del archivo se ve como texto', () => {
    montar(cambios([persona({ campos: ['nombre'], despues: { nombre: '<img src=x onerror=alert(1)>' } })]))
    expect(document.querySelector('img')).toBeNull()
    expect(grupos()[0]!.textContent).toContain('<img src=x onerror=alert(1)>')
  })
})
