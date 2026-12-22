import Box from '@mui/material/Box'
import Typography from '@mui/material/Typography'
import { useMutation, useQueryClient } from '@tanstack/react-query'
import { useNavigate } from 'react-router-dom'
import { api } from '../../api/cliente'
import { ErrorDeApi } from '../../api/errores'
import { useAviso } from '../../componentes/Avisos'
import { DialogoMotivo } from '../../componentes/DialogoMotivo'
import { textoReanudar, textoSolicitar, type Objetivo } from '../../lib/suspension'
import { exigir } from '../../sesion/sesion'
import { mensajeDe } from '../configuracion/datos'
import { claveSolicitudes } from '../solicitudes/datos'

/** El TAG o la casa de la solicitud (spec 019): su id, cómo se nombra y su pagado hasta. */
export type ObjetivoSuspension = Objetivo & { id: string; pagadoHasta: string | null }

const NOTA = { mt: 2, px: 2, py: 1.5, border: 1, borderColor: 'text.primary', borderRadius: 1 } as const

/** La ficha, la unidad, la búsqueda y la bandeja cambian con una solicitud o una reanudación. */
function useRefrescar() {
  const clientes = useQueryClient()
  return () => {
    for (const clave of [['titular'], ['unidad'], ['busqueda'], claveSolicitudes]) void clientes.invalidateQueries({ queryKey: clave })
  }
}

/** Atributo del botón "Solicitar suspensión": tras enviar, el foco vuelve a él (UX-4, frame 19), ya deshabilitado pero enfocable. */
export const atributoSolicitar = (id: string) => ({ 'data-solicitar-suspension': id })
export const enfocarSolicitar = (id: string) => setTimeout(() => document.querySelector<HTMLElement>(`[data-solicitar-suspension="${id}"]`)?.focus(), 0)

/**
 * UX-4 (frames 04, 05 y 11): "Solicitar la suspensión del TAG {n}" o "…de la casa {clave}". La pide cualquier rol; la aprueba otra
 * persona en Solicitudes. Los 409 y 422 (`SOLICITUD_PENDIENTE`, `TIENE_ADEUDO`) salen con el `mensaje` de la API.
 */
export function DialogoSolicitarSuspension({ objetivo, periodoEnCurso, onCerrar, onEnviada }: {
  objetivo: ObjetivoSuspension
  periodoEnCurso: string
  onCerrar: () => void
  onEnviada: () => void
}) {
  const avisar = useAviso()
  const refrescar = useRefrescar()
  const enviar = useMutation({
    mutationFn: (motivo: string) => objetivo.tipo === 'tag'
      ? exigir(api.POST('/api/v1/tags/{id}/solicitar-suspension', { params: { path: { id: objetivo.id } }, body: { motivo } }))
      : exigir(api.POST('/api/v1/unidades/{id}/solicitar-suspension', { params: { path: { id: objetivo.id } }, body: { motivo } })),
    onSuccess: () => {
      refrescar()
      avisar('Solicitud enviada. Un supervisor o administrador la revisa en Solicitudes.')
      onEnviada()
    },
  })
  const t = textoSolicitar(objetivo, objetivo.pagadoHasta, periodoEnCurso)
  return (
    <DialogoMotivo
      titulo={t.titulo}
      texto={(
        <>
          <Typography component="p" sx={{ m: 0 }}>{t.parrafo}</Typography>
          <Typography role="note" variant="body2" sx={NOTA}>
            <Box component="strong" sx={{ fontWeight: 700, display: t.nota.resto ? 'block' : 'inline' }}>{t.nota.fuerte}</Box>{t.nota.resto}
          </Typography>
        </>
      )}
      etiquetaMotivo="Justificación (obligatoria)"
      placeholder="Por qué lo pide el residente (p. ej., se mudó, el coche no se usa)"
      etiquetaAccion="Enviar solicitud"
      cargando={enviar.isPending}
      error={mensajeDe(enviar.error)}
      onConfirmar={(m) => enviar.mutate(m)}
      onCerrar={onCerrar}
    />
  )
}

/**
 * UX-4 (frame 06): "Reanudar el TAG {n}" o "…la casa {clave}", directo (supervisor y administrador). Borrón y cuenta nueva: al terminar
 * va al cobro del titular con el periodo en curso propuesto. Sin titular (la unidad sin residentes cubiertos) solo cierra.
 */
export function DialogoReanudar({ objetivo, desde, periodoEnCurso, titularId, onCerrar }: {
  objetivo: ObjetivoSuspension
  /** Mes desde el que está suspendido ("AAAA-MM"). */
  desde: string
  periodoEnCurso: string
  titularId: string | null
  onCerrar: () => void
}) {
  const navegar = useNavigate()
  const avisar = useAviso()
  const refrescar = useRefrescar()
  const reanudar = useMutation({
    mutationFn: async (motivo: string) => {
      if (objetivo.tipo === 'tag') await exigir(api.POST('/api/v1/tags/{id}/estado', { params: { path: { id: objetivo.id } }, body: { accion: 'reanudar', motivo } }))
      else await exigir(api.POST('/api/v1/unidades/{id}/estado', { params: { path: { id: objetivo.id } }, body: { accion: 'reanudar', motivo } }))
    },
    onSuccess: () => {
      refrescar()
      avisar(objetivo.tipo === 'tag' ? `Se reanudó el TAG ${objetivo.numero}.` : `Se reanudó la casa ${objetivo.clave}.`)
      if (titularId) navegar(`/titular/${titularId}/cobrar`)
      else onCerrar()
    },
    // Spec 027 (P1): la suspensión resultó automática (sin pagos; la ficha estaba vieja): sale el `mensaje` de la API y la ficha se
    // relee para que ofrezca «Cobrar para reactivar».
    onError: (e) => { if (e instanceof ErrorDeApi && e.error.codigo === 'REACTIVAR_COBRANDO') refrescar() },
  })
  const t = textoReanudar(objetivo, desde, periodoEnCurso)
  return (
    <DialogoMotivo
      titulo={t.titulo}
      texto={(
        <>
          <Typography component="p" sx={{ m: 0 }}>{t.desde}<Box component="strong" sx={{ fontWeight: 700 }}>borrón y cuenta nueva</Box>{t.resto}</Typography>
          <Typography role="note" variant="body2" sx={NOTA}>
            <Box component="strong" sx={{ fontWeight: 700, display: 'block' }}>{t.nota.fuerte}</Box>{t.nota.resto}
          </Typography>
        </>
      )}
      placeholder="Por qué se reanuda"
      etiquetaAccion={titularId ? 'Reanudar e ir a cobrar' : 'Reanudar'}
      cargando={reanudar.isPending}
      error={mensajeDe(reanudar.error)}
      onConfirmar={(m) => reanudar.mutate(m)}
      onCerrar={onCerrar}
    />
  )
}
