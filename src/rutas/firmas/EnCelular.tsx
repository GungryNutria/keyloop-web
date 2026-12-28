import RadioButtonUncheckedIcon from '@mui/icons-material/RadioButtonUnchecked'
import Box from '@mui/material/Box'
import Button from '@mui/material/Button'
import Dialog from '@mui/material/Dialog'
import DialogActions from '@mui/material/DialogActions'
import DialogContent from '@mui/material/DialogContent'
import qrcode from 'qrcode-generator'
import { useEffect, useId, useMemo, useRef, useState } from 'react'
import { useAviso } from '../../componentes/Avisos'
import { pieDeFormulario, TituloDeDialogo, useDialogoCompleto } from '../../componentes/TituloDeDialogo'
import { crearCandado } from '../../lib/candado'
import { cobranza } from '../../tema/tokens'
import { mensajeDe } from '../configuracion/datos'
import { leerDocumentos } from '../documentos/datos'
import { AvisoDeError, FALTA, IconoDeEstado, TOCA } from '../documentos/piezas'
import type { ListaDeDocumentos } from '../documentos/textos'
import { cancelarEnlace, crearEnlace, type Enlace } from './datos'
import { DatosPorConfirmar } from './DatosImpresos'
import { enLista, FIRMA, type ClaseFirma } from './textos'

/** Cada cuánto se pregunta cómo va, solo con el QR a la vista. */
export const CADA_MS = 4_000

/** El QR se dibuja aquí mismo: el código no se manda a ningún otro lado. */
function Qr({ texto }: { texto: string }) {
  const { lado, camino } = useMemo(() => {
    const q = qrcode(0, 'M')
    q.addData(texto)
    q.make()
    const n = q.getModuleCount()
    let d = ''
    for (let f = 0; f < n; f++) for (let c = 0; c < n; c++) if (q.isDark(f, c)) d += `M${c + 4} ${f + 4}h1v1h-1z`
    // Cuatro cuadros en blanco alrededor: sin ellos muchas cámaras no lo leen.
    return { lado: n + 8, camino: d }
  }, [texto])
  return (
    <Box component="svg" role="img" aria-label="Código para firmar en el celular" viewBox={`0 0 ${lado} ${lado}`} shapeRendering="crispEdges" sx={{ width: 258, height: 258, maxWidth: '100%', bgcolor: '#fff', border: 1, borderColor: 'hairline', borderRadius: 1.5, display: 'block' }}>
      <path d={camino} fill="#000" />
    </Box>
  )
}

/**
 * Lo que dice la lista del código `enlaceId`, o nada si es nulo: cada `CADA_MS`, y en el momento al regresar a la pestaña. Escondida no pregunta. Al
 * cambiar de código, la respuesta que venía en camino es del anterior y se tira.
 */
function useSondeo(titularId: string, enlaceId: string | null, alLeer: (d: ListaDeDocumentos) => void) {
  const ultimo = useRef(alLeer)
  useEffect(() => { ultimo.current = alLeer })
  useEffect(() => {
    if (!enlaceId) return
    let sigue = true
    let turno = 0
    let reloj: ReturnType<typeof setTimeout> | undefined
    const preguntar = async (n: number) => {
      const d = await leerDocumentos(titularId).catch(() => null)
      // Sin red se vuelve a preguntar; el que ya no es su turno, no.
      if (!sigue || n !== turno) return
      if (d) ultimo.current(d)
      programar()
    }
    const programar = (espera = CADA_MS) => {
      clearTimeout(reloj)
      const n = ++turno
      if (document.visibilityState !== 'hidden') reloj = setTimeout(() => void preguntar(n), espera)
    }
    const alCambiar = () => programar(0)
    programar()
    document.addEventListener('visibilitychange', alCambiar)
    return () => { sigue = false; clearTimeout(reloj); document.removeEventListener('visibilitychange', alCambiar) }
  }, [titularId, enlaceId])
}

