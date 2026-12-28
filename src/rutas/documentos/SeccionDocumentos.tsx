import Box from '@mui/material/Box'
import Button from '@mui/material/Button'
import { useNavigate } from 'react-router-dom'
import { cobranza } from '../../tema/tokens'
import { SinSaberFacturacion } from '../facturacion/SinSaberFacturacion'
import { Seccion } from '../titular/Seccion'
import type { useDocumentos } from './datos'
import { ListaDeDocumentos } from './ListaDeDocumentos'
import { FALTA, IconoDeEstado, TOCA } from './piezas'

/** Bajo el nombre, en la cabecera de la ficha, para los tres roles. */
export const FaltanDocumentos = () => <Box sx={{ ...FALTA, display: 'flex', alignItems: 'center', gap: 1 }}><IconoDeEstado listo={false} />Faltan documentos</Box>

/** Frames 19 y 20. */
export function SeccionDocumentos({ titularId, nombre, documentos: { q, vigente: d, fallo, poner, releer }, rol, zona, activo }: {
  titularId: string; nombre: string; documentos: ReturnType<typeof useDocumentos>; rol: string | undefined; zona: string | undefined; activo: boolean
}) {
  const navegar = useNavigate()
  if (fallo) return <SinSaberFacturacion titulo="No se pudieron abrir los documentos" texto="Lo demás de la ficha está al día." onReintentar={q.refetch} />
  if (!d || (d.documentos.length === 0 && (!activo || d.requeridos.length === 0))) return null
  return (
    <Seccion id="sec-documentos" titulo="Documentos" accion={!activo ? undefined : d.faltan.length > 0
      ? <Button variant="text" size="small" aria-label="Completar los documentos" onClick={() => void navegar(`/titular/${titularId}/documentos`)} sx={TOCA}>Completar</Button>
      : <Box component="span" sx={{ color: cobranza.ok.ink, fontWeight: 600, fontSize: 14 }}>Completos</Box>}>
      <ListaDeDocumentos titularId={titularId} nombre={nombre} d={activo ? d : { ...d, requeridos: [], faltan: [] }} rol={rol} zona={zona} activo={activo} enFicha onLista={poner} onReleer={releer} />
    </Seccion>
  )
}
