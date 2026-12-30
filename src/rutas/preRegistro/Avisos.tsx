import Box from '@mui/material/Box'
import Button from '@mui/material/Button'
import Dialog from '@mui/material/Dialog'
import DialogActions from '@mui/material/DialogActions'
import DialogContent from '@mui/material/DialogContent'
import { useQueryClient } from '@tanstack/react-query'
import { useCallback, useEffect, useEffectEvent, useId, useRef, useState, type ReactNode } from 'react'
import { useBlocker, type Blocker, type Location } from 'react-router-dom'
import { ContextoSalidaDelAlta, type SalidaDelAlta } from '../../componentes/SalidaDelAlta'
import { pieDeFormulario, TituloDeDialogo } from '../../componentes/TituloDeDialogo'
import { formatoFechaHora } from '../../lib/formato'
import { claveSesion, type SesionVista } from '../../sesion/sesion'
import { colores } from '../../tema/tokens'
import { refDe } from '../alta/altaEnCurso'
import { yaGuardadaEn } from '../alta/documentosDelAlta'
import { leerAlta } from '../documentos/datos'
import { TOCA } from '../documentos/piezas'
import { soltar } from './datos'
import { textoDePerdida, type Perdida } from './textos'

/** Arriba del panel, en todos los pasos menos el Resumen (frame 15). */
export const DelPreRegistro = ({ unidad }: { unidad: string | null }) => (
  <Box role="note" sx={{ borderLeft: 4, borderColor: colores.primary, bgcolor: 'background.paper', borderRadius: 1, px: 3, py: 2, mb: 3 }}>
    <strong>Pre-registro{unidad ? ` de ${unidad}` : ''}, llenado en su celular.</strong> Revisa sus datos en Titular y Vehículos. Ahí también van la nota y la factura.
  </Box>
)

/** Se detiene todo: aquí ya no se guarda ni se cobra. Lo capturado en la caja se queda (`soloDeLaCaja`), por si lo vuelve a tomar. */
export function PerdioElPreRegistro({ perdida, onSalir }: { perdida: Perdida; onSalir: () => void }) {
  const id = useId()
  const { titulo, texto } = textoDePerdida(perdida)
  return (
    <Dialog open aria-labelledby={id}>
      <TituloDeDialogo id={id} onCerrar={onSalir}>{titulo}</TituloDeDialogo>
      <DialogContent>{texto}</DialogContent>
      <DialogActions sx={{ ...pieDeFormulario, '& .MuiButton-root': TOCA }}><Button variant="contained" autoFocus onClick={onSalir}>Volver a Caja</Button></DialogActions>
    </Dialog>
  )
}

/** `liberar` antes de navegar a propósito: ya se guardó, o ya no la tiene, y no se pregunta ni se suelta. */
export function useSalida() {
  const libre = useRef(false)
  const liberar = useCallback(() => { libre.current = true }, [])
  return { libre, liberar }
}

/** Con la sesión vencida o al elegir privada no se pregunta. */
const SIN_PREGUNTAR = ['/entrar', '/privada']
/** El alta y su cobro: entre ellos no se sale, siempre que sea el mismo pre-registro. Sin su referencia es un alta nueva (Alt + N, o la flecha de atrás). */
const DEL_ALTA = ['/alta', '/alta/cobrar']
/** Lo que se espera a que la API diga si sigue vigente antes de preguntar de todos modos. */
const ESPERA_MS = 1_000

interface Salida {
  id: string
  venceEn: string
  zona: string | undefined
  /** Ya venció, ya se dio de alta o no se sabe si se registró (en el cobro lo pregunta `SalidaEnDuda`): ni se pregunta ni se suelta, solo se borra lo guardado. */
  callada: boolean
  onSalir: () => void
}

/**
 * Salir del alta retomada, por donde sea (Cancelar, Esc, el menú, la búsqueda, un atajo o la flecha del navegador), pregunta y la suelta: sigue vigente con el
 * mismo código. Si no se pudo soltar, se sale igual: el mismo usuario la retoma directo y otra caja puede tomarla. `perdido`: ya no lo tiene esta caja; se sale
 * sin preguntar y se queda lo que capturó.
 */
