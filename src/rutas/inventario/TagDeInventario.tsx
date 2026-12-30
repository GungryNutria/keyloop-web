import Box from '@mui/material/Box'
import Button from '@mui/material/Button'
import Dialog from '@mui/material/Dialog'
import DialogActions from '@mui/material/DialogActions'
import DialogContent from '@mui/material/DialogContent'
import DialogTitle from '@mui/material/DialogTitle'
import FormControlLabel from '@mui/material/FormControlLabel'
import Radio from '@mui/material/Radio'
import RadioGroup from '@mui/material/RadioGroup'
import Table from '@mui/material/Table'
import TableBody from '@mui/material/TableBody'
import TableCell from '@mui/material/TableCell'
import TableHead from '@mui/material/TableHead'
import TableRow from '@mui/material/TableRow'
import Typography from '@mui/material/Typography'
import { useState, type ReactNode } from 'react'
import { useLocation, useParams } from 'react-router-dom'
import { api } from '../../api/cliente'
import { ErrorDeApi } from '../../api/errores'
import { BotonDirecto, ErrorDeAccion } from '../../componentes/AccionDirecta'
import { useAviso } from '../../componentes/Avisos'
import { Cargando, ErrorConReintento } from '../../componentes/Estados'
import { Panel } from '../../componentes/Panel'
import { Ruta } from '../../componentes/Ruta'
import { useAccionDirecta } from '../../lib/accionDirecta'
import { useBajoSm } from '../../lib/medidas'
import { exigir } from '../../sesion/sesion'
import { mensajeDe } from '../configuracion/datos'
import { leerTag, useReleerInventario, useTagDeInventario } from './datos'
import { Enlace, MarcaDeInventario, MONO, PIE_DE_DIALOGO, Recuadro, Subtitulo, TarjetaDatos } from './piezas'
import { avisoDe, BOTON, comoTermino, DESTINO, diaDe, MOTIVO, quienLoTenia, situacion, type Accion, type Detalle, type MotivoBloqueo } from './textos'
import { useEnfocar } from './useEnfocar'

/** Spec 041 (frames 09 a 14): en qué está un TAG, lo que se puede hacer con él y quién lo ha tenido. */
export function TagDeInventario() {
  const { numero = '' } = useParams()
  const { state } = useLocation() as { state: { busqueda?: string } | null }
  const consulta = useTagDeInventario(numero)
  const [accion, setAccion] = useState<Accion | null>(null)
  const enfocar = useEnfocar()
  const t = consulta.data
  const ruta = <Ruta tramos={[{ etiqueta: 'Inventario', a: `/inventario${state?.busqueda ? `?${state.busqueda}` : ''}` }, { etiqueta: `TAG ${numero}` }]} />

  if (!t) {
    const noEsta = consulta.error instanceof ErrorDeApi && consulta.error.estado === 404
    return (
      <>
        {ruta}
        {noEsta ? <Panel><Typography variant="h1" component="h1">El TAG {numero} no está en el inventario</Typography></Panel>
          : consulta.isError ? <ErrorConReintento error={consulta.error} onReintentar={() => void consulta.refetch()} /> : <Cargando />}
      </>
    )
  }
  return (
    <>
      {ruta}
      <Panel aria-label={`TAG ${numero}`}>
        <Box sx={{ display: 'flex', flexDirection: { xs: 'column', md: 'row' }, justifyContent: 'space-between', alignItems: { xs: 'stretch', md: 'center' }, gap: 3 }}>
          <Box>
            <Box sx={{ display: 'flex', alignItems: 'center', gap: 3, flexWrap: 'wrap' }}>
              <Typography id="tag-de-inventario" tabIndex={-1} variant="h1" component="h1" sx={{ '&:focus': { outline: 'none' } }}>TAG <Box component="span" sx={MONO}>{t.numero}</Box></Typography>
              <MarcaDeInventario estado={t.estado} />
            </Box>
            <Typography sx={{ mt: 0.5 }}>{situacion(t)}</Typography>
            {t.estado === 'en_uso' && <Typography sx={{ color: 'text.secondary' }}>Para bloquearlo, primero cancélalo en la ficha de la persona.</Typography>}
          </Box>
          {t.acciones.length > 0 && (
            <Box sx={{ display: 'flex', flexDirection: { xs: 'column', md: 'row' }, gap: 2, flexShrink: 0, '& .MuiButton-root': { minHeight: { xs: 44, md: 36 } } }}>
              {t.acciones.map((a) => <Button key={a} variant={a === 'devolver' ? 'contained' : 'outlined'} onClick={() => setAccion(a)}>{BOTON[a]}</Button>)}
            </Box>
          )}
        </Box>
      </Panel>
      <Subtitulo id="quien-lo-ha-tenido">Quién lo ha tenido</Subtitulo>
      <Personas t={t} />
      {accion && (
        <DialogoAccion accion={accion} t={t} onCerrar={() => setAccion(null)}
          // El botón que abrió el diálogo ya no existe: el foco va al número, junto a su estado nuevo.
          onHecho={() => { setAccion(null); enfocar('tag-de-inventario') }} />
      )}
    </>
  )
}

