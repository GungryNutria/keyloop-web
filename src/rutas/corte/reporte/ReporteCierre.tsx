import Box from '@mui/material/Box'
import Button from '@mui/material/Button'
import CircularProgress from '@mui/material/CircularProgress'
import Typography from '@mui/material/Typography'
import { useState } from 'react'
import { useSearchParams } from 'react-router-dom'
import { Campo } from '../../../componentes/Campo'
import { Cargando, ErrorConReintento, SinPermiso } from '../../../componentes/Estados'
import { Ruta } from '../../../componentes/Ruta'
import { formatoFechaConDia } from '../../../lib/formato'
import type { SesionVista } from '../../../sesion/sesion'
import { colores } from '../../../tema/tokens'
import { mensajeDe, useConfiguracion } from '../../configuracion/datos'
import { esErrorDeFecha, mensajeDelPdf, useDescargarPdf, usePrecargarDia, useReporteCierre } from './datos'
import { DelDia } from './DelDia'
import { FormaDePago } from './FormaDePago'
import { GastosDelDia } from './GastosDelDia'
import { puedeVerPagosEnLinea } from '../../pagos/textos'
import { ReembolsosDelDia } from '../ReembolsosDelDia'
import { GastosYtd } from './GastosYtd'
import { Recaudacion } from './Recaudacion'
import { Resultados } from './Resultados'
import { lineaDePeriodos, type Reporte } from './textos'

const FECHA = /^\d{4}-\d{2}-\d{2}$/
// El campo de fecha dispara un cambio por cada dígito del año ("0002-12-14"): solo se pide un año completo.
const completa = (v: string) => FECHA.test(v) && v >= '2000-01-01'

const CHIP = { display: 'inline-flex', alignItems: 'center', height: 24, px: 1.5, borderRadius: '2px', fontSize: 13, fontWeight: 600, whiteSpace: 'nowrap' } as const

/** UX-D14: "Día cerrado" en tinta rail sobre #E6ECF5; "Día sin cerrar" (texto exacto de AC-8) en marco neutro. */
function EstadoDelDia({ reporte }: { reporte: Reporte }) {
  const caja = reporte.efectivoEnCaja
  return (
    <Typography color="text.secondary" sx={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: 1 }}>
      {reporte.privada.nombre} ·{' '}
      {reporte.estado === 'cerrado' ? (
        <>
          <Box component="span" sx={{ ...CHIP, color: colores.rail, bgcolor: colores.railText }}>Día cerrado</Box>
          {caja && <Box component="span" sx={{ fontSize: 14 }}>por {caja.cerradoPor.nombre} · {caja.horaCierre}</Box>}
        </>
      ) : (
        <Box component="span" sx={{ ...CHIP, color: 'text.primary', border: 1, borderColor: colores.inputBorder }}>Día sin cerrar</Box>
      )}
    </Typography>
  )
}

/** Día y Descargar PDF (B0). Va con `key` = día mostrado: al cambiar de día (o con Atrás) arranca limpio. */
function Controles({ dia, hoy, pdfDe, errorDeConsulta, onDia }: {
  dia: string
  hoy: string
  /** Día del reporte en pantalla; sin reporte no hay PDF. */
  pdfDe: string | undefined
  errorDeConsulta: string | null
  onDia: (dia: string) => Promise<unknown>
}) {
  const [valor, setValor] = useState(dia)
  const [error, setError] = useState<string | null>(null)
  const pdf = useDescargarPdf(pdfDe ?? dia)
  const mensaje = error ?? errorDeConsulta

  return (
    <Box sx={{ mt: 3 }}>
      <Box sx={{ display: 'flex', flexWrap: 'wrap', alignItems: 'flex-start', gap: 3 }}>
        <Box sx={{ width: { xs: 1, sm: 200 } }}>
          <Campo
            etiqueta="Día" type="date" value={valor} error={!!mensaje} helperText={mensaje ?? undefined}
            slotProps={{ htmlInput: { max: hoy }, inputLabel: { shrink: true } }}
            onChange={(e) => {
              const v = e.target.value
              setValor(v)
              setError(null)
              if (completa(v)) onDia(v).catch((err: unknown) => setError(mensajeDe(err)))
            }}
          />
        </Box>
        {/* A la altura del input: la etiqueta del campo ocupa 22 px encima de él. */}
        <Box sx={{ display: 'flex', alignItems: 'center', gap: 2, mt: { xs: 0, sm: 5.5 } }}>
          <Button variant="contained" disabled={!pdfDe || pdf.isPending} onClick={() => pdf.mutate()} sx={{ gap: 2 }}>
            {pdf.isPending && <CircularProgress size={16} color="inherit" aria-hidden="true" />}
            Descargar PDF
          </Button>
          <Typography component="span" variant="body2" aria-live="polite">{pdf.isPending ? 'Generando PDF…' : ''}</Typography>
        </Box>
      </Box>
      {pdf.isError && (
        <Box role="alert" sx={{ mt: 3, p: 3, border: 1, borderColor: 'error.main', borderRadius: 1, display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: 3 }}>
          <Typography sx={{ flex: '1 1 240px' }}>{mensajeDelPdf(pdf.error)}</Typography>
          <Button variant="outlined" onClick={() => pdf.mutate()}>Reintentar</Button>
        </Box>
      )}
    </Box>
  )
}

