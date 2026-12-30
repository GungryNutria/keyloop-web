import CheckCircleIcon from '@mui/icons-material/CheckCircleOutlined'
import Box from '@mui/material/Box'
import Button from '@mui/material/Button'
import Dialog from '@mui/material/Dialog'
import DialogActions from '@mui/material/DialogActions'
import DialogContent from '@mui/material/DialogContent'
import { useEffect, useId, useRef, useState, type ReactNode } from 'react'
import { pieDeFormulario, TituloDeDialogo, useDialogoCompleto } from '../../componentes/TituloDeDialogo'
import { crearCandado } from '../../lib/candado'
import { formatoFechaHora } from '../../lib/formato'
import { imprimirPdf } from '../../lib/impresion'
import { cobranza } from '../../tema/tokens'
import { mensajeDe } from '../configuracion/datos'
import { leerLista, subirFirmado, type Persona } from '../documentos/datos'
import { AvisoDeError, conDedo, FALTA, OTRA_PESTANA, TOCA } from '../documentos/piezas'
import type { ListaDeDocumentos } from '../documentos/textos'
import { useSubida, type Envio } from '../documentos/useSubida'
import { pedirImpresion } from './datos'
import { FIRMA, porQueReimprimir, porSubir, type ClaseFirma, type Pendiente } from './textos'

const Paso = ({ n, hecho, titulo, children }: { n: number; hecho?: boolean; titulo: string; children: ReactNode }) => (
  <Box component="li" sx={{ display: 'grid', gridTemplateColumns: '30px minmax(0, 1fr)', gap: 3, py: 3, borderTop: 1, borderColor: 'hairline' }}>
    {hecho ? <CheckCircleIcon aria-hidden="true" sx={{ color: cobranza.ok.ink, fontSize: 30 }} />
      : <Box aria-hidden="true" sx={{ width: 30, height: 30, borderRadius: '50%', bgcolor: 'primary.main', color: 'primary.contrastText', fontWeight: 700, display: 'grid', placeItems: 'center' }}>{n}</Box>}
    <Box sx={{ display: 'grid', gridTemplateColumns: 'minmax(0, 1fr)', gap: 1, justifyItems: 'start' }}><strong>{titulo}</strong>{children}</Box>
  </Box>
)