export function AlSalirSuelta({ referencia, libre, perdido, children, ...salida }: Salida & { referencia: string; libre: { readonly current: boolean }; perdido: boolean; children: ReactNode }) {
  const clientes = useQueryClient()
  const deQuien = () => { const s = clientes.getQueryData<SesionVista | null>(claveSesion); return s ? `${s.usuario.id}.${s.privadaActiva?.id}` : null }
  const [alAbrir] = useState(deQuien)
  const [cedida, setCedida] = useState(0)
  const ceder = useCallback(() => { setCedida((n) => n + 1); return () => setCedida((n) => n - 1) }, [])
  // Al cambiar de privada ya se preguntó, y desde la otra no se puede soltar; con otra persona o sin sesión, tampoco.
  const detiene = (a: Location) => !libre.current && !perdido && !SIN_PREGUNTAR.includes(a.pathname) && deQuien() === alAbrir
    && !(DEL_ALTA.includes(a.pathname) && refDe(a.state) === referencia)
  const pregunta = (bloqueo: Blocker, pierde?: string) => <Pregunta {...salida} bloqueo={bloqueo} pierde={pierde} />
  return (
    <ContextoSalidaDelAlta value={{ detiene, yaSale: () => libre.current, ceder, pregunta }}>
      {children}
      {cedida === 0 && <Guardia detiene={detiene} pregunta={pregunta} />}
    </ContextoSalidaDelAlta>
  )
}

function Guardia({ detiene, pregunta }: Pick<SalidaDelAlta, 'detiene' | 'pregunta'>) {
  const bloqueo = useBlocker(({ nextLocation }) => detiene(nextLocation))
  return bloqueo.state === 'blocked' ? pregunta(bloqueo) : null
}

function Pregunta({ id, venceEn, zona, callada, onSalir, bloqueo, pierde }: Salida & { bloqueo: Blocker; pierde?: string }) {
  const titulo = useId()
  const [visible, setVisible] = useState(false)
  const [soltando, setSoltando] = useState(false)
  const yaSalio = useRef(false)
  const irse = () => {
    if (yaSalio.current) return
    yaSalio.current = true
    onSalir()
    bloqueo.proceed?.()
  }
  const alCerrarse = useEffectEvent(irse)
  // Pudo vencer o registrarse con la pantalla abierta: decir que se retoma con el mismo código sería falso. Sin respuesta, se pregunta.
  useEffect(() => {
    if (callada) { alCerrarse(); return }
    let sigue = true
    const espera = setTimeout(() => setVisible(true), ESPERA_MS)
    void leerAlta(id).then((a) => a.vencida, (e: unknown) => yaGuardadaEn(e) !== null).then((cerrado) => {
      if (!sigue) return
      clearTimeout(espera)
      if (cerrado) alCerrarse(); else setVisible(true)
    })
    return () => { sigue = false; clearTimeout(espera) }
  }, [callada, id])
  if (callada || !visible) return null
  const seguir = () => { if (!soltando) bloqueo.reset?.() }
  const salir = () => {
    setSoltando(true)
    void soltar(id).catch(() => {}).then(irse)
  }
  return (
    <Dialog open aria-labelledby={titulo} onClose={seguir}>
      <TituloDeDialogo id={titulo} onCerrar={seguir}>¿Salir del alta?</TituloDeDialogo>
      <DialogContent sx={{ display: 'grid', gap: 2 }}>
        {pierde && <div>{pierde}</div>}
        <div>El pre-registro se queda guardado hasta el {formatoFechaHora(venceEn, zona)}. Se retoma con el mismo código.</div>
        <div>Los TAGs, la nota y la factura se capturan otra vez.</div>
      </DialogContent>
      <DialogActions sx={{ ...pieDeFormulario, '& .MuiButton-root': TOCA }}>
        <Button variant="outlined" disabled={soltando} onClick={seguir}>Seguir aquí</Button>
        <Button variant="contained" loading={soltando} disabled={soltando} onClick={salir}>Salir</Button>
      </DialogActions>
    </Dialog>
  )
}
