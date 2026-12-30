import { expect, it } from 'vitest'
import {
  conFiltros, consultaDeHistorial, detalleDelResultado, fechasAlReves, filtrosDe, hayFiltros, montoEnHistorial, textoConteo, textoPagina, TIPOS, tituloEnHistorial,
} from './historial'

// Spec 035 (AC-18): filtros en la URL, paginación y qué dice cada fila del Historial.

type Fila = Parameters<typeof tituloEnHistorial>[0]
const persona = { id: 'u1', nombre: 'Ana Prueba' }
const fila = (x: Partial<Fila>): Fila => ({
  id: 's1', tipo: 'anulacion', estado: 'aprobada', ticketId: null, ticketFolio: null, ticketEstado: null, tagId: null, tagNumero: null, montoCentavos: null, descuento: null, gasto: null,
  cierreAjuste: null, suspension: null, reembolso: null, devolucionPedida: null, devolucionAprobada: null, devolucionesEnLinea: [], motivo: 'x', solicitadaPor: persona, resueltaPor: persona, resueltaEn: '2026-12-23T18:00:00.000Z', motivoRechazo: null,
  creadaEn: '2026-12-23T18:00:00.000Z', regresos: [], regresoCasa: null, autorizable: false, autoaprobada: false, ticketTotalCentavos: null, ...x,
})
const url = (q: string) => new URLSearchParams(q)

it('lee la URL e ignora lo que no existe', () => {
  expect(filtrosDe(url('vista=historial&tipo=suspension&resultado=aprobada&desde=2026-12-01&hasta=2026-12-23&auto=1')))
    .toEqual({ tipo: 'suspension', resultado: 'aprobada', desde: '2026-12-01', hasta: '2026-12-23', auto: true })
  expect(hayFiltros(filtrosDe(url('vista=historial&tipo=otro&resultado=pendiente&desde=2026-02-30&hasta=ayer&auto=si')))).toBe(false)
})

it('cambiar un filtro conserva los demás y vuelve a la página 1', () => {
  expect(conFiltros(url('vista=historial&tipo=anulacion&pagina=4'), { desde: '2026-12-01' }).toString()).toBe('vista=historial&tipo=anulacion&desde=2026-12-01')
  expect(conFiltros(url('vista=historial&tipo=anulacion'), { tipo: '' }).toString()).toBe('vista=historial')
})

it('marcar las automáticas pone Aprobadas; elegir Rechazadas las desmarca (decisión 8)', () => {
  expect(conFiltros(url('vista=historial&resultado=rechazada'), { auto: true }).toString()).toBe('vista=historial&resultado=aprobada&auto=1')
  expect(conFiltros(url('vista=historial&resultado=aprobada&auto=1'), { resultado: 'rechazada' }).toString()).toBe('vista=historial&resultado=rechazada')
  expect(filtrosDe(url('resultado=rechazada&auto=1')).auto).toBe(false)
})

it('la consulta solo lleva lo que tiene valor', () => {
  expect(consultaDeHistorial(filtrosDe(url('')), 1)).toEqual({ pagina: 1, tamano: 25 })
  expect(consultaDeHistorial(filtrosDe(url('tipo=cierre_ajuste&auto=1&resultado=aprobada&hasta=2026-12-23')), 3))
    .toEqual({ tipo: 'cierre_ajuste', resultado: 'aprobada', hasta: '2026-12-23', autoaprobada: 'true', pagina: 3, tamano: 25 })
})

it('fechas al revés', () => {
  expect(fechasAlReves(filtrosDe(url('desde=2026-12-23&hasta=2026-12-01')))).toBe(true)
  expect(fechasAlReves(filtrosDe(url('desde=2026-12-23&hasta=2026-12-23')))).toBe(false)
  expect(fechasAlReves(filtrosDe(url('desde=2026-12-23')))).toBe(false)
})

it('el conteo', () => {
  expect(textoConteo(1, 132)).toBe('1–25 de 132 solicitudes')
  expect(textoConteo(6, 132)).toBe('126–132 de 132 solicitudes')
  expect(textoConteo(1, 3)).toBe('3 solicitudes')
  expect(textoConteo(1, 1)).toBe('1 solicitud')
  expect(textoPagina(1, 6, 132)).toBe('Página 1 de 6 · 132 solicitudes')
  expect(textoPagina(1, 1, 3)).toBe('3 solicitudes')
})

