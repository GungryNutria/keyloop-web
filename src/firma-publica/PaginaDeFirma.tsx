import CheckCircleIcon from '@mui/icons-material/CheckCircleOutlined'
import ErrorIcon from '@mui/icons-material/Error'
import Box from '@mui/material/Box'
import Button from '@mui/material/Button'
import CircularProgress from '@mui/material/CircularProgress'
import Typography from '@mui/material/Typography'
import { useCallback, useEffect, useRef, useState, type ReactNode } from 'react'
import { crearCandado } from '../lib/candado'
import { AvisoDeError, TOCA } from '../rutas/documentos/piezas'
import { PantallaDeFirma, PantallaDeLectura } from '../rutas/firmas/pantallas'
import { SIN_DIBUJO, type Dibujo } from '../rutas/firmas/Recuadro'
import { FIRMA, MUY_CORTA } from '../rutas/firmas/textos'
import { esMuyCorta, paraEnviar } from '../rutas/firmas/trazo'
import { cobranza, colores } from '../tema/tokens'
import { abrir, firmar, leerTexto, type Clase, type Texto, type Vista } from './api'
import { fallaDe, textoDeEspera, type Falla } from './fallas'

const DATOS = 'El documento llevará tu nombre completo, la fecha y tu domicilio, como están registrados en la caja. Si quieres revisarlos, pídelos ahí.'
const CAMBIO = 'Algo cambió mientras leías. Léelo y fírmalo otra vez.'
/** Lo que genera la API: 32 bytes en base64url. Con otra cosa ni se le pregunta. */
const VALIDO = /^[\w-]{40,64}$/

type Estado =
  | { en: 'abriendo' } | { en: 'sin codigo' } | { en: 'listo' }
  | { en: 'vencido'; /** Se perdió la respuesta de una firma antes de vencer. */ enDuda: boolean }
  | { en: 'no abrio'; falla: Falla }
  | { en: 'firmando'; aviso: string | null }

/**
 * Frames 15 a 18: el cliente lee y firma en su celular lo que le falta, uno tras otro, sin sesión. `codigo` vive solo en la memoria de la página: si se
 * recarga hay que escanear otra vez.
 */
export function PaginaDeFirma({ codigo }: { codigo: string | null }) {
  const sirve = codigo !== null && VALIDO.test(codigo)
  const [estado, setEstado] = useState<Estado>({ en: sirve ? 'abriendo' : 'sin codigo' })
  const [vista, setVista] = useState<Vista | null>(null)
  // Cambia cada vez que se abre: el documento empieza de cero.
  const [vuelta, setVuelta] = useState(0)
  const [firmados, setFirmados] = useState<Clase[]>([])
  const token = codigo ?? ''

  /** `firmado`: el que la API dice que ya estaba; si salió de la lista, no hay nada que leer otra vez. */
  const alAbrir = useCallback((aviso: string | null, firmado: Clase | null = null, enDuda = false) => abrir(token).then(
    (v) => {
      const yaNo = firmado !== null && !v.documentos.some((x) => x.clase === firmado)
      if (yaNo) setFirmados((fs) => [...fs, firmado])
      setVista(v)
      setVuelta((n) => n + 1)
      setEstado({ en: 'firmando', aviso: yaNo ? null : aviso })
    },
    (e: unknown) => { const falla = fallaDe(e); setEstado(falla.tipo === 'vencido' ? { en: 'vencido', enDuda } : { en: 'no abrio', falla }) },
  ), [token])
  const primera = useRef(true)
  useEffect(() => { if (sirve && primera.current) { primera.current = false; void alAbrir(null) } }, [sirve, alAbrir])
  const reabrir = (aviso: string | null, firmado: Clase | null = null, enDuda = false) => { setEstado({ en: 'abriendo' }); void alAbrir(aviso, firmado, enDuda) }

  const documento = vista?.documentos[0]
  let cuerpo: ReactNode
  if (estado.en === 'sin codigo') cuerpo = <Final icono="falta" titulo="Vuelve a escanear el código">Por seguridad, el código no se guarda en tu celular. Está en la pantalla de la caja; si ya no se ve, pide uno nuevo.</Final>
  else if (estado.en === 'vencido') cuerpo = <Final icono="falta" titulo="Este código ya venció"><div>Pide uno nuevo en la caja y vuelve a escanearlo.</div>{estado.enDuda && <div>Pregunta en la caja si tu firma alcanzó a guardarse.</div>}</Final>
  else if (estado.en === 'listo') {
    const cuales = firmados.map((c, i) => (i === 0 ? FIRMA[c].corto : FIRMA[c].corto.toLowerCase())).join(' y ')
    cuerpo = <Final icono="listo" titulo="Listo, ya firmaste"><div>{cuales}.</div><Box sx={{ mt: 3 }}><div>Avísale a la persona de la caja.</div><div>Si quieres una copia, pídela ahí.</div><div>Ya puedes cerrar esta página.</div></Box></Final>
  } else if (estado.en === 'no abrio' && estado.falla.tipo === 'espera') {
    cuerpo = <Espera segundos={estado.falla.segundos} onReintentar={() => reabrir(null)} />
  } else if (estado.en === 'no abrio') {
    cuerpo = <Problema titulo={estado.falla.tipo === 'duda' ? 'No hay conexión.' : 'No se pudo abrir.'} onReintentar={() => reabrir(null)}>{estado.falla.tipo === 'duda' ? 'Revisa tu internet y reintenta.' : 'Reintenta, o firma en la caja.'}</Problema>
  } else if (estado.en === 'abriendo' || !vista || !documento) cuerpo = <Esperando />
  else {
    const total = firmados.length + vista.documentos.length
    cuerpo = (
      <UnDocumento key={`${vuelta}-${documento.clase}`} token={token} clase={documento.clase} titulo={documento.titulo} privada={vista.privada} aviso={estado.aviso}
        para={`Para ${vista.nombre} · Documento ${firmados.length + 1} de ${total}`} onReabrir={reabrir} onVencido={(enDuda) => setEstado({ en: 'vencido', enDuda })}
        onFirmado={(v) => {
          setFirmados([...firmados, documento.clase])
          setVista(v)
          setEstado(v.documentos.length === 0 ? { en: 'listo' } : { en: 'firmando', aviso: null })
        }} />
    )
    return cuerpo
  }
  return <Marco titulo={vista?.privada ?? 'Firma de documentos'}>{cuerpo}</Marco>
}

