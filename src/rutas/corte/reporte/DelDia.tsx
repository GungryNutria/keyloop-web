import Box from '@mui/material/Box'
import Link from '@mui/material/Link'
import Typography from '@mui/material/Typography'
import { useId } from 'react'
import { Link as EnlaceRuta } from 'react-router-dom'
import { Panel } from '../../../componentes/Panel'
import { formatoDecimas, formatoFechaConDia, formatoMoneda, formatoMonedaConSigno } from '../../../lib/formato'
import { rutaDelCorte } from '../cierre'
import { antesDeCorregir, comoQuedo } from '../correccion'
import { AVISO } from '../Etiquetas'
import { Desplazable, MONO, NUM, Nota, TABLA } from './piezas'
import { notaDeProductividad, textoDiferencia, type Reporte } from './textos'

type Caja = NonNullable<Reporte['efectivoEnCaja']>

function Renglon({ op, etiqueta, valor, total }: { op: string; etiqueta: string; valor: string; total?: boolean }) {
  return (
    // Flex con salto: a 360 px una cifra larga ("$8,689.80 · Faltan $50.00") baja de renglón en vez de aplastar la etiqueta.
    <Box sx={{ display: 'flex', flexWrap: 'wrap', justifyContent: 'space-between', columnGap: 2, py: 0.75, alignItems: 'baseline', ...(total ? { borderTop: 2, borderColor: 'text.primary', mt: 1, pt: 1.5, fontWeight: 700 } : {}) }}>
      {/* El operador va dentro del dt: un dl solo admite grupos de dt y dd. */}
      <Box component="dt" sx={{ m: 0 }}>
        <Box component="span" aria-hidden="true" sx={{ display: 'inline-block', width: 20, color: 'text.secondary' }}>{op}</Box>
        {etiqueta}
      </Box>
      <Box component="dd" sx={{ ...MONO, fontSize: 14, m: 0, ml: 'auto', textAlign: 'right' }}>{valor}</Box>
    </Box>
  )
}

/** Spec 057: el corte se corrigió, o cambió porque se corrigió el anterior; con las cifras de antes. */
function Corregido({ caja, fecha }: { caja: Caja; fecha: string }) {
  const { original: o, correcciones = 0, saldoInicialCorregido: s } = caja
  if (!o || (!correcciones && !s)) return null
  return (
    <Box role="note" sx={{ ...AVISO, mt: 3 }}>
      {correcciones > 0 && (
        <Typography variant="body2">
          <b>Corte corregido{correcciones > 1 ? ` ${correcciones} veces` : ''}.</b> {antesDeCorregir(!!caja.ajusteSaldoCentavos)}, el saldo a continuar era <Box component="span" sx={MONO}>{formatoMoneda(o.saldoAContinuarCentavos)}</Box>.
        </Typography>
      )}
      {s && (
        <Typography variant="body2">
          <b>Cambió por la corrección del {formatoFechaConDia(s.cierreFecha)}.</b> Al cerrar, el saldo inicial era <Box component="span" sx={MONO}>{formatoMoneda(o.saldoInicialCentavos)}</Box> y {comoQuedo(o.diferenciaCentavos)}.
        </Typography>
      )}
      <Link component={EnlaceRuta} to={rutaDelCorte(fecha)} sx={{ display: 'inline-flex', alignItems: 'center', minHeight: 44 }}>Ver el corte</Link>
    </Box>
  )
}

