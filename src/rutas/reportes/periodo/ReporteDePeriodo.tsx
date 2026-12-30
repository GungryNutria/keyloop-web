import Box from '@mui/material/Box'
import Button from '@mui/material/Button'
import Typography from '@mui/material/Typography'
import { useSearchParams } from 'react-router-dom'
import { Cargando, ErrorConReintento, SinPermiso } from '../../../componentes/Estados'
import { formatoFecha } from '../../../lib/formato'
import type { SesionVista } from '../../../sesion/sesion'
import { colores } from '../../../tema/tokens'
import { mensajeDe, useConfiguracion } from '../../configuracion/datos'
import { esErrorDeFecha } from '../../corte/reporte/datos'
import { CHIP, ChipNeutro } from '../../corte/reporte/piezas'
import { CortesDeCaja } from './CortesDeCaja'
import { useReportePeriodo } from './datos'
import { DescargarPdf } from './DescargarPdf'
import { GraficaDelPeriodo } from './GraficaDelPeriodo'
import { PorFormaDePago } from './PorFormaDePago'
import { Renglones } from './Renglones'
import { Resumen } from './Resumen'
import { SelectorDePeriodo } from './SelectorDePeriodo'
import { diasSinCerrar, PERIODO, QUIEN, rango, sinMovimiento, type ReportePeriodo, type TipoDePeriodo } from './textos'

/**
 * `/reportes/mes?mes=AAAA-MM` y `/reportes/anio?anio=AAAA` (spec 054, diseño docs/diseno/reportes-mes-anio). Sin parámetro, el periodo de hoy: el
 * mes calendario, no `periodoEnCurso`. Solo supervisor y administrador (la API exige `reporte.cierre`). Va con `key` = tipo en el enrutador.
 */
export function ReporteDePeriodo({ sesion, tipo }: { sesion: SesionVista; tipo: TipoDePeriodo }) {
  const t = PERIODO[tipo]
  const permitido = sesion.usuario.rol !== 'cajero'
  const config = useConfiguracion()
  const [params, setParams] = useSearchParams()
  const hoy = config.data?.hoy
  const actual = hoy?.slice(0, tipo === 'mes' ? 7 : 4) ?? ''
  // `||`: con `?mes=` vacío no hay periodo que pedir.
  const pedido = params.get(tipo) || actual
  const consulta = useReportePeriodo(tipo, pedido, sesion.privadaActiva?.id, permitido)

  if (!permitido) return <SinPermiso pantalla={t.titulo} quien={QUIEN} rol={sesion.usuario.rol} />
  if (config.isError) return <ErrorConReintento error={config.error} onReintentar={() => void config.refetch()} />
  if (!hoy) return <Cargando />

  // `flushSync`: dos toques seguidos en la flecha son dos periodos, no uno.
  const elegir = (periodo: string) => setParams({ [tipo]: periodo }, { replace: true, flushSync: true })
  const rechazo = esErrorDeFecha(consulta.error)
  const r = consulta.isPlaceholderData ? undefined : consulta.data
  const vacio = !!r && r.filas.every(sinMovimiento)
  const mostrado = !rechazo && t.valido.test(pedido) ? pedido : null
  // Con la pantalla abierta al pasar la medianoche, la configuración se queda en ayer: manda el `hoy` más reciente. Solo mueve los límites del
  // selector; el periodo por omisión no cambia bajo los ojos de quien lee.
  const hoyReciente = consulta.data && consulta.data.hoy > hoy ? consulta.data.hoy : hoy
  // Sin ningún ticket ni gasto (`null`) no hay a dónde ir hacia atrás.
  const datosDesde = consulta.data && (consulta.data.datosDesde ?? hoyReciente)

  return (
    <>
      <Typography variant="h1" component="h1">{t.titulo}{mostrado && ` · ${t.corto(mostrado)}`}</Typography>
      {r && !vacio && <EstadoDelPeriodo r={r} />}
      <Box sx={{ display: 'flex', flexWrap: 'wrap', alignItems: 'flex-end', gap: 3, mt: 3 }}>
        <SelectorDePeriodo tipo={tipo} periodo={mostrado ?? actual} primero={datosDesde?.slice(0, actual.length)} ultimo={hoyReciente.slice(0, actual.length)} onElegir={elegir} />
        <DescargarPdf key={pedido} tipo={tipo} periodo={pedido} disponible={!!r && !vacio} />
      </Box>
      {!r && !consulta.isError && <Cargando key={pedido} filas={8} />}
      {rechazo && (
        <Box role="alert" sx={{ mt: 4, maxWidth: 480 }}>
          <Typography>{mensajeDe(consulta.error)}</Typography>
          <Button variant="outlined" onClick={() => elegir(actual)} sx={{ mt: 2, height: 44 }}>Ver {t.corto(actual)}</Button>
        </Box>
      )}
      {consulta.isError && !rechazo && <Box sx={{ mt: 4, '& button': { height: 44 } }}><ErrorConReintento error={consulta.error} onReintentar={() => void consulta.refetch()} /></Box>}
      {r && vacio && <SinDatos r={r} onElegir={elegir} />}
      {r && !vacio && (
        <Box sx={{ display: 'grid', gridTemplateColumns: 'minmax(0, 1fr)', gap: 4, mt: 4 }}>
          <Resumen r={r} />
          <Box sx={{ display: 'grid', gridTemplateColumns: 'minmax(0, 1fr)', '@media (min-width: 1180px)': { gridTemplateColumns: 'minmax(0, 1.8fr) minmax(0, 1fr)' }, gap: 4, alignItems: 'start' }}>
            <PorFormaDePago r={r} />
            <CortesDeCaja r={r} />
          </Box>
          <GraficaDelPeriodo r={r} />
          <Renglones r={r} />
        </Box>
      )}
    </>
  )
}

