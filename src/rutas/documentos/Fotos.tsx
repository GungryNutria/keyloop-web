import ArrowBackIcon from '@mui/icons-material/ArrowBack'
import ArrowForwardIcon from '@mui/icons-material/ArrowForward'
import Box from '@mui/material/Box'
import Button from '@mui/material/Button'
import CircularProgress from '@mui/material/CircularProgress'
import Dialog from '@mui/material/Dialog'
import DialogActions from '@mui/material/DialogActions'
import DialogContent from '@mui/material/DialogContent'
import IconButton from '@mui/material/IconButton'
import { useEffect, useId, useRef, useState } from 'react'
import { useDeclararSinGuardar } from '../../componentes/DatosSinGuardar'
import { useBloqueoDeSalida } from '../../componentes/SalidaDelAlta'
import { pieDeFormulario, TituloDeDialogo, useDialogoCompleto } from '../../componentes/TituloDeDialogo'
import { colores } from '../../tema/tokens'
import { SelectorDeArchivo, tomar } from './SelectorDeArchivo'
import type { Seguimiento } from './datos'
import { Avance, AvisoDeError, SOLO_LECTOR, TOCA, TOCA_EN_EL_PIE } from './piezas'
import { falloDeSubida, fotoIlegible, tituloDelFallo, DEMASIADAS, MAX_FOTOS, type Fallo, type ListaDeDocumentos } from './textos'
import { useFotos } from './useFotos'

const enfocar = (...ids: string[]) => setTimeout(() => {
  for (const id of ids) { const e = document.getElementById(id) as HTMLButtonElement | null; if (e && !e.disabled) { e.focus(); return } }
}, 0)

