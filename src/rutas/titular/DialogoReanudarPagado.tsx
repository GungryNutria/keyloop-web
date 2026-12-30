import Box from '@mui/material/Box'
import Typography from '@mui/material/Typography'
import { useQueryClient } from '@tanstack/react-query'
import { useState } from 'react'
import { api } from '../../api/cliente'
import type { Cabeceras } from '../../api/sondeo'
import { ErrorDeApi } from '../../api/errores'
import { ErrorDeAccion } from '../../componentes/AccionDirecta'
import { useAviso } from '../../componentes/Avisos'
import { DialogoMotivo } from '../../componentes/DialogoMotivo'
import { useAccionDirecta } from '../../lib/accionDirecta'
import { avisoDeReanudado, faltaPagar, LARGO_MOTIVO, textoReanudar, textoReanudarPagado, yaReactivado, type Reanuda } from '../../lib/reanudar'
import { exigir } from '../../sesion/sesion'
import { mensajeDe } from '../configuracion/datos'
import { NOTA, useRefrescar, type ObjetivoSuspension } from './DialogosSuspension'

interface Leido {
  /** Sigue activo y ya no está suspendido. */
  reactivado: boolean
  pagadoHasta: string | null
  suspendido: { desde: string; adeudoPrevio: Reanuda['adeudoPrevio'] } | null
}
type Resultado =
  | { tipo: 'reanudado' | 'yaEstaba'; pagadoHasta: string | null }
  /** `leido` nulo: no se pudo releer. */
  | { tipo: 'cobrar'; leido: (Leido & { periodoEnCurso: string }) | null }

/**
 * Spec 036, mes en curso ya pagado (docs/diseno/036-mes-pagado): reactiva sin ticket. Lo decide la API; `mes` y `objetivo.pagadoHasta` son
 * los de cuando se abrió. Si resulta que ya no está pagado, el mismo diálogo pasa a llevar al cobro, con el motivo escrito.
 */
