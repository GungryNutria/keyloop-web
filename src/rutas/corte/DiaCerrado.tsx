import Box from '@mui/material/Box'
import Button from '@mui/material/Button'
import Link from '@mui/material/Link'
import Typography from '@mui/material/Typography'
import { useEffect, useId, useRef, useState, type ReactNode } from 'react'
import { Link as RouterLink } from 'react-router-dom'
import { diaEn } from '../../lib/anulacion'
import { formatoFechaConDia, formatoFechaHora, formatoMoneda } from '../../lib/formato'
import type { SesionVista } from '../../sesion/sesion'
import { conSigno } from './AnuladosSinAutorizacion'
import { estaAjustado, NOTA_SOLO_EN_LINEA, origenDelSaldo, rutaDelCorte, soloPagosEnLinea, textoDeMovimiento, textosDeOtroConteo, type CierreDia, type CierreHecho, type TrasContar } from './cierre'
import { CorregirCorte } from './CorregirCorte'
import { antesDeCorregir, avisosAlCajero, comoQuedo, pesosORaya } from './correccion'
import { ListaDeCorrecciones, MeterOQuitar } from './Correcciones'
import { piezasDe } from './denominaciones'
import { AjustePendiente, AVISO, MONO, TEXTO_EN_CIFRA } from './Etiquetas'
import { accionDe, pesos } from './movimiento'
import { MoverDinero } from './MoverDinero'
import { Diferencia } from './Renglon'
import { ChipNeutro } from './reporte/piezas'
import { TablaDePiezas } from './TablaDePiezas'

interface Fila { operador?: '+' | '−' | '=' | '±'; concepto: string; sub?: ReactNode; /** Cómo era antes de una corrección. */ antes?: string; valor: ReactNode; total?: boolean }

const conDesglose = (c: CierreHecho) => !!c.contadoDesglose
const PIE = { display: 'flex', justifyContent: 'flex-end', alignItems: 'center', gap: 2, flexWrap: 'wrap' } as const

/**
 * La cuenta del cierre, que depende de cómo se hizo (spec 053, D5): con desglose, saldo = contado − retiro ± ajuste; sin él, la de antes, que parte
 * del esperado. Al cajero no se le muestra el ajuste (D6) ni la corrección (spec 057), así que tampoco una fórmula que sin ellos no cuadra.
 */
function filasDe(d: CierreDia, c: CierreHecho, cajero: boolean, zona: string): Fila[] {
  const con = conDesglose(c)
  const ajustado = estaAjustado(c)
  const corregido = !cajero && !!c.corregido
  // Cambió porque se corrigió el corte anterior.
  const deAntes = !cajero && d.saldoInicialCorregido ? d.original : null
  const filas: Fila[] = [
    { concepto: 'Saldo inicial', sub: origenDelSaldo(d, true), antes: deAntes ? `Al cerrar era ${formatoMoneda(deAntes.saldoInicialCentavos)}.` : undefined, valor: formatoMoneda(d.saldoInicial?.centavos ?? 0) },
    { operador: '+', concepto: 'Efectivo cobrado', valor: formatoMoneda(d.efectivoCobradoCentavos) },
    { operador: '−', concepto: 'Gastos en efectivo', valor: formatoMoneda(d.gastosEfectivoCentavos) },
    { operador: '−', concepto: 'Devoluciones en efectivo', valor: formatoMoneda(d.reembolsosEfectivoCentavos) },
    { operador: '=', concepto: 'Esperado en caja', valor: formatoMoneda(d.esperadoCentavos ?? 0), total: true },
    { concepto: 'Contado', valor: formatoMoneda(c.contadoCentavos) },
    { concepto: 'Diferencia', antes: deAntes ? `Al cerrar ${comoQuedo(deAntes.diferenciaCentavos)}.` : undefined, valor: <Diferencia contado={c.contadoCentavos} esperado={d.esperadoCentavos} /> },
    {
      operador: '−', concepto: 'Retiro para corte', sub: c.retiroRecibe ? `Lo recibió ${c.retiroRecibe}` : undefined,
      valor: c.retiroBancoCentavos ? formatoMoneda(c.retiroBancoCentavos) : <Box component="span" sx={TEXTO_EN_CIFRA}>Sin retiro</Box>,
    },
  ]
  if (!con) filas.push({ concepto: 'Saldo calculado', sub: 'Esperado − retiro', valor: formatoMoneda(c.saldoCalculadoCentavos) })
  if (!cajero && (ajustado || !con)) {
    filas.push({
      operador: '±', concepto: 'Ajuste acumulado', valor: conSigno(c.ajusteSaldoCentavos ?? 0),
      sub: c.ajuste ? `Lo que se ha metido y quitado, sumado. ${c.ajuste.movimientoCentavos == null ? 'Último motivo' : `Lo último: ${accionDe(c.ajuste.movimientoCentavos, c.ajuste.movimientoDesglose)}. Motivo`}: ${c.ajuste.motivo} · Autorizó ${c.ajuste.autorizoPor.nombre} · Se hizo el ${formatoFechaConDia(diaEn(new Date(c.ajuste.en), zona))}.` : undefined,
    })
  }
  if (corregido) {
    const n = c.correcciones?.length ?? 1
    filas.push({ operador: '±', concepto: n === 1 ? 'Corrección' : `Correcciones (${n})`, sub: 'Abajo dice quién y por qué.', valor: conSigno(c.correccionCentavos ?? 0) })
  }
  const formula = !con || c.corregido || (cajero && ajustado) ? undefined : ajustado ? 'Contado − retiro ± ajuste' : 'Contado − retiro'
  filas.push({ operador: '=', concepto: 'Saldo a continuar', sub: formula, valor: pesosORaya(c.saldoAContinuarCentavos), total: true,
    antes: corregido && d.original ? `${antesDeCorregir(ajustado)} era ${formatoMoneda(d.original.saldoAContinuarCentavos)}.` : undefined,
  })
  return filas
}

