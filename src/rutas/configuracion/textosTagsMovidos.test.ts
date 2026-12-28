import { describe, expect, it } from 'vitest'
import { detalleDeNoMueve, enErrores, quienLoTiene, resumenDelDialogo, sinTag, tituloResaltado, type CambianDePersona, type NoSeMueven, type TagQueNoSeMueve } from './textosTagsMovidos'

// Spec 047 (docs/diseno/047/spec). Personas y TAGs inventados.
const cambian = (x: Partial<CambianDePersona> = {}): CambianDePersona => ({ total: 4, personasSinTag: 2, tagsDelArchivo: 312, resaltar: false, lista: [], ...x })
const no = (total: number): NoSeMueven => ({ total, lista: [] })
const fila = (x: Partial<TagQueNoSeMueve> = {}): TagQueNoSeMueve => ({ fila: 40, numero: '10000040', loTiene: 'Ana Prueba', loTuvo: null, enElArchivo: 'Clara Inventada', motivo: 'BLOQUEADO', bloqueo: null, repuestoPor: null, ...x })

describe('por qué no se mueve', () => {
  const YA = 'Si ya apareció, quítale el bloqueo en Inventario y vuelve a subir el archivo.'
  it.each([
    [{ bloqueo: 'perdido' }, 'Está bloqueado: perdido.', YA],
    [{ bloqueo: 'robado' }, 'Está bloqueado: robado.', YA],
    [{ bloqueo: 'danado' }, 'Está bloqueado: dañado.', 'Si ya se puede usar, quítale el bloqueo en Inventario y vuelve a subir el archivo.'],
    [{ bloqueo: null }, 'Está bloqueado.', 'Si ya se puede usar, quítale el bloqueo en Inventario y vuelve a subir el archivo.'],
    [{ motivo: 'REPUESTO', repuestoPor: '10000052' }, 'Se repuso con el TAG 10000052.', 'Importar no reactiva uno repuesto. Corrige el número en el Excel.'],
    [{ motivo: 'REPUESTO' }, 'Se repuso con otro TAG.', 'Importar no reactiva uno repuesto. Corrige el número en el Excel.'],
    [{ motivo: 'VENTA_ANULADA' }, 'Se anuló su venta.', 'Importar no lo reactiva. Corrige el número en el Excel o véndelo otra vez en la caja.'],
    [{ motivo: 'SOLICITUD_PENDIENTE' }, 'Ana Prueba tiene una solicitud por autorizar.', 'Cuando se resuelva, vuelve a subir el archivo.'],
    [{ motivo: 'PAGO_EN_LINEA' }, 'Ana Prueba tiene un pago en línea en curso.', 'Cuando termine, vuelve a subir el archivo.'],
    [{ motivo: 'PAGO_EN_LINEA', loTiene: null }, 'Tiene un pago en línea en curso.', 'Cuando termine, vuelve a subir el archivo.'],
  ] as const)('%j', (x, porque, haz) => expect(detalleDeNoMueve(fila(x))).toEqual({ porque, haz }))
  it('quién lo tiene hoy', () => {
    expect(quienLoTiene(fila())).toBe('Ana Prueba')
    expect(quienLoTiene(fila({ loTiene: null, loTuvo: 'José Muestra' }))).toBe('Nadie. Era de José Muestra')
    expect(quienLoTiene(fila({ loTiene: null }))).toBe('Nadie')
  })
})

describe('son muchos: lo decide la API, aquí solo se dice', () => {
  it('sin resaltar no hay título, aunque sean más de 10', () => expect(tituloResaltado(cambian({ total: 137 }))).toBeNull())
  it.each([
    [137, 312, 'Son muchos: 137 de los 312 TAGs del archivo cambian de persona'],
    [11, 2000, 'Son muchos: 11 de los 2,000 TAGs del archivo cambian de persona'],
    [10, 40, 'Revisa bien: 10 de los 40 TAGs del archivo cambian de persona'],
    [1, 40, 'Revisa bien: 1 de los 40 TAGs del archivo cambia de persona'],
  ])('%i de %i', (total, tagsDelArchivo, dice) => expect(tituloResaltado(cambian({ total, tagsDelArchivo, resaltar: true }))).toBe(dice))
  it('quién se queda sin TAG: son personas, no TAGs', () => {
    expect([0, 1, 128].map((personasSinTag) => sinTag(cambian({ personasSinTag })))).toEqual([null, '1 persona se queda sin TAG: va primero.', '128 personas se quedan sin TAG: van primero.'])
  })
})

describe('el diálogo', () => {
  it('sin TAGs que cambien, nada', () => {
    expect(resumenDelDialogo(cambian({ total: 0 }), no(3))).toBeNull()
    expect(resumenDelDialogo(undefined, undefined)).toBeNull()
  })
  it('en plural y en singular; lo que es cero no se dice', () => {
    expect(resumenDelDialogo(cambian(), no(3))).toEqual({ resaltar: false, titulo: '4 TAGs cambian de persona', aviso: null, puntos: ['2 personas se quedan sin TAG.', 'Los meses que tenían pagados no pasan.', '3 TAGs no se mueven.'], boton: 'Importar y mover 4 TAGs' })
    expect(resumenDelDialogo(cambian({ total: 1, personasSinTag: 1 }), no(1))).toEqual({ resaltar: false, titulo: '1 TAG cambia de persona', aviso: null, puntos: ['1 persona se queda sin TAG.', 'Los meses que tenían pagados no pasan.', '1 TAG no se mueve.'], boton: 'Importar y mover 1 TAG' })
    expect(resumenDelDialogo(cambian({ personasSinTag: 0 }), no(0))!.puntos).toEqual(['Los meses que tenían pagados no pasan.'])
  })
  it('resaltado', () => {
    expect(resumenDelDialogo(cambian({ total: 137, resaltar: true }), no(0))).toMatchObject({ resaltar: true, titulo: '137 de los 312 TAGs cambian de persona', aviso: 'Son muchos. Si no lo esperabas, vuelve y revisa el Excel.' })
    expect(resumenDelDialogo(cambian({ total: 1, tagsDelArchivo: 40, resaltar: true }), no(0))).toMatchObject({ titulo: '1 de los 40 TAGs cambia de persona', aviso: 'Si no lo esperabas, vuelve y revisa el Excel.' })
  })
})

it('en Errores se dice dónde están, sin repetirlos', () => {
  expect([[0, 0], [0, 1], [0, 3], [2, 0], [2, 1], [2, 1234]].map(([e, n]) => enErrores(e!, n!))).toEqual([
    null, 'Está arriba, en «TAGs que no se mueven».', 'Las 3 están arriba, en «TAGs que no se mueven».', null, 'Otra está arriba, en «TAGs que no se mueven».', 'Otras 1,234 están arriba, en «TAGs que no se mueven».',
  ])
})