/** Frame 25: imprimir, firmar con pluma y subir el firmado. `pendiente`: nulo si mientras tanto quedó firmado. */
export function Papel({ persona, clase, pendiente, zona, onLista, onReleer, onFallo, onCerrar }: {
  persona: Persona; clase: ClaseFirma; pendiente: Pendiente | null; zona: string | undefined
  onLista: (d: ListaDeDocumentos) => void; onReleer: () => void
  /** Al fallar una subida, además de decirlo aquí. */ onFallo?: (e: unknown) => void
  onCerrar: (guardado: boolean) => void
}) {
  const id = useId()
  const t = FIRMA[clase]
  const dedo = conDedo()
  const [imprimiendo, setImprimiendo] = useState(false)
  const [fallo, setFallo] = useState<'imprimir' | 'actualizar' | null>(null)
  const [porque, setPorque] = useState('')
  const candado = useRef(crearCandado())
  // En iPad y celular se imprime desde la otra pestaña: una hoja incrustada solo saca la primera página.
  const [enlace, setEnlace] = useState<string | null>(null)
  useEffect(() => () => { if (enlace) URL.revokeObjectURL(enlace) }, [enlace])

  const subida = useSubida({ etiquetas: { pdf: 'Firmado en PDF', fotos: 'Fotos del firmado' }, onReleer, onListo: (d) => { onLista(d); onCerrar(true) } })
  const vale = !!pendiente && porSubir(pendiente)
  const impresionId = pendiente?.impreso?.id
  const envio = (): Envio => ({ clave: clase, el: `${t.el} firmado`, del: `${t.del} firmado`, mandar: (a, x) => subirFirmado(persona, { impresionId: impresionId! }, a, x).catch((e: unknown) => { onFallo?.(e); throw e }) })

  /** La lista trae el id de esta impresión, que va con lo que se suba. */
  const actualizar = async () => {
    setFallo(null)
    try { onLista(await leerLista(persona)) } catch { setFallo('actualizar') }
  }
  const imprimir = async () => {
    if (!candado.current.tomar()) return
    setFallo(null)
    setImprimiendo(true)
    try {
      const pdf = await pedirImpresion(persona, clase)
      if (dedo) setEnlace(URL.createObjectURL(pdf))
      // Sin esperarla: la impresión ya quedó registrada, y el navegador puede tardar con su cuadro abierto.
      else void imprimirPdf(pdf).catch(() => { setPorque('Revisa la impresora y vuelve a intentar.'); setFallo('imprimir') })
      await actualizar()
    } catch (e) {
      setPorque(mensajeDe(e) ?? '')
      setFallo('imprimir')
      onReleer()
    } finally {
      setImprimiendo(false)
      candado.current.soltar()
    }
  }
  const cerrar = () => { if (!subida.ocupado) onCerrar(false) }

  return (
    <Dialog open fullWidth fullScreen={useDialogoCompleto()} aria-labelledby={id} onClose={cerrar} slotProps={{ paper: { sx: { maxWidth: { sm: 600 } } } }}>
      <TituloDeDialogo id={id} onCerrar={cerrar}>Firmar en papel · {t.corto}</TituloDeDialogo>
      <DialogContent>
        {!pendiente ? <Box role="status" sx={{ py: 3 }}>Este documento ya está firmado. La lista está al día.</Box> : (
          <Box component="ol" sx={{ listStyle: 'none', m: 0, p: 0 }}>
            <Paso n={1} hecho={vale} titulo={`Imprime ${t.el}`}>
              {pendiente.borrador && <Box sx={{ color: 'error.main', fontWeight: 600 }}>Texto de ejemplo</Box>}
              {pendiente.impreso && (vale ? <Box sx={{ color: 'text.secondary' }}>Impreso el {formatoFechaHora(pendiente.impreso.en, zona)}. Usa la última que imprimiste.</Box> : <Box sx={FALTA}>{porQueReimprimir(pendiente)}</Box>)}
              <Button variant={vale ? 'outlined' : 'contained'} loading={imprimiendo} disabled={subida.ocupado} onClick={() => void imprimir()} sx={{ ...TOCA, width: { xs: '100%', sm: 'auto' } }}>{vale ? 'Imprimir otra vez' : 'Imprimir'}</Button>
              {enlace && <>
                <Button variant="contained" component="a" href={enlace} target="_blank" rel="noopener" sx={{ ...TOCA, width: { xs: '100%', sm: 'auto' } }}>Abrir para imprimir</Button>
                <Box sx={{ color: 'text.secondary' }}>{OTRA_PESTANA}</Box>
              </>}
              {fallo === 'imprimir' && <AvisoDeError titulo="No se pudo imprimir.">{porque}</AvisoDeError>}
              {fallo === 'actualizar' && <AvisoDeError titulo="Se mandó a imprimir, pero no se pudo actualizar esta pantalla." accion={<Button variant="outlined" onClick={() => void actualizar()} sx={TOCA}>Actualizar</Button>}>No lo imprimas otra vez.</AvisoDeError>}
            </Paso>
            <Paso n={2} titulo="Que lo firme con pluma"><Box sx={{ color: 'text.secondary' }}>Y que escriba la fecha y la hora. Su nombre y su domicilio ya van impresos.</Box></Paso>
            <Paso n={3} titulo="Sube el firmado">
              <Box sx={{ color: 'text.secondary' }}>{vale ? 'Todas las hojas, en fotos o en un PDF.' : 'Primero imprímelo.'}</Box>
              <Box sx={{ display: 'flex', gap: 2, width: { xs: '100%', sm: 'auto' }, '& .MuiButton-root': { ...TOCA, flex: { xs: 1, sm: 'none' } } }}>
                <Button variant="contained" disabled={!vale || subida.ocupado || imprimiendo} onClick={() => subida.elegir('fotos', envio())}>Tomar fotos</Button>
                <Button variant="outlined" disabled={!vale || subida.ocupado || imprimiendo} onClick={() => subida.elegir('pdf', envio())}>Subir PDF</Button>
              </Box>
              <Box sx={{ width: '100%' }}>{subida.estado(clase)}</Box>
            </Paso>
          </Box>
        )}
        {subida.campos}
      </DialogContent>
      <DialogActions sx={{ ...pieDeFormulario, '& .MuiButton-root': TOCA }}>
        <Button variant="outlined" disabled={subida.ocupado} onClick={cerrar}>{pendiente && persona.altaId === undefined ? 'Terminar después' : 'Cerrar'}</Button>
      </DialogActions>
    </Dialog>
  )
}
