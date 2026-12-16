import Box from '@mui/material/Box'
import Button from '@mui/material/Button'
import CircularProgress from '@mui/material/CircularProgress'
import Link from '@mui/material/Link'
import MenuItem from '@mui/material/MenuItem'
import Typography from '@mui/material/Typography'
import { useEffect, useRef, useState } from 'react'
import { Link as EnlaceRuta } from 'react-router-dom'
import { Campo } from '../../componentes/Campo'
import { Cargando, ErrorConReintento, SinPermiso } from '../../componentes/Estados'
import { Ruta } from '../../componentes/Ruta'
import { formatoFecha, formatoMes, formatoMoneda } from '../../lib/formato'
import type { SesionVista } from '../../sesion/sesion'
import { useConfiguracion } from '../configuracion/datos'
import { mensajeDelPdf } from '../corte/reporte/datos'
import { esCodigo, useCorrerProyeccion, useDescargarPdfProyeccion, useHistorialProyeccion, useProyeccion, type Alcance } from './datosProyeccion'
import { CohorteYSupuestos } from './proyeccion/Cohorte'
import { Historico } from './proyeccion/Historico'
import { Indicadores, PorPrivada } from './proyeccion/Indicadores'
import { MatrizDeMeses } from './proyeccion/Matriz'
import { RepartoYConfianza } from './proyeccion/RepartoYConfianza'
import { Resumen } from './proyeccion/Resumen'
import { cohorte, esTodas, lineaDeCorrida, mesesDelResumen, noIncluidas, subtitulo, unirNombres, type Proyeccion as ProyeccionDto } from './textosProyeccion'

const RECUADRO = { px: 3, py: 2, border: 1, borderColor: 'text.primary', borderRadius: 1 } as const

/** Estado inicial (`03`): todavía no se corre en la sesión; con la última corrida del histórico, si hay. */
function Inicial({ periodoEnCurso, privadaId }: { periodoEnCurso: string; privadaId: string | undefined }) {
  const historial = useHistorialProyeccion(privadaId, {}, true)
  const pdf = useDescargarPdfProyeccion()
  const ultima = historial.data?.filas.find((f) => f.horizonte === 1)
  return (
    <Box component="section" aria-labelledby="proyeccion-inicial" sx={{ p: 4, border: '1px dashed', borderColor: 'inputBorder', borderRadius: 1.5 }}>
      <Typography id="proyeccion-inicial" variant="h2" component="h2" sx={{ fontSize: 15, fontWeight: 700, mb: 2 }}>Todavía no corres la proyección en esta sesión</Typography>
      <Typography>Toca <b>Correr proyección</b> para ver el mes en curso ({formatoMes(periodoEnCurso)}) y los dos siguientes. Tarda unos segundos.</Typography>
      {ultima && (
        <Typography sx={{ mt: 2 }}>
          Última corrida: <b>{formatoFecha(ultima.fechaCorrida)}</b> · estimado de {formatoMes(ultima.mesObjetivo)} {formatoMoneda(ultima.estimadoCentavos)} ·{' '}
          <Link component="button" type="button" sx={{ verticalAlign: 'baseline' }} onClick={() => pdf.mutate({ corridaId: ultima.corridaId, fechaCorrida: ultima.fechaCorrida })}>Descargar su PDF</Link>
        </Typography>
      )}
      {pdf.isError && <Typography role="alert" color="error" sx={{ mt: 2 }}>{mensajeDelPdf(pdf.error)}</Typography>}
    </Box>
  )
}

