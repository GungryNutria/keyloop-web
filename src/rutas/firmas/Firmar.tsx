import CheckCircleIcon from '@mui/icons-material/CheckCircleOutlined'
import Box from '@mui/material/Box'
import Button from '@mui/material/Button'
import Dialog from '@mui/material/Dialog'
import DialogActions from '@mui/material/DialogActions'
import DialogContent from '@mui/material/DialogContent'
import Typography from '@mui/material/Typography'
import { useQueryClient } from '@tanstack/react-query'
import { useCallback, useEffect, useId, useRef, useState, type ReactNode } from 'react'
import { ErrorDeApi } from '../../api/errores'
import { Cargando, ErrorConReintento } from '../../componentes/Estados'
import { useBloqueoDeSalida } from '../../componentes/SalidaDelAlta'
import { pieDeFormulario, TituloDeDialogo } from '../../componentes/TituloDeDialogo'
import { crearCandado } from '../../lib/candado'
import { formatoFechaHora } from '../../lib/formato'
import { cobranza, colores } from '../../tema/tokens'
import { mensajeDe } from '../configuracion/datos'
import { idDe, leerLista, type Persona } from '../documentos/datos'
import { AvisoDeError, Dato, TOCA } from '../documentos/piezas'
import type { ListaDeDocumentos } from '../documentos/textos'
import { firmar, useTextoFirma } from './datos'
import { PantallaDeFirma, PantallaDeLectura } from './pantallas'
import { SIN_DIBUJO, type Dibujo } from './Recuadro'
import { detenido, FIRMA, MUY_CORTA, textoDelDomicilio, type ClaseFirma, type Firma } from './textos'
import { esMuyCorta, paraEnviar } from './trazo'

/** Lo que se mostró ya no es lo de ahora: se lee y se firma otra vez. */
const REABRE: Record<string, string> = {
  DATOS_CAMBIARON: 'Los datos cambiaron mientras se leía. Hay que leerlo y firmarlo otra vez.',
  DOCUMENTO_NO_VIGENTE: 'Hay una versión nueva. Hay que leerla y firmarla.',
  LECTURA_INCOMPLETA: 'Falta texto por leer. Baja hasta el final para poder firmar.',
}

interface Comun {
  persona: Persona
  nombre: string
  atendio: string
  zona: string | undefined
  d: ListaDeDocumentos
  onLista: (d: ListaDeDocumentos) => void
  onReleer: () => void
  /** 503: no hay dónde guardar. Aquí se dice y se queda el trazo; al cerrar, lo dice la pantalla de atrás. */
  onCaido?: () => void
  onCerrar: (clase: ClaseFirma) => void
  onPapel: (clase: ClaseFirma) => void
}

let aperturas = 0

/** Frames 24, 11, 12, 13 y 22: leer y firmar en la caja, a pantalla completa. Se le da el iPad a la persona, así que no hay menú ni datos de la caja. */
export function Firmar({ inicial, ...x }: Comun & { inicial: ClaseFirma }) {
  const [cual, setCual] = useState(() => ({ clase: inicial, apertura: ++aperturas, aviso: null as string | null }))
  const abrir = (clase: ClaseFirma, aviso: string | null = null) => setCual({ clase, aviso, apertura: ++aperturas })
  return <UnaFirma key={cual.apertura} {...x} {...cual} onAbrir={abrir} />
}

