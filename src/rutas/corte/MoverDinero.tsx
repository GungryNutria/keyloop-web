import AddIcon from '@mui/icons-material/Add'
import RemoveIcon from '@mui/icons-material/Remove'
import Box from '@mui/material/Box'
import Button from '@mui/material/Button'
import Checkbox from '@mui/material/Checkbox'
import Dialog from '@mui/material/Dialog'
import DialogActions from '@mui/material/DialogActions'
import DialogContent from '@mui/material/DialogContent'
import FormControlLabel from '@mui/material/FormControlLabel'
import Typography from '@mui/material/Typography'
import { useEffect, useRef, useState } from 'react'
import { BotonDirecto } from '../../componentes/AccionDirecta'
import { useAviso } from '../../componentes/Avisos'
import { Tecla } from '../../componentes/Tecla'
import { pieDeFormulario, TituloDeDialogo, useDialogoCompleto } from '../../componentes/TituloDeDialogo'
import { esSinConexion } from '../../lib/accionDirecta'
import { formatoMoneda } from '../../lib/formato'
import { conSigno } from './AnuladosSinAutorizacion'
import type { CierreDia } from './cierre'
import { CorteCambio, useCorteDeHoy, useMoverDinero } from './datos'
import { BILLETES, MONEDAS, piezasDe, piezasEscritas, SIN_CONTAR, sumaDe, TODAS, type Captura, type Denominacion } from './denominaciones'
import { AVISO, MONO } from './Etiquetas'
import { GrupoDePiezas } from './GrupoDePiezas'
import { ID_MOTIVO, MotivoDelAjuste } from './MotivoDelAjuste'
import { accionDe, cuerpoDelMovimiento, errorAlMover, netoDespuesDelCorte, pesos, piezasDeMas, soloHay, type ErroresDelMovimiento, type Sentido } from './movimiento'
import { Renglon } from './Renglon'

const ID_TITULO = 'ajuste-titulo'
const ID_ERROR = 'ajuste-error'
const idDe = (d: Denominacion) => `ajuste-${d}`
const idSentido = (s: Sentido) => `ajuste-${s}`
/** El error puede quedar fuera de la parte que se ve. */
const aLaVista = (n: HTMLElement | null) => n?.scrollIntoView?.({ block: 'nearest' })
const SENTIDOS = [['meter', 'Meter dinero', AddIcon], ['quitar', 'Quitar dinero', RemoveIcon]] as const

/**
 * El dinero que se mete o se quita de la caja hoy: con qué billetes y monedas, cuánto queda y por qué. El administrador lo aplica; el supervisor lo pide y
 * queda una solicitud `cierre_ajuste`. Se anota en el último corte, con desglose o sin él.
 */