/** 422 `SIN_TARIFA` (`05`): el admin tiene el enlace a Precios; el supervisor, a quién pedirlo. */
function SinTarifa({ mensaje, admin }: { mensaje: string; admin: boolean }) {
  return (
    <Box role="alert" sx={{ ...RECUADRO, borderColor: 'error.main', mt: 3 }}>
      <Typography sx={{ fontWeight: 700, color: 'error.main' }}>{mensaje}</Typography>
      {admin ? (
        <Typography>Sin tarifa no hay con qué valuar lo que se espera cobrar. Regístrala en <Link component={EnlaceRuta} to="/configuracion/precios">Configuración › Precios</Link> y vuelve a correr la proyección.</Typography>
      ) : (
        <Typography>Sin tarifa no hay con qué valuar lo que se espera cobrar. Pide al administrador que registre la tarifa en Configuración › Precios.</Typography>
      )}
    </Box>
  )
}

function Resultados({ proyeccion, enfocar }: { proyeccion: ProyeccionDto; enfocar: number }) {
  const titulo = useRef<HTMLHeadingElement>(null)
  useEffect(() => {
    if (enfocar > 0) titulo.current?.focus()
  }, [enfocar])
  const meses = mesesDelResumen(proyeccion)
  const c = cohorte(proyeccion)
  const una = proyeccion.privadas[0]
  return (
    <Box sx={{ display: 'grid', gridTemplateColumns: 'minmax(0, 1fr)', gap: 4, mt: 4 }}>
      {c.alCorriente + c.atraso === 0 && (
        <Box role="status" sx={RECUADRO}>
          <b>{unirNombres(proyeccion.privadas.map((p) => p.nombre))} no tiene {c.porCasa ? 'casas' : 'TAGs residentes'} al corriente ni con 1 periodo de atraso:</b>{' '}
          la proyección da $0.00 en los tres meses. Cuando haya cobros de mensualidad, vuelve a correrla.
        </Box>
      )}
      <Resumen ref={titulo} meses={meses} />
      {esTodas(proyeccion) && <PorPrivada proyeccion={proyeccion} />}
      <Indicadores meses={meses} />
      <RepartoYConfianza proyeccion={proyeccion} meses={meses} />
      <CohorteYSupuestos proyeccion={proyeccion} />
      {proyeccion.matriz && una && <MatrizDeMeses matriz={proyeccion.matriz} mes={una.meses[0]!.mes} porCasa={una.modalidad === 'por_unidad'} />}
    </Box>
  )
}

/**
 * `/reportes/proyeccion` (spec 014 T-3, diseño docs/diseno/014): proyección de ingresos de residentes del mes en curso y los dos
 * siguientes. Supervisor y admin (`reporte.proyeccion`); el admin además puede correrla para todas sus privadas.
 */
