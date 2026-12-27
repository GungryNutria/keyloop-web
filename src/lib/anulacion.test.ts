import { describe, expect, it } from 'vitest'
import { ErrorDeApi } from '../api/errores'
import {
  avisoDeAnulado, CAJA_CERRADA, cuerpoDeDevolucion, decisionInicial, decisionPedida, erroresDeDevolucion, errorDeAnular, errorDeSustituir, formatoPlazo, montoADevolver,
  noSeDevuelven, preguntaDevolucion, textoDeAprobada, textoDePedida, textosDeSustituir,
} from './anulacion'

// Spec 043: el ejemplo del dueño. Se pagaron $540, se regresan $40 y no se devuelven $500.
const T = { metodo: 'efectivo', totalCentavos: 54000 }
const si = (monto: number | null, metodo: 'efectivo' | 'transferencia' | null = 'efectivo') => ({ devuelve: true, monto, metodo })
const error = (codigo: string, mensaje = 'De la API.') => new ErrorDeApi(409, { codigo, mensaje })

describe('¿se devuelve dinero?', () => {
  it('abre sin marcar, con todo lo cobrado y la forma en que se pagó; con tarjeta, sin forma', () => {
    expect(decisionInicial(54000, 'efectivo')).toEqual({ devuelve: null, monto: 54000, metodo: 'efectivo' })
    expect(decisionInicial(54000, 'transferencia').metodo).toBe('transferencia')
    expect(decisionInicial(54000, 'tarjeta').metodo).toBeNull()
  })
  it('$540, $40 y $500', () => {
    expect(erroresDeDevolucion(si(4000), 54000)).toEqual({})
    expect(cuerpoDeDevolucion(si(4000), T)).toEqual({ devolucion: { montoCentavos: 4000, metodo: 'efectivo' } })
    expect(noSeDevuelven(si(4000), 54000)).toBe(50000)
  })
  it('sin devolver, no se devuelve nada de lo cobrado; devolviendo todo no queda qué decir', () => {
    const no = { devuelve: false, monto: 4000, metodo: 'efectivo' as const }
    expect(cuerpoDeDevolucion(no, T)).toEqual({ devolucion: { montoCentavos: 0 } })
    expect(noSeDevuelven(no, 54000)).toBe(54000)
    expect(noSeDevuelven(si(54000), 54000)).toBeNull()
    expect(noSeDevuelven(decisionInicial(54000, 'efectivo'), 54000)).toBeNull()
  })
  it('lo que falta o no vale', () => {
    expect(erroresDeDevolucion(decisionInicial(54000, 'efectivo'), 54000)).toEqual({ devuelve: 'Elige si se devuelve dinero.' })
    for (const malo of [null, 0, 54001]) {
      expect(erroresDeDevolucion(si(malo), 54000).monto).toBe('Escribe un monto de $0.01 a $540.00.')
      expect(montoADevolver(si(malo), 54000)).toBe(0)
      expect(noSeDevuelven(si(malo), 54000)).toBeNull()
    }
    expect(erroresDeDevolucion(si(4000, null), 54000)).toEqual({ metodo: 'Elige cómo se devuelve.' })
  })
  it('en línea no se pregunta ni se manda; una entrega en $0.00 no pregunta y manda 0', () => {
    expect(preguntaDevolucion({ metodo: 'en_linea', totalCentavos: 54000 })).toBe(false)
    expect(cuerpoDeDevolucion(si(4000), { metodo: 'en_linea', totalCentavos: 54000 })).toEqual({})
    expect(preguntaDevolucion({ metodo: 'efectivo', totalCentavos: 0 })).toBe(false)
    expect(cuerpoDeDevolucion(decisionInicial(0, 'efectivo'), { metodo: 'efectivo', totalCentavos: 0 })).toEqual({ devolucion: { montoCentavos: 0 } })
  })
  it('quien autoriza empieza con lo pedido; en una solicitud de antes lo captura él', () => {
    expect(decisionPedida({ montoCentavos: 4000, metodo: 'transferencia' }, 54000, 'efectivo')).toEqual({ devuelve: true, monto: 4000, metodo: 'transferencia' })
    expect(decisionPedida({ montoCentavos: 0, metodo: null }, 54000, 'efectivo')).toMatchObject({ devuelve: false })
    expect(decisionPedida(null, 54000, 'efectivo').devuelve).toBeNull()
  })
})

