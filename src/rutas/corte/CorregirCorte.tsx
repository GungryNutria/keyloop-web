import Box from '@mui/material/Box'
import Button from '@mui/material/Button'
import CircularProgress from '@mui/material/CircularProgress'
import Dialog from '@mui/material/Dialog'
import DialogActions from '@mui/material/DialogActions'
import DialogContent from '@mui/material/DialogContent'
import FormControlLabel from '@mui/material/FormControlLabel'
import Radio from '@mui/material/Radio'
import RadioGroup from '@mui/material/RadioGroup'
import Typography from '@mui/material/Typography'
import { useEffect, useRef, useState, type ReactNode } from 'react'
import { flushSync } from 'react-dom'
import { useAviso } from '../../componentes/Avisos'
import { Campo } from '../../componentes/Campo'
import { Tecla } from '../../componentes/Tecla'
import { pieDeFormulario, TituloDeDialogo, useDialogoCompleto } from '../../componentes/TituloDeDialogo'
import { crearCandado } from '../../lib/candado'
import { formatoMoneda } from '../../lib/formato'
import { conSigno } from './AnuladosSinAutorizacion'
import { Casilla } from './Casilla'
import type { CierreDia } from './cierre'
import { ConContador } from './ConContador'
import { diaSinAnio, errorAlCorregir, LARGO_MOTIVO, pesosORaya } from './correccion'
import { useCorregirCierre, type CuerpoCorreccion, type VistaDeCorreccion } from './datos'
import { BILLETES, calcularPiezas, cara, filasDe, MONEDAS, nombreDe, piezasDe, piezasEscritas, SIN_CONTAR, sumaDe, TODAS, type Captura, type Denominacion } from './denominaciones'
import { AVISO, MONO } from './Etiquetas'
import { Renglon } from './Renglon'
import { RevisarCorreccion } from './RevisarCorreccion'

const ID_TITULO = 'corrige-titulo'
const ID_MOTIVO = 'corrige-motivo'
const ID_QUITAR = 'corrige-quitar'
const COLUMNAS = { display: 'grid', gridTemplateColumns: '64px 40px 80px 80px', columnGap: 2, alignItems: 'center' } as const
const idDe = (d: Denominacion) => `corrige-${d}`
/** Al cambiar de paso, los botones salen en el mismo lugar: el segundo de un doble clic en «Ver cómo queda» cae en «Guardar corrección», y en «Cambiar», en «Volver». */
const SEGUNDO_CLIC_MS = 600
const ahora = () => performance.now()

interface Errores { sentido?: string; piezas?: ReactNode; motivo?: string; general?: string }
/** Lo que se pidió ver y lo que contestó la API: se guarda exactamente eso. */
interface Revisada { cuerpo: CuerpoCorreccion; motivo: string; vista: VistaDeCorreccion }

/**
 * Spec 057 (diseño, secciones 3 a 5): anota en un corte cerrado el dinero que se movió ese día. Se captura, se revisa cómo quedan este corte y el que
 * sigue, y solo entonces se guarda. Las cifras son de la vista previa de la API.
 */
