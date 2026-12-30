import Box from '@mui/material/Box'
import Button from '@mui/material/Button'
import Typography from '@mui/material/Typography'
import { useState } from 'react'
import { cobranza } from '../../tema/tokens'
import { AvisoDeError, FALTA, TOCA } from '../documentos/piezas'
import type { DocumentosAlta, ListaDeDocumentos } from '../documentos/textos'
import { DatosPorConfirmar } from '../firmas/DatosImpresos'
import { EnCelular } from '../firmas/EnCelular'
import { ListaDeFirmas } from '../firmas/ListaDeFirmas'
import { horaDe, type ClaseFirma } from '../firmas/textos'
import { useSondeo } from '../firmas/useSondeo'

/** Las firmas no se pueden guardar (503) o no se pudo leer el alta (frame 18). */
export const FirmasCaidas = ({ onReintentar }: { onReintentar: () => void }) => (
  <AvisoDeError titulo="Las firmas no se pueden guardar ahora." accion={<Button variant="outlined" onClick={onReintentar} sx={TOCA}>Reintentar</Button>}>
    Sin ellas no se puede dar de alta. Lo que ya se firmó no se pierde. Intenta en unos minutos; si sigue igual, avisa a un administrador.
  </AvisoDeError>
)

/**
 * Spec 050 (F2), paso «Firmas» del alta (docs/diseno/050-f2): el aviso y el reglamento, en la caja, en papel o en su celular, antes de que exista el
 * titular. Todo sale de la lista de la ancla `altaId`: no sabe del formulario del alta. Con `key={altaId}`: si la ancla venció, se cierra lo abierto.
 */
export function PasoFirmas({ altaId, tipo, quien, nombre, atendio, rol, d, vencidas, caido, horas, zona, onLista, onReleer, onReintentar, onCaido, onGuardado, onCorregir }: {
  altaId: string; tipo: string; /** «Residente, propietario» */ quien: string; nombre: string; atendio: string; rol: string | undefined; d: DocumentosAlta
  /** Se habían firmado en la ancla que venció. */ vencidas: readonly ClaseFirma[]
  caido: boolean; /** Cuánto se guarda lo firmado sin terminar el alta. */ horas: number; zona: string | undefined
  /** `onGuardado`: la API volvió a guardar. `onCorregir`: al paso donde se capturan el nombre y la unidad. */
  onLista: (d: DocumentosAlta) => void; onReleer: () => void; onReintentar: () => void; onCaido: () => void; onGuardado: () => void; onCorregir: () => void
}) {
  const persona = { altaId }
  const [enCelular, setEnCelular] = useState(false)
  // Al terminar de firmar ya no hay ninguno, y el diálogo sigue abierto para decirlo.
  const [abiertoCon, setAbiertoCon] = useState<ClaseFirma | null>(null)
  const [guardadas, setGuardadas] = useState(0)
  // Las rutas del alta responden siempre la lista del alta.
  const poner = (x: ListaDeDocumentos) => onLista(x as DocumentosAlta)
  // Con el QR cerrado también se pregunta: si no, Siguiente seguiría apagado aunque ya hubiera firmado. Al guardar algo aquí, la respuesta que venía en
  // camino es de antes y se tira.
  useSondeo(persona, !enCelular && d.enlaceFirma ? `${d.enlaceFirma.id} ${guardadas}` : null, poner, onReleer)

  const faltan = d.firmasPendientes.length
  const firmable = d.firmasPendientes.find((p) => p.faltanDatos.length === 0)?.clase
  return (
    <>
      <Box role="status" sx={{ mt: -2 }}>
        {quien} · {faltan > 0
          ? <Box component="span" sx={FALTA}>{faltan === 1 ? 'Falta 1' : `Faltan ${faltan}`}</Box>
          : <Box component="span" sx={{ color: cobranza.ok.ink, fontWeight: 600 }}>Completas</Box>}
      </Box>
      <Typography sx={{ color: 'text.secondary' }}>Obligatorias para dar de alta. Pasan a su ficha al confirmar el alta; si no se termina, se borran solas en {horas} horas.</Typography>
      {caido && <FirmasCaidas onReintentar={onReintentar} />}
      <Box sx={{ mx: -4, borderBottom: 1, borderColor: 'hairline' }}>
        {firmable && !caido && (
          <Box sx={{ borderTop: 1, borderColor: 'hairline', px: 4, py: 3, display: 'grid', gridTemplateColumns: 'minmax(0, 1fr)', gap: 3 }}>
            <DatosPorConfirmar persona={persona} clase={firmable} titulo="Confirma estos datos con la persona: salen impresos." onCorregir={onCorregir} />
            <Box sx={{ display: 'flex', flexDirection: { xs: 'column', sm: 'row' }, justifyContent: 'space-between', alignItems: { xs: 'stretch', sm: 'center' }, gap: 2 }}>
              <Box sx={{ color: 'text.secondary' }}>
                <div>Firma aquí, o todo junto en su celular. En papel: abre el documento y toca «Firmar en papel».</div>
                {d.enlaceFirma && <Box sx={{ color: 'text.primary' }}>Hay un código que sirve hasta las {horaDe(d.enlaceFirma.venceEn, zona)}. Lo que firme en su celular aparece aquí.</Box>}
              </Box>
              <Button variant="outlined" onClick={() => { setAbiertoCon(firmable); setEnCelular(true) }} sx={{ ...TOCA, flexShrink: 0 }}>Firmar en su celular</Button>
            </Box>
          </Box>
        )}
        <ListaDeFirmas persona={persona} tipo={tipo} nombre={nombre} atendio={atendio} d={d} rol={rol} zona={zona} activo enFicha={false} apagado={caido} vencidas={vencidas}
          onLista={(x) => { setGuardadas((n) => n + 1); onGuardado(); poner(x) }} onReleer={onReleer} onCaido={onCaido} />
      </Box>
      {enCelular && abiertoCon && <EnCelular persona={persona} clase={abiertoCon} d={d} onLista={poner} onReleer={onReleer} onCerrar={() => setEnCelular(false)} onCorregir={onCorregir} />}
    </>
  )
}
