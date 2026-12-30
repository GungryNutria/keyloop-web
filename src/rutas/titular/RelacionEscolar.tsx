import InfoOutlinedIcon from '@mui/icons-material/InfoOutlined'
import Box from '@mui/material/Box'
import Button from '@mui/material/Button'
import Dialog from '@mui/material/Dialog'
import DialogActions from '@mui/material/DialogActions'
import DialogContent from '@mui/material/DialogContent'
import DialogTitle from '@mui/material/DialogTitle'
import Radio from '@mui/material/Radio'
import RadioGroup from '@mui/material/RadioGroup'
import Typography from '@mui/material/Typography'
import { useMutation, useQueryClient } from '@tanstack/react-query'
import { useId, useState } from 'react'
import { api } from '../../api/cliente'
import { ErrorDeApi } from '../../api/errores'
import { useAviso } from '../../componentes/Avisos'
import { CampoTelefono } from '../../componentes/CampoTelefono'
import { RELACIONES, textoDeRelacion, type Puesto } from '../../lib/accesoPadres'
import { errorCelular, limpiarCelular, MSG_CELULAR } from '../../lib/validar'
import { exigir } from '../../sesion/sesion'
import { colores } from '../../tema/tokens'
import { claveAccesoPadres, mensajeDe } from '../configuracion/datos'
import { pideTelefono } from './cambioDeTipo'
import { AvisoEnUso, rechazoPorCelular, useCelularEnUso } from './celularEnUso'
import type { Ficha } from './datos'

const ID_BOTON = 'relacion-con-la-escuela'
const ID_CELULAR = 'relacion-celular'
const QUE_CAMBIA: Record<Puesto, string> = {
  'padre de familia': 'Deja de entrar cuando se suspende el acceso de padres.',
  docente: 'Profesores y directores. La suspensión de padres no le aplica.',
}

/**
 * Spec 028 (S8, frames 10 y 12 a 14): «Padre de familia» o «Personal escolar» junto al nombre. Si falta, lo completan los tres roles;
 * cambiarlo, supervisor y administrador. En un titular dado de baja solo se lee.
 */
export function RelacionEscolar({ ficha, supervisa }: { ficha: Ficha; supervisa: boolean }) {
  const [abierto, setAbierto] = useState(false)
  const relacion = textoDeRelacion(ficha.puesto)
  const activo = ficha.estado === 'activo'
  const accion = !activo ? null : relacion === null ? 'Completar' : supervisa ? 'Cambiar' : null
  return (
    <Box sx={{ display: 'inline-flex', alignItems: 'center', columnGap: 1, flexWrap: { xs: 'wrap', md: 'nowrap' }, minWidth: 0 }}>
      {relacion === null ? (
        <Box component="span" sx={{ display: 'inline-flex', alignItems: 'center', gap: 1, color: colores.faltaDato, fontSize: 14, fontWeight: 600 }}>
          <InfoOutlinedIcon aria-hidden="true" sx={{ fontSize: 18 }} />
          Falta saber si es padre o personal. Se trata como padre.
        </Box>
      ) : (
        <Box component="span" sx={{ display: 'inline-flex', alignItems: 'center', height: 24, px: 3, border: 1, borderColor: 'text.secondary', borderRadius: '2px', color: 'text.secondary', fontSize: 13, fontWeight: 600, whiteSpace: 'nowrap' }}>
          {relacion}
        </Box>
      )}
      {accion && (
        <Button id={ID_BOTON} variant="text" size="small" aria-label={`${accion} la relación con la escuela`} onClick={() => setAbierto(true)} sx={{ minHeight: { xs: 44, md: 32 } }}>{accion}</Button>
      )}
      {abierto && <DialogoRelacion ficha={ficha} onCerrar={() => setAbierto(false)} />}
    </Box>
  )
}