export function DialogoReanudarPagado({ objetivo, mes, tags, titularId, onIrACobrar, onReanudada, onCerrar }: {
  objetivo: ObjetivoSuspension
  mes: string
  /** Los TAGs de la casa; `null` mientras no se sepa. */
  tags: number | null
  /** Con su ficha se relee un TAG, y a su cobro se va si hace falta. Nulo solo en una casa sin residente activo. */
  titularId: string | null
  onIrACobrar: (motivo: string) => void
  onReanudada: () => void
  onCerrar: () => void
}) {
  const clientes = useQueryClient()
  const avisar = useAviso()
  const refrescar = useRefrescar()
  // La ficha de atrás se puede releer mientras tanto: los textos y el aviso final hablan de lo que se vio al abrir.
  const [tenia] = useState(objetivo.pagadoHasta)
  const [cobrar, setCobrar] = useState<Extract<Resultado, { tipo: 'cobrar' }> | null>(null)

  const leer = async (headers?: Cabeceras): Promise<Leido & { guardar: () => void }> => {
    if (objetivo.tipo === 'tag') {
      const ficha = await exigir(api.GET('/api/v1/titulares/{id}', { params: { path: { id: titularId! } }, headers }))
      const t = ficha.tags.find((x) => x.id === objetivo.id)
      const suspendido = t?.suspendido?.vigente ? t.suspendido : null
      // Cancelarlo también le quita la suspensión: eso no es haberlo reactivado.
      return { reactivado: t?.estadoAdmin === 'activo' && !suspendido, pagadoHasta: t?.pagadoHasta ?? null, suspendido, guardar: () => clientes.setQueryData(['titular', titularId], ficha) }
    }
    const unidad = await exigir(api.GET('/api/v1/unidades/{id}', { params: { path: { id: objetivo.id } }, headers }))
    const suspendido = unidad.casa?.suspendido?.vigente ? unidad.casa.suspendido : null
    return { reactivado: !!unidad.casa && !suspendido, pagadoHasta: unidad.casa?.pagadoHasta ?? null, suspendido, guardar: () => clientes.setQueryData(['unidad', objetivo.id], unidad) }
  }

  const { enviar, enviando, enDuda, error } = useAccionDirecta<string, Resultado>({
    // `YA_REANUDADO` no va aquí: lo hizo otra caja y este motivo no se guardó.
    yaHecha: [],
    enviar: async (motivo) => {
      const params = { path: { id: objetivo.id } }
      try {
        const pagadoHasta = objetivo.tipo === 'tag'
          ? (await exigir(api.POST('/api/v1/tags/{id}/reanudar', { params, body: { motivo } }))).pagadoHasta
          : (await exigir(api.POST('/api/v1/unidades/{id}/reanudar', { params, body: { motivo } }))).casa?.pagadoHasta ?? null
        return { tipo: 'reanudado', pagadoHasta }
      } catch (e) {
        const codigo = e instanceof ErrorDeApi ? e.error.codigo : null
        if (codigo === 'YA_REANUDADO') return { tipo: 'yaEstaba', pagadoHasta: (await leer().catch(() => null))?.pagadoHasta ?? null }
        if (codigo !== 'REANUDAR_AL_COBRAR' || !titularId) throw e
        const leido = await Promise.all([leer(), exigir(api.GET('/api/v1/configuracion'))]).catch(() => null)
        if (!leido) return { tipo: 'cobrar', leido: null }
        const [l, config] = leido
        if (l.reactivado) return { tipo: 'yaEstaba', pagadoHasta: l.pagadoHasta }
        // La pantalla de atrás se pone al día con lo que ya se leyó, sin pedirlo otra vez.
        l.guardar()
        clientes.setQueryData(['configuracion'], config)
        return { tipo: 'cobrar', leido: { ...l, periodoEnCurso: config.periodoEnCurso } }
      }
    },
    releer: async (cabeceras) => {
      const l = await leer(cabeceras)
      return l.reactivado ? { tipo: 'reanudado', pagadoHasta: l.pagadoHasta } : null
    },
    alTerminar: (r) => {
      if (r.tipo === 'cobrar') { setCobrar(r); return }
      avisar(r.tipo === 'reanudado' ? avisoDeReanudado(objetivo, r.pagadoHasta ?? mes, tenia) : yaReactivado(objetivo, r.pagadoHasta))
      refrescar()
      onReanudada()
    },
  })
  const cerrar = () => {
    // Con la respuesta en duda, o si ya no está pagado, la ficha se relee para que diga lo que de verdad quedó.
    if (enDuda || cobrar) refrescar()
    onCerrar()
  }

  const leido = cobrar?.leido
  const alCobrar = () => {
    const t = textoReanudar(objetivo, {
      desde: leido?.suspendido?.desde ?? mes, adeudoPrevio: leido?.suspendido?.adeudoPrevio ?? null, pagadoHasta: leido?.pagadoHasta ?? null, periodoEnCurso: leido?.periodoEnCurso ?? mes,
    })
    // Sin haber podido releer, no se sabe qué meses se le cobrarían.
    return leido ? t : { ...t, nota: null }
  }
  const t = cobrar ? alCobrar() : textoReanudarPagado(objetivo, mes, tenia, tags)
  return (
    <DialogoMotivo
      titulo={t.titulo}
      texto={(
        <>
          <Typography component="p" sx={{ m: 0 }}><Box component="strong" sx={{ fontWeight: 700 }}>{t.fuerte}</Box> {t.resto}</Typography>
          {t.nota && <Typography role="note" variant="body2" sx={NOTA}><Box component="strong" sx={{ fontWeight: 700 }}>{t.nota.fuerte}</Box> {t.nota.resto}</Typography>}
        </>
      )}
      placeholder="Por qué se reanuda"
      maxLength={LARGO_MOTIVO}
      etiquetaAccion={cobrar ? 'Ir a cobrar' : 'Reanudar'}
      directa={{
        color: 'primary', enviando, textoEnviando: 'Reanudando…', enDuda,
        error: (cobrar || error) && (
          <ErrorDeAccion error={cobrar ?? error} titulo="No se reactivó." detalle={cobrar ? faltaPagar(leido?.periodoEnCurso ?? null) : mensajeDe(error)} noSeRepite="No se reactivará dos veces." />
        ),
      }}
      onConfirmar={(motivo) => {
        if (!cobrar) { enviar(motivo); return }
        refrescar()
        onIrACobrar(motivo)
      }}
      onCerrar={cerrar}
    />
  )
}
