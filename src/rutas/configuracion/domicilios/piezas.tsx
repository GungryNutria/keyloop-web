import Box from '@mui/material/Box'
import Button from '@mui/material/Button'
import Dialog from '@mui/material/Dialog'
import DialogActions from '@mui/material/DialogActions'
import DialogContent from '@mui/material/DialogContent'
import ToggleButton from '@mui/material/ToggleButton'
import ToggleButtonGroup from '@mui/material/ToggleButtonGroup'
import Typography from '@mui/material/Typography'
import { useId, type FormEvent, type ReactNode } from 'react'
import { Panel } from '../../../componentes/Panel'
import { pieDeFormulario, TituloDeDialogo, useDialogoCompleto } from '../../../componentes/TituloDeDialogo'
import { TOCA, TOCA_EN_EL_PIE } from '../../documentos/piezas'

export const MONO = { fontFamily: "'Atkinson Hyperlegible Mono', monospace", fontVariantNumeric: 'tabular-nums' } as const
/** El gris de una nota dentro de un diálogo, como en los frames 7d a 7f. */
export const NOTA = { bgcolor: 'paper', borderRadius: 1.5, px: 3, py: 2 } as const
/** Los avisos de algo que hay que leer antes de guardar: sin colores de cobranza. */
export const Advertencia = ({ children }: { children: ReactNode }) => <Box role="note" sx={{ border: 1, borderColor: 'text.primary', borderRadius: 1, px: 3, py: 2 }}>{children}</Box>
/** Botones que en el celular van uno sobre otro, el que confirma abajo (frames 5b, 7d y 7k). */
export const PIE_APILADO = { '@media (max-width: 599.95px)': { flexDirection: 'column', alignItems: 'stretch', gap: 2, '& > :not(style) ~ :not(style)': { ml: 0 }, '& .MuiButton-root': { flex: 'none' } } } as const

/** Pregunta corta: no ocupa toda la pantalla en el celular. El foco inicial va en «Volver». */
export function Pregunta({ titulo, children, ocupado = false, onCerrar, confirmar }: { titulo: string; children: ReactNode; ocupado?: boolean; onCerrar: () => void; confirmar?: ReactNode }) {
  const id = useId()
  const cerrar = () => { if (!ocupado) onCerrar() }
  return (
    <Dialog open onClose={cerrar} aria-labelledby={id} slotProps={{ paper: { sx: { width: '100%', maxWidth: 444, m: { xs: 4, sm: 8 } } } }}>
      <TituloDeDialogo id={id} onCerrar={cerrar}>{titulo}</TituloDeDialogo>
      <DialogContent sx={{ display: 'grid', gap: 2 }}>{children}</DialogContent>
      <DialogActions sx={{ ...pieDeFormulario, ...PIE_APILADO, '@media (max-width: 599.95px)': { ...PIE_APILADO['@media (max-width: 599.95px)'], border: 0 }, '& .MuiButton-root': TOCA_EN_EL_PIE }}>
        <Button variant="outlined" autoFocus disabled={ocupado} onClick={cerrar}>Volver</Button>
        {confirmar}
      </DialogActions>
    </Dialog>
  )
}

/** Agregar o editar: panel a la derecha desde 1024; más angosto, diálogo (pantalla completa en celular). */
export function Formulario({ titulo, donde, enPanel, destacado, ocupado, guardar, onEnviar, onCerrar, cerrar = 'Cancelar', children }: {
  titulo: string
  /** «En Farol, Prado Azul»: en el diálogo ya no se ve la lista. */
  donde?: string
  enPanel: boolean
  destacado?: boolean
  ocupado: boolean
  guardar: string
  onEnviar: () => void
  /** Sin él, el panel no se cierra. */
  onCerrar?: () => void
  cerrar?: string
  children: ReactNode
}) {
  const id = useId()
  const completo = useDialogoCompleto()
  const salir = () => { if (!ocupado) onCerrar?.() }
  const enviar = (e: FormEvent) => { e.preventDefault(); onEnviar() }
  const campos = <Box component="form" id={`${id}-form`} noValidate onSubmit={enviar} onKeyDown={(e) => { if (enPanel && e.key === 'Escape' && !e.defaultPrevented) salir() }} sx={{ display: 'grid', gridTemplateColumns: 'minmax(0, 1fr)', gap: 3 }}>{children}</Box>
  const botones = <>
    {onCerrar && <Button variant="outlined" disabled={ocupado} onClick={salir}>{cerrar}</Button>}
    <Button type="submit" form={`${id}-form`} variant="contained" loading={ocupado} disabled={ocupado}>{guardar}</Button>
  </>
  if (enPanel) return <Panel titulo={titulo} destacado={destacado}>{campos}<Box sx={{ display: 'flex', flexWrap: 'wrap', gap: 3, justifyContent: 'flex-end', mt: 3 }}>{botones}</Box></Panel>
  return (
    <Dialog open onClose={salir} fullWidth fullScreen={completo} aria-labelledby={`${id}-titulo`} slotProps={{ paper: { sx: completo ? {} : { maxWidth: 520 } } }}>
      <TituloDeDialogo id={`${id}-titulo`} onCerrar={salir}>{titulo}</TituloDeDialogo>
      <DialogContent>{donde && <Typography sx={{ color: 'text.secondary', mb: 3 }}>{donde}</Typography>}{campos}</DialogContent>
      <DialogActions sx={{ ...pieDeFormulario, '& .MuiButton-root': TOCA_EN_EL_PIE }}>{botones}</DialogActions>
    </Dialog>
  )
}

const RESPUESTAS = [['si', 'Sí', true], ['no', 'No', false], ['sin', 'Sin dato', null]] as const
export const enPalabrasDentro = (x: boolean | null | undefined) => RESPUESTAS.find((r) => r[2] === (x ?? null))![1]
export function DentroDelFraccionamiento({ valor, onCambiar, disabled }: { valor: boolean | null; onCambiar: (v: boolean | null) => void; disabled: boolean }) {
  const id = useId()
  return (
    <Box>
      <Typography id={id} variant="subtitle2" sx={{ mb: 1 }}>¿Está dentro del fraccionamiento?</Typography>
      <ToggleButtonGroup exclusive fullWidth color="primary" size="small" disabled={disabled} value={RESPUESTAS.find((r) => r[2] === valor)![0]} aria-labelledby={id} onChange={(_, v: string | null) => { const r = RESPUESTAS.find((x) => x[0] === v); if (r) onCambiar(r[2]) }}>
        {RESPUESTAS.map(([v, texto]) => <ToggleButton key={v} value={v} sx={{ textTransform: 'none', minHeight: { xs: TOCA.minHeight, md: 36 } }}>{texto}</ToggleButton>)}
      </ToggleButtonGroup>
      <Typography variant="body2" sx={{ color: 'text.secondary', mt: 1 }}>Es solo un dato: no cambia cobros ni accesos.</Typography>
    </Box>
  )
}