/** Frame 09: las fotos de un documento, en el orden en que quedan en el PDF. Nada se manda hasta «Subir». */
export function Fotos<L = ListaDeDocumentos>({ el, del, mandar, iniciales, onCerrar, onSubido, onFallo, falloDe = falloDeSubida }: {
  /** «la INE» */ el: string; /** «de la INE» */ del: string; mandar: (fotos: Blob[], x: Seguimiento) => Promise<L>; iniciales: File[]
  onCerrar: () => void; onSubido: (d: L) => void
  /** No se subió, o se canceló: la lista pudo cambiar. */
  onFallo: () => void
  /** Cómo se explica cada error. */
  falloDe?: typeof falloDeSubida
}) {
  const id = useId()
  const { fotos, agregar, repetir, quitar, mover, marcarMala } = useFotos(iniciales)
  const [avance, setAvance] = useState<number | null>(null)
  const [espera, setEspera] = useState<string | null>(null)
  const [fallo, setFallo] = useState<Fallo | null>(null)
  const [saliendo, setSaliendo] = useState(false)
  const [anuncio, setAnuncio] = useState('')
  const control = useRef<AbortController | null>(null)
  const otra = useRef<HTMLInputElement>(null)
  const repeticion = useRef<HTMLInputElement>(null)
  const porRepetir = useRef<number | null>(null)
  const terminado = useRef(false)
  useEffect(() => () => control.current?.abort(), [])

  const n = fotos.length
  const subiendo = avance !== null
  const mala = fotos.findIndex((f) => f.estado === 'mala')
  const deMas = n > MAX_FOTOS
  const error = deMas ? DEMASIADAS : mala >= 0 ? fotoIlegible(mala + 1, fotos[mala]!.heic) : fallo?.foto === null ? fallo.texto : null

  useDeclararSinGuardar(n > 0 ? `Las fotos ${del} se descartan: no se han subido.` : null)
  // «Atrás» o un enlace: también se pregunta. Al recargar o cerrar, lo pregunta el navegador.
  const { bloqueo, preguntaDelAlta } = useBloqueoDeSalida(() => n > 0 && !terminado.current)
  useEffect(() => {
    if (n === 0) return
    const alSalir = (e: BeforeUnloadEvent) => e.preventDefault()
    window.addEventListener('beforeunload', alSalir)
    return () => window.removeEventListener('beforeunload', alSalir)
  }, [n])
  const cerrar = () => { if (subiendo) return; if (n === 0) onCerrar(); else setSaliendo(true) }
  const quedarse = () => { setSaliendo(false); bloqueo.reset?.() }
  const salir = () => { terminado.current = true; if (bloqueo.state === 'blocked') bloqueo.proceed(); else onCerrar() }

  const subir = async () => {
    if (control.current) return
    const c = new AbortController()
    control.current = c
    setFallo(null)
    setAvance(0)
    try {
      const d = await mandar(fotos.map((f) => f.foto!), { onAvance: setAvance, onEspera: setEspera, senal: c.signal })
      terminado.current = true
      onSubido(d)
    } catch (e) {
      if (!c.signal.aborted) {
        const f = falloDe(e, 'fotos')
        if (f.foto !== null) marcarMala(f.foto)
        setFallo(f)
      }
      onFallo()
    } finally {
      control.current = null
      setAvance(null)
      setEspera(null)
    }
  }
  const alMover = (x: number, i: number, d: -1 | 1) => {
    mover(x, d)
    setAnuncio(`La foto ${i + 1} ahora es la ${i + 1 + d}`)
    // Si llegó a la orilla, ese botón se apaga: el foco pasa al otro.
    enfocar(`${id}-${x}-${d}`, `${id}-${x}-${-d}`)
  }
  const alQuitar = (x: number, i: number) => {
    const vecina = fotos[i + 1] ?? fotos[i - 1]
    quitar(x)
    setFallo(null)
    enfocar(vecina ? `${id}-${vecina.id}-quitar` : `${id}-otra`, `${id}-otra`)
  }
  const sePierden = n === 1 ? 'Se pierde la foto que tomaste.' : `Se pierden las ${n} fotos que tomaste.`
  const cuantas = `${n} ${n === 1 ? 'foto' : 'fotos'}`
  const listas = n > 0 && !deMas && fotos.every((f) => f.estado === 'lista')
  return (
    <>
      <Dialog open fullWidth fullScreen={useDialogoCompleto()} aria-labelledby={id} onClose={cerrar} slotProps={{ paper: { sx: { maxWidth: { sm: 860 } } } }}>
        <TituloDeDialogo id={id} onCerrar={cerrar}>Fotos {del}</TituloDeDialogo>
        <DialogContent sx={{ display: 'grid', gridTemplateColumns: 'minmax(0, 1fr)', alignContent: 'start', gap: 3 }}>
          <div>{n === 0 ? 'No hay fotos. Toma otra para seguir.' : `${cuantas}. Quedan en un solo PDF, en este orden.`}</div>
          <Box role="status" sx={SOLO_LECTOR}>{anuncio}</Box>
          <Box component="ol" sx={{ listStyle: 'none', m: 0, p: 0, display: 'grid', gridTemplateColumns: { xs: 'repeat(2, minmax(0, 1fr))', sm: 'repeat(4, minmax(0, 1fr))' }, gap: 3, '@media (max-width: 319.95px)': { gridTemplateColumns: 'minmax(0, 1fr)' } }}>
            {fotos.map((f, i) => (
              <Box component="li" key={f.id} sx={{ border: f.estado === 'mala' ? 2 : 1, borderColor: f.estado === 'mala' ? 'error.main' : 'hairline', borderRadius: 1.5, overflow: 'hidden', display: 'grid', gridTemplateColumns: 'minmax(0, 1fr)' }}>
                <Box sx={{ position: 'relative', height: 132, bgcolor: '#7F838A', display: 'grid', placeItems: 'center' }}>
                  <Box component="span" aria-hidden="true" sx={{ position: 'absolute', top: 6, left: 6, width: 24, height: 24, borderRadius: '50%', bgcolor: colores.rail, color: '#fff', fontSize: 13, fontWeight: 700, display: 'grid', placeItems: 'center' }}>{i + 1}</Box>
                  {f.miniatura ? <Box component="img" src={f.miniatura} alt={`Foto ${i + 1}`} sx={{ maxWidth: '100%', maxHeight: 132, objectFit: 'contain' }} />
                    : <Box sx={{ color: '#fff', display: 'grid', justifyItems: 'center', gap: 1, fontSize: 14, bgcolor: colores.rail, px: 2, py: 1, borderRadius: 1 }}>{f.estado === 'leyendo' ? <><CircularProgress size={18} color="inherit" aria-hidden="true" />Preparando…</> : 'No se puede leer'}</Box>}
                </Box>
                <Box sx={{ borderTop: 1, borderColor: 'hairline', px: 1 }}>
                  <IconButton id={`${id}-${f.id}--1`} color="primary" aria-label={`Mover la foto ${i + 1} antes`} disabled={subiendo || i === 0} onClick={() => alMover(f.id, i, -1)} sx={{ width: 44, height: 44 }}><ArrowBackIcon aria-hidden="true" fontSize="small" /></IconButton>
                  <IconButton id={`${id}-${f.id}-1`} color="primary" aria-label={`Mover la foto ${i + 1} después`} disabled={subiendo || i === n - 1} onClick={() => alMover(f.id, i, 1)} sx={{ width: 44, height: 44 }}><ArrowForwardIcon aria-hidden="true" fontSize="small" /></IconButton>
                </Box>
                <Box sx={{ borderTop: 1, borderColor: 'hairline', display: 'grid', gridTemplateColumns: '1fr 1fr', '& .MuiButton-root': { ...TOCA, minWidth: 0, px: 1 } }}>
                  <Button variant="text" aria-label={`Repetir la foto ${i + 1}`} disabled={subiendo} onClick={() => { porRepetir.current = f.id; repeticion.current?.click() }}>Repetir</Button>
                  <Button id={`${id}-${f.id}-quitar`} variant="text" color="error" aria-label={`Quitar la foto ${i + 1}`} disabled={subiendo} onClick={() => alQuitar(f.id, i)}>Quitar</Button>
                </Box>
              </Box>
            ))}
          </Box>
          {subiendo ? <Avance que={el} parte={avance} espera={espera} onCancelar={() => control.current?.abort()} />
            : error && <AvisoDeError titulo={fallo && error === fallo.texto ? tituloDelFallo(fallo, el) : undefined}
              accion={fallo?.reintenta && error === fallo.texto && <Button variant="outlined" onClick={() => void subir()} sx={TOCA}>Reintentar</Button>}>{error}</AvisoDeError>}
          <SelectorDeArchivo ref={otra} etiqueta="Más fotos del documento" que="fotos" onElegir={(a) => { setFallo(null); agregar(a) }} />
          <SelectorDeArchivo ref={repeticion} etiqueta="Repetir la foto" que="fotos" una onElegir={(a) => { if (porRepetir.current !== null && a[0]) { setFallo(null); repetir(porRepetir.current, a[0]) } }} />
        </DialogContent>
        <DialogActions sx={{ ...pieDeFormulario, '& .MuiButton-root': TOCA_EN_EL_PIE }}>
          <Button variant="outlined" disabled={subiendo} onClick={cerrar} sx={{ mr: { sm: 'auto' }, display: { xs: 'none', sm: 'inline-flex' } }}>Cancelar</Button>
          <Button id={`${id}-otra`} variant="outlined" disabled={subiendo} onClick={() => tomar(otra)}>Tomar otra</Button>
          <Button variant="contained" autoFocus disabled={subiendo || !listas} onClick={() => void subir()}>Subir {cuantas}</Button>
        </DialogActions>
      </Dialog>
      {preguntaDelAlta?.(n === 0 ? undefined : sePierden)}
      {!preguntaDelAlta && (saliendo || bloqueo.state === 'blocked') && (
        <Dialog open aria-labelledby={`${id}-salir`} onClose={quedarse}>
          <TituloDeDialogo id={`${id}-salir`} onCerrar={quedarse}>¿Salir sin subir?</TituloDeDialogo>
          <DialogContent>{sePierden}</DialogContent>
          <DialogActions sx={{ ...pieDeFormulario, '& .MuiButton-root': TOCA_EN_EL_PIE }}>
            <Button variant="outlined" color="error" onClick={salir}>Salir sin subir</Button>
            <Button variant="contained" autoFocus onClick={quedarse}>Seguir aquí</Button>
          </DialogActions>
        </Dialog>
      )}
    </>
  )
}
