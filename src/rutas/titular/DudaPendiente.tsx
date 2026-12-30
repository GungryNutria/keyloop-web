import Box from '@mui/material/Box'
import Button from '@mui/material/Button'
import Typography from '@mui/material/Typography'
import { useMutation, useQueryClient } from '@tanstack/react-query'
import { useEffect, useRef, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { api } from '../../api/cliente'
import { ErrorDeApi } from '../../api/errores'
import { useAlTerminar } from '../../componentes/Avisos'
import { useDeclararSinGuardar } from '../../componentes/DatosSinGuardar'
import { Ruta } from '../../componentes/Ruta'
import { Tecla } from '../../componentes/Tecla'
import { borrarAltaDe, borrarDelHistorial } from '../../lib/altaEnCurso'
import { crearCandado } from '../../lib/candado'
import { formatoMoneda } from '../../lib/formato'
import { etiquetaDeMetodo } from '../../lib/metodoPago'
import { exigir } from '../../sesion/sesion'
import { yaGuardadaEn } from '../alta/documentosDelAlta'
import { VER_AL_TITULAR, YA_SE_GUARDO } from '../alta/reglasDocumentos'
import { TOCA } from '../documentos/piezas'
import { siVencio } from '../preRegistro/datos'
import type { TicketCreado } from './datos'
import { abrirSiLoEsperan, borrarDuda, esperarTicket, estadoDelTicket, guardarDuda, leerDuda, porQueSigue, sigueEnDuda, SIN_SABER, type Duda } from './duda'
import { SalidaEnDuda } from './SalidaEnDuda'

/**
 * SCRUM-76: se regresó a un cobro del que no se supo si se guardó. No se arma otro: solo se reintenta ese mismo envío, con su llave y su cuerpo, o se
 * cancela. `onResuelta`: la API contestó que no se hizo, y por qué; ya se puede cobrar.
 */
export function DudaPendiente({ duda, clave, de, historial, onResuelta }: { duda: Duda; clave: string; de: string; /** La referencia de lo que se cobra. */ historial: string | undefined; onResuelta: (e: ErrorDeApi) => void }) {
  const { envio, nombre, llegada, preRegistro } = duda
  const { titularId, anulaTicketId } = envio.borrador
  const navegar = useNavigate()
  const clientes = useQueryClient()
  const [candado] = useState(crearCandado)
  const cancelando = useRef(false)
  const alTerminar = useAlTerminar()
  const [guardadaEn, setGuardadaEn] = useState<string | null>(null)
  const borrarCaptura = () => {
    if (llegada.alta) borrarAltaDe(clave, historial)
    borrarDelHistorial(clave, historial)
  }
  const olvidar = (llave?: string) => { borrarDuda(clave, de, llave); borrarCaptura() }
  const abrir = (t: TicketCreado) => navegar(`/ticket/${t.id}`, { replace: true, state: estadoDelTicket(t, llegada) })
  // Lo que iba en camino al salir puede contestar aquí: es este mismo ticket, así que se abre.
  const alLlegar = useRef(abrir)
  useEffect(() => { alLlegar.current = abrir })
  useEffect(() => esperarTicket(envio.clave, (t) => alLlegar.current(t)), [envio.clave])
  const reintento = useMutation({
    networkMode: 'always',
    mutationFn: () => exigir(api.POST('/api/v1/tickets', { body: { ...envio.borrador, totalEsperadoCentavos: envio.total }, headers: { 'Idempotency-Key': envio.clave } })).catch(siVencio(preRegistro)),
    onSuccess: (t) => {
      olvidar(envio.clave)
      for (const queryKey of [['titular', titularId], ['busqueda'], ['unidad'], ['ticket', anulaTicketId ?? envio.borrador.sustituyeTicketId]]) void clientes.invalidateQueries({ queryKey })
      if (!abrirSiLoEsperan(envio.clave, t)) alTerminar(() => abrir(t), `El ticket ${t.folio} de ${nombre} se guardó`, { a: `/ticket/${t.id}`, texto: 'Abrir' })
    },
    onError: (e) => {
      candado.soltar()
      if (!(e instanceof ErrorDeApi) || sigueEnDuda(e, true)) return
      const titular = llegada.alta ? yaGuardadaEn(e) : null
      if (titular) { borrarDuda(clave, de); setGuardadaEn(titular); return }
      borrarDuda(clave, de, envio.clave)
      onResuelta(e)
    },
  })
  const reintentar = () => {
    if (!candado.tomar()) return
    // El primer envío pudo contestar tarde que no, y con eso se borró: este puede quedar otra vez sin respuesta.
    guardarDuda(clave, de, duda)
    reintento.mutate()
  }
  const cancelar = () => {
    cancelando.current = true
    navegar(anulaTicketId ? `/ticket/${anulaTicketId}` : titularId ? `/titular/${titularId}` : '/')
  }
  const enDuda = guardadaEn === null
  useDeclararSinGuardar(enDuda ? `No sabemos si el ticket de ${nombre} se guardó. Si sales, revisa sus tickets antes de volver a cobrar.` : null)
  const alCancelar = useRef(cancelar)
  useEffect(() => { alCancelar.current = cancelar })
  useEffect(() => {
    if (!enDuda) return
    const alTeclear = (e: KeyboardEvent) => { if (e.key === 'Escape' && !e.defaultPrevented && !document.querySelector('[role="dialog"]')) { e.preventDefault(); alCancelar.current() } }
    window.addEventListener('keydown', alTeclear)
    return () => window.removeEventListener('keydown', alTeclear)
  }, [enDuda])
  const error = reintento.error instanceof ErrorDeApi ? reintento.error : null
  return (
    <Box sx={{ maxWidth: 640, display: 'grid', gridTemplateColumns: 'minmax(0, 1fr)', gap: 4 }}>
      {/* Si lo que iba en camino al salir contesta después, ya no hay duda guardada: se abre su ticket sin preguntar. */}
      <SalidaEnDuda activa={enDuda} enviando={reintento.isPending} nombre={nombre} pasa={() => leerDuda(clave, de)?.envio.clave !== envio.clave}
        // Como dentro del cobro: de un pre-registro (spec 051) solo queda la duda, y no se suelta, porque pudo quedar dado de alta.
        onSalir={() => { if (cancelando.current) olvidar(); else if (preRegistro) borrarCaptura() }} onSeguir={() => { cancelando.current = false }} />
      <Box>
        <Ruta tramos={[{ etiqueta: 'Caja', a: '/' }, ...(titularId ? [{ etiqueta: nombre, a: `/titular/${titularId}` }] : []), { etiqueta: 'Cobro' }]} />
        <Typography variant="h1" component="h1" sx={{ overflowWrap: 'anywhere' }}>{llegada.alta ? `Alta y cobro de ${nombre}` : `Cobro de ${nombre}`}</Typography>
      </Box>
      <Box sx={{ border: 1, borderColor: 'error.main', borderRadius: 1.5, bgcolor: 'background.paper', p: 4, display: 'grid', gap: 3 }}>
        <Box role="alert">{enDuda ? SIN_SABER : YA_SE_GUARDO}</Box>
        {enDuda && <Box sx={{ color: 'text.secondary' }}>Total {formatoMoneda(envio.total)} · {etiquetaDeMetodo(envio.borrador.metodo)}</Box>}
        <Box role="status" sx={{ '&:empty': { display: 'none' } }}>{reintento.isPending ? 'Guardando el ticket…' : error && enDuda ? porQueSigue(error) : ''}</Box>
        <Box sx={{ display: 'flex', flexWrap: 'wrap', gap: 2, '& .MuiButton-root': TOCA }}>
          {enDuda ? (
            <>
              <Button variant="contained" autoFocus loading={reintento.isPending} onClick={reintentar}>Reintentar</Button>
              <Button variant="outlined" onClick={cancelar} sx={{ gap: 2 }}>Cancelar <Tecla>Esc</Tecla></Button>
            </>
          ) : <Button variant="contained" autoFocus onClick={() => { olvidar(); navegar(`/titular/${guardadaEn}`, { replace: true }) }}>{VER_AL_TITULAR}</Button>}
        </Box>
      </Box>
    </Box>
  )
}