export function Proyeccion({ sesion }: { sesion: SesionVista }) {
  const permitido = sesion.usuario.rol !== 'cajero'
  const admin = sesion.usuario.rol === 'administrador'
  const [alcance, setAlcance] = useState<Alcance>('privada')
  const [enfocar, setEnfocar] = useState(0)
  const privadaId = sesion.privadaActiva?.id
  const privada = sesion.privadaActiva?.nombre ?? ''
  const config = useConfiguracion()
  const consulta = useProyeccion(privadaId, alcance)
  const correr = useCorrerProyeccion(privadaId, alcance, () => setEnfocar((n) => n + 1))
  const pdf = useDescargarPdfProyeccion()

  if (!permitido) return <SinPermiso pantalla="Proyección de ingresos" quien="del supervisor y el administrador" rol={sesion.usuario.rol} />
  if (config.isError) return <ErrorConReintento error={config.error} onReintentar={() => void config.refetch()} />
  if (!config.data) return <Cargando />

  // Si la última corrida falló, no se muestra nada del resultado anterior (h1, línea, omitidas, PDF): solo el error.
  const dto = correr.isError ? undefined : consulta.data
  const todas = alcance === 'todas'
  const descargar = () => dto && pdf.mutate({ corridaId: dto.corridaId, fechaCorrida: dto.privadas[0]!.fechaCorrida })
  const enCurso = correr.isPending ? 'Calculando…' : pdf.isPending ? 'Generando PDF…' : ''

  return (
    <>
      <Ruta tramos={[{ etiqueta: 'Reportes', a: '/reportes' }, { etiqueta: 'Proyección de ingresos' }]} />
      <Typography variant="h1" component="h1">Proyección de ingresos · {dto && esTodas(dto) ? `Todas las privadas (${dto.privadas.length})` : todas ? 'Todas las privadas' : privada}</Typography>
      <Typography variant="body2" color="text.secondary" sx={{ mt: 0.5 }}>{subtitulo(dto)}</Typography>
      {dto && dto.privadas.length > 0 && <Typography variant="body2" color="text.secondary">{lineaDeCorrida(dto)}</Typography>}

      <Box sx={{ display: 'flex', flexWrap: 'wrap', alignItems: 'flex-end', gap: 3, mt: 3 }}>
        {admin && (
          <Box sx={{ width: { xs: 1, md: 280 } }}>
            <Campo
              etiqueta="Privada" select value={alcance}
              onChange={(e) => {
                // Cambiar el alcance no corre nada: se ve lo que haya de ese alcance en la sesión (o el estado inicial).
                correr.reset()
                pdf.reset()
                setAlcance(e.target.value as Alcance)
              }}
            >
              <MenuItem value="privada">{privada} (activa)</MenuItem>
              <MenuItem value="todas">Todas las privadas</MenuItem>
            </Campo>
          </Box>
        )}
        <Box sx={{ display: 'flex', flexDirection: { xs: 'column', sm: 'row' }, gap: 2, width: { xs: 1, sm: 'auto' } }}>
          <Button variant="contained" disabled={correr.isPending} onClick={() => correr.mutate()} sx={{ gap: 2 }}>
            {correr.isPending && <CircularProgress size={16} color="inherit" aria-hidden="true" />}
            Correr proyección
          </Button>
          <Button variant="outlined" disabled={!dto || pdf.isPending} onClick={descargar} sx={{ gap: 2 }}>
            {pdf.isPending && <CircularProgress size={16} color="inherit" aria-hidden="true" />}
            Descargar PDF
          </Button>
        </Box>
      </Box>
      <Typography component="p" variant="body2" aria-live="polite" sx={{ mt: 1, fontWeight: 600 }}>{enCurso}</Typography>
      <Typography variant="body2" color="text.secondary">Calcula el mes en curso y los dos siguientes con lo cobrado hasta hoy. Cada corrida se guarda en el histórico.</Typography>

      {pdf.isError && (
        <Box role="alert" sx={{ mt: 3, p: 3, border: 1, borderColor: 'error.main', borderRadius: 1, display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: 3 }}>
          <Typography sx={{ flex: '1 1 240px' }}>{mensajeDelPdf(pdf.error)}</Typography>
          <Button variant="outlined" onClick={descargar}>Reintentar</Button>
        </Box>
      )}
      {dto && dto.omitidas.length > 0 && !correr.isPending && (
        <Box role="status" sx={{ ...RECUADRO, mt: 3 }}>
          <b>{noIncluidas(dto.omitidas)}</b> Sus cifras no están en el total. Registra su tarifa en{' '}
          <Link component={EnlaceRuta} to="/configuracion/precios">Configuración › Precios</Link> y vuelve a correr la proyección.
        </Box>
      )}
      {correr.isError && (esCodigo(correr.error, 'SIN_TARIFA')
        ? <SinTarifa mensaje={correr.error.message} admin={admin} />
        : <Box sx={{ mt: 3 }}><ErrorConReintento error={correr.error} onReintentar={() => correr.mutate()} /></Box>)}

      {correr.isPending ? <Box sx={{ mt: 4 }}><Cargando filas={8} /></Box>
        : dto ? <Resultados proyeccion={dto} enfocar={enfocar} />
        : !correr.isError && <Box sx={{ mt: 4 }}><Inicial periodoEnCurso={config.data.periodoEnCurso} privadaId={privadaId} /></Box>}

      <Box sx={{ mt: 4 }}>
        <Historico privada={privada} privadaId={privadaId} zona={config.data.zonaHoraria} />
      </Box>
    </>
  )
}
