import Box from '@mui/material/Box'
import Typography from '@mui/material/Typography'
import { useEffect, useRef } from 'react'
import { ErrorDeApi } from '../../api/errores'
import { Campo } from '../../componentes/Campo'
import { mensajeDe } from '../configuracion/datos'
import { LARGO_MOTIVO_AJUSTE } from './cierre'
import { ConContador } from './ConContador'
import { AVISO } from './Etiquetas'

/** Lo que comparten los dos ajustes de saldo: por piezas (spec 053) y en pesos (los cierres sin desglose). */

export const MSG_MOTIVO = 'Escribe el motivo del ajuste de saldo.'

/** `cifra`: el error de lo que se ajusta. */
export interface ErroresDelAjuste { cifra?: string; motivo?: string; general?: string }

export function errorAlAjustar(e: unknown): ErroresDelAjuste {
  const codigo = e instanceof ErrorDeApi ? e.error.codigo : null
  const mensaje = mensajeDe(e)!
  if (codigo === 'MOTIVO_REQUERIDO') return { motivo: mensaje }
  if (codigo === 'AJUSTE_SIN_CAMBIO' || codigo === 'AJUSTE_MAYOR_QUE_SALDO' || codigo === 'EFECTIVO_INSUFICIENTE') return { cifra: mensaje }
  return { general: mensaje }
}

/** Alguien corrigió o ajustó el corte con el diálogo abierto (spec 057): lo capturado era contra otras cifras y se escribe de nuevo. */
export function CifrasNuevas() {
  const aviso = useRef<HTMLDivElement>(null)
  useEffect(() => { aviso.current?.focus() }, [])
  return (
    <Box ref={aviso} tabIndex={-1} role="alert" sx={{ ...AVISO, mb: 3, outline: 'none' }}>
      <Typography sx={{ fontWeight: 700 }}>Las cifras cambiaron y tu ajuste no se guardó.</Typography>
      <Typography>Alguien movió este corte mientras lo ajustabas. Revisa las cifras nuevas y escribe otra vez cuánto debe haber.</Typography>
    </Box>
  )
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
        helperText={<ConContador largo={motivo.length} maximo={LARGO_MOTIVO_AJUSTE}>{errores.motivo}</ConContador>}
      />
      {errores.general && <Typography role="alert" sx={{ mt: 2, color: 'error.main' }}>{errores.general}</Typography>}
    </>
  )
}
