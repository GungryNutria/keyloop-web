import EditIcon from '@mui/icons-material/Edit'
import QrCode2Icon from '@mui/icons-material/QrCode2'
import UploadFileIcon from '@mui/icons-material/UploadFileOutlined'
import Box from '@mui/material/Box'
import Button from '@mui/material/Button'
import CircularProgress from '@mui/material/CircularProgress'
import Dialog from '@mui/material/Dialog'
import DialogActions from '@mui/material/DialogActions'
import DialogContent from '@mui/material/DialogContent'
import { useEffect, useId, useRef, useState, type ChangeEvent, type ReactNode } from 'react'
import { pieDeFormulario, TituloDeDialogo, useDialogoCompleto } from '../../componentes/TituloDeDialogo'
import type { CatalogoFiscal, DatosFiscales } from './datos'
import { EscanearQr } from './EscanearQr'
import { AvisoFiscal } from './piezas'
import { rfcDelQr } from './qr'
import { RevisarDatos, type Origen } from './RevisarDatos'

const VACIOS: DatosFiscales = { rfc: '', razonSocial: '', regimenFiscal: '', codigoPostal: '', usoCfdi: '', correo: '' }

const FALLAS = {
  pdf: ['No se pudo leer la constancia', 'Usa el PDF que da el SAT, no una foto ni un escaneo. O prueba con el QR.'],
  foto: ['No se encontró el QR', 'Toma la foto de cerca y con buena luz.'],
  ajeno: ['Ese QR no es de una constancia', 'Usa el que viene en la constancia del SAT.'],
  bloqueada: ['La cámara está bloqueada', 'Dale permiso en el navegador, o toma una foto del QR y cárgala.'],
  // El lector se baja al usarse: sin red no llega, y no es culpa del archivo.
  lector: ['No se pudo abrir el lector', 'Revisa la conexión y reintenta, o escribe los datos.'],
} as const
type Falla = keyof typeof FALLAS

type Paso =
  | { en: 'elegir'; falla?: Falla }
  | { en: 'camara' }
  | { en: 'revisar'; origen: Origen; datos: DatosFiscales; regimenes: string[] }

/** Se vacía el campo cada vez: el mismo archivo se puede volver a elegir. */
function tomarArchivo(e: ChangeEvent<HTMLInputElement>): File | undefined {
  const archivo = e.currentTarget.files?.[0]
  e.currentTarget.value = ''
  return archivo
}

const ID_PDF = 'fiscal-opcion-pdf'
const ID_QR = 'fiscal-opcion-qr'
/** Con un solo botón, en el celular va a la derecha y no a todo lo ancho (frame 10). */
const PIE_DE_UNO = { ...pieDeFormulario, '@media (max-width: 599.95px)': { flexDirection: 'row', justifyContent: 'flex-end', pt: 3, borderTop: 1, borderColor: 'divider', '& .MuiButton-root': { width: 'auto' } } } as const

/**
 * Spec 044 (frames 04 a 10): «Datos de facturación», el mismo diálogo para el alta y la ficha. Se llenan con el PDF de la constancia, con su
 * QR o a mano, y nada se guarda hasta que la persona lo revisa y pulsa «Guardar datos». Ni el archivo ni la foto salen del navegador.
 */
