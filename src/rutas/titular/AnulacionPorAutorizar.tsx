import Box from '@mui/material/Box'
import { cobranza } from '../../tema/tokens'
import type { Propuesta } from './datos'

/** Lo que no se cobra hasta que se resuelva la anulación de su ticket. */
export interface PorAutorizar { folio: number; cosas: string[] }

/** De la propuesta: los TAGs y la casa que toca un ticket con una anulación por autorizar, juntos por ticket. */
export function porAutorizar(p: Pick<Propuesta, 'avisos' | 'casaPorAutorizar'>): PorAutorizar[] {
  const porFolio = new Map<number, string[]>()
  const poner = (folio: number, cosa: string) => porFolio.set(folio, [...(porFolio.get(folio) ?? []), cosa])
  if (p.casaPorAutorizar) poner(p.casaPorAutorizar.folio, `La casa ${p.casaPorAutorizar.clave}`)
  for (const a of p.avisos) if (a.motivo === 'ANULACION_PENDIENTE' && a.anulacion) poner(a.anulacion.folio, `El TAG ${a.numero}`)
  return [...porFolio].map(([folio, cosas]) => ({ folio, cosas }))
}

/** Spec 043 (frame 06). */
export const AvisoPorAutorizar = ({ x }: { x: PorAutorizar }) => (
  <Box role="note" sx={{ bgcolor: 'background.paper', border: 1, borderColor: 'hairline', borderLeft: `4px solid ${cobranza.avisar.ink}`, borderRadius: 1.5, px: 3, py: 2 }}>
    <strong>El ticket {x.folio} tiene una anulación por autorizar</strong>
    {x.cosas.map((c) => <div key={c}>{c} no se puede cobrar hasta que se resuelva.</div>)}
  </Box>
)
