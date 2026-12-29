import Box from '@mui/material/Box'
import Button from '@mui/material/Button'
import { useNavigate } from 'react-router-dom'
import { cobranza } from '../../tema/tokens'
import { SinSaberFacturacion } from '../facturacion/SinSaberFacturacion'
import { ListaDeFirmas } from '../firmas/ListaDeFirmas'
import { Seccion } from '../titular/Seccion'
import type { useDocumentos } from './datos'
import { ListaDeDocumentos } from './ListaDeDocumentos'
import { FALTA, IconoDeEstado, TOCA } from './piezas'
import { contenidoDeDocumentos } from './seccion'
import { Renglon } from './Renglon'
import { adicionalesDe, cuantosFaltan, diaDe, nombreDelAdicional, TOPE_ADICIONALES } from './textos'

/** Bajo el nombre, en la cabecera de la ficha, para los tres roles. */
export const FaltanDocumentos = () => <Box sx={{ ...FALTA, display: 'flex', alignItems: 'center', gap: 1 }}><IconoDeEstado listo={false} />Faltan documentos</Box>

/** Frames 19 y 20. */
export function SeccionDocumentos({ titularId, tipo, nombre, documentos: { q, vigente: d, fallo, poner, releer }, rol, zona, activo }: {
  titularId: string; tipo: string; nombre: string; documentos: ReturnType<typeof useDocumentos>; rol: string | undefined; zona: string | undefined; activo: boolean
}) {
  const navegar = useNavigate()
  if (fallo) return <SinSaberFacturacion titulo="No se pudieron abrir los documentos" texto="Lo demás de la ficha está al día." onReintentar={q.refetch} />
  if (!d) return null
  const suyo = contenidoDeDocumentos(d, tipo, rol, activo)
  if (!suyo) return null
  const adicionales = adicionalesDe(suyo)
  const aLaPantalla = () => void navegar(`/titular/${titularId}/documentos`)
  return (
    <Seccion id="sec-documentos" titulo="Documentos" accion={!activo ? undefined : cuantosFaltan(d) > 0
      ? <Button variant="text" size="small" aria-label="Completar los documentos" onClick={aLaPantalla} sx={TOCA}>Completar</Button>
      : (
        <Box sx={{ display: 'flex', alignItems: 'center', gap: 2 }}>
          {suyo.requeridos.length > 0 && <Box component="span" sx={{ color: cobranza.ok.ink, fontWeight: 600, fontSize: 14 }}>Completos</Box>}
          {/* Spec 050 (A4): los adicionales se agregan en la pantalla Documentos (frame 23). */}
          {d.acepta.includes('adicional') && adicionales.length < TOPE_ADICIONALES && <Button variant="text" size="small" aria-label="Agregar un archivo adicional" onClick={aLaPantalla} sx={TOCA}>Agregar archivo</Button>}
        </Box>
      )}>
      <ListaDeDocumentos key={`subir-${titularId}`} titularId={titularId} nombre={nombre} d={suyo} rol={rol} zona={zona} activo={activo} enFicha onLista={poner} onReleer={releer} />
      {adicionales.map((x) => (
        <Renglon key={x.id} nombre={nombreDelAdicional(x)} idFoco={`documento-${x.id}`} titulo={nombreDelAdicional(x)} listo falta={false} enFicha detalle={`Subido el ${diaDe(x.subidoEn, zona)} · ${x.subidoPor.nombre}`} />
      ))}
      <ListaDeFirmas key={`firmar-${titularId}`} titularId={titularId} tipo={tipo} nombre={nombre} d={suyo} rol={rol} zona={zona} activo={activo} enFicha onLista={poner} onReleer={releer} />
    </Seccion>
  )
}