describe('textos', () => {
  it('el plazo, con día de la semana y sin año, en la zona de la privada', () => {
    expect(formatoPlazo('2026-12-29T16:52:00.000Z')).toBe('mar 29 dic, 10:52')
    expect(formatoPlazo('2026-12-27T04:00:00.000Z')).toBe('sáb 26 dic, 22:00')
  })
  it('lo pedido y el aviso breve', () => {
    expect(textoDePedida({ montoCentavos: 4000, metodo: 'efectivo' })).toBe('devolver $40.00 en efectivo')
    expect(textoDePedida({ montoCentavos: 0, metodo: null })).toBe('sin devolver dinero')
    expect(textoDeAprobada({ montoCentavos: 4000, metodo: 'efectivo' })).toBe('Autorizado: devolver $40.00 en efectivo')
    expect(textoDeAprobada({ montoCentavos: 0, metodo: null })).toBe('Autorizado sin devolución')
    expect(avisoDeAnulado(120, { montoCentavos: 4000, metodo: 'efectivo' })).toBe('Ticket 120 anulado. Entrega $40.00 en efectivo.')
    expect(avisoDeAnulado(120, { montoCentavos: 4000, metodo: 'transferencia' })).toBe('Ticket 120 anulado. Devuelve $40.00 por transferencia.')
    expect(avisoDeAnulado(120, { montoCentavos: 4000, metodo: 'efectivo' }, true)).toBe('Ticket 120 anulado. Ya se pueden entregar $40.00 en efectivo.')
    expect(avisoDeAnulado(120, { montoCentavos: 0 })).toBe('Ticket 120 anulado.')
    expect(avisoDeAnulado(120, undefined)).toBe('Ticket 120 anulado.')
  })
  it('caja cerrada: ni efectivo ni transferencia; lo demás, como lo dice la API', () => {
    expect(errorDeAnular(error('DIA_CERRADO'))).toBe(CAJA_CERRADA)
    expect(CAJA_CERRADA).not.toMatch(/transferencia/)
    expect(errorDeAnular(error('ANULACION_FUERA_DE_PLAZO'))).toBe('De la API.')
    expect(errorDeAnular(null)).toBeNull()
    expect(errorDeAnular(error('DIA_CERRADO'), '2026-12-29T16:52:00.000Z', new Date('2026-12-29T15:00:00.000Z'))).toContain('ya no se podrá devolver')
  })
})

describe('cobrar de nuevo', () => {
  it('los avisos: sin saldo no se habla de él', () => {
    const t = textosDeSustituir(120)
    expect(t.titulo(50000)).toBe('Sustituye al ticket 120 · $500.00 a favor')
    expect(t.titulo(0)).toBe('Sustituye al ticket 120')
    expect(t.detalle('2026-12-29T16:52:00.000Z')).toBe('El saldo se usa en este cobro. Si no se usa antes del mar 29 dic, 10:52, se pierde.')
    expect(errorDeSustituir(error('SUSTITUCION_FUERA_DE_PLAZO'), 120, 50000)).toBe('El saldo del ticket 120 ya venció.')
    expect(errorDeSustituir(error('SUSTITUCION_FUERA_DE_PLAZO'), 120, 0)).toBeNull()
    // Con la caja cerrada tampoco se devuelve lo que sobra.
    expect(errorDeSustituir(error('DIA_CERRADO'), 120, 50000)).toBe(CAJA_CERRADA)
    // «Mañana» solo si el saldo sigue: vence el 29 a las 10:52.
    const el = (ahora: string) => errorDeSustituir(error('DIA_CERRADO'), 120, 50000, '2026-12-29T16:52:00.000Z', new Date(ahora))
    expect(el('2026-12-29T02:00:00.000Z')).toBe('La caja de hoy ya está cerrada. Podrás devolver mañana. Hazlo antes del mar 29 dic, 10:52: ahí termina el plazo del saldo.')
    expect(el('2026-12-29T15:00:00.000Z')).toBe('La caja de hoy ya está cerrada y el plazo del saldo termina hoy, mar 29 dic, 10:52: ya no se podrá devolver.')
    expect(errorDeSustituir(error('MES_YA_PAGADO'), 120, 50000)).toBeNull()
  })
})
