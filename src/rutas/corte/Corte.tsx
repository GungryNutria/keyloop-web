import Box from '@mui/material/Box'
import Typography from '@mui/material/Typography'
import { useEffect, useEffectEvent, useState } from 'react'
import { useLocation, useNavigate, useSearchParams } from 'react-router-dom'
import { Campo } from '../../componentes/Campo'
import { Cargando, ErrorConReintento } from '../../componentes/Estados'
import { Ruta } from '../../componentes/Ruta'
import { claveDeConteo, guardarConteo, leerConteo } from '../../lib/conteoEnCurso'
import { formatoFechaConDia } from '../../lib/formato'
import type { SesionVista } from '../../sesion/sesion'
import { CierreDelDia } from './CierreDelDia'
import { cambioDelEsperado, estaAjustado, rutaDeContar, sePuedeContar, type ConteoGuardado, type TrasContar } from './cierre'
import { sinCorteParaElCajero, yaEsOtroDia } from './datos'
import { AnuladosSinAutorizacion } from './AnuladosSinAutorizacion'
import { DineroRetenido } from './DineroRetenido'
import { EstadoDelDia } from './Etiquetas'
import type { Gasto } from './gastos'
import { ListaDeGastos } from './ListaDeGastos'
import { ReembolsosDelDia } from './ReembolsosDelDia'
import { useCorteDe } from './useCorteDe'

const FECHA = /^\d{4}-\d{2}-\d{2}$/

/**
 * `/corte`: el panel Cierre del día (spec 011) y la columna de Gastos. Supervisor y administrador eligen el día; el cajero ve solo el de hoy
 * (spec 053, D6 y D9), sus gastos y los anulados sin autorización (D7), sin devoluciones, dinero retenido ni ajustes.
 */
