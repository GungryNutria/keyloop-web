import MoreVertIcon from '@mui/icons-material/MoreVert'
import Box from '@mui/material/Box'
import Button from '@mui/material/Button'
import IconButton from '@mui/material/IconButton'
import Menu from '@mui/material/Menu'
import MenuItem from '@mui/material/MenuItem'
import Typography from '@mui/material/Typography'
import { useState } from 'react'
import { suspendidoVigente, suspensionAutomatica } from '../../lib/estadoCobranza'
import { razonNoSuspende } from '../../lib/suspension'
import type { TagVista } from './datos'
import { atributoSolicitar } from './DialogosSuspension'

/** El `id` de la marca "Suspensión pendiente" del TAG: lo cita el botón deshabilitado (UX-1). */
export const idPendiente = (tagId: string) => `suspension-pendiente-${tagId}`
const idSinSuspender = (tagId: string) => `sin-suspender-${tagId}`

const DESHABILITADO = { color: 'text.disabled', cursor: 'default', '&:hover': { bgcolor: 'transparent' } } as const
const NOTA = { fontSize: 12, lineHeight: '16px', color: 'text.secondary' } as const

export interface Manejadores {
  onReponer: (t: TagVista) => void
  onSolicitar: (t: TagVista) => void
  onReanudar: (t: TagVista) => void
  /** Spec 027 (P1): la suspensión automática se quita cobrando el mes en curso; lleva al cobro del titular (cualquier rol). */
  onCobrarParaReactivar: (t: TagVista) => void
  onCancelar: (t: TagVista) => void
}

/** Qué ofrece cada ranura (UX-2): la tabla y la tarjeta lo dibujan distinto, pero deciden igual. */
function ranuras(t: TagVista, supervisa: boolean, pendiente: boolean, periodoEnCurso: string) {
  const activo = t.estadoAdmin === 'activo'
  const suspendido = !!suspendidoVigente(t.suspendido)
  const segunda = !activo || t.sinCobro ? null
    : t.cubiertoPorCasa ? { tipo: 'texto' as const, texto: 'Con la casa' }
    : suspensionAutomatica(t.suspendido) ? { tipo: 'reactivar' as const }
    : suspendido ? (supervisa ? { tipo: 'reanudar' as const } : { tipo: 'texto' as const, texto: 'Lo reanuda un supervisor' })
    : { tipo: 'solicitar' as const, razon: razonNoSuspende(t, periodoEnCurso, pendiente) }
  return { reponer: activo && !t.sinCobro && !suspendido, segunda, menu: supervisa && activo }
}

function MenuDelTag({ t, onCancelar, tarjeta }: { t: TagVista; onCancelar: () => void; tarjeta: boolean }) {
  const [ancla, setAncla] = useState<HTMLElement | null>(null)
  return (
    <>
      <IconButton aria-label={`Más acciones del TAG ${t.numero}`} aria-haspopup="menu" aria-expanded={!!ancla} onClick={(e) => setAncla(e.currentTarget)} size="small"
        sx={tarjeta ? { width: 44, height: 44, border: 1, borderColor: 'primary.main', borderRadius: 1.5, color: 'primary.main', flexShrink: 0 } : { color: 'text.primary' }}>
        <MoreVertIcon aria-hidden="true" fontSize="small" />
      </IconButton>
      <Menu anchorEl={ancla} open={!!ancla} onClose={() => setAncla(null)} anchorOrigin={{ vertical: 'bottom', horizontal: 'right' }} transformOrigin={{ vertical: 'top', horizontal: 'right' }}>
        <MenuItem onClick={() => { setAncla(null); onCancelar() }} sx={{ color: 'error.main', minWidth: 200 }}>Cancelar TAG</MenuItem>
      </Menu>
    </>
  )
}

/** "Solicitar suspensión": con adeudo o con una solicitud pendiente queda `aria-disabled`, enfocable y con su porqué (nunca `disabled`). */
function Solicitar({ t, razon, tarjeta, onSolicitar }: { t: TagVista; razon: ReturnType<typeof razonNoSuspende>; tarjeta: boolean; onSolicitar: () => void }) {
  const describe = razon === 'PENDIENTE' ? idPendiente(t.id) : razon === 'TIENE_ADEUDO' ? idSinSuspender(t.id) : undefined
  return (
    <Box sx={{ minWidth: 0 }}>
      <Button variant={tarjeta ? 'outlined' : 'text'} size={tarjeta ? 'medium' : 'small'} fullWidth={tarjeta} aria-label={`Solicitar suspensión del TAG ${t.numero}`} {...atributoSolicitar(t.id)}
        {...(razon ? { 'aria-disabled': true, 'aria-describedby': describe } : { onClick: onSolicitar })}
        sx={{ whiteSpace: 'nowrap', ...(tarjeta ? { minHeight: 44 } : { px: 1 }), ...(razon ? { ...DESHABILITADO, ...(tarjeta ? { borderColor: 'action.disabledBackground', '&:hover': { bgcolor: 'transparent', borderColor: 'action.disabledBackground' } } : {}) } : {}) }}>
        Solicitar suspensión
      </Button>
      {razon === 'TIENE_ADEUDO' && <Typography id={idSinSuspender(t.id)} component="span" sx={{ ...NOTA, display: 'block', px: tarjeta ? 0 : 1, mt: tarjeta ? 1 : 0 }}>Primero paga su adeudo{tarjeta ? '.' : ''}</Typography>}
    </Box>
  )
}