export function CorregirCorte({ d, privadaId, onCerrar }: { d: CierreDia; privadaId: string | undefined; onCerrar: () => void }) {
  const c = d.cierre!
  const avisar = useAviso()
  const completo = useDialogoCompleto()
  const { enviando, pedirPrevia, guardar, refrescar } = useCorregirCierre(c.id, privadaId)
  const [candado] = useState(crearCandado)
  const [sentido, setSentido] = useState<'quitar' | 'meter' | null>(null)
  const [escrito, setEscrito] = useState<Captura>(SIN_CONTAR)
  const [motivo, setMotivo] = useState('')
  const [errores, setErrores] = useState<Errores>({})
  const [revisada, setRevisada] = useState<Revisada | null>(null)
  const [cambiaron, setCambiaron] = useState(false)
  /** Se mandó y no se sabe si quedó guardada: solo se reintenta lo mismo, con la misma llave, o se cierra. */
  const [enDuda, setEnDuda] = useState(false)
  const reciente = useRef(-SEGUNDO_CLIC_MS)
  const aviso = useRef<HTMLDivElement>(null)

  const quita = sentido === 'quitar'
  const hay = piezasDe(c.saldoDesglose)
  const mueve = piezasEscritas(escrito)
  const total = sumaDe(mueve)
  const deMas = quita ? TODAS.filter((x) => mueve[x] > hay[x]) : []
  const neto = quita ? -total : total

  // Al pasar a la vista previa el foco va a su título, o al aviso de que las cifras cambiaron.
  useEffect(() => {
    if (!revisada) return
    const titulo = document.getElementById(ID_TITULO)
    if (titulo) titulo.tabIndex = -1
    ;(cambiaron ? aviso.current : titulo)?.focus()
  }, [revisada, cambiaron])

  const cerrar = () => {
    if (enviando || ahora() - reciente.current < SEGUNDO_CLIC_MS) return
    // Pudo quedar guardada: que el corte diga lo que hay.
    if (enDuda) void refrescar()
    onCerrar()
  }
  const capturar = (e: Errores = {}) => {
    reciente.current = ahora()
    flushSync(() => { setRevisada(null); setCambiaron(false); setErrores(e) })
    document.getElementById(e.motivo ? ID_MOTIVO : idDe(TODAS.find((x) => mueve[x]) ?? TODAS[0]!))?.focus()
  }

  /** Lo que la API no aceptó. Lo de las piezas y el motivo se corrige en la captura. */
  const rechazo = async (error: unknown, cuerpo: CuerpoCorreccion) => {
    const e = errorAlCorregir(error)
    if (e.tipo === 'general') {
      setErrores({ general: e.mensaje })
      // Rechazada (p. ej. un ajuste pendiente): que el corte de atrás diga lo que hay.
      if (!e.duda) void refrescar()
      return e
    }
    await refrescar()
    if (e.tipo === 'motivo') capturar({ motivo: e.mensaje })
    if (e.tipo === 'piezas') {
      capturar({
        piezas: e.maximoCentavos === undefined ? e.mensaje
          : <>No se puede quitar {formatoMoneda(Math.abs(cuerpo.correccionCentavos))}: ese dinero ya se usó después. Lo más que se puede quitar es <b>{formatoMoneda(e.maximoCentavos)}</b>.</>,
      })
    }
    return e
  }

  const ver = async (cuerpo: CuerpoCorreccion, conMotivo: string, porCambio = false) => {
    try {
      const vista = await pedirPrevia(cuerpo)
      reciente.current = ahora()
      // Pintado antes de soltar el candado: otro clic ya no pide la vista previa otra vez.
      flushSync(() => { setErrores({}); setCambiaron(porCambio); setRevisada({ cuerpo, motivo: conMotivo, vista }) })
    } catch (error) {
      await rechazo(error, cuerpo)
    }
  }

  const revisar = async () => {
    const e: Errores = {}
    if (!sentido) e.sentido = 'Elige si el dinero salió o entró.'
    else if (!total) e.piezas = 'Escribe cuántos billetes o monedas se movieron.'
    if (!motivo.trim()) e.motivo = 'Escribe el motivo de la corrección.'
    setErrores(e)
    const foco = e.sentido ? ID_QUITAR : deMas[0] ? idDe(deMas[0]) : e.piezas ? idDe(TODAS.find((x) => !quita || hay[x] > 0) ?? TODAS[0]!) : e.motivo ? ID_MOTIVO : null
    if (foco) {
      document.getElementById(foco)?.focus()
      return
    }
    if (!candado.tomar()) return
    await ver({ correccionCentavos: neto, desglose: filasDe(calcularPiezas((x) => (quita ? -mueve[x] : mueve[x]))) }, motivo.trim())
    candado.soltar()
  }

  const confirmar = async () => {
    if (!revisada || ahora() - reciente.current < SEGUNDO_CLIC_MS || !candado.tomar()) return
    const { cuerpo, vista } = revisada
    try {
      const r = await guardar({ ...cuerpo, motivo: revisada.motivo, versionVista: vista.version, siguienteVista: vista.siguienteVista })
      avisar(`Corte corregido. Saldo a continuar: ${pesosORaya(r.cierre?.saldoAContinuarCentavos ?? vista.este.despues.saldoAContinuarCentavos)}.`)
      onCerrar()
    } catch (error) {
      const e = await rechazo(error, cuerpo)
      setEnDuda(e.tipo === 'general' && e.duda)
      if (e.tipo === 'cambiaron') await ver(cuerpo, revisada.motivo, true)
    }
    candado.soltar()
  }

  const grupo = (titulo: string, lista: readonly Denominacion[]) => {
    // Al quitar, solo lo que hay; y lo escrito, aunque ya no haya.
    const vistas = lista.filter((x) => !quita || hay[x] > 0 || mueve[x] > 0)
    if (!vistas.length) return null
    return (
    <Box role="group" aria-label={titulo}>
      <Box aria-hidden="true" sx={{ ...COLUMNAS, fontSize: 13, fontWeight: 600, mb: 1, '& > * + *': { textAlign: 'right', whiteSpace: 'nowrap' } }}>
        <span>{titulo}</span><span>Hay</span><span>{quita ? 'Sale' : 'Entra'}</span><span>Queda</span>
      </Box>
      {vistas.map((x) => {
        const pasa = deMas.includes(x)
        const idError = `${idDe(x)}-error`
        return (
          <Box key={x} sx={{ ...COLUMNAS, minHeight: 50 }}>
            <Typography aria-hidden="true" sx={{ ...MONO, fontSize: 16, fontWeight: 600 }}>{cara(x)}</Typography>
            <Typography aria-hidden="true" sx={{ ...MONO, textAlign: 'right', color: 'text.secondary' }}>{hay[x]}</Typography>
            <Casilla
              id={idDe(x)} nombre={`${quita ? 'Salen' : 'Entran'}, ${nombreDe(x).toLowerCase()}, hay ${hay[x]}`} valor={escrito[x]} ancho={80} error={pasa || (!!errores.piezas && !total)}
              describe={pasa ? idError : errores.piezas ? 'corrige-error' : undefined}
              onCambio={(v) => { setEscrito((p) => ({ ...p, [x]: v })); setErrores((e) => ({ ...e, piezas: undefined, general: undefined })) }}
            />
            {pasa
              ? <Typography id={idError} role="alert" sx={{ color: 'error.main', fontWeight: 600, fontSize: 14, textAlign: 'right' }}>Solo hay {hay[x]}</Typography>
              : <Typography sx={{ ...MONO, textAlign: 'right', fontWeight: mueve[x] ? 700 : 400, color: mueve[x] ? 'text.primary' : 'text.secondary' }}>{hay[x] + (quita ? -mueve[x] : mueve[x])}</Typography>}
          </Box>
        )
      })}
    </Box>
    )
  }

  const captura = (
    <>
      <Typography sx={{ mb: 2 }}>Anota aquí el dinero que se movió <b>ese día</b> y no se escribió en el corte. Lo contado y el retiro no cambian.</Typography>
      <Typography id="corrige-sentido" sx={{ fontWeight: 600, mb: 1 }}>¿Qué faltó anotar?</Typography>
      <RadioGroup
        aria-labelledby="corrige-sentido" aria-describedby={errores.sentido ? 'corrige-sentido-error' : undefined} value={sentido ?? ''}
        onChange={(_, v) => { setSentido(v === 'quitar' ? 'quitar' : 'meter'); setEscrito(SIN_CONTAR); setErrores((e) => ({ motivo: e.motivo })) }}
        sx={{ display: 'grid', gridTemplateColumns: { xs: '1fr', sm: '1fr 1fr' }, gap: 2 }}
      >
        {([['quitar', 'Quitar dinero', 'Salió de la caja'], ['meter', 'Meter dinero', 'Entró a la caja']] as const).map(([valor, titulo, sub]) => (
          <FormControlLabel
            key={valor} value={valor} control={<Radio slotProps={{ input: { id: `corrige-${valor}` } }} />}
            label={<><b>{titulo}</b><Box component="span" sx={{ color: 'text.secondary' }}> · {sub}</Box></>}
            sx={{ m: 0, minHeight: 48, border: 1, borderColor: sentido === valor ? 'primary.main' : 'inputBorder', boxShadow: (t) => (sentido === valor ? `inset 0 0 0 1px ${t.palette.primary.main}` : 'none'), borderRadius: 1.5, pr: 2 }}
          />
        ))}
      </RadioGroup>
      {errores.sentido && <Typography id="corrige-sentido-error" role="alert" sx={{ color: 'error.main', mt: 1 }}>{errores.sentido}</Typography>}
      {sentido && (
        <>
          <Typography sx={{ mt: 3, mb: 2 }}>Escribe cuántas piezas {quita ? 'salieron' : 'entraron'}. Lo que dejes vacío no cambia.</Typography>
          <Box sx={{ display: 'grid', gridTemplateColumns: { xs: 'minmax(0, 1fr)', sm: 'repeat(2, minmax(0, 1fr))' }, columnGap: 8, rowGap: 4 }}>
            {grupo('Billetes', BILLETES)}
            {grupo('Monedas', MONEDAS)}
          </Box>
          {errores.piezas && !deMas.length && <Typography id="corrige-error" role="alert" sx={{ color: 'error.main', mt: 2 }}>{errores.piezas}</Typography>}
          <Box component="dl" sx={{ m: 0, my: 3 }}>
            <Renglon etiqueta="Saldo a continuar, ahora">{pesosORaya(c.saldoAContinuarCentavos)}</Renglon>
            <Renglon etiqueta="Corrección" vivo>{deMas.length || !total ? '—' : conSigno(neto)}</Renglon>
            <Renglon etiqueta="Saldo a continuar, corregido" fuerte>{deMas.length ? '—' : pesosORaya((c.saldoAContinuarCentavos ?? 0) + neto)}</Renglon>
          </Box>
        </>
      )}
      <Box sx={{ mt: 3 }}>
        <Campo
          id={ID_MOTIVO} etiqueta="Motivo (obligatorio)" multiline minRows={2} value={motivo}
          onChange={(e) => { setMotivo(e.target.value.slice(0, LARGO_MOTIVO)); setErrores((x) => ({ ...x, motivo: undefined })) }}
          slotProps={{ htmlInput: { maxLength: LARGO_MOTIVO } }} error={!!errores.motivo}
          helperText={<ConContador largo={motivo.length} maximo={LARGO_MOTIVO}>{errores.motivo}</ConContador>}
        />
      </Box>
    </>
  )

  return (
    // En la vista previa, Esc regresa a la captura: cerrar perdería lo escrito. Un clic afuera no hace nada: la vista previa es más baja que la captura y ahí
    // cae el segundo de un doble clic.
    <Dialog open onClose={(_, razon) => (razon === 'backdropClick' ? undefined : revisada && !enDuda && !enviando ? capturar() : cerrar())} fullWidth fullScreen={completo} aria-labelledby={ID_TITULO} slotProps={{ paper: { sx: completo ? undefined : { maxWidth: 780 } } }}>
      <TituloDeDialogo id={ID_TITULO} onCerrar={cerrar}>{revisada ? 'Revisar la corrección' : 'Corregir el corte'} · {diaSinAnio(c.fecha)}</TituloDeDialogo>
      <DialogContent>
        {revisada ? (
          <>
            {cambiaron && (
              <Box ref={aviso} tabIndex={-1} role="alert" sx={{ ...AVISO, mb: 3, outline: 'none' }}>
                <Typography sx={{ fontWeight: 700 }}>Las cifras cambiaron y tu corrección no se guardó.</Typography>
                <Typography>Alguien movió este corte mientras lo corregías. Revisa las cifras nuevas y, si están bien, guarda otra vez.</Typography>
              </Box>
            )}
            <RevisarCorreccion fecha={c.fecha} cuerpo={revisada.cuerpo} motivo={revisada.motivo} vista={revisada.vista} />
          </>
        ) : captura}
        {errores.general && <Typography role="alert" sx={{ mt: 2, color: 'error.main' }}>{errores.general}</Typography>}
      </DialogContent>
      <DialogActions sx={{ ...pieDeFormulario, pt: 3 }}>
        {revisada
          ? <Button key="cambiar" variant="outlined" onClick={() => capturar()} disabled={enviando || enDuda} sx={{ minHeight: 44 }}>Cambiar</Button>
          : <Button key="volver" variant="outlined" onClick={cerrar} sx={{ gap: 2, minHeight: 44 }}>Volver <Tecla>Esc</Tecla></Button>}
        <Button key={revisada ? 'guardar' : 'ver'} variant="contained" onClick={() => void (revisada ? confirmar() : revisar())} disabled={enviando} sx={{ minHeight: 44 }}>
          {enviando ? <CircularProgress size={18} color="inherit" aria-label="Enviando" /> : revisada ? 'Guardar corrección' : 'Ver cómo queda'}
        </Button>
      </DialogActions>
    </Dialog>
  )
}