export function MoverDinero({ d, privadaId, usuarioId, admin, onCerrar }: { d: CierreDia; privadaId: string | undefined; usuarioId: string; admin: boolean; onCerrar: () => void }) {
  // La cuenta es contra el corte que se vio. Si alguien lo mueve, no se manda: se muestra la cuenta nueva y se guarda otra vez.
  const [visto, setVisto] = useState({ d, vez: 0, enDuda: false })
  const c = visto.d.cierre!
  const avisar = useAviso()
  const completo = useDialogoCompleto()
  const hoy = useCorteDeHoy(privadaId)
  const [sentido, setSentido] = useState<Sentido | null>(null)
  const [escrito, setEscrito] = useState<Captura>(SIN_CONTAR)
  const [motivo, setMotivo] = useState('')
  const [errores, setErrores] = useState<ErroresDelMovimiento>({})
  /** Se mandó y no se sabe si quedó guardado: solo se reintenta lo mismo o se cierra. */
  const [enDuda, setEnDuda] = useState(false)
  /** Con un movimiento que pudo guardarse, no se manda otro hasta que la persona diga que revisó. */
  const [revisado, setRevisado] = useState(false)
  const aviso = useRef<HTMLDivElement>(null)
  useEffect(() => { if (visto.vez) aviso.current?.focus() }, [visto.vez])

  const faltaRevisar = visto.enDuda && !revisado
  const quita = sentido === 'quitar'
  const mueve = piezasEscritas(escrito)
  const total = sumaDe(mueve)
  const neto = hoy.data ? netoDespuesDelCorte(c, hoy.data) : null
  const hayAhora = neto === null ? null : (c.saldoAContinuarCentavos ?? 0) + neto
  const hay = c.contadoDesglose ? piezasDe(c.saldoDesglose) : null
  const sinPiezas = quita && !!hay && TODAS.every((x) => !hay[x])
  const deMas = sentido ? piezasDeMas(sentido, mueve, hay) : []
  const pasa = quita && hayAhora !== null && total > 0 && total > hayAhora
  const errorDeCifra = errores.cifra ?? (pasa ? soloHay(hayAhora) : undefined)
  const seSabe = hayAhora !== null && !pasa && !deMas.length

  const { enviando, enviar, refrescar } = useMoverDinero({
    visto: c, privadaId, usuarioId,
    alTerminar: () => {
      avisar(admin ? `${quita ? 'Quitaste' : 'Metiste'} ${pesos(total)}.` : `Pediste ${sentido} ${pesos(total)}. Un administrador lo autoriza en Solicitudes.`)
      onCerrar()
    },
    alFallar: (e, mandado) => {
      if (e instanceof CorteCambio) {
        setErrores({})
        setEnDuda(false)
        setRevisado(false)
        if (e.ahora.cierre) setVisto((v) => ({ d: e.ahora, vez: v.vez + 1, enDuda }))
        return
      }
      const duda = esSinConexion(e) && mandado
      setEnDuda(duda)
      setErrores(!esSinConexion(e) ? errorAlMover(e) : {
        general: duda ? 'No se pudo conectar y no sabemos si se guardó. Toca «Reintentar»: no se guarda dos veces.' : 'No se pudo conectar. No se guardó nada. Revisa la conexión e intenta otra vez.',
      })
    },
  })

  const cerrar = () => {
    if (enviando) return
    // Pudo quedar guardado: que el corte diga lo que hay.
    if (enDuda) refrescar()
    onCerrar()
  }
  const elegir = (s: Sentido) => {
    if (s === sentido) return
    setSentido(s)
    setEscrito(SIN_CONTAR)
    setErrores((e) => ({ motivo: e.motivo }))
  }
  const guardar = () => {
    if (!sentido || hayAhora === null || faltaRevisar) return
    if (!enDuda) {
      const e: ErroresDelMovimiento = {}
      if (!total) e.cifra = sinPiezas ? 'No hay billetes ni monedas para quitar.' : `Escribe cuántos billetes o monedas ${quita ? 'quitas' : 'metes'}.`
      if (!motivo.trim()) e.motivo = 'Escribe el motivo.'
      setErrores(e)
      const primera = deMas[0] ?? TODAS.find((x) => (total ? mueve[x] > 0 : !quita || !hay || hay[x] > 0)) ?? null
      const foco = deMas.length || e.cifra || pasa ? (primera ? idDe(primera) : idSentido(sentido)) : e.motivo ? ID_MOTIVO : null
      if (foco) {
        document.getElementById(foco)?.focus()
        return
      }
    }
    enviar(cuerpoDelMovimiento(c, sentido, mueve, motivo))
  }

  const grupo = (titulo: 'Billetes' | 'Monedas', todas: readonly Denominacion[]) => {
    // Al quitar, solo lo que hay; y lo escrito, aunque ya no haya.
    const lista = todas.filter((x) => !quita || !hay || hay[x] > 0 || mueve[x] > 0)
    if (!lista.length) return null
    return (
      <GrupoDePiezas
        titulo={titulo} lista={lista} piezas={escrito} conTeclado={false} idDe={idDe} hay={quita ? hay : null} idFaltan={errores.cifra && !total ? ID_ERROR : undefined}
        onCambio={(x, v) => { setEscrito((p) => ({ ...p, [x]: v })); setErrores((e) => ({ motivo: e.motivo })) }}
      />
    )
  }
  const posterior = d.efectoPosteriorCentavos

  return (
    // Un clic afuera no cierra: ahí cae el segundo de un doble clic en el botón que lo abre, y se perdería lo escrito.
    <Dialog open onClose={(_, razon) => { if (razon !== 'backdropClick') cerrar() }} fullWidth fullScreen={completo} aria-labelledby={ID_TITULO} slotProps={{ paper: { sx: completo ? undefined : { maxWidth: 780 } } }}>
      <TituloDeDialogo id={ID_TITULO} onCerrar={cerrar}>{admin ? 'Meter o quitar dinero hoy' : 'Pedir ajuste de saldo'}</TituloDeDialogo>
      {/* Con lo capturado bloqueado no queda nada que enfocar: así se puede recorrer con el teclado. */}
      <DialogContent tabIndex={enDuda ? 0 : undefined}>
        {visto.vez > 0 && (
          <Box ref={aviso} tabIndex={-1} role="alert" sx={{ ...AVISO, mb: 3, outline: 'none' }}>
            <Typography sx={{ fontWeight: 700 }}>{visto.enDuda ? 'La caja cambió y no sabemos si tu movimiento se guardó.' : 'La caja cambió y tu movimiento no se guardó.'}</Typography>
            {visto.enDuda ? (
              <>
                <Typography>No lo repitas sin revisar: se podría guardar dos veces. Mira cuánto hay ahora en la caja.</Typography>
                {c.ajuste && <Typography sx={{ mt: 1, overflowWrap: 'anywhere' }}><b>Último movimiento guardado:</b> {c.ajuste.movimientoCentavos != null && `${accionDe(c.ajuste.movimientoCentavos, c.ajuste.movimientoDesglose)} · `}{c.ajuste.motivo} · {c.ajuste.solicitadoPor.nombre}</Typography>}
                <FormControlLabel
                  control={<Checkbox checked={revisado} onChange={(_, v) => setRevisado(v)} />} sx={{ mt: 1, minHeight: 44 }}
                  label="Ya revisé y mi movimiento no se guardó."
                />
              </>
            ) : <Typography>Otra persona la movió mientras escribías. Revisa la cuenta nueva y, si está bien, guarda otra vez.</Typography>}
          </Box>
        )}
        <Box inert={enDuda || enviando}>
          {!admin && <Typography sx={{ mb: 2 }}>Un administrador lo autoriza en Solicitudes. Mientras tanto no se puede cerrar el día siguiente.</Typography>}
          <Typography sx={{ fontWeight: 600 }}>Hay en la caja</Typography>
          <Typography sx={{ ...MONO, fontSize: 28, fontWeight: 700 }}>{hayAhora === null ? '—' : formatoMoneda(hayAhora)}</Typography>
          {neto !== null && (
            <Typography variant="body2" sx={{ color: 'text.secondary' }}>
              {neto ? `Último corte ${formatoMoneda(c.saldoAContinuarCentavos ?? 0)} · Cobros, gastos y devoluciones en efectivo después ${conSigno(neto)}` : 'Lo que quedó en el último corte. No se ha movido efectivo después.'}
            </Typography>
          )}
          {posterior !== 0 && (
            <Typography variant="body2" sx={{ mt: 1 }}>
              El mismo día del corte, ya cerrado, {posterior > 0 ? 'entraron' : 'salieron'} {formatoMoneda(Math.abs(posterior))} en efectivo que esta cuenta no suma. {posterior > 0 ? 'Mételos' : 'Quítalos'} solo si nadie los ha anotado.
            </Typography>
          )}
          <Typography id="ajuste-que" sx={{ fontWeight: 600, mt: 3, mb: 1 }}>¿Qué vas a hacer?</Typography>
          <Box role="group" aria-labelledby="ajuste-que" sx={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 2 }}>
            {SENTIDOS.map(([valor, texto, Icono]) => (
              <Button
                key={valor} id={idSentido(valor)} variant={sentido === valor ? 'contained' : 'outlined'} aria-pressed={sentido === valor} startIcon={<Icono aria-hidden="true" />}
                onClick={() => elegir(valor)} sx={{ minHeight: 56, px: 1, fontWeight: 700 }}
              >
                {texto}
              </Button>
            ))}
          </Box>
          {sentido && (
            <>
              <Typography sx={{ mt: 3 }}>{sinPiezas ? 'El último corte quedó sin billetes ni monedas: no hay qué quitar.' : `Escribe cuántos billetes y monedas ${quita ? 'quitas' : 'metes'}. El total se suma solo.`}</Typography>
              {!hay && <Typography sx={{ mt: 1 }}>El último corte se hizo sin contar billetes: aquí se guarda solo el total, no los billetes.</Typography>}
              {quita && hay && !sinPiezas && <Typography sx={{ mt: 1 }}>Solo se quitan billetes y monedas del último corte.{!!neto && ' Los que entraron después se cuentan en el siguiente.'}</Typography>}
              <Box sx={{ display: 'grid', gridTemplateColumns: { xs: 'minmax(0, 1fr)', sm: 'repeat(2, minmax(0, 1fr))' }, columnGap: 8, rowGap: 4, mt: 2 }}>
                {grupo('Billetes', BILLETES)}
                {grupo('Monedas', MONEDAS)}
              </Box>
              {errorDeCifra && <Typography ref={errores.cifra ? aLaVista : undefined} id={ID_ERROR} role="alert" sx={{ color: 'error.main', mt: 2 }}>{errorDeCifra}</Typography>}
              <Box component="dl" sx={{ m: 0, my: 3 }}>
                <Renglon etiqueta="Hay en la caja">{hayAhora === null ? '—' : formatoMoneda(hayAhora)}</Renglon>
                <Renglon etiqueta={quita ? 'Quitas' : 'Metes'} vivo>{total ? conSigno(quita ? -total : total) : formatoMoneda(0)}</Renglon>
                <Renglon etiqueta="Queda" sub={admin ? undefined : 'Cuando se autorice'} fuerte vivo>{seSabe ? formatoMoneda(hayAhora + (quita ? -total : total)) : '—'}</Renglon>
              </Box>
              <MotivoDelAjuste motivo={motivo} error={errores.motivo} onCambio={(v) => { setMotivo(v); setErrores((e) => ({ ...e, motivo: undefined })) }} />
            </>
          )}
        </Box>
        {errores.general && <Typography ref={aLaVista} role="alert" sx={{ mt: 2, color: 'error.main' }}>{errores.general}</Typography>}
        {hayAhora === null && !hoy.isPending && (
          <Box role="alert" sx={{ mt: 2 }}>
            <Typography sx={{ color: 'error.main' }}>{hoy.data ? 'Ya se hizo otro corte. Cierra esta ventana y ábrela desde el último corte.' : 'No se pudo leer cuánto hay en la caja.'}</Typography>
            {!hoy.data && <Button variant="outlined" onClick={() => void hoy.refetch()} sx={{ mt: 1, minHeight: 44 }}>Leer otra vez</Button>}
          </Box>
        )}
      </DialogContent>
      <DialogActions sx={{ ...pieDeFormulario, pt: 3 }}>
        <Button variant="outlined" onClick={cerrar} sx={{ gap: 2, minHeight: 44 }}>{enDuda ? 'Cerrar' : 'Volver'} <Tecla>Esc</Tecla></Button>
        {sentido && (
          <BotonDirecto enviando={enviando} textoEnviando="Guardando…" enDuda={enDuda} onClick={guardar} disabled={hayAhora === null || faltaRevisar} sx={{ minHeight: 44 }}>
            {`${admin ? (quita ? 'Quitar' : 'Meter') : `Pedir ${sentido}`} ${pesos(total)}`}
          </BotonDirecto>
        )}
      </DialogActions>
    </Dialog>
  )
}