function Personas({ t }: { t: Detalle }) {
  const movil = useBajoSm()
  if (t.asignaciones.length === 0) return <Panel><Typography>Nadie lo ha tenido.</Typography></Panel>
  const persona = (a: Detalle['asignaciones'][number]) => <Enlace a={`/titular/${a.titularId}`}>{a.nombre}</Enlace>
  const hasta = (a: Detalle['asignaciones'][number]) => (a.hasta ? diaDe(a.hasta) : '—')
  if (movil) {
    return (
      <Box component="ul" aria-labelledby="quien-lo-ha-tenido" sx={{ listStyle: 'none', m: 0, p: 0, display: 'grid', gridTemplateColumns: 'minmax(0, 1fr)', gap: 2 }}>
        {t.asignaciones.map((a) => <TarjetaDatos key={a.tagId} titulo={persona(a)} pares={[['Desde', diaDe(a.desde)], ['Hasta', hasta(a)], ['Cómo terminó', comoTermino(a)]]} />)}
      </Box>
    )
  }
  return (
    <Panel>
      <Table aria-labelledby="quien-lo-ha-tenido">
        <TableHead><TableRow>{['Persona', 'Desde', 'Hasta', 'Cómo terminó'].map((k) => <TableCell key={k}>{k}</TableCell>)}</TableRow></TableHead>
        <TableBody>
          {t.asignaciones.map((a) => <TableRow key={a.tagId}><TableCell>{persona(a)}</TableCell><TableCell>{diaDe(a.desde)}</TableCell><TableCell>{hasta(a)}</TableCell><TableCell>{comoTermino(a)}</TableCell></TableRow>)}
        </TableBody>
      </Table>
    </Panel>
  )
}

const EN_LA_CAJA = 'Hazlo solo si ya lo tienes en la caja'
const DIALOGO: Record<Accion, { titulo: (n: string) => string; boton: string; enviando: string; noSe: string; cuerpo: (t: Detalle) => ReactNode }> = {
  devolver: {
    titulo: (n) => `Marcar devuelto el TAG ${n}`, boton: 'Marcar devuelto', enviando: 'Marcando…', noSe: 'No se marcó devuelto.',
    cuerpo: () => <><Typography>Queda <strong>Libre</strong> y se puede vender a otra persona. Su historial se conserva.</Typography><Recuadro titulo={EN_LA_CAJA}>Revisa que el número sea el mismo.</Recuadro></>,
  },
  // Sin frame: la acción llegó con la API. Sigue la forma de los otros tres.
  no_devuelto: {
    titulo: (n) => `El TAG ${n} no estaba devuelto`, boton: 'No estaba devuelto', enviando: 'Corrigiendo…', noSe: 'No se corrigió.',
    cuerpo: (t) => <><Typography>Regresa a <strong>{quienLoTenia(t)}</strong>, como No devuelto.</Typography><Recuadro titulo="Ya no se podrá vender">Hasta que alguien marque que lo devolvió.</Recuadro></>,
  },
  bloquear: { titulo: (n) => `Bloquear el TAG ${n}`, boton: 'Bloquear TAG', enviando: 'Bloqueando…', noSe: 'No se bloqueó.', cuerpo: () => <Typography>No se podrá vender mientras esté bloqueado.</Typography> },
  desbloquear: {
    titulo: (n) => `Quitar el bloqueo del TAG ${n}`, boton: 'Quitar bloqueo', enviando: 'Quitando…', noSe: 'No se quitó el bloqueo.',
    cuerpo: () => <><Typography>Queda <strong>Libre</strong> y se puede vender.</Typography><Recuadro titulo={EN_LA_CAJA}>Revisa que el número sea el mismo y que funcione.</Recuadro></>,
  },
}