/** B3 · Efectivo en caja (D-8): lo único que sale del cierre; el resto del reporte se recalcula en vivo y puede no coincidir. */
function EfectivoEnCaja({ caja, fecha }: { caja: Caja | null; fecha: string }) {
  if (!caja) {
    return (
      <Panel titulo="Efectivo en caja">
        <Typography variant="body2">
          Día sin cerrar: el efectivo en caja aparece cuando se cierre el día en <Link component={EnlaceRuta} to={`/corte?dia=${fecha}`}>Corte de caja</Link>.
        </Typography>
      </Panel>
    )
  }
  return (
    <Panel titulo={`Efectivo en caja · al cierre, ${caja.horaCierre}`}>
      <Box component="dl" sx={{ m: 0 }}>
        <Renglon op="" etiqueta="Saldo inicial" valor={formatoMoneda(caja.saldoInicialCentavos)} />
        <Renglon op="+" etiqueta="Efectivo cobrado" valor={formatoMoneda(caja.efectivoCobradoCentavos)} />
        <Renglon op="−" etiqueta="Gastos en efectivo" valor={formatoMoneda(caja.gastosEfectivoCentavos)} />
        {/* Specs 019 y 043: solo si el cierre trae devoluciones en efectivo (snapshot v2 con alguno). */}
        {caja.reembolsosEfectivoCentavos !== undefined && <Renglon op="−" etiqueta="Devoluciones en efectivo" valor={formatoMoneda(Math.abs(caja.reembolsosEfectivoCentavos))} />}
        {/* Spec 053: con desglose el saldo sale de lo contado; sin este renglón la suma no llegaría al saldo a continuar. */}
        {caja.desglose && caja.diferenciaCentavos !== 0 && (
          <Renglon op={caja.diferenciaCentavos < 0 ? '−' : '+'} etiqueta={caja.diferenciaCentavos < 0 ? 'Faltante' : 'Sobrante'} valor={formatoMoneda(Math.abs(caja.diferenciaCentavos))} />
        )}
        <Renglon op="−" etiqueta="Retiro para corte" valor={formatoMoneda(caja.retiroBancoCentavos)} />
        {caja.ajusteSaldoCentavos !== 0 && <Renglon op="±" etiqueta="Ajuste de saldo" valor={formatoMonedaConSigno(caja.ajusteSaldoCentavos)} />}
        {!!caja.correcciones && <Renglon op="±" etiqueta="Correcciones" valor={formatoMonedaConSigno(caja.correccionesCentavos ?? 0)} />}
        <Renglon op="=" etiqueta="Saldo a continuar" valor={formatoMoneda(caja.saldoAContinuarCentavos)} total />
        <Renglon op="" etiqueta="Contado · diferencia" valor={`${formatoMoneda(caja.contadoCentavos)} · ${textoDiferencia(caja.diferenciaCentavos)}`} />
      </Box>
      <Corregido caja={caja} fecha={fecha} />
      {caja.movimientosPosteriores > 0 && (
        <Typography variant="body2" sx={{ mt: 2 }}>
          <b>Movimientos posteriores al cierre:</b> {caja.movimientosPosteriores} · efecto en la caja <Box component="span" sx={MONO}>{formatoMonedaConSigno(caja.efectoPosteriorCentavos)}</Box>.
        </Typography>
      )}
    </Panel>
  )
}

/**
 * B3 · Productividad del día (R-5, D-2, UX-D12): una fila con el denominador a la vista. Spec 037 (sustituye a D-11): el promedio divide
 * lo cobrado en caja entre las horas de la primera a la última con cobros en caja, vacías incluidas.
 */
function Productividad({ p }: { p: Reporte['productividad'] }) {
  const idTitulo = useId()
  const columnas: [string, string][] = [
    ['Clientes atendidos', String(p.clientesAtendidos)],
    ['Tickets', String(p.tickets)],
    // Una API anterior a la spec 037 no manda `horasDeReloj` y su promedio es por hora con actividad: se dice así.
    p.horasDeReloj === undefined ? ['Horas con actividad', String(p.horasConActividad)] : ['Horas, de la primera a la última', String(p.horasDeReloj)],
    [p.horasDeReloj === undefined ? 'Tickets por hora con actividad' : 'Tickets por hora', formatoDecimas(p.ticketsPorHoraDecimas)],
    ['Ticket promedio', formatoMoneda(p.ticketPromedioCentavos)],
  ]
  return (
    <Panel titulo="Productividad del día" idTitulo={idTitulo}>
      <Desplazable nombre="Productividad del día">
        <Box component="table" aria-labelledby={idTitulo} sx={{ ...TABLA, minWidth: 520 }}>
          <thead><tr>{columnas.map(([k]) => <Box component="th" key={k} scope="col" sx={{ textAlign: 'right' }}>{k}</Box>)}</tr></thead>
          <tbody><tr>{columnas.map(([k, v]) => <Box component="td" key={k} sx={NUM}>{v}</Box>)}</tr></tbody>
        </Box>
      </Desplazable>
      <Nota>{notaDeProductividad(p)}</Nota>
    </Panel>
  )
}

/** B3: los dos paneles en una fila desde `md` (1 : 1.3); una columna por debajo. */
export function DelDia({ reporte }: { reporte: Reporte }) {
  return (
    <Box sx={{ display: 'grid', gridTemplateColumns: { xs: 'minmax(0, 1fr)', md: 'minmax(0, 1fr) minmax(0, 1.3fr)' }, gap: 4, alignItems: 'start' }}>
      <EfectivoEnCaja caja={reporte.efectivoEnCaja} fecha={reporte.fecha} />
      <Productividad p={reporte.productividad} />
    </Box>
  )
}