/** Cuánto meter o quitar por lo que pasó después. No se sugiere un saldo: el ajuste es un movimiento, y uno de antes pudo ya contarlo. */
function queHacer(efecto: number, rol: SesionVista['usuario']['rol']): string {
  if (!efecto) return 'No hay que meter ni quitar dinero.'
  const mover = `${efecto > 0 ? 'meter' : 'quitar'} ${pesos(Math.abs(efecto))}`
  return `Si nadie lo ha anotado, hay que ${mover}: ${rol === 'administrador' ? 'usa «Meter o quitar dinero hoy»' : rol === 'cajero' ? 'avisa a un supervisor' : 'usa «Pedir ajuste de saldo»'}.`
}

/**
 * D-12, R-7: lo que pasó después del cierre, con su efecto en la caja; el cierre no cambia. Con desglose no se sugiere otro saldo (spec 053): sale
 * de lo que se contó, y ese dinero pudo entrar o salir antes de contar.
 */
function Movimientos({ d, rol }: { d: CierreDia; rol: SesionVista['usuario']['rol'] }) {
  const idTitulo = useId()
  const fila = { display: 'flex', justifyContent: 'space-between', gap: 2, py: 1, borderBottom: 1, borderColor: 'hairline' } as const
  return (
    <Box role="note" aria-labelledby={idTitulo} sx={{ border: 1, borderColor: 'text.primary', borderRadius: 1.5, p: 2, mb: 3 }}>
      <Typography id={idTitulo} sx={{ fontWeight: 700, mb: 1 }}>Movimientos después del cierre</Typography>
      {d.movimientosPosteriores.map((m) => (
        <Box key={`${m.tipo}-${m.folio}-${m.en}`} sx={fila}>
          <Typography>{textoDeMovimiento(m)}</Typography>
          <Typography sx={{ ...MONO, whiteSpace: 'nowrap' }}>{conSigno(m.efectoCentavos)}</Typography>
        </Box>
      ))}
      <Box sx={{ ...fila, borderTop: 2, borderTopColor: 'text.primary' }}>
        <Typography sx={{ fontWeight: 700 }}>Efecto en la caja</Typography>
        <Typography sx={{ ...MONO, fontWeight: 700, whiteSpace: 'nowrap' }}>{conSigno(d.efectoPosteriorCentavos)}</Typography>
      </Box>
      {soloPagosEnLinea(d.movimientosPosteriores) ? <Typography variant="body2" sx={{ mt: 1.5 }}>{NOTA_SOLO_EN_LINEA}</Typography> : conDesglose(d.cierre!) || d.saldoConMovimientosCentavos === null ? (
      <Typography variant="body2" sx={{ mt: 1.5 }}>
        El saldo a continuar sale de lo que se contó: {rol === 'administrador' ? 'usa «Meter o quitar dinero hoy»' : rol === 'cajero' ? 'avisa a un supervisor' : 'pide un ajuste'} solo si este dinero entró o salió de la caja después de contar.
      </Typography>
      ) : (
      <Typography variant="body2" sx={{ mt: 1.5 }}>
        El cierre no cambia. {queHacer(d.efectoPosteriorCentavos, rol)}
      </Typography>
      )}
    </Box>
  )
}