function DialogoRelacion({ ficha, onCerrar }: { ficha: Ficha; onCerrar: () => void }) {
  const clientes = useQueryClient()
  const avisar = useAviso()
  const idTitulo = useId()
  // Se decide al abrir: si otra persona lo captura mientras tanto, la API responde 409 y no se sobrescribe.
  const [inicial] = useState(ficha.puesto)
  const [elegido, setElegido] = useState<string | null>(ficha.puesto)
  // Al cambiar (PATCH), la API no guarda ninguna edición sin un teléfono real (003/REQ-14); completar no lo pide.
  const [conTelefono] = useState(ficha.puesto !== null && pideTelefono(ficha, 'escolar'))
  const [celular, setCelular] = useState('')
  const [errorDelCelular, setErrorDelCelular] = useState<string | null>(null)
  const marcarCelular = (mensaje: string) => { setErrorDelCelular(mensaje); setTimeout(() => document.getElementById(ID_CELULAR)?.focus(), 0) }
  const { enUso, rechazo } = useCelularEnUso(celular, { excepto: ficha.id, activo: conTelefono })
  const params = { path: { id: ficha.id } }
  const guardar = useMutation({
    mutationFn: (puesto: string) => inicial === null
      ? exigir(api.POST('/api/v1/titulares/{id}/completar', { params, body: { puesto } }))
      : exigir(api.PATCH('/api/v1/titulares/{id}', { params, body: { puesto, ...(conTelefono ? { celular: limpiarCelular(celular) } : {}) } })),
    onSuccess: (nueva) => {
      clientes.setQueryData(['titular', ficha.id], nueva)
      // Cambia a quién alcanza la suspensión, su etiqueta en la búsqueda, la vista previa de la carga y el historial.
      for (const clave of [['titular', ficha.id, 'historial'], ['busqueda'], ['cargas'], claveAccesoPadres]) void clientes.invalidateQueries({ queryKey: clave })
      avisar('Relación con la escuela guardada')
      onCerrar()
      // «Completar» pasa a «Cambiar» o, para el cajero, desaparece: el foco va al que quede.
      setTimeout(() => (document.getElementById(ID_BOTON) ?? document.querySelector<HTMLElement>('[data-accion-principal]:not(:disabled)'))?.focus(), 0)
    },
    onError: (e) => {
      if (!(e instanceof ErrorDeApi)) return
      if (rechazo(e)) { document.getElementById(ID_CELULAR)?.focus(); return }
      if (e.estado === 409) void clientes.invalidateQueries({ queryKey: ['titular', ficha.id], exact: true })
      const deCelular = conTelefono ? e.error.campos?.find((c) => c.campo === 'celular') : undefined
      if (deCelular) marcarCelular(deCelular.mensaje)
    },
  })
  const porCelular = rechazoPorCelular(guardar.error) !== null
  const conflicto = !porCelular && guardar.error instanceof ErrorDeApi && guardar.error.estado === 409
  // El error del teléfono va en su campo, no repetido abajo.
  const error = errorDelCelular || porCelular ? null : mensajeDe(guardar.error)
  const cerrar = () => { if (!guardar.isPending) onCerrar() }
  const enviar = () => {
    if (!elegido) return
    // Sin cambios no hay nada que guardar; un teléfono escrito sí es un cambio.
    if (elegido === inicial && !celular.trim()) { onCerrar(); return }
    const mal = !conTelefono ? null : celular.trim() ? errorCelular(celular) : MSG_CELULAR
    if (mal) { marcarCelular(mal); return }
    setErrorDelCelular(null)
    if (enUso) { document.getElementById(ID_CELULAR)?.focus(); return }
    guardar.mutate(elegido)
  }
  return (
    <Dialog open onClose={cerrar} maxWidth="xs" fullWidth aria-labelledby={idTitulo} slotProps={{ paper: { sx: { mx: 4, width: 'calc(100% - 32px)' } } }}>
      <DialogTitle id={idTitulo} sx={{ fontWeight: 700 }}>Relación con la escuela</DialogTitle>
      <DialogContent>
        <Typography sx={{ mb: 3 }}>De esto depende si le aplica la suspensión de padres.</Typography>
        <RadioGroup aria-labelledby={idTitulo} value={elegido ?? ''} onChange={(_, v) => setElegido(v)} sx={{ gap: 2, flexWrap: 'nowrap' }}>
          {RELACIONES.map(([valor, texto], i) => {
            const marcado = elegido === valor
            return (
              <Box key={valor} component="label" sx={{
                display: 'flex', alignItems: 'flex-start', gap: 2, p: marcado ? '11px' : '12px', cursor: 'pointer', borderRadius: 1.5,
                border: marcado ? 2 : 1, borderColor: marcado ? 'primary.main' : 'hairline',
              }}>
                <Radio value={valor} size="small" autoFocus={inicial === null ? i === 0 : inicial === valor} sx={{ p: 0, mt: '2px' }}
                  slotProps={{ input: { 'aria-label': texto, 'aria-describedby': `${idTitulo}-${i}` } }} />
                <span>
                  <Box component="span" sx={{ display: 'block', fontWeight: 600 }}>{texto}</Box>
                  <Box component="span" id={`${idTitulo}-${i}`} sx={{ display: 'block', fontSize: 14, color: 'text.secondary' }}>{QUE_CAMBIA[valor]}</Box>
                </span>
              </Box>
            )
          })}
        </RadioGroup>
        {conTelefono && (
          <Box sx={{ mt: 3 }}>
            <Typography id={`${ID_CELULAR}-aviso`} sx={{ mb: 1.5 }}>Este titular no tiene teléfono registrado. Para guardar cualquier cambio, escriba su teléfono.</Typography>
            <CampoTelefono id={ID_CELULAR} valor={celular} error={enUso ? <AvisoEnUso de={enUso} /> : errorDelCelular} descritoPor={`${ID_CELULAR}-aviso`}
              onCambio={(v) => { setCelular(v); setErrorDelCelular(null); guardar.reset() }} />
          </Box>
        )}
        <Typography variant="body2" sx={{ color: 'text.secondary', mt: 2 }}>El cambio cuenta desde la siguiente carga y queda registrado con tu nombre.</Typography>
        {error && <Typography role="alert" color="error" sx={{ mt: 2 }}>{error}</Typography>}
      </DialogContent>
      {/* Frame 12 a 360: los dos botones caben en fila, a la derecha. */}
      <DialogActions sx={{ p: 4, pt: 0, '@media (max-width: 599.95px)': { flexDirection: 'row', justifyContent: 'flex-end', '& .MuiButton-root': { width: 'auto' } } }}>
        <Button variant="text" disabled={guardar.isPending} onClick={cerrar}>Cancelar</Button>
        <Button variant="contained" disabled={!elegido || guardar.isPending || conflicto} onClick={enviar}>Guardar</Button>
      </DialogActions>
    </Dialog>
  )
}
