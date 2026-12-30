import Box from '@mui/material/Box'
import Button from '@mui/material/Button'
import Typography from '@mui/material/Typography'
import type { UseQueryResult } from '@tanstack/react-query'
import { useEffect, useRef } from 'react'
import { Cargando, ErrorConReintento } from '../../componentes/Estados'
import { Panel } from '../../componentes/Panel'
import { borrarConteo, claveDeConteo } from '../../lib/conteoEnCurso'
import { formatoFecha, formatoHora } from '../../lib/formato'
import type { SesionVista } from '../../sesion/sesion'
import { textosDelCambioDeDia, type CierreDia, type TrasContar } from './cierre'
import { yaEsOtroDia } from './datos'
import { DiaAbierto, filasDelFlujo } from './DiaAbierto'
import { DiaCerrado } from './DiaCerrado'
import { AVISO, EstadoDelDia } from './Etiquetas'
import { Flujo } from './Flujo'
import { ChipNeutro } from './reporte/piezas'

const ID_TITULO = 'cierre-del-dia'

/** Un día sin cierre propio anterior al último cierre: solo lectura, no se cierra (spec/02, "fuera de orden"). */
function FueraDeOrden({ d, privada }: { d: CierreDia; privada: string }) {
  const primero = d.primerCierreFecha
  // Entre el día en que se contó la caja y el primer cierre sí hay saldo: esos días ya se sumaron.
  const antesDelPrimero = !d.saldoInicial
  return (
    <>
      <Box role="note" sx={{ border: 1, borderColor: 'text.primary', borderRadius: 1, px: 2, py: 1.5, mb: 3 }}>
        <Typography>
          {antesDelPrimero
            ? primero
              ? `Este día es anterior al primer cierre de ${privada} (${formatoFecha(primero)}). No se cierra: sus movimientos no entran en el saldo inicial.`
              : `Este día es anterior al día en que ${privada} empezó a usar la caja. No se cierra: lo que se movió ese día ya está en el dinero que se contó al empezar.`
            : `Este día no se cerró y ya hay un cierre posterior (${formatoFecha(d.ultimoCierreFecha!)}). Sus movimientos se sumaron al saldo arrastrado.`}
        </Typography>
      </Box>
      <Flujo filas={filasDelFlujo(d)} />
    </>
  )
}

/** Al cajero le pasó la medianoche contando: por qué ya no está su conteo y qué se sabe del día que contaba. */
function CambioElDia({ tras, d }: { tras: Extract<TrasContar, { paso: 'cambioElDia' }>; d: CierreDia }) {
  const aviso = useRef<HTMLDivElement>(null)
  useEffect(() => { aviso.current?.focus() }, [])
  const { titulo, detalle } = textosDelCambioDeDia(tras, d.ultimoCierreFecha)
  return (
    <Box ref={aviso} tabIndex={-1} role="alert" sx={{ ...AVISO, mb: 4, outline: 'none' }}>
      <Typography sx={{ fontWeight: 700 }}>{titulo}</Typography>
      <Typography>{detalle}</Typography>
    </Box>
  )
}

/**
 * Panel "Cierre del día" de `/corte` (spec 011, frames 06 a 13), para los tres roles desde la spec 053 (D6). La consulta la hace `Corte`, que
 * también usa el estado del día para el encabezado y para bloquear el alta de gastos en un día cerrado (Q3).
 */
export function CierreDelDia({ consulta, sesion, zona, trasContar }: {
  consulta: UseQueryResult<CierreDia>
  sesion: SesionVista
  zona: string
  /** Se viene de contar. */
  trasContar: TrasContar | null
}) {
  // Al cajero le cambió el día: lo de ayer ya no se le muestra mientras llega el corte de hoy.
  const cambiando = sesion.usuario.rol === 'cajero' && yaEsOtroDia(consulta.error)
  const d = cambiando ? undefined : consulta.data
  const cerrado = d?.estado === 'cerrado'
  const { rol, id: usuarioId } = sesion.usuario
  const privada = sesion.privadaActiva?.nombre ?? ''
  const privadaId = sesion.privadaActiva?.id
  const clave = claveDeConteo(usuarioId, privadaId ?? '', d?.fecha ?? '')
  // El conteo a medias de un día que ya se cerró no sirve.
  useEffect(() => { if (cerrado) borrarConteo(clave) }, [cerrado, clave])
  const recienCerrado = cerrado && trasContar?.paso === 'cerrado'
  useEffect(() => { if (recienCerrado) document.getElementById(ID_TITULO)?.focus() }, [recienCerrado])

  return (
    <Panel aria-label="Cierre del día">
      <Box sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'baseline', gap: 2, flexWrap: 'wrap', mb: 3 }}>
        <Typography id={ID_TITULO} tabIndex={-1} variant="h2" component="h2" sx={{ fontSize: 15, fontWeight: 700, outline: 'none' }}>Cierre del día</Typography>
        {d && (cerrado ? (
          <Box sx={{ display: 'flex', gap: 1, flexWrap: 'wrap' }}>{d.cierre?.corregido && <ChipNeutro>Corregido</ChipNeutro>}<EstadoDelDia cerrado /></Box>
        ) : (
          <Box sx={{ display: 'flex', alignItems: 'baseline', gap: 1, flexWrap: 'wrap' }}>
            <Typography variant="body2" sx={{ color: 'text.secondary' }}>Cifras en vivo · {formatoHora(new Date(consulta.dataUpdatedAt), zona)}</Typography>
            <Button variant="text" onClick={() => void consulta.refetch()} sx={{ minHeight: { xs: 44, md: 32 } }}>Actualizar</Button>
          </Box>
        ))}
      </Box>
      {d && trasContar?.paso === 'cambioElDia' && <CambioElDia tras={trasContar} d={d} />}
      {consulta.isPending || cambiando ? <Cargando filas={6} />
        : consulta.isError ? <ErrorConReintento error={consulta.error} onReintentar={() => void consulta.refetch()} />
        : d!.estado === 'cerrado' ? <DiaCerrado d={d!} privadaId={privadaId} usuarioId={usuarioId} rol={rol} zona={zona} otroConteo={trasContar?.paso === 'otroConteo' ? trasContar : null} />
        : d!.estado === 'fueraDeOrden' ? <FueraDeOrden d={d!} privada={privada} />
        : <DiaAbierto d={d!} privada={privada} admin={rol === 'administrador'} cajero={rol === 'cajero'} />}
    </Panel>
  )
}
