import Box from '@mui/material/Box'
import Typography from '@mui/material/Typography'
import { ErrorDeApi } from '../../api/errores'
import { Campo } from '../../componentes/Campo'
import { mensajeDe } from '../configuracion/datos'
import { LARGO_MOTIVO_AJUSTE } from './cierre'

/** Lo que comparten los dos ajustes de saldo: por piezas (spec 053) y en pesos (los cierres sin desglose). */

export const MSG_MOTIVO = 'Escribe el motivo del ajuste de saldo.'

/** `cifra`: el error de lo que se ajusta. */
export interface ErroresDelAjuste { cifra?: string; motivo?: string; general?: string }

export function errorAlAjustar(e: unknown): ErroresDelAjuste {
  const codigo = e instanceof ErrorDeApi ? e.error.codigo : null
  const mensaje = mensajeDe(e)!
  if (codigo === 'MOTIVO_REQUERIDO') return { motivo: mensaje }
  if (codigo === 'AJUSTE_SIN_CAMBIO' || codigo === 'AJUSTE_MAYOR_QUE_SALDO') return { cifra: mensaje }
  return { general: mensaje }
}

export function QuePasaConElAjuste({ admin }: { admin: boolean }) {
  return (
    <Typography sx={{ mb: 2 }}>
      {admin
        ? 'El ajuste se aplica de inmediato y cambia el saldo inicial del día siguiente.'
        : 'Un administrador autoriza el ajuste en Solicitudes. Mientras esté pendiente no se puede cerrar el día siguiente.'}
    </Typography>
  )
}

export function MotivoDelAjuste({ motivo, onCambio, errores }: { motivo: string; onCambio: (v: string) => void; errores: ErroresDelAjuste }) {
  return (
    <>
      <Campo
        id="ajuste-motivo" etiqueta="Motivo (obligatorio)" multiline minRows={2} value={motivo}
        onChange={(e) => onCambio(e.target.value.slice(0, LARGO_MOTIVO_AJUSTE))}
        slotProps={{ htmlInput: { maxLength: LARGO_MOTIVO_AJUSTE } }}
        error={!!errores.motivo}
        helperText={
          <Box component="span" sx={{ display: 'flex', justifyContent: 'space-between', gap: 2 }}>
            <span>{errores.motivo}</span>
            <span>{motivo.length}/{LARGO_MOTIVO_AJUSTE}</span>
          </Box>
        }
      />
      {errores.general && <Typography role="alert" sx={{ mt: 2, color: 'error.main' }}>{errores.general}</Typography>}
    </>
  )
}
