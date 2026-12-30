import Box from '@mui/material/Box'
import Button from '@mui/material/Button'
import Link from '@mui/material/Link'
import Typography from '@mui/material/Typography'
import { useEffect, useId, useRef, useState, type ReactNode } from 'react'
import { Link as RouterLink } from 'react-router-dom'
import { formatoFechaHora, formatoMoneda } from '../../lib/formato'
import type { SesionVista } from '../../sesion/sesion'
import { AjustePorPiezas } from './AjustePorPiezas'
import { conSigno } from './AnuladosSinAutorizacion'
import { estaAjustado, NOTA_SOLO_EN_LINEA, origenDelSaldo, soloPagosEnLinea, textoDeMovimiento, textosDeOtroConteo, type CierreDia, type CierreHecho, type TrasContar } from './cierre'
import { piezasDe } from './denominaciones'
import { DialogoAjuste } from './DialogoAjuste'
import { AjustePendiente, AVISO, MONO, TEXTO_EN_CIFRA } from './Etiquetas'
import { Diferencia } from './Renglon'
import { ChipNeutro } from './reporte/piezas'
import { TablaDePiezas } from './TablaDePiezas'

interface Fila { operador?: '+' | '−' | '=' | '±'; concepto: string; sub?: ReactNode; valor: ReactNode; total?: boolean }

const conDesglose = (c: CierreHecho) => !!c.contadoDesglose

/**
 * La cuenta del cierre, que depende de cómo se hizo (spec 053, D5): con desglose, saldo = contado − retiro ± ajuste; sin él, la de antes, que parte
 * del esperado. Al cajero no se le muestra el ajuste (D6), así que tampoco una fórmula que sin él no cuadra.
 */
function filasDe(d: CierreDia, c: CierreHecho, cajero: boolean): Fila[] {
  const con = conDesglose(c)
  const ajustado = estaAjustado(c)
  const filas: Fila[] = [
    { concepto: 'Saldo inicial', sub: origenDelSaldo(d, true), valor: formatoMoneda(d.saldoInicial?.centavos ?? 0) },
    { operador: '+', concepto: 'Efectivo cobrado', valor: formatoMoneda(d.efectivoCobradoCentavos) },
    { operador: '−', concepto: 'Gastos en efectivo', valor: formatoMoneda(d.gastosEfectivoCentavos) },
    { operador: '−', concepto: 'Devoluciones en efectivo', valor: formatoMoneda(d.reembolsosEfectivoCentavos) },
    { operador: '=', concepto: 'Esperado en caja', valor: formatoMoneda(d.esperadoCentavos ?? 0), total: true },
    { concepto: 'Contado', valor: formatoMoneda(c.contadoCentavos) },
    { concepto: 'Diferencia', valor: <Diferencia contado={c.contadoCentavos} esperado={d.esperadoCentavos} /> },
    {
      operador: '−', concepto: 'Retiro para corte', sub: c.retiroRecibe ? `Lo recibió ${c.retiroRecibe}` : undefined,
      valor: c.retiroBancoCentavos ? formatoMoneda(c.retiroBancoCentavos) : <Box component="span" sx={TEXTO_EN_CIFRA}>Sin retiro</Box>,
    },
  ]
  if (!con) filas.push({ concepto: 'Saldo calculado', sub: 'Esperado − retiro', valor: formatoMoneda(c.saldoCalculadoCentavos) })
  if (!cajero && (ajustado || !con)) {
    filas.push({
      operador: '±', concepto: 'Ajuste de saldo', valor: conSigno(c.ajusteSaldoCentavos ?? 0),
      sub: c.ajuste ? `Motivo: ${c.ajuste.motivo} · Autorizó ${c.ajuste.autorizoPor.nombre}` : undefined,
    })
  }
  const formula = !con || (cajero && ajustado) ? undefined : ajustado ? 'Contado − retiro ± ajuste' : 'Contado − retiro'
  filas.push({ operador: '=', concepto: 'Saldo a continuar', sub: formula, valor: formatoMoneda(c.saldoAContinuarCentavos), total: true })
  return filas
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
      {soloPagosEnLinea(d.movimientosPosteriores) ? <Typography variant="body2" sx={{ mt: 1.5 }}>{NOTA_SOLO_EN_LINEA}</Typography> : conDesglose(d.cierre!) ? (
      <Typography variant="body2" sx={{ mt: 1.5 }}>
        El saldo a continuar sale de lo que se contó: {rol === 'administrador' ? 'ajústalo' : rol === 'cajero' ? 'avisa a un supervisor' : 'pide un ajuste'} solo si este dinero entró o salió de la caja después de contar.
      </Typography>
      ) : (
      <Typography variant="body2" sx={{ mt: 1.5 }}>
        {/* Saldo calculado + efecto (no el saldo a continuar actual): un ajuste anterior no se suma dos veces. */}
        El cierre no cambia. Con estos movimientos, el saldo a continuar sería <Box component="b" sx={MONO}>{formatoMoneda(d.saldoConMovimientosCentavos ?? 0)}</Box>;{' '}
        {rol === 'administrador' ? 'si así es, ajusta el saldo.' : rol === 'cajero' ? 'si así es, avisa a un supervisor.' : 'si así es, pide un ajuste de saldo.'}
      </Typography>
      )}
    </Box>
  )
}