export function DialogoFacturacion({ catalogo, inicial, guardando = false, error = null, nota, onGuardar, onCerrar }: {
  catalogo: CatalogoFiscal
  /** Los que ya tiene: abre directo en revisar. */
  inicial: DatosFiscales | null
  guardando?: boolean; error?: unknown
  /** Arriba de todo, qué pasa al guardarlos. */
  nota?: string
  onGuardar: (datos: DatosFiscales) => void; onCerrar: () => void
}) {
  const id = useId()
  const completo = useDialogoCompleto()
  const [paso, setPaso] = useState<Paso>(() => (inicial ? { en: 'revisar', origen: 'mano', datos: inicial, regimenes: [] } : { en: 'elegir' }))
  const [leyendo, setLeyendo] = useState<'pdf' | 'foto' | null>(null)
  const archivoPdf = useRef<HTMLInputElement>(null)
  const archivoFoto = useRef<HTMLInputElement>(null)
  // Lo que termine de leerse después de cerrar no cuenta.
  const abierto = useRef(true)
  const lectura = useRef<AbortController | null>(null)
  useEffect(() => { abierto.current = true; return () => { abierto.current = false; lectura.current?.abort() } }, [])

  const fallar = (falla: Falla) => {
    setPaso({ en: 'elegir', falla })
    setTimeout(() => document.getElementById(falla === 'pdf' ? ID_PDF : ID_QR)?.focus(), 0)
  }
  const cargarPdf = async (archivo: File) => {
    setLeyendo('pdf')
    const control = new AbortController()
    lectura.current = control
    // Rechaza si el módulo no se pudo bajar o si el lector se cayó: ninguna es culpa del archivo.
    const leido = await import('./pdf').then((m) => m.leerPdf(archivo, control.signal)).catch(() => undefined)
    if (!abierto.current) return
    setLeyendo(null)
    if (leido === undefined) return fallar('lector')
    if (!leido) return fallar('pdf')
    const { regimenes, ...datos } = leido
    // Si el catálogo no tiene alguno, no se limita la lista ni se elige por la persona. Con varios, elige ella.
    const todos = regimenes.every((r) => catalogo.regimenes.some((x) => x.clave === r))
    setPaso({ en: 'revisar', origen: 'pdf', datos: { ...VACIOS, ...datos, regimenFiscal: todos && regimenes.length === 1 ? regimenes[0]! : '' }, regimenes: todos ? regimenes : [] })
  }
  const conQr = (texto: string) => {
    const rfc = rfcDelQr(texto)
    if (rfc) setPaso({ en: 'revisar', origen: 'qr', datos: { ...VACIOS, rfc }, regimenes: [] })
    else fallar('ajeno')
  }
  const cargarFoto = async (archivo: File) => {
    setLeyendo('foto')
    const leer = await import('./imagenQr').then((m) => m.leerFoto, () => null)
    const texto = await leer?.(archivo)
    if (!abierto.current) return
    setLeyendo(null)
    if (!leer) return fallar('lector')
    if (texto) conQr(texto)
    else fallar('foto')
  }
  const falla = paso.en === 'elegir' ? paso.falla : undefined
  const forma = `${id}-forma`
  return (
    <Dialog open fullWidth fullScreen={completo} aria-labelledby={id} slotProps={{ paper: { sx: { maxWidth: { sm: paso.en === 'revisar' ? 640 : 520 } } } }}
      // Un clic fuera no tira lo que ya se escribió; Cancelar, Cerrar y Esc sí cierran.
      onClose={(_, razon) => { if (!guardando && !(razon === 'backdropClick' && paso.en === 'revisar')) onCerrar() }}>
      <TituloDeDialogo id={id} onCerrar={onCerrar}>{paso.en === 'camara' ? 'Escanear el QR' : 'Datos de facturación'}</TituloDeDialogo>
      <DialogContent>
        {nota && paso.en !== 'camara' && <Box sx={{ mb: 3 }}><AvisoFiscal tono="azul">{nota}</AvisoFiscal></Box>}
        {paso.en === 'elegir' && (
          <Box sx={{ display: 'grid', gap: 2.5 }}>
            {leyendo ? <Leyendo texto="Leyendo la constancia…" />
              : falla ? <AvisoFiscal tono="rojo" titulo={FALLAS[falla][0]}>{FALLAS[falla][1]}</AvisoFiscal>
              : <Box>¿Cómo los quieres llenar?</Box>}
            <Opcion id={ID_PDF} icono={<UploadFileIcon />} titulo="Cargar la constancia en PDF" texto="Llena casi todo. El archivo no se guarda." apagada={!!leyendo} onClick={() => archivoPdf.current?.click()} />
            <Opcion id={ID_QR} icono={<QrCode2Icon />} titulo="Escanear el QR" texto="Con la cámara o una foto. Llena solo el RFC." apagada={!!leyendo} onClick={() => setPaso({ en: 'camara' })} />
            <Opcion icono={<EditIcon />} titulo="Escribir los datos" texto="A mano, viendo la constancia." apagada={!!leyendo} onClick={() => setPaso({ en: 'revisar', origen: 'mano', datos: VACIOS, regimenes: [] })} />
          </Box>
        )}
        {/* Al elegir una foto se deja de usar la cámara. */}
        {paso.en === 'camara' && (leyendo ? <Leyendo texto="Buscando el QR…" /> : <EscanearQr onTexto={conQr} onFalla={fallar} />)}
        {paso.en === 'revisar' && <RevisarDatos idForma={forma} catalogo={catalogo} inicial={paso.datos} regimenesLeidos={paso.regimenes} origen={paso.origen} error={error} onGuardar={onGuardar} />}
        <input ref={archivoPdf} type="file" hidden accept="application/pdf,.pdf" aria-label="Constancia en PDF" onChange={(e) => { const a = tomarArchivo(e); if (a) void cargarPdf(a) }} />
        <input ref={archivoFoto} type="file" hidden accept="image/*" aria-label="Foto del QR" onChange={(e) => { const a = tomarArchivo(e); if (a) void cargarFoto(a) }} />
      </DialogContent>
      <DialogActions sx={paso.en === 'elegir' ? PIE_DE_UNO : pieDeFormulario}>
        {paso.en === 'camara' && <Button variant="outlined" autoFocus disabled={!!leyendo} onClick={() => archivoFoto.current?.click()}>Usar una foto</Button>}
        <Button variant="outlined" disabled={guardando} onClick={onCerrar}>Cancelar</Button>
        {paso.en === 'revisar' && <Button type="submit" form={forma} variant="contained" loading={guardando}>Guardar datos</Button>}
      </DialogActions>
    </Dialog>
  )
}

const Leyendo = ({ texto }: { texto: string }) => (
  <Box role="status" sx={{ display: 'flex', alignItems: 'center', gap: 2 }}><CircularProgress size={18} aria-hidden="true" />{texto}</Box>
)

function Opcion({ id, icono, titulo, texto, apagada, onClick }: { id?: string; icono: ReactNode; titulo: string; texto: string; apagada: boolean; onClick: () => void }) {
  return (
    <Button id={id} variant="outlined" aria-disabled={apagada || undefined} onClick={() => { if (!apagada) onClick() }}
      sx={{ justifyContent: 'flex-start', textAlign: 'left', gap: 4, px: 4, py: 2.5, height: 'auto', '&[aria-disabled="true"]': { opacity: 0.5, cursor: 'default' }, '& svg': { flexShrink: 0 } }}>
      {icono}
      <span>
        <Box component="span" sx={{ display: 'block', fontWeight: 700 }}>{titulo}</Box>
        <Box component="span" sx={{ display: 'block', fontWeight: 400, color: 'text.secondary' }}>{texto}</Box>
      </span>
    </Button>
  )
}