/**
 * `/corte/reporte?fecha=AAAA-MM-DD` (spec 012 T-3; diseño 010-012 frames 14 a 16): el reporte de cierre del día, en el mismo
 * orden que el PDF. Solo supervisor y admin (D-9; la API exige `reporte.cierre`, D-14). Las cifras llegan redondeadas (D-3).
 */
export function ReporteCierre({ sesion }: { sesion: SesionVista }) {
  const permitido = sesion.usuario.rol !== 'cajero'
  const config = useConfiguracion()
  const [params, setParams] = useSearchParams()
  const hoy = config.data?.hoy
  const dia = params.get('fecha') ?? hoy ?? ''
  const privadaId = sesion.privadaActiva?.id
  const consulta = useReporteCierre(dia, privadaId, permitido && !!dia)
  const precargar = usePrecargarDia(privadaId)

  if (!permitido) return <SinPermiso pantalla="Reporte de cierre" quien="del supervisor y el administrador" rol={sesion.usuario.rol} />
  if (config.isError) return <ErrorConReintento error={config.error} onReintentar={() => void config.refetch()} />
  if (!hoy) return <Cargando />

  const reporte = consulta.data
  const errorDeFecha = esErrorDeFecha(consulta.error) ? mensajeDe(consulta.error) : null
  const titulo = reporte ? reporte.fecha : FECHA.test(dia) ? dia : null

  return (
    <>
      <Ruta tramos={[{ etiqueta: 'Corte de caja', a: `/corte?dia=${reporte?.fecha ?? hoy}` }, { etiqueta: 'Reporte de cierre' }]} />
      <Typography variant="h1" component="h1">Reporte de cierre{titulo ? ` · ${formatoFechaConDia(titulo)}` : ''}</Typography>
      {reporte && (
        <>
          <EstadoDelDia reporte={reporte} />
          <Typography variant="body2" color="text.secondary" sx={{ mt: 0.5 }}>{lineaDePeriodos(reporte)}</Typography>
        </>
      )}
      <Controles
        key={dia}
        dia={dia}
        hoy={hoy}
        pdfDe={reporte?.fecha}
        errorDeConsulta={errorDeFecha}
        // Primero se pide el día; la URL cambia solo si la API lo acepta (se conserva el último día válido).
        onDia={(v) => precargar(v).then(() => setParams({ fecha: v }, { replace: true }))}
      />
      {consulta.isPending && !errorDeFecha && <Cargando filas={8} />}
      {consulta.isError && !errorDeFecha && <ErrorConReintento error={consulta.error} onReintentar={() => void consulta.refetch()} />}
      {reporte && (
        <Box sx={{ display: 'grid', gridTemplateColumns: 'minmax(0, 1fr)', gap: 4, mt: 4 }}>
          <Resultados reporte={reporte} />
          <FormaDePago reporte={reporte} />
          <DelDia reporte={reporte} />
          <Recaudacion reporte={reporte} />
          <GastosYtd reporte={reporte} />
          <GastosDelDia gastos={reporte.gastosDelDia} />
          <ReembolsosDelDia reembolsos={reporte.reembolsosDelDia ?? []} veLosPagos={puedeVerPagosEnLinea(sesion.usuario.rol)} />
        </Box>
      )}
    </>
  )
}