function UnaFirma({ persona, nombre, atendio, zona, d, clase, apertura, aviso, onAbrir, onLista, onReleer, onCaido, onCerrar, onPapel }: Comun & {
  clase: ClaseFirma; apertura: number; aviso: string | null; onAbrir: (c: ClaseFirma, aviso?: string) => void
}) {
  const id = useId()
  const clientes = useQueryClient()
  const texto = useTextoFirma(persona, clase, apertura)
  const t = texto.data
  const [fase, setFase] = useState<'leer' | 'firmar'>('leer')
  const [leido, setLeido] = useState(false)
  const alFinal = useCallback(() => setLeido(true), [])
  const [dibujo, setDibujo] = useState<Dibujo>(SIN_DIBUJO)
  const [guardando, setGuardando] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [firmado, setFirmado] = useState<{ en: string | null; yaEstaba: boolean } | null>(null)
  const [saliendo, setSaliendo] = useState(false)
  const candado = useRef(crearCandado())
  const saliendoYa = useRef(false)
  const hayFirma = dibujo.lineas.length > 0

  // --- salir ---
  const { bloqueo, preguntaDelAlta } = useBloqueoDeSalida(() => !firmado && !saliendoYa.current)
  const pregunta = !preguntaDelAlta && (saliendo || (bloqueo.state === 'blocked' && hayFirma && !guardando))
  useEffect(() => {
    // Ya firmado solo se detiene por salir del alta, y eso lo pregunta ella.
    if (bloqueo.state !== 'blocked' || firmado || (hayFirma && !guardando)) return
    // «Atrás» sin nada firmado cierra el texto; mientras se guarda no hace nada.
    bloqueo.reset()
    if (!guardando) onCerrar(clase)
  }, [bloqueo, firmado, hayFirma, guardando, onCerrar, clase])
  const conFirma = hayFirma && !firmado
  useEffect(() => {
    if (!conFirma) return
    const alSalir = (e: BeforeUnloadEvent) => e.preventDefault()
    window.addEventListener('beforeunload', alSalir)
    return () => window.removeEventListener('beforeunload', alSalir)
  }, [conFirma])
  const salir = () => { if (guardando) return; if (conFirma) setSaliendo(true); else onCerrar(clase) }
  const quedarse = () => { setSaliendo(false); if (bloqueo.state === 'blocked') bloqueo.reset() }
  const irse = () => { saliendoYa.current = true; if (bloqueo.state === 'blocked') bloqueo.proceed(); else onCerrar(clase) }

  // --- guardar ---
  /** Los reglamentos de cada tipo de persona pueden llevar la misma versión: el título los distingue. */
  const esLaLeida = (f: Firma) => f.clase === clase && f.version === t?.version && f.titulo === t.titulo
  const listo = (nueva: ListaDeDocumentos | null, yaEstaba = false) => {
    if (nueva) onLista(nueva); else onReleer()
    setFirmado({ en: nueva?.firmas.find((f) => esLaLeida(f))?.firmadoEn ?? null, yaEstaba })
  }
  const alFallar = async (e: unknown) => {
    const codigo = e instanceof ErrorDeApi ? e.error.codigo : ''
    if (codigo === 'YA_FIRMADO') { listo(await leerLista(persona).catch(() => null), true); return }
    if (codigo in REABRE) {
      onReleer()
      void clientes.invalidateQueries({ queryKey: ['titular', idDe(persona)] })
      void clientes.invalidateQueries({ queryKey: ['firma-impreso', idDe(persona)] })
      onAbrir(clase, REABRE[codigo])
      return
    }
    if (codigo === 'TRAZO_INVALIDO') { setError(MUY_CORTA); return }
    if (codigo === 'ALMACEN_NO_DISPONIBLE') { onCaido?.(); setError('No se guardó la firma. Reintenta.'); return }
    if (e instanceof ErrorDeApi && e.estado > 0 && e.estado < 500) { onReleer(); setError(`No se guardó la firma. ${mensajeDe(e)}`); return }
    // Se perdió la respuesta: pudo guardarse. Solo consta si la lista trae la firma de lo que se leyó; si no está, la API puede seguir generando el
    // PDF. Reintentar manda lo mismo y no lo firma dos veces.
    const nueva = await leerLista(persona).catch(() => null)
    if (nueva?.firmas.some((f) => esLaLeida(f))) { listo(nueva); return }
    setError('No sabemos si se guardó la firma. Reintenta: no se guarda dos veces.')
  }
  const guardar = async () => {
    if (!t || !dibujo.hoja || !hayFirma || !candado.current.tomar()) return
    setError(null)
    if (esMuyCorta(dibujo.lineas, dibujo.hoja)) { setError(MUY_CORTA); candado.current.soltar(); return }
    setGuardando(true)
    try { listo(await firmar(persona, { clase, version: t.version, huella: t.huella, huellaImpreso: t.huellaImpreso, leidoCompleto: leido, trazo: paraEnviar(dibujo.lineas, dibujo.hoja) })) }
    catch (e) { await alFallar(e) }
    finally { setGuardando(false); candado.current.soltar() }
  }

  const enAlta = persona.altaId !== undefined
  const volver = enAlta ? 'Volver a Firmas' : 'Volver a Documentos'
  const titulo = t?.titulo ?? FIRMA[clase].corto
  const sigue = d.firmasPendientes.find((p) => p.clase !== clase && !detenido(p))
  const enLaBarra = (onClick: () => void, texto: string) => <Button variant="outlined" disabled={guardando} onClick={onClick} sx={{ ...TOCA, color: '#fff', borderColor: '#fff', flexShrink: 0, '&.Mui-disabled': { color: 'rgba(255,255,255,.6)', borderColor: 'rgba(255,255,255,.4)' } }}>{texto}</Button>

  let cuerpo: ReactNode
  if (firmado) {
    cuerpo = (
      <Box sx={{ flex: 1, overflowY: 'auto', display: 'grid', placeItems: 'center', p: 4 }}>
        <Box sx={{ bgcolor: 'background.paper', border: 1, borderColor: 'hairline', borderRadius: 1.5, p: { xs: 5, sm: 9 }, width: '100%', maxWidth: 520, boxSizing: 'border-box', display: 'grid', gap: 2, textAlign: 'center' }}>
          <CheckCircleIcon aria-hidden="true" sx={{ color: cobranza.ok.ink, fontSize: 60, justifySelf: 'center' }} />
          <Typography component="h3" tabIndex={-1} ref={(e: HTMLElement | null) => e?.focus()} sx={{ fontSize: 24, fontWeight: 700, outline: 'none' }}>{firmado.yaEstaba ? 'Ya estaba firmado' : 'Firmado'}</Typography>
          <Box sx={{ mb: 2 }}>
            <Box sx={{ overflowWrap: 'anywhere' }}>{t?.impreso.nombre ?? nombre}{firmado.en && ` · ${formatoFechaHora(firmado.en, zona)}`}</Box>
            <div>{firmado.yaEstaba ? 'No se guardó otra firma: vale la que ya tenía.' : enAlta ? 'Pasa a su ficha al confirmar el alta.' : 'El PDF firmado ya está en su ficha.'}</div>
          </Box>
          {sigue && <Button variant="contained" onClick={() => onAbrir(sigue.clase)} sx={{ minHeight: 52 }}>Seguir con {FIRMA[sigue.clase].el}</Button>}
          <Button variant={sigue ? 'outlined' : 'contained'} onClick={() => onCerrar(clase)} sx={{ minHeight: sigue ? 44 : 52 }}>{volver}</Button>
        </Box>
      </Box>
    )
  } else if (!t) {
    // Lo que rechaza la API no se arregla reintentando: se dice y se regresa a la lista, ya releída.
    const rechazo = texto.error instanceof ErrorDeApi && texto.error.estado > 0 && texto.error.estado < 500
    cuerpo = (
      <Box sx={{ p: { xs: 4, md: 6 }, display: 'grid', gap: 3, justifyItems: 'start' }}>
        {rechazo ? <>
          <AvisoDeError titulo={`No se puede abrir ${FIRMA[clase].el}.`}>{mensajeDe(texto.error)}</AvisoDeError>
          <Button variant="contained" onClick={() => { onReleer(); onCerrar(clase) }} sx={TOCA}>{volver}</Button>
        </> : texto.error && !texto.isFetching ? <ErrorConReintento error={texto.error} onReintentar={() => void texto.refetch()} /> : <Cargando />}
      </Box>
    )
  } else if (fase === 'leer') {
    cuerpo = <PantallaDeLectura texto={t} aviso={aviso} leido={leido} onFinal={alFinal} onFirmar={() => { setError(null); setFase('firmar') }} otra={<Button variant="text" onClick={() => onPapel(clase)} sx={TOCA}>Firmar en papel</Button>} />
  } else {
    cuerpo = <PantallaDeFirma clase={clase} dibujo={dibujo} onDibujo={setDibujo} error={error} onSinError={() => setError(null)} guardando={guardando} onGuardar={() => void guardar()} datos={<>
      <Dato k="Nombre completo">{t.impreso.nombre}</Dato>
      <Dato k="Domicilio">{textoDelDomicilio(t.impreso.domicilio)}</Dato>
      <Dato k="Atendió">{atendio}</Dato>
      <Box sx={{ color: 'text.secondary' }}>La fecha y la hora se ponen al firmar.</Box>
    </>} />
  }
  const firmando = fase === 'firmar' && !firmado
  return (
    <>
      <Dialog open fullScreen transitionDuration={0} aria-labelledby={id} onClose={salir} slotProps={{ paper: { sx: { bgcolor: 'background.default', overflow: 'hidden' } } }}>
        <Box sx={{ bgcolor: colores.rail, color: '#fff', display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 3, px: 4, py: 1, minHeight: 56, boxSizing: 'border-box', flexShrink: 0 }}>
          <Typography id={id} component="h2" sx={{ fontWeight: 700, fontSize: 17, lineHeight: 1.25 }}>{firmando ? `Firma del ${titulo.toLowerCase()}` : titulo}</Typography>
          {!firmado && (firmando ? enLaBarra(() => setFase('leer'), 'Volver a leer') : enLaBarra(salir, 'Cancelar'))}
        </Box>
        {cuerpo}
      </Dialog>
      {(firmado || (hayFirma && !guardando)) && preguntaDelAlta?.(firmado ? undefined : 'La firma que está puesta se borra.')}
      {pregunta && (
        <Dialog open aria-labelledby={`${id}-salir`} onClose={quedarse}>
          <TituloDeDialogo id={`${id}-salir`} onCerrar={quedarse}>¿Salir sin firmar?</TituloDeDialogo>
          <DialogContent>Se borra la firma que está puesta.</DialogContent>
          <DialogActions sx={{ ...pieDeFormulario, '& .MuiButton-root': TOCA }}>
            <Button variant="outlined" color="error" onClick={irse}>Salir sin firmar</Button>
            <Button variant="contained" autoFocus onClick={quedarse}>Seguir aquí</Button>
          </DialogActions>
        </Dialog>
      )}
    </>
  )
}