function UnDocumento({ token, clase, titulo, privada, aviso, para, onReabrir, onVencido, onFirmado }: {
  token: string; clase: Clase; titulo: string; privada: string; aviso: string | null; para: string
  onReabrir: (aviso: string | null, firmado?: Clase | null, enDuda?: boolean) => void; onVencido: (enDuda: boolean) => void; onFirmado: (v: Vista) => void
}) {
  const [texto, setTexto] = useState<Texto | null>(null)
  const [sinTexto, setSinTexto] = useState<Falla | null>(null)
  const [fase, setFase] = useState<'leer' | 'firmar'>('leer')
  const [leido, setLeido] = useState(false)
  const alFinal = useCallback(() => setLeido(true), [])
  const [avisoAlLeer, setAvisoAlLeer] = useState(aviso)
  const [dibujo, setDibujo] = useState<Dibujo>(SIN_DIBUJO)
  const [guardando, setGuardando] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const candado = useRef(crearCandado())
  const enDuda = useRef(false)

  const pedirTexto = useCallback(() => leerTexto(token, clase).then(setTexto, (e: unknown) => { const f = fallaDe(e); if (f.tipo === 'vencido') onVencido(false); else setSinTexto(f) }), [token, clase, onVencido])
  const primera = useRef(true)
  useEffect(() => { if (primera.current) { primera.current = false; void pedirTexto() } }, [pedirTexto])
  const hayFirma = dibujo.lineas.length > 0
  useEffect(() => {
    if (!hayFirma) return
    const alSalir = (e: BeforeUnloadEvent) => e.preventDefault()
    window.addEventListener('beforeunload', alSalir)
    return () => window.removeEventListener('beforeunload', alSalir)
  }, [hayFirma])

  const guardar = async () => {
    if (!texto || !dibujo.hoja || !hayFirma || !candado.current.tomar()) return
    setError(null)
    if (esMuyCorta(dibujo.lineas, dibujo.hoja)) { setError(MUY_CORTA); candado.current.soltar(); return }
    setGuardando(true)
    try {
      onFirmado(await firmar(token, { clase, version: texto.version, huella: texto.huella, leidoCompleto: leido, trazo: paraEnviar(dibujo.lineas, dibujo.hoja) }))
    } catch (e) {
      const f = fallaDe(e)
      if (f.tipo === 'vencido') onVencido(enDuda.current)
      else if (f.tipo === 'cambio') onReabrir(CAMBIO, f.yaFirmado ? clase : null, enDuda.current)
      else if (f.tipo === 'sin leer') { setLeido(false); setAvisoAlLeer('Falta texto por leer. Baja hasta el final para poder firmar.'); setFase('leer') }
      else if (f.tipo === 'espera') setError(`Demasiados intentos. ${textoDeEspera(f.segundos)}`)
      else if (f.tipo === 'duda') { enDuda.current = true; setError('No sabemos si se guardó tu firma. Reintenta: no se guarda dos veces.') }
      else setError(f.texto)
    } finally {
      setGuardando(false)
      candado.current.soltar()
    }
  }

  if (!texto) {
    return (
      <Marco titulo={privada}>
        {!sinTexto ? <Esperando /> : sinTexto.tipo === 'espera' ? <Espera segundos={sinTexto.segundos} onReintentar={() => { setSinTexto(null); void pedirTexto() }} />
          : sinTexto.tipo === 'cambio' ? <Problema titulo="Este documento no se puede firmar ahora." onReintentar={() => onReabrir(null)}>Avísale a la persona de la caja.</Problema>
            : <Problema titulo={sinTexto.tipo === 'duda' ? 'No hay conexión.' : 'No se pudo abrir.'} onReintentar={() => { setSinTexto(null); void pedirTexto() }}>{sinTexto.tipo === 'duda' ? 'Revisa tu internet y reintenta.' : 'Reintenta, o firma en la caja.'}</Problema>}
      </Marco>
    )
  }
  return fase === 'leer' ? (
    <Marco titulo={privada}>
      <PantallaDeLectura texto={texto} encabezado={<Box sx={{ fontSize: 16, mb: 2 }}>{para}</Box>} aviso={avisoAlLeer} leido={leido} onFinal={alFinal} onFirmar={() => { setError(null); setAvisoAlLeer(null); setFase('firmar') }} nota={DATOS} />
    </Marco>
  ) : (
    <Marco titulo={`Firma del ${titulo.toLowerCase()}`} accion={<Button variant="outlined" disabled={guardando} onClick={() => setFase('leer')} sx={{ ...TOCA, color: '#fff', borderColor: '#fff', flexShrink: 0, '&.Mui-disabled': { color: 'rgba(255,255,255,.6)', borderColor: 'rgba(255,255,255,.4)' } }}>Volver a leer</Button>}>
      <PantallaDeFirma clase={clase} dibujo={dibujo} onDibujo={setDibujo} error={error} onSinError={() => setError(null)} guardando={guardando} onGuardar={() => void guardar()} datos={<Box sx={{ color: 'text.secondary' }}>{DATOS}</Box>} />
    </Marco>
  )
}