function EstadoDelPeriodo({ r }: { r: ReportePeriodo }) {
  return (
    <>
      <Typography component="div" sx={{ color: 'text.secondary', display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: 1 }}>
        {r.privada.nombre} · {rango(r)}
        {r.enCurso && <Box component="span" sx={{ ...CHIP, color: colores.rail, bgcolor: colores.railText }}>{PERIODO[r.tipo].enCurso}</Box>}
        {r.cortes.diasSinCerrar > 0 && <ChipNeutro>{diasSinCerrar(r.cortes.diasSinCerrar)}</ChipNeutro>}
      </Typography>
      {r.datosDesde && r.datosDesde > r.desde && (
        <Typography variant="body2" sx={{ mt: 0.5, color: 'text.secondary' }}>Datos registrados desde el {formatoFecha(r.datosDesde)}; no incluye lo anterior.</Typography>
      )}
    </>
  )
}

function SinDatos({ r, onElegir }: { r: ReportePeriodo; onElegir: (periodo: string) => void }) {
  const { corto } = PERIODO[r.tipo]
  const primero = r.datosDesde && r.hasta < r.datosDesde ? r.datosDesde.slice(0, r.periodo.length) : null
  return (
    <Box sx={{ maxWidth: 480, mt: 4, p: 5, bgcolor: 'background.paper', border: 1, borderColor: 'hairline', borderRadius: 1.5 }}>
      <Typography variant="subtitle2" sx={{ color: 'primary.main', mb: 2 }}>Sin datos</Typography>
      <Typography>No hay movimientos en {corto(r.periodo)}.</Typography>
      {r.datosDesde && primero && (
        <>
          <Typography sx={{ mt: 1, color: 'text.secondary' }}>Los datos de {r.privada.nombre} empiezan el {formatoFecha(r.datosDesde)}.</Typography>
          <Button variant="outlined" onClick={() => onElegir(primero)} sx={{ mt: 3, height: 44 }}>Ver {corto(primero)}</Button>
        </>
      )}
    </Box>
  )
}