/**
 * Acciones de un TAG en la tabla (UX-2): 3 ranuras fijas de 78 · 164 · 30 px, para que las columnas no bailen entre filas. 1: Reponer;
 * 2: Solicitar suspensión, Reanudar (supervisor), "Lo reanuda un supervisor" (cajero), "Cobrar para reactivar" (suspensión automática,
 * spec 027, todos los roles) o "Con la casa"; 3: ⋮ con "Cancelar TAG".
 */
export function AccionesDelTagEnTabla({ t, supervisa, pendiente, periodoEnCurso, m }: { t: TagVista; supervisa: boolean; pendiente: boolean; periodoEnCurso: string; m: Manejadores }) {
  const r = ranuras(t, supervisa, pendiente, periodoEnCurso)
  const s = r.segunda
  return (
    <Box sx={{ display: 'grid', gridTemplateColumns: '78px 164px 30px', alignItems: 'center', columnGap: 1 }}>
      <Box>{r.reponer && <Button variant="text" size="small" aria-label={`Reponer el TAG ${t.numero}`} onClick={() => m.onReponer(t)} sx={{ px: 1 }}>Reponer</Button>}</Box>
      <Box sx={{ minWidth: 0 }}>
        {s?.tipo === 'texto' && <Typography component="span" sx={{ ...NOTA, fontSize: 13, px: 1 }}>{s.texto}</Typography>}
        {s?.tipo === 'reanudar' && <Button variant="text" size="small" aria-label={`Reanudar el TAG ${t.numero}`} onClick={() => m.onReanudar(t)} sx={{ px: 1 }}>Reanudar</Button>}
        {s?.tipo === 'reactivar' && <Button variant="text" size="small" aria-label={`Cobrar para reactivar el TAG ${t.numero}`} onClick={() => m.onCobrarParaReactivar(t)} sx={{ px: 1, whiteSpace: 'nowrap' }}>Cobrar para reactivar</Button>}
        {s?.tipo === 'solicitar' && <Solicitar t={t} razon={s.razon} tarjeta={false} onSolicitar={() => m.onSolicitar(t)} />}
      </Box>
      <Box>{r.menu && <MenuDelTag t={t} tarjeta={false} onCancelar={() => m.onCancelar(t)} />}</Box>
    </Box>
  )
}

/** Acciones de un TAG en la tarjeta (UX-2, frame 08): [Reponer o Reanudar][⋮] y, debajo, "Solicitar suspensión" a todo el ancho. */
export function AccionesDelTagEnTarjeta({ t, supervisa, pendiente, periodoEnCurso, m }: { t: TagVista; supervisa: boolean; pendiente: boolean; periodoEnCurso: string; m: Manejadores }) {
  const r = ranuras(t, supervisa, pendiente, periodoEnCurso)
  const s = r.segunda
  const principal = r.reponer
    ? <Button variant="outlined" fullWidth aria-label={`Reponer el TAG ${t.numero}`} onClick={() => m.onReponer(t)} sx={{ minHeight: 44 }}>Reponer</Button>
    : s?.tipo === 'reanudar' ? <Button variant="outlined" fullWidth aria-label={`Reanudar el TAG ${t.numero}`} onClick={() => m.onReanudar(t)} sx={{ minHeight: 44 }}>Reanudar</Button>
    : s?.tipo === 'reactivar' ? <Button variant="outlined" fullWidth aria-label={`Cobrar para reactivar el TAG ${t.numero}`} onClick={() => m.onCobrarParaReactivar(t)} sx={{ minHeight: 44 }}>Cobrar para reactivar</Button>
    : null
  if (!principal && !r.menu && !s) return null
  return (
    <Box sx={{ display: 'grid', gap: 1.5 }}>
      {(principal || r.menu) && (
        <Box sx={{ display: 'flex', gap: 1.5, alignItems: 'center' }}>
          <Box sx={{ flex: 1, minWidth: 0 }}>{principal}</Box>
          {r.menu && <MenuDelTag t={t} tarjeta onCancelar={() => m.onCancelar(t)} />}
        </Box>
      )}
      {s?.tipo === 'texto' && <Typography sx={{ fontSize: 14, color: 'text.secondary' }}>{s.texto}</Typography>}
      {s?.tipo === 'solicitar' && <Solicitar t={t} razon={s.razon} tarjeta onSolicitar={() => m.onSolicitar(t)} />}
    </Box>
  )
}