it('título, monto y detalle de cada tipo (decisión 9)', () => {
  const ver = (x: Partial<Fila>) => { const s = fila(x); return [tituloEnHistorial(s), montoEnHistorial(s), detalleDelResultado(s)] }
  const devolucion = { id: 'd', pagoId: 'p', ticketId: 't', ticketFolio: 1, montoCentavos: 30000, sugeridoCentavos: 30000, estado: 'hecha' as const, motivo: null, en: '', hechaEn: null }
  const reembolso = { id: 'r', montoCentavos: 70000, sugeridoCentavos: 70000, metodo: 'efectivo' as const, ticketIds: [], desde: '2027-01', hasta: '2027-02', meses: 2, en: '' }
  const suspension = { objetivo: 'tag', tagId: 'g', tagNumero: '00051120', unidadId: null, unidadClave: null, titularId: null, titularNombre: null, pagadoHasta: null, periodoEnCurso: '2026-12', sugerido: null } as NonNullable<Fila['suspension']>
  expect(ver({ tipo: 'descuento_libre', ticketFolio: 1358, montoCentavos: 5000, ticketTotalCentavos: 30000 })).toEqual(['Descuento · ticket 1358', '$50.00', null])
  expect(ver({ tipo: 'anulacion', ticketFolio: 1357, ticketTotalCentavos: 55000 })).toEqual(['Anulación del ticket 1357', '$550.00', null])
  expect(ver({ tipo: 'anulacion', ticketFolio: 1330, estado: 'rechazada', motivoRechazo: 'El mes es correcto' })).toEqual(['Anulación del ticket 1330', '—', 'Motivo del rechazo: El mes es correcto'])
  expect(ver({ tipo: 'suspension', suspension, reembolso })).toEqual(['Suspensión del TAG 00051120', '$700.00', 'Reembolso en efectivo'])
  expect(ver({ tipo: 'suspension', suspension, reembolso: { ...reembolso, metodo: 'transferencia' }, devolucionesEnLinea: [devolucion] })).toEqual(['Suspensión del TAG 00051120', '$1,000.00', 'Reembolso por transferencia y de lo pagado en línea'])
  expect(ver({ tipo: 'suspension', suspension: { ...suspension, objetivo: 'casa', unidadClave: 'SM-12' } })).toEqual(['Suspensión de la casa SM-12', '—', 'Sin reembolso'])
  expect(ver({ tipo: 'gasto_cancelacion', gasto: { id: 'g', folio: 79, montoCentavos: 8500, concepto: 'Agua', estado: 'cancelado' } })).toEqual(['Cancelación del gasto 79', '$85.00', null])
  expect(ver({ tipo: 'cierre_ajuste', cierreAjuste: { cierreId: 'c', cierreFecha: '2026-12-20', saldoCalculadoCentavos: 150000, ajusteCentavos: -5000, correccionCentavos: 0, movimientoCentavos: null, movimientoDesglose: null } })).toEqual(['Ajuste acumulado · corte del 20 dic 2026', '−$50.00', null])
  // Con el movimiento guardado, eso es lo que se dice, aunque el acumulado tenga otro signo.
  const de = (m: object) => ver({ tipo: 'cierre_ajuste', cierreAjuste: { cierreId: 'c', cierreFecha: '2026-12-20', saldoCalculadoCentavos: 150000, ajusteCentavos: -110000, correccionCentavos: 0, ...m } as never })
  expect(de({ movimientoCentavos: 40000, movimientoDesglose: [{ denominacionCentavos: 20000, cantidad: 2 }] })).toEqual(['Meter $400 · corte del 20 dic 2026', '+$400.00', null])
  expect(de({ movimientoCentavos: -200000, movimientoDesglose: null })).toEqual(['Quitar $2,000 · corte del 20 dic 2026', '−$2,000.00', null])
  expect(de({ movimientoCentavos: 0, movimientoDesglose: [{ denominacionCentavos: 50000, cantidad: -1 }, { denominacionCentavos: 10000, cantidad: 5 }] }))
    .toEqual(['Cambiar 1 billete de $500 por 5 billetes de $100 · corte del 20 dic 2026', '—', null])
  // La API de antes no manda los campos.
  expect(de({})).toEqual(['Ajuste acumulado · corte del 20 dic 2026', '−$1,100.00', null])
  expect(ver({ tipo: 'activacion_reposicion', tagNumero: '10000777' })).toEqual(['Activación del TAG repuesto 10000777', '—', null])
  expect(TIPOS.map((t) => t.etiqueta)).toEqual(['Descuentos', 'Anulaciones', 'Suspensiones', 'Cancelaciones de gasto', 'Ajustes del corte', 'Activaciones de TAG'])
})
