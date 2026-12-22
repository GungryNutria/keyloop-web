import Box from '@mui/material/Box'
import Button from '@mui/material/Button'
import Dialog from '@mui/material/Dialog'
import DialogActions from '@mui/material/DialogActions'
import DialogContent from '@mui/material/DialogContent'
import DialogTitle from '@mui/material/DialogTitle'
import FormControlLabel from '@mui/material/FormControlLabel'
import Typography from '@mui/material/Typography'
import { useMutation, useQueryClient } from '@tanstack/react-query'
import { useId, useState, type ReactNode } from 'react'
import { useNavigate } from 'react-router-dom'
import { api } from '../../api/cliente'
import { useAviso } from '../../componentes/Avisos'
import { Cargando, ErrorConReintento } from '../../componentes/Estados'
import { Interruptor } from '../../componentes/Interruptor'
import { Panel } from '../../componentes/Panel'
import { RecuadroPendiente } from '../../componentes/RecuadroPendiente'
import { accesoAbierto, desdeCuando, textosAfecta, type AccesoPadres } from '../../lib/accesoPadres'
import { exigir } from '../../sesion/sesion'
import { claveAccesoPadres, mensajeDe, useAccesoPadres } from './datos'

const TITULO = 'Acceso de padres de familia'

/** Spec 028 (S1 a S7, frames 01 a 04): el interruptor es el acceso; no se mueve hasta confirmar. Solo lo ve el administrador. */
export function AccesoDePadres({ zona }: { zona: string }) {
  const acceso = useAccesoPadres()
  if (acceso.isPending) return <Panel titulo={TITULO}><Cargando filas={3} /></Panel>
  if (acceso.isError) return <Panel titulo={TITULO}><ErrorConReintento error={acceso.error} onReintentar={() => void acceso.refetch()} /></Panel>
  return <PanelDeAcceso acceso={acceso.data} zona={zona} />
}

function PanelDeAcceso({ acceso, zona }: { acceso: AccesoPadres; zona: string }) {
  const navegar = useNavigate()
  const idTitulo = useId()
  const [cambio, setCambio] = useState<{ suspender: boolean } | null>(null)
  const abierto = accesoAbierto(acceso)
  const { estado, quien } = desdeCuando(acceso, zona)
  const afecta = acceso.afecta && textosAfecta(acceso.afecta)

  return (
    <Panel aria-label={TITULO}>
      <Box sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 3, minHeight: 36 }}>
        <Typography id={idTitulo} variant="h2" component="h2" sx={{ fontSize: 15, fontWeight: 700 }}>{TITULO}</Typography>
        <FormControlLabel
          sx={{ m: 0, gap: 2 }}
          control={<Interruptor checked={abierto} onChange={() => setCambio({ suspender: abierto })} slotProps={{ input: { 'aria-labelledby': idTitulo } }} />}
          label={<Typography sx={{ fontWeight: 600 }}>{abierto ? 'Abierto' : 'Suspendido'}</Typography>}
        />
      </Box>
      <Typography sx={{ mt: 2, mb: 3 }}>
        {abierto
          ? 'Los padres de familia al corriente entran como siempre. Suspéndelo en vacaciones o al terminar el ciclo.'
          : 'Los TAGs de los padres de familia quedan fuera de la carga al panel hasta que lo reabras.'}
      </Typography>
      <Box sx={{ border: 1, borderColor: 'hairline', borderRadius: 1.5, bgcolor: 'background.default', px: 3, py: 2.5 }}>
        <Typography variant="body2" sx={{ fontWeight: 700 }}>{estado}</Typography>
        {quien && <Typography variant="body2" sx={{ color: 'text.secondary' }}>{quien}</Typography>}
      </Box>
      {acceso.cargaPendiente && (
        <Box sx={{ mt: 3 }}>
          <RecuadroPendiente titulo="Falta generar la carga"
            detalle={`Los padres ${abierto ? 'no pueden entrar' : 'siguen entrando'} hasta que la generes y la subas al panel.`}
            accion={<Button variant="contained" onClick={() => navegar('/carga')}>Ir a Carga al panel</Button>} />
        </Box>
      )}
      <Box component="dl" sx={{ m: 0, mt: 3, display: 'grid', gridTemplateColumns: '104px minmax(0, 1fr)', '& > *': { m: 0, py: 2.5, borderTop: 1, borderColor: 'hairline' }, '& > dt': { color: 'text.secondary' } }}>
        {afecta && (
          <>
            <dt>Afecta a</dt>
            <dd>
              <b>{afecta.padres}</b>, con {afecta.tags}
              {afecta.sinDato && <Typography variant="body2" sx={{ color: 'text.secondary' }}>{afecta.sinDato}</Typography>}
            </dd>
          </>
        )}
        <dt>No le aplica a</dt>
        <dd>Profesores y directores, residentes y los demás titulares.</dd>
        <dt>El ciclo</dt>
        <dd>Sigue corriendo: no cambia lo pagado ni se reponen días. Se les puede cobrar.</dd>
      </Box>
      {cambio && <ConfirmarAcceso suspender={cambio.suspender} afecta={acceso.afecta} onCerrar={() => setCambio(null)} />}
    </Panel>
  )
}

