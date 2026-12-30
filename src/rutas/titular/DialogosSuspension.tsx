import Box from '@mui/material/Box'
import Typography from '@mui/material/Typography'
import { useMutation, useQueryClient } from '@tanstack/react-query'
import { useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { api } from '../../api/cliente'
import { useAviso } from '../../componentes/Avisos'
import { DialogoMotivo } from '../../componentes/DialogoMotivo'
import { LARGO_MOTIVO, textoReanudar, type PorReanudar, type Reanuda } from '../../lib/reanudar'
import { textoSolicitar, type Objetivo } from '../../lib/suspension'
import { exigir } from '../../sesion/sesion'
import { mensajeDe } from '../configuracion/datos'
import { claveSolicitudes } from '../solicitudes/datos'
import { DialogoReanudarPagado } from './DialogoReanudarPagado'
import { usePorCobrar } from './porCobrar'

/** El TAG o la casa de la solicitud (spec 019): su id, cómo se nombra y su pagado hasta. */
export type ObjetivoSuspension = Objetivo & { id: string; pagadoHasta: string | null }

export const NOTA = { mt: 2, px: 2, py: 1.5, border: 1, borderColor: 'text.primary', borderRadius: 1 } as const

/** La ficha, la unidad, la búsqueda y la bandeja cambian con una solicitud o una reanudación. */
export function useRefrescar() {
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
 * Spec 036 (03 a 05 y 20): "Reanudar el TAG {n}" o "…la casa {clave}". No llama a la API: lleva al cobro con el motivo, y el ticket lo
 * reactiva al confirmarse. `titularId` nulo: no hay a quién cobrarle (tarifa o cuota en $0, casa sin residente activo) y se reactiva desde
 * aquí; solo se ofrece a supervisor y administrador. Con `suspendido.pagadoAlReanudar` el mes en curso ya está pagado y los tres roles lo
 * reactivan desde el diálogo (`DialogoReanudarPagado`).
 */
export function DialogoReanudar({ objetivo, suspendido, periodoEnCurso, titularId, residenteId, tags = null, escolar, onReanudada, onCerrar }: {
  objetivo: ObjetivoSuspension
  suspendido: { desde: string; adeudoPrevio: Reanuda['adeudoPrevio']; pagadoAlReanudar?: string | null }
  periodoEnCurso: string
  titularId: string | null
  /** El titular de la ficha, haya o no algo que cobrarle: con él se relee, y a su cobro se va si el mes ya no está pagado. */
  residenteId: string | null
  /** Los TAGs de la casa; `null` mientras no se sepa cuántos son. */
  tags?: number | null
  escolar?: boolean
  /** Se reactivó con el mes ya pagado: cierra y mueve el foco, porque el botón Reanudar ya no existe. */
  onReanudada: () => void
  onCerrar: () => void
}) {
  // El de cuando se abrió: si la ficha se relee, el diálogo no cambia solo.
  const [mesPagado] = useState(suspendido.pagadoAlReanudar ?? null)
  const navegar = useNavigate()
  const porCobrar = usePorCobrar()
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
      onCerrar()
    },
  })
  const irACobrar = (motivo: string) => {
    const reanudarAlCobrar: PorReanudar = objetivo.tipo === 'tag' ? { tagId: objetivo.id, motivo } : { casa: true, motivo }
    navegar(`/titular/${titularId ?? residenteId}/cobrar`, { state: { ref: porCobrar({ reanudar: reanudarAlCobrar }) } })
  }
  if (mesPagado) return <DialogoReanudarPagado objetivo={objetivo} mes={mesPagado} tags={tags} titularId={residenteId} onIrACobrar={irACobrar} onReanudada={onReanudada} onCerrar={onCerrar} />
  const t = textoReanudar(objetivo, { ...suspendido, pagadoHasta: objetivo.pagadoHasta, periodoEnCurso, escolar, directo: !titularId })
  return (
    <DialogoMotivo
      titulo={t.titulo}
      texto={(
        <>
          <Typography component="p" sx={{ m: 0 }}>{t.fuerte && <Box component="strong" sx={{ fontWeight: 700 }}>{t.fuerte}</Box>} {t.resto}</Typography>
          {t.nota && (
            <Typography role="note" variant="body2" sx={NOTA}>
              <Box component="strong" sx={{ fontWeight: 700 }}>{t.nota.fuerte}</Box> {t.nota.resto}
            </Typography>
          )}
        </>
      )}
      placeholder="Por qué se reanuda"
      maxLength={LARGO_MOTIVO}
      etiquetaAccion={titularId ? 'Ir a cobrar' : 'Reanudar'}
      cargando={reanudar.isPending}
      error={mensajeDe(reanudar.error)}
      onConfirmar={(m) => (titularId ? irACobrar(m) : reanudar.mutate(m))}
      onCerrar={onCerrar}
    />
  )
}