/**
 * Día cerrado en solo lectura (frame 08): las cifras del snapshot, quién cerró, los movimientos posteriores y el ajuste de saldo,
 * que solo aplica al último cierre (D-6). El supervisor lo pide (solicitud `cierre_ajuste`) y el administrador lo aplica; el cajero no.
 */
export function DiaCerrado({ d, privadaId, rol, zona, otroConteo }: {
  d: CierreDia
  privadaId: string | undefined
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
  const [ajustando, setAjustando] = useState(false)
  const aviso = useRef<HTMLDivElement>(null)
  useEffect(() => { aviso.current?.focus() }, [])
  const Ajuste = con ? AjustePorPiezas : DialogoAjuste
  return (
    <>
      {noGuardado && (
        <Box ref={aviso} tabIndex={-1} role="alert" sx={{ ...AVISO, mb: 5, outline: 'none' }}>
          <Typography sx={{ fontWeight: 700 }}>{noGuardado.titulo}</Typography>
          <Typography>{noGuardado.detalle}</Typography>
        </Box>
      )}
      <Typography sx={{ mt: -2, mb: 2, color: 'text.secondary' }}>
        Cerró {c.cerradoPor.nombre} · {formatoFechaHora(c.cerradoEn, zona)}. Solo lectura.
      </Typography>
      <Box sx={{ display: 'grid', gridTemplateColumns: { xs: 'minmax(0, 1fr)', md: 'repeat(2, minmax(0, 1fr))', lg: 'minmax(0, 1fr)' }, columnGap: 8, rowGap: 4, alignItems: 'start', mb: 3 }}>
        <Box component="dl" sx={{ m: 0, '& dd': { m: 0 } }}>
        {filasDe(d, c, cajero).map((f) => (
          // dt y dd en un div por fila (lo único que admite un dl además de ellos); el operador va dentro del dt, decorativo.
          <Box key={f.concepto} sx={{ display: 'grid', gridTemplateColumns: 'minmax(0, 1fr) auto', columnGap: 2, py: 0.75, ...(f.total ? { borderTop: 1, borderColor: 'hairline', pt: 1.5, mt: 0.5 } : {}) }}>
            <Box component="dt" sx={{ display: 'flex', minWidth: 0 }}>
              <Box component="span" aria-hidden="true" sx={{ flex: '0 0 24px', color: 'text.secondary', textAlign: 'center' }}>{f.operador ?? ''}</Box>
              <Box sx={{ minWidth: 0 }}>
                <Typography sx={{ fontWeight: f.total ? 700 : 400 }}>{f.concepto}</Typography>
                {f.sub && <Typography sx={{ fontSize: 13, color: 'text.secondary' }}>{f.sub}</Typography>}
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
              ajuste={ajustado && !cajero ? piezasDe(c.ajusteDesglose) : null} sinQueda={ajustado && cajero}
            />
          ) : <Typography sx={{ color: 'text.secondary' }}>Este cierre se hizo antes de contar por billetes y monedas: solo se guardaron los totales.</Typography>}
          {c.observaciones && <Typography sx={{ mt: 3, overflowWrap: 'anywhere' }}><b>Observaciones:</b> {c.observaciones}</Typography>}
        </Box>
      </Box>
      {d.movimientosPosteriores.length > 0 && <Movimientos d={d} rol={rol} />}
      {!cajero && <Box sx={{ display: 'flex', justifyContent: 'flex-end', alignItems: 'center', gap: 2, flexWrap: 'wrap' }}>
        {!d.esUltimoCierre ? (
          <Typography sx={{ color: 'text.secondary' }}>Solo se ajusta el último cierre.</Typography>
        ) : d.ajustePendiente ? (
          <>
            <AjustePendiente />
            {admin && <Link component={RouterLink} to="/solicitudes">Ver en Solicitudes</Link>}
          </>
        ) : (
          <Button variant="outlined" onClick={() => setAjustando(true)} sx={{ minHeight: 44 }}>{admin ? 'Ajustar saldo' : 'Pedir ajuste de saldo'}</Button>
        )}
      </Box>}
      {ajustando && <Ajuste d={d} privadaId={privadaId} admin={admin} onCerrar={() => setAjustando(false)} />}
    </>
  )
}