/** Frames 03 y 04. El foco empieza en Cancelar; si la API falla, el error va aquí y el interruptor conserva su estado. */
function ConfirmarAcceso({ suspender, afecta, onCerrar }: { suspender: boolean; afecta: AccesoPadres['afecta']; onCerrar: () => void }) {
  const clientes = useQueryClient()
  const navegar = useNavigate()
  const avisar = useAviso()
  const idTitulo = useId()
  const guardar = useMutation({
    mutationFn: async (irACarga: boolean) => ({ irACarga, nuevo: await exigir(api.PUT('/api/v1/configuracion/acceso-padres', { body: { suspendido: suspender } })) }),
    onSuccess: ({ nuevo, irACarga }) => {
      clientes.setQueryData(claveAccesoPadres, nuevo)
      // Cambian la vista previa de la carga y las etiquetas de la ficha y la búsqueda.
      for (const clave of [['cargas'], ['titular'], ['busqueda']]) void clientes.invalidateQueries({ queryKey: clave })
      avisar(suspender ? 'Acceso de padres suspendido.' : 'Acceso de padres reabierto.')
      onCerrar()
      if (irACarga) navegar('/carga')
    },
    // La API pudo haber guardado aunque se cortara la respuesta: el panel vuelve a leer el estado real.
    onError: () => void clientes.invalidateQueries({ queryKey: claveAccesoPadres }),
  })
  const textos = afecta && textosAfecta(afecta)
  const puntos: ReactNode[] = suspender
    ? [
      textos
        ? <><b>{textos.padres}</b> ({textos.tags}) {afecta.titulares === 1 ? 'deja' : 'dejan'} de entrar hasta que lo reabras.</>
        : 'Los padres de familia dejan de entrar hasta que lo reabras.',
      'No le aplica a profesores, directores ni residentes: siguen entrando.',
      'El ciclo sigue corriendo: no cambia lo pagado ni se reponen días. Se les puede cobrar.',
    ]
    : [
      'Vuelven a entrar los padres que sigan al corriente. Los que deben, cuando paguen.',
      'Para profesores, directores y residentes no cambia nada.',
      'El ciclo siguió corriendo: vence en la misma fecha.',
    ]
  const verbo = suspender ? 'suspender' : 'reabrir'
  const error = mensajeDe(guardar.error)
  const cerrar = () => { if (!guardar.isPending) onCerrar() }
  return (
    <Dialog open onClose={cerrar} aria-labelledby={idTitulo} slotProps={{ paper: { sx: { width: 600, maxWidth: 'calc(100% - 32px)' } } }}>
      <DialogTitle id={idTitulo} sx={{ fontWeight: 700 }}>¿{suspender ? 'Suspender' : 'Reabrir'} el acceso de los padres?</DialogTitle>
      <DialogContent sx={{ display: 'grid', gap: 4 }}>
        <Box component="ul" sx={{ m: 0, pl: 5, display: 'grid', gap: 2 }}>
          {puntos.map((p, i) => <li key={i}>{p}</li>)}
        </Box>
        <Box role="note" sx={{ px: 3, py: 2.5, border: 1, borderColor: 'text.primary', borderRadius: 1.5 }}>
          <Typography variant="body2" sx={{ fontWeight: 700 }}>Genera la carga para que se aplique en la pluma.</Typography>
          <Typography variant="body2">Mientras no la subas al panel, los padres {suspender ? 'siguen entrando' : 'no pueden entrar'}.</Typography>
        </Box>
        {error && <Typography role="alert" color="error">{error}</Typography>}
      </DialogContent>
      <DialogActions sx={{ p: 4, pt: 0 }}>
        <Button variant="text" autoFocus disabled={guardar.isPending} onClick={cerrar}>Cancelar</Button>
        <Button variant="outlined" disabled={guardar.isPending} onClick={() => guardar.mutate(false)}>Solo {verbo}</Button>
        <Button variant="contained" disabled={guardar.isPending} onClick={() => guardar.mutate(true)}>{suspender ? 'Suspender' : 'Reabrir'} e ir a Carga</Button>
      </DialogActions>
    </Dialog>
  )
}