/**
 * Día cerrado (frame 08): las cifras del cierre, quién cerró, los movimientos posteriores y lo que se puede cambiar. El ajuste de saldo es dinero de hoy y
 * solo aplica al último cierre (D-6): el supervisor lo pide (solicitud `cierre_ajuste`) y el administrador lo aplica. La corrección (spec 057) es dinero de
 * ese día, en cualquier corte con desglose, y es solo del administrador. El cajero no cambia nada y solo se entera de que hubo una corrección.
 */
export function DiaCerrado({ d, privadaId, usuarioId, rol, zona, otroConteo }: {
  d: CierreDia
  privadaId: string | undefined
  usuarioId: string
  rol: SesionVista['usuario']['rol']
  zona: string
  /** Lo que contó quien mira, si el día lo cerró otro conteo. */
  otroConteo: Extract<TrasContar, { paso: 'otroConteo' }> | null
}) {
  const c = d.cierre!
  const admin = rol === 'administrador'
  const cajero = rol === 'cajero'
  const con = conDesglose(c)
  const ajustado = estaAjustado(c)
  const noGuardado = otroConteo && textosDeOtroConteo(otroConteo, c)
  const corregido = !!c.corregido
  const cambio = !cajero && d.saldoInicialCorregido ? d.saldoInicialCorregido : null
  // Con la columna del ajuste o la de la corrección, la tabla de piezas no cabe en la mitad: va debajo de las cifras.
  const conCambio = !cajero && (ajustado || corregido)
  const [abierto, setAbierto] = useState<'hoy' | 'corregir' | null>(null)
  const aviso = useRef<HTMLDivElement>(null)
  useEffect(() => { aviso.current?.focus() }, [])
  return (
    <>
      {noGuardado && (
        <Box ref={aviso} tabIndex={-1} role="alert" sx={{ ...AVISO, mb: 5, outline: 'none' }}>
          <Typography sx={{ fontWeight: 700 }}>{noGuardado.titulo}</Typography>
          <Typography>{noGuardado.detalle}</Typography>
        </Box>
      )}
      <Typography sx={{ mt: -2, mb: 2, color: 'text.secondary' }}>
        Cerró {c.cerradoPor.nombre} · {formatoFechaHora(c.cerradoEn, zona)}.{!admin && ' Solo lectura.'}
      </Typography>
      {cajero && avisosAlCajero(d, c).map((t) => <Box key={t} role="note" sx={{ ...AVISO, mb: 3 }}><Typography>{t}</Typography></Box>)}
      {cambio && (
        <Box role="note" sx={{ ...AVISO, mb: 3 }}>
          <Typography><b>Este corte cambió por la corrección del {formatoFechaConDia(cambio.cierreFecha)}.</b> Lo contado y el retiro siguen igual.</Typography>
          <Link component={RouterLink} to={rutaDelCorte(cambio.cierreFecha)} sx={{ display: 'inline-flex', alignItems: 'center', minHeight: 44 }}>Ver esa corrección</Link>
        </Box>
      )}
      <Box sx={{ display: 'grid', gridTemplateColumns: { xs: 'minmax(0, 1fr)', md: conCambio ? 'minmax(0, 1fr)' : 'repeat(2, minmax(0, 1fr))', lg: 'minmax(0, 1fr)' }, columnGap: 8, rowGap: 4, alignItems: 'start', mb: 3 }}>
        <Box component="dl" sx={{ m: 0, '& dd': { m: 0 } }}>
        {filasDe(d, c, cajero, zona).map((f) => (
          // dt y dd en un div por fila (lo único que admite un dl además de ellos); el operador va dentro del dt, decorativo.
          <Box key={f.concepto} sx={{ display: 'grid', gridTemplateColumns: 'minmax(0, 1fr) auto', columnGap: 2, py: 0.75, ...(f.total ? { borderTop: 1, borderColor: 'hairline', pt: 1.5, mt: 0.5 } : {}) }}>
            <Box component="dt" sx={{ display: 'flex', minWidth: 0 }}>
              <Box component="span" aria-hidden="true" sx={{ flex: '0 0 24px', color: 'text.secondary', textAlign: 'center' }}>{f.operador ?? ''}</Box>
              <Box sx={{ minWidth: 0 }}>
                <Typography sx={{ fontWeight: f.total ? 700 : 400 }}>{f.concepto}</Typography>
                {f.sub && <Typography sx={{ fontSize: 13, color: 'text.secondary' }}>{f.sub}</Typography>}
                {f.antes && <Typography sx={{ fontSize: 13 }}>{f.antes}</Typography>}
              </Box>
            </Box>
            <Box component="dd" sx={{ ...MONO, textAlign: 'right', whiteSpace: 'nowrap', fontWeight: f.total ? 700 : 500 }}>{f.valor}</Box>
          </Box>
        ))}
      </Box>
        <Box>
          <Box sx={{ display: 'flex', alignItems: 'center', gap: 2, mb: 1 }}>
            <Typography variant="subtitle2" component="h3">Billetes y monedas</Typography>
            {!con && <ChipNeutro>Sin desglose</ChipNeutro>}
          </Box>
          {con ? (
            <TablaDePiezas
              nombre="Billetes y monedas del cierre" contado={piezasDe(c.contadoDesglose)} retiro={c.retiroDesglose?.length ? piezasDe(c.retiroDesglose) : null}
              ajuste={ajustado && !cajero ? piezasDe(c.ajusteDesglose) : null} correccion={corregido && !cajero ? piezasDe(c.correccionDesglose) : null} sinQueda={cajero && (ajustado || corregido)}
            />
          ) : <Typography sx={{ color: 'text.secondary' }}>Este cierre se hizo antes de contar por billetes y monedas: solo se guardaron los totales.</Typography>}
          {c.observaciones && <Typography sx={{ mt: 3, overflowWrap: 'anywhere' }}><b>{cambio ? 'Observaciones al cerrar:' : 'Observaciones:'}</b> {c.observaciones}</Typography>}
        </Box>
      </Box>
      {corregido && !!c.correcciones?.length && <ListaDeCorrecciones correcciones={c.correcciones} zona={zona} />}
      {d.movimientosPosteriores.length > 0 && <Movimientos d={d} rol={rol} />}
      {cajero ? null : d.ajustePendiente ? (
        <Box sx={PIE}>
          <AjustePendiente />
          {admin && <Link component={RouterLink} to="/solicitudes">Ver en Solicitudes</Link>}
          {admin && <Typography variant="body2" sx={{ width: 1, textAlign: 'right' }}>Resuélvelo antes de corregir este corte.</Typography>}
        </Box>
      ) : admin ? <MeterOQuitar d={d} onCorregir={() => setAbierto('corregir')} onHoy={() => setAbierto('hoy')} /> : (
        <Box sx={PIE}>
          {d.esUltimoCierre
            ? <Button variant="outlined" onClick={() => setAbierto('hoy')} sx={{ minHeight: 44 }}>Pedir ajuste de saldo</Button>
            : <Typography sx={{ color: 'text.secondary' }}>Este corte solo lo corrige un administrador.</Typography>}
        </Box>
      )}
      {abierto === 'hoy' && <MoverDinero d={d} privadaId={privadaId} usuarioId={usuarioId} admin={admin} onCerrar={() => setAbierto(null)} />}
      {abierto === 'corregir' && <CorregirCorte d={d} privadaId={privadaId} onCerrar={() => setAbierto(null)} />}
    </>
  )
}
