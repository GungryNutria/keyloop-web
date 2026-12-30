import { expect, it } from 'vitest'
import { esDelicada, lugarPara } from './lugar'

const base = { ventana: { ancho: 1366, alto: 768 }, ancho: 400, alto: 190, compacto: false, delicada: false, panel: null, barra: null, campo: null }
const caja = (left: number, top: number, right: number, bottom: number) => ({ left, top, right, bottom })

it('solo el cobro y los conteos son delicados', () => {
  for (const r of ['/alta/cobrar', '/titular/abc/cobrar', '/corte/contar', '/configuracion/caja']) expect(esDelicada(r), r).toBe(true)
  for (const r of ['/', '/alta', '/titular/abc', '/corte', '/ticket/t1', '/inicio', '/configuracion', '/configuracion/tarifas']) expect(esDelicada(r), r).toBe(false)
})

it('en el cobro sale en el hueco bajo la vista previa; si no cabe o todavía no hay panel, espera', () => {
  const cobro = { ...base, delicada: true }
  expect(lugarPara({ ...cobro, panel: caja(922, 80, 1342, 422) })).toEqual({ derecha: 24, abajo: 24 })
  expect(lugarPara({ ...cobro, panel: caja(922, 80, 1342, 542) })).toEqual({ derecha: 24, abajo: 24 })
  expect(lugarPara({ ...cobro, panel: caja(922, 80, 1342, 543) })).toBeNull()
  expect(lugarPara(cobro)).toBeNull()
  // En una columna no hay hueco: taparía lo que se cobra.
  expect(lugarPara({ ...cobro, compacto: true, ventana: { ancho: 360, alto: 740 }, panel: caja(16, 80, 344, 300) })).toBeNull()
})

it('en celular va encima de la barra de acción', () => {
  const celular = { ...base, compacto: true, ventana: { ancho: 360, alto: 740 }, ancho: 336, alto: 128 }
  expect(lugarPara(celular)).toEqual({ derecha: 12, abajo: 12 })
  expect(lugarPara({ ...celular, barra: caja(0, 660, 360, 740) })).toEqual({ derecha: 12, abajo: 92 })
})

it('no tapa los botones de un formulario: a su izquierda, o encima si es angosto', () => {
  expect(lugarPara({ ...base, compacto: true, ventana: { ancho: 360, alto: 740 }, ancho: 336, alto: 128, botones: caja(33, 640, 327, 684) })).toEqual({ derecha: 12, abajo: 112 })
  expect(lugarPara({ ...base, botones: caja(939, 675, 1238, 711) })).toEqual({ derecha: 439, abajo: 24 })
  expect(lugarPara({ ...base, botones: caja(939, 400, 1238, 436) })).toEqual({ derecha: 24, abajo: 24 })
})

it('no tapa el campo donde se escribe', () => {
  expect(lugarPara({ ...base, campo: caja(900, 600, 1300, 640) })).toBeNull()
  expect(lugarPara({ ...base, campo: caja(256, 600, 900, 640) })).not.toBeNull()
})