export function Corte({ sesion }: { sesion: SesionVista }) {
  const { config, dia, cierre, cajero } = useCorteDe(sesion)
  const [, setParams] = useSearchParams()
  const [, repintar] = useState(0)
  const supervisa = !cajero
  const sinCorte = cajero && sinCorteParaElCajero(cierre.error)
  const privadaId = sesion.privadaActiva?.id
  // Del historial pasa a la pantalla y se quita de ahí: ni recargar ni volver con Atrás lo muestran otra vez, y menos a otra persona.
  const navegar = useNavigate()
  const { pathname, search, state } = useLocation()
  const recibido = (state as { trasContar?: TrasContar | null } | null)?.trasContar ?? null
  const [guardado] = useState(recibido)
  const olvidar = useEffectEvent(() => void navegar({ pathname, search }, { replace: true, state: null }))
  useEffect(() => { if (recibido) olvidar() }, [recibido])
  const mio = guardado?.usuarioId === sesion.usuario.id && guardado.privadaId === privadaId ? guardado : null
  const tras = mio && (mio.paso === 'cambioElDia' || mio.dia === dia) ? mio : null

  if (config.isPending) return <Cargando />
  if (config.isError) return <ErrorConReintento error={config.error} onReintentar={() => void config.refetch()} />

  const { hoy, zonaHoraria: zona } = config.data
  const diaCerrado = cierre.data?.estado === 'cerrado'

  // Al cajero le cambió el día: el corte de ayer que quedó en pantalla ya no es suyo.
  const d = cajero && yaEsOtroDia(cierre.error) ? undefined : cierre.data
  const contar = d && sePuedeContar(d, sesion.usuario.rol === 'administrador') ? rutaDeContar(d.fecha) : null
  const clave = claveDeConteo(sesion.usuario.id, privadaId ?? '', dia)
  const guardadoEn = d && contar ? leerConteo<ConteoGuardado>(clave, d.hoy) : null
  /** Se anota en el conteo a medias, para poder decir al regresar que el esperado cambió por este gasto. */
  const agregado = (g: Gasto) => {
    const conteo = leerConteo<ConteoGuardado>(clave, hoy)
    if (!conteo?.visto) return
    guardarConteo<ConteoGuardado>(clave, hoy, { ...conteo, visto: { ...conteo.visto, agregado: { folio: g.folio, centavos: g.montoCentavos } } })
    repintar((n) => n + 1)
  }
  const conCambio = !cajero && !!d?.cierre && (estaAjustado(d.cierre) || !!d.cierre.corregido)
  const gastos = (
    <ListaDeGastos
      dia={dia} esHoy={dia === hoy} privadaId={privadaId} usuarioId={sesion.usuario.id} zona={zona} deSupervision={supervisa} admin={sesion.usuario.rol === 'administrador'}
      agrega={dia === hoy && !diaCerrado} contar={contar} onAgregado={agregado}
      conteo={guardadoEn && d ? { hora: guardadoEn.hora, cambio: cambioDelEsperado(guardadoEn.visto, d, cajero) } : null}
    />
  )

  return (
    <>
      <Ruta tramos={[{ etiqueta: 'Corte de caja' }]} />
      {supervisa ? (
        <>
          <Typography variant="h1" component="h1">Corte de caja</Typography>
          <Typography color="text.secondary" sx={{ mb: 3 }}>Cierre de la caja de {sesion.privadaActiva?.nombre} y gastos en efectivo del día.</Typography>
          <Box sx={{ display: 'flex', alignItems: 'flex-end', gap: 3, mb: 3, flexWrap: 'wrap' }}>
            <Box sx={{ width: { xs: 1, sm: 200 } }}>
              <Campo
                etiqueta="Día" type="date" value={dia}
                slotProps={{ htmlInput: { max: hoy }, inputLabel: { shrink: true } }}
                // El día va en la URL para que Atrás y recargar lo conserven.
                onChange={(e) => {
                  const v = e.target.value
                  if (FECHA.test(v)) setParams(v === hoy ? {} : { dia: v }, { replace: true })
                }}
              />
            </Box>
            <Box sx={{ minHeight: 44, display: 'flex', alignItems: 'center' }}>{cierre.data && <EstadoDelDia cerrado={diaCerrado} />}</Box>
          </Box>
        </>
      ) : (
        <>
          <Typography variant="h1" component="h1">{sinCorte ? 'Gastos del día' : 'Corte de caja'}</Typography>
          <Typography color="text.secondary" sx={{ mb: 3 }}>
            {sinCorte
              ? `Gastos en efectivo que salen de la caja hoy, ${formatoFechaConDia(hoy)}. Solo ves los que registraste tú.`
              : `Cierre de la caja de ${sesion.privadaActiva?.nombre ?? ''} y gastos en efectivo de hoy, ${formatoFechaConDia(hoy)}. El cierre cuenta los gastos de todos; en la lista solo ves los tuyos.`}
          </Typography>
        </>
      )}
      {!sinCorte ? (
        // SCRUM-83: Cierre (0.8fr) | Gastos (1.2fr) desde lg; por debajo, una columna con el Cierre primero. Un corte
        // ajustado o corregido trae una tabla de seis columnas que en 0.8fr no cabe: se queda en una columna hasta xl.
        <Box sx={{ display: 'grid', gridTemplateColumns: { xs: 'minmax(0, 1fr)', [conCambio ? 'xl' : 'lg']: 'minmax(0, 0.8fr) minmax(0, 1.2fr)' }, gap: 4, alignItems: 'start' }}>
          <CierreDelDia consulta={cierre} sesion={sesion} zona={zona} trasContar={tras} />
          {/* `minmax(0, 1fr)`: sin él, una tabla ancha estira la columna y a 360 px se corta todo lo demás. */}
          <Box sx={{ display: 'grid', gridTemplateColumns: 'minmax(0, 1fr)', gap: 4, minWidth: 0 }}>
            {gastos}
            {/* Spec 019 (UX-7, frame 23): se registran al aprobar la solicitud; aquí solo se leen. */}
            {supervisa && <ReembolsosDelDia reembolsos={cierre.data?.reembolsos ?? []} rol={sesion.usuario.rol} />}
            {supervisa && <DineroRetenido filas={cierre.data?.dineroRetenido ?? []} dia={dia} />}
            {/* Spec 052 (16): informativo, no suma al efectivo. */}
            <AnuladosSinAutorizacion anulados={cierre.data?.anuladosSinAutorizacion} />
          </Box>
        </Box>
      ) : (
        // Con la API anterior a la spec 053, el cajero solo tiene sus gastos.
        gastos
      )}
    </>
  )
}
