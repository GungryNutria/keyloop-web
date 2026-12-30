import Box from '@mui/material/Box'
import Button from '@mui/material/Button'
import Dialog from '@mui/material/Dialog'
import DialogActions from '@mui/material/DialogActions'
import DialogContent from '@mui/material/DialogContent'
import Typography from '@mui/material/Typography'
import { useId, useState } from 'react'
import { Link } from 'react-router-dom'
import { useAviso } from '../../componentes/Avisos'
import { Cargando, ErrorConReintento, SinPermiso } from '../../componentes/Estados'
import { Ruta } from '../../componentes/Ruta'
import { TituloDeDialogo } from '../../componentes/TituloDeDialogo'
import { formatoFechaHora } from '../../lib/formato'
import type { SesionVista } from '../../sesion/sesion'
import { cobranza, pagoEnLinea, type ParDeEstado } from '../../tema/tokens'
import { useConfiguracion } from '../configuracion/datos'
import { useEnfocar } from '../inventario/useEnfocar'
import { COMO_SE_ESCRIBIO } from './Cuerpo'
import { useAvisosDelEquipo, useRetirarAviso } from './datos'
import { paraQuien, type Aviso } from './textos'

const ESTADO: Record<Aviso['estado'], { texto: string; par: ParDeEstado }> = {
  vigente: { texto: 'Vigente', par: cobranza.ok },
  programado: { texto: 'Programado', par: pagoEnLinea.enProceso },
  terminado: { texto: 'Terminado', par: cobranza.sinPago },
  retirado: { texto: 'Retirado', par: cobranza.sinPago },
}
const ID_TITULO = 'avisos-al-equipo'

/** `/avisos-equipo` (spec 056, E4): lo publicado en la privada activa. No se edita: se retira y se escribe otro. */
export function ListaDeAvisos({ sesion }: { sesion: SesionVista }) {
  const administra = sesion.usuario.rol === 'administrador'
  const lista = useAvisosDelEquipo(sesion, administra)
  const zona = useConfiguracion().data?.zonaHoraria
  const [quitar, setQuitar] = useState<Aviso | null>(null)
  const enfocar = useEnfocar()
  const avisar = useAviso()
  if (!administra) return <SinPermiso pantalla="Avisos al equipo" quien="del administrador" rol={sesion.usuario.rol} />
  return (
    <>
      <Ruta tramos={[{ etiqueta: 'Inicio', a: '/inicio' }, { etiqueta: 'Avisos al equipo' }]} />
      <Box sx={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between', gap: 3, mb: 4 }}>
        <Box>
          <Typography id={ID_TITULO} tabIndex={-1} variant="h1" component="h1" sx={{ outline: 'none' }}>Avisos al equipo</Typography>
          <Typography sx={{ color: 'text.secondary' }}>Los ven quienes usan el sistema en {sesion.privadaActiva?.nombre}. Los residentes no.</Typography>
        </Box>
        <Button component={Link} to="/avisos-equipo/nuevo" variant="contained" sx={{ minHeight: { xs: 44, md: 36 } }}>Nuevo aviso</Button>
      </Box>
      {!lista.data ? (lista.isError ? <ErrorConReintento error={lista.error} onReintentar={() => void lista.refetch()} /> : <Cargando />) : (
        <Box component="ul" aria-label="Avisos" sx={{ listStyle: 'none', m: 0, p: 0, bgcolor: 'background.paper', border: 1, borderColor: 'hairline', borderRadius: 1.5 }}>
          {lista.data.length === 0 && <Box component="li" sx={{ p: 4 }}>Todavía no hay avisos.</Box>}
          {lista.data.map((a) => (
            <Box component="li" key={a.id} sx={{ display: 'grid', gridTemplateColumns: { xs: 'minmax(0, 1fr)', md: '104px minmax(0, 1fr) 220px 88px' }, columnGap: 4, rowGap: 2, alignItems: 'start', px: 4, py: 3.5, '& + li': { borderTop: 1, borderColor: 'hairline' } }}>
              <Box><Box component="span" sx={{ display: 'inline-block', px: 2, py: 0.5, borderRadius: 999, fontSize: 13, fontWeight: 600, bgcolor: ESTADO[a.estado].par.bg, color: ESTADO[a.estado].par.ink }}>{ESTADO[a.estado].texto}</Box></Box>
              <Box>
                <Typography sx={{ fontWeight: 700, overflowWrap: 'anywhere' }}>{a.titulo}</Typography>
                <Typography sx={COMO_SE_ESCRIBIO}>{a.texto}</Typography>
              </Box>
              <Typography component="div" variant="body2" sx={{ color: 'text.secondary' }}>
                <div>Para: {paraQuien(a.roles)}</div>
                <div>Desde {formatoFechaHora(a.inicio, zona)}</div>
                <div>{a.retiradoEn ? `Retirado ${formatoFechaHora(a.retiradoEn, zona)}` : `Hasta ${formatoFechaHora(a.fin, zona)}`}</div>
              </Typography>
              {(a.estado === 'vigente' || a.estado === 'programado') && <Button variant="outlined" color="error" aria-label={`Retirar «${a.titulo}»`} onClick={() => setQuitar(a)} sx={{ justifySelf: 'start', minHeight: { xs: 44, md: 36 } }}>Retirar</Button>}
            </Box>
          ))}
        </Box>
      )}
      {quitar && <Retirar aviso={quitar} onCerrar={() => setQuitar(null)} onRetirado={() => { setQuitar(null); avisar('Aviso retirado.'); enfocar(ID_TITULO) }} />}
    </>
  )
}

function Retirar({ aviso, onCerrar, onRetirado }: { aviso: Aviso; onCerrar: () => void; onRetirado: () => void }) {
  const id = useId()
  const retirar = useRetirarAviso()
  const cerrar = () => { if (!retirar.isPending) onCerrar() }
  return (
    <Dialog open aria-labelledby={id} onClose={cerrar}>
      <TituloDeDialogo id={id} onCerrar={cerrar}>¿Retirar «{aviso.titulo}»?</TituloDeDialogo>
      <DialogContent>
        <Typography>Deja de salir en todas las pantallas en menos de un minuto. No se puede volver a publicar: tendrías que escribir otro.</Typography>
        {retirar.isError && <Typography role="alert" color="error" sx={{ mt: 3 }}>{retirar.error.message}</Typography>}
      </DialogContent>
      <DialogActions sx={{ px: 6, pb: 4, '& .MuiButton-root': { minHeight: 44 } }}>
        <Button variant="outlined" autoFocus disabled={retirar.isPending} onClick={cerrar}>Volver</Button>
        <Button variant="contained" color="error" disabled={retirar.isPending} onClick={() => retirar.mutate(aviso.id, { onSuccess: onRetirado })}>Retirar aviso</Button>
      </DialogActions>
    </Dialog>
  )
}