/** Frame 14: confirmar los datos con la persona, crear el código y seguir cómo va. Un solo código para todo lo que se puede firmar. */
export function EnCelular({ titularId, clase, d, onLista, onReleer, onCerrar }: {
  titularId: string; /** Uno de los que se pueden firmar. */ clase: ClaseFirma; d: ListaDeDocumentos
  onLista: (d: ListaDeDocumentos) => void; onReleer: () => void; onCerrar: () => void
}) {
  const id = useId()
  const avisar = useAviso()
  // El código solo vive aquí: al cerrar ya no se puede volver a enseñar.
  const [enlace, setEnlace] = useState<Enlace | null>(null)
  const [visto, setVisto] = useState<ListaDeDocumentos | null>(null)
  const [confirmable, setConfirmable] = useState(false)
  const [ocupado, setOcupado] = useState<'crear' | 'cancelar' | null>(null)
  const [error, setError] = useState<{ titulo: string; texto: string } | null>(null)
  const candado = useRef(crearCandado())
  const [ahora, setAhora] = useState(0)
  useEffect(() => {
    if (!enlace) return
    const t = setInterval(() => setAhora(performance.now()), 5_000)
    return () => clearInterval(t)
  }, [enlace])

  /** El título distingue el reglamento de cada tipo de persona: el que firmó cuando era de otro no cuenta. */
  const firmado = (x: Enlace['documentos'][number]) => !!visto?.firmas.some((f) => f.clase === x.clase && f.titulo === x.titulo && f.alCorriente)
  const listo = !!enlace && enlace.documentos.every(firmado)
  const minutos = enlace ? Math.ceil((enlace.venceA - Math.max(ahora, enlace.creadoA)) / 60_000) : 0
  // `null`: sigue vivo.
  const acabado = !enlace ? null : listo ? 'listo' : minutos <= 0 ? 'vencido' : visto && visto.enlaceFirma?.id !== enlace.id ? 'muerto' : null
  // Mientras se crea o se cancela no se pregunta: la lista ya puede traer el nuevo antes de que aquí se sepa cuál es.
  useSondeo(titularId, enlace && acabado === null && !ocupado ? enlace.id : null, (nueva) => { setVisto(nueva); onLista(nueva) })

  const hacer = async (que: 'crear' | 'cancelar', accion: () => Promise<void>) => {
    if (!candado.current.tomar()) return
    setError(null)
    setOcupado(que)
    try { await accion() } catch (e) {
      setError(que === 'crear' ? { titulo: 'No se pudo crear el código.', texto: mensajeDe(e) ?? '' } : { titulo: 'No se pudo cancelar.', texto: 'El código todavía sirve. Reintenta.' })
      onReleer()
    } finally { setOcupado(null); candado.current.soltar() }
  }
  const crear = () => void hacer('crear', async () => { const nuevo = await crearEnlace(titularId); setVisto(null); setAhora(nuevo.creadoA); setEnlace(nuevo) })
  const cancelar = () => void hacer('cancelar', async () => { await cancelarEnlace(titularId); avisar('Código cancelado'); onReleer(); onCerrar() })
  const cerrar = () => { if (ocupado) return; if (enlace) onReleer(); onCerrar() }

  const nuevo = <Button variant={acabado ? 'contained' : 'outlined'} loading={ocupado === 'crear'} disabled={!!ocupado} onClick={crear}>Código nuevo</Button>
  const quitar = <Button variant="outlined" color="error" loading={ocupado === 'cancelar'} disabled={!!ocupado} onClick={cancelar} sx={{ mr: { sm: 'auto' }, gridColumn: '1 / -1' }}>Cancelar código</Button>
  return (
    <Dialog open fullWidth fullScreen={useDialogoCompleto()} aria-labelledby={id} onClose={cerrar} slotProps={{ paper: { sx: { maxWidth: { sm: 680 } } } }}>
      <TituloDeDialogo id={id} onCerrar={cerrar}>Firmar en su celular</TituloDeDialogo>
      {/* En un celular se desplaza y adentro no hay botones: con el foco se puede bajar con el teclado. */}
      <DialogContent tabIndex={enlace ? 0 : undefined} sx={{ display: 'grid', gridTemplateColumns: 'minmax(0, 1fr)', alignContent: 'start', gap: 3 }}>
        {!enlace ? <>
          <DatosPorConfirmar titularId={titularId} clase={clase} titulo="Confirma estos datos con la persona: salen impresos y en su celular no se ven." onSabidos={setConfirmable} />
          {d.enlaceFirma && <Box role="note" sx={FALTA}>Ya hay un código. Al crear otro, ese deja de servir.</Box>}
        </> : acabado === 'listo' ? <Box role="status" sx={{ display: 'flex', alignItems: 'center', gap: 1, fontWeight: 600, color: cobranza.ok.ink }}><IconoDeEstado listo />Listo: ya firmó todo.</Box> : (
          <Box sx={{ display: 'grid', gridTemplateColumns: { xs: 'minmax(0, 1fr)', sm: acabado ? 'minmax(0, 1fr)' : '258px minmax(0, 1fr)' }, gap: 5, justifyItems: { xs: 'center', sm: 'stretch' }, alignItems: 'center' }}>
            {!acabado && <Qr texto={`${window.location.origin}/firma#${enlace.token}`} />}
            <Box sx={{ width: '100%', display: 'grid', gap: 3 }}>
              {!acabado && (
                <Box component="ol" sx={{ m: 0, pl: 5, display: 'grid', gap: 2 }}>
                  <li>Pídele que abra la cámara de su celular y apunte aquí.</li>
                  <li>En su celular lee y firma {enLista(enlace.documentos.map((x) => (x.clase === 'aviso_privacidad' ? 'el aviso' : 'el reglamento')))}.</li>
                  <li>Aquí aparece en cuanto termine.</li>
                </Box>
              )}
              <Box role="status" sx={{ display: 'grid', gap: 1 }}>
                {enlace.documentos.map((x) => (firmado(x)
                  ? <Box key={x.clase} sx={{ display: 'flex', alignItems: 'center', gap: 1, color: cobranza.ok.ink, fontWeight: 600 }}><IconoDeEstado listo />{FIRMA[x.clase].corto}, firmado</Box>
                  : <Box key={x.clase} sx={{ display: 'flex', alignItems: 'center', gap: 1, ...FALTA }}><RadioButtonUncheckedIcon aria-hidden="true" sx={{ fontSize: 22 }} />{FIRMA[x.clase].corto}, {acabado ? 'sin firmar' : 'esperando la firma…'}</Box>))}
                {!acabado && visto?.enlaceFirma?.abiertoEn && <div>Ya lo abrió en su celular.</div>}
                {acabado && <strong>{acabado === 'vencido' ? 'Este código ya venció. Pide uno nuevo.' : 'Este código ya no sirve. Pide uno nuevo.'}</strong>}
              </Box>
              {!acabado && <Box sx={{ color: 'text.secondary' }}>{minutos > 1 ? `Vence en ${minutos} min.` : 'Vence en menos de un minuto.'} Si cierras, sigue sirviendo.</Box>}
            </Box>
          </Box>
        )}
        {error && <AvisoDeError titulo={error.titulo}>{error.texto}</AvisoDeError>}
      </DialogContent>
      <DialogActions sx={{ ...pieDeFormulario, '& .MuiButton-root': TOCA, '@media (max-width: 599.95px)': { display: 'grid', gridTemplateColumns: enlace && acabado !== 'listo' ? '1fr 1fr' : '1fr', gap: 2, pt: 3, borderTop: 1, borderColor: 'divider', '& .MuiButton-root': { ...TOCA, m: 0 } } }}>
        {!enlace ? <>
          {d.enlaceFirma && quitar}
          <Button variant="outlined" disabled={!!ocupado} onClick={cerrar}>Cerrar</Button>
          <Button variant="contained" loading={ocupado === 'crear'} disabled={!confirmable || !!ocupado} onClick={crear}>Están bien, crear código</Button>
        </> : acabado === 'listo' ? <Button variant="contained" autoFocus onClick={cerrar}>Cerrar</Button> : <>
          {!acabado && quitar}
          {nuevo}
          <Button variant="outlined" disabled={!!ocupado} onClick={cerrar}>Cerrar</Button>
        </>}
      </DialogActions>
    </Dialog>
  )
}