/** El foco inicial va a Volver o, al bloquear, al primer motivo; nunca al botón que lo aplica. */
function DialogoAccion({ accion, t, onCerrar, onHecho }: { accion: Accion; t: Detalle; onCerrar: () => void; onHecho: () => void }) {
  const avisar = useAviso()
  const releerInventario = useReleerInventario()
  const [motivo, setMotivo] = useState<MotivoBloqueo | null>(null)
  // Lo que se anuncia sale del TAG como estaba: después, quien lo tenía ya cambió de lugar.
  const [antes] = useState(t)
  const d = DIALOGO[accion]
  const { enviar, enviando, enDuda, error } = useAccionDirecta<MotivoBloqueo | null, Detalle>({
    enviar: (m) => exigir(api.POST('/api/v1/inventario/tags/{numero}/estado', { params: { path: { numero: t.numero } }, body: { accion, ...(m ? { motivo: m } : {}) } })),
    // Se perdió la respuesta, o alguien lo hizo antes: vale si ya quedó como se quería.
    releer: async (cabeceras) => { const x = await leerTag(t.numero, cabeceras); return x.estado === DESTINO[accion] ? x : null },
    yaHecha: ['TRANSICION_INVALIDA'],
    alTerminar: () => { avisar(avisoDe(accion, antes)); void releerInventario(); onHecho() },
    // Lo que se ve atrás también cambió (p. ej. la caja lo acaba de vender).
    alFallar: () => void releerInventario(),
  })
  const bloquea = accion === 'bloquear'
  const cerrar = () => { if (!enviando) onCerrar() }
  return (
    <Dialog open onClose={cerrar} maxWidth="xs" fullWidth aria-labelledby="inventario-dialogo">
      <DialogTitle id="inventario-dialogo" sx={{ fontWeight: 700 }}>{d.titulo(t.numero)}</DialogTitle>
      <DialogContent sx={{ display: 'grid', gap: 3 }}>
        {d.cuerpo(antes)}
        {bloquea && (
          <Box>
            <Typography variant="subtitle2" id="inventario-motivo">Motivo (obligatorio)</Typography>
            <RadioGroup aria-labelledby="inventario-motivo" value={motivo ?? ''} onChange={(_, v) => setMotivo(v as MotivoBloqueo)}>
              {(Object.keys(MOTIVO) as MotivoBloqueo[]).map((m, i) => <FormControlLabel key={m} value={m} label={MOTIVO[m]} control={<Radio autoFocus={i === 0} />} sx={{ minHeight: 44, mr: 0 }} />)}
            </RadioGroup>
          </Box>
        )}
        {!!error && <ErrorDeAccion error={error} titulo={d.noSe} detalle={mensajeDe(error)} noSeRepite="No se hará dos veces." />}
      </DialogContent>
      <DialogActions sx={PIE_DE_DIALOGO}>
        <Button variant="outlined" autoFocus={!bloquea} onClick={cerrar} disabled={enviando}>Volver</Button>
        <BotonDirecto color={bloquea ? 'error' : 'primary'} enviando={enviando} textoEnviando={d.enviando} enDuda={enDuda} disabled={bloquea && !motivo} onClick={() => enviar(motivo)}>{d.boton}</BotonDirecto>
      </DialogActions>
    </Dialog>
  )
}