const Marco = ({ titulo, accion, children }: { titulo: string; accion?: ReactNode; children: ReactNode }) => (
  <Box sx={{ height: '100vh', '@supports (height: 100dvh)': { height: '100dvh' }, display: 'flex', flexDirection: 'column', bgcolor: 'background.default' }}>
    <Box component="header" sx={{ bgcolor: colores.rail, color: '#fff', display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 3, px: 4, py: 1, minHeight: 56, boxSizing: 'border-box', flexShrink: 0, fontWeight: 700, fontSize: 17, lineHeight: 1.25 }}><span>{titulo}</span>{accion}</Box>
    <Box component="main" sx={{ flex: 1, minHeight: 0, display: 'flex', flexDirection: 'column' }}>{children}</Box>
  </Box>
)

const Final = ({ icono, titulo, children }: { icono: 'listo' | 'falta'; titulo: string; children: ReactNode }) => (
  <Box sx={{ flex: 1, overflowY: 'auto', p: 4, pt: 10, textAlign: 'center', display: 'grid', alignContent: 'start', justifyItems: 'center', gap: 2 }}>
    {icono === 'listo' ? <CheckCircleIcon aria-hidden="true" sx={{ color: cobranza.ok.ink, fontSize: 64 }} /> : <ErrorIcon aria-hidden="true" sx={{ color: colores.faltaDato, fontSize: 64 }} />}
    <Typography component="h1" tabIndex={-1} ref={(e: HTMLElement | null) => e?.focus()} sx={{ fontSize: 24, fontWeight: 700, outline: 'none' }}>{titulo}</Typography>
    <Box sx={{ maxWidth: 440 }}>{children}</Box>
  </Box>
)
const Esperando = () => <Box role="status" sx={{ flex: 1, display: 'grid', placeContent: 'center', justifyItems: 'center', gap: 2 }}><CircularProgress aria-hidden="true" />Abriendo…</Box>
const Problema = ({ titulo, onReintentar, children }: { titulo: string; onReintentar: () => void; children: ReactNode }) => (
  <Box sx={{ p: 4 }}><AvisoDeError titulo={titulo} accion={<Button variant="outlined" onClick={onReintentar} sx={TOCA}>Reintentar</Button>}>{children}</AvisoDeError></Box>
)
function Espera({ segundos, onReintentar }: { segundos: number; onReintentar: () => void }) {
  const [ya, setYa] = useState(false)
  useEffect(() => { const t = setTimeout(() => setYa(true), segundos * 1000); return () => clearTimeout(t) }, [segundos])
  return <Final icono="falta" titulo="Demasiados intentos"><div>{textoDeEspera(segundos)}</div><Button variant="contained" disabled={!ya} onClick={onReintentar} sx={{ ...TOCA, mt: 4 }}>Volver a intentar</Button></Final>
}
