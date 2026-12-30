import Box from '@mui/material/Box'
import Button from '@mui/material/Button'
import CircularProgress from '@mui/material/CircularProgress'
import Dialog from '@mui/material/Dialog'
import DialogActions from '@mui/material/DialogActions'
import DialogContent from '@mui/material/DialogContent'
import Typography from '@mui/material/Typography'
import { useState } from 'react'
import { useAviso } from '../../componentes/Avisos'
import { Tecla } from '../../componentes/Tecla'
import { pieDeFormulario, TituloDeDialogo, useDialogoCompleto } from '../../componentes/TituloDeDialogo'
import { formatoFechaConDia, formatoMoneda } from '../../lib/formato'
import { conSigno } from './AnuladosSinAutorizacion'
import { Casilla } from './Casilla'
import { sinContar, type CierreDia } from './cierre'
import { pesosORaya } from './correccion'
import { useAjustarCierre } from './datos'
import { BILLETES, calcularCaptura, calcularPiezas, cantidadConSigno, cara, filasDe, mismasPiezas, MONEDAS, nombreDe, piezasDe, piezasEscritas, sumaDe, TODAS, type Denominacion } from './denominaciones'
import { MONO } from './Etiquetas'
import { CifrasNuevas, errorAlAjustar, MotivoDelAjuste, MSG_MOTIVO, QuePasaConElAjuste, type ErroresDelAjuste } from './MotivoDelAjuste'
import { Renglon } from './Renglon'

const COLUMNAS = { display: 'grid', gridTemplateColumns: '64px 40px 80px 64px', columnGap: 2, alignItems: 'center' } as const
const idDe = (d: Denominacion) => `ajuste-${d}`
/** En celular el grupo no cabe junto con su error. */
const aLaVista = (n: HTMLElement | null) => n?.scrollIntoView?.({ block: 'nearest' })

/**
 * Ajuste de un cierre con desglose (spec 053, D10): se escribe cuántas piezas debe haber y el cambio sale solo. A la API va el ajuste total, contra
 * contado − retiro: si ya había uno, este lo sustituye, no se suma. Las correcciones (spec 057) ya están en lo que hay y no cuentan en el ajuste.
 */
export function AjustePorPiezas({ d: vivo, privadaId, admin, onCerrar }: { d: CierreDia; privadaId: string | undefined; admin: boolean; onCerrar: () => void }) {
  // Lo capturado es contra el corte que se vio al abrir. Si alguien lo mueve, la versión de antes hace que la API lo rechace, y se captura de nuevo.
  const [visto, setVisto] = useState({ d: vivo, vez: 0 })
  const c = visto.d.cierre!
  const avisar = useAviso()
  const completo = useDialogoCompleto()
  const ajustar = useAjustarCierre(privadaId)
  const ajusteActual = piezasDe(c.ajusteDesglose)
  const hay = piezasDe(c.saldoDesglose)
  const [escrito, setEscrito] = useState(() => calcularCaptura((x) => String(hay[x])))
  const [motivo, setMotivo] = useState('')
  const [errores, setErrores] = useState<ErroresDelAjuste>({})
  /** La casilla a la que va el foco con el error de las piezas, que se dice en su grupo. */
  const [malEn, setMalEn] = useState<Denominacion | null>(null)
  const debe = piezasEscritas(escrito)
  const vacias = sinContar(escrito)
  const sinCambio = mismasPiezas(debe, hay)

  const cerrar = () => { if (!ajustar.enviando) onCerrar() }
  const enviar = async () => {
    const e: ErroresDelAjuste = {}
    if (vacias[0]) e.cifra = 'Hay casillas vacías: escribe 0 donde no deba haber piezas.'
    else if (sinCambio) e.cifra = 'No cambiaste ninguna cantidad.'
    if (!motivo.trim()) e.motivo = MSG_MOTIVO
    const casilla = e.cifra ? vacias[0] ?? TODAS[0]! : null
    setErrores(e)
    setMalEn(casilla)
    if (e.cifra || e.motivo) {
      document.getElementById(casilla ? idDe(casilla) : 'ajuste-motivo')?.focus()
      return
    }
    const total = calcularPiezas((x) => ajusteActual[x] + debe[x] - hay[x])
    try {
      const r = await ajustar.enviar({ id: c.id, fecha: c.fecha, cuerpo: { ajusteCentavos: sumaDe(total), ajusteDesglose: filasDe(total), motivo: motivo.trim(), versionVista: c.version } })
      if (!r) return
      if ('cambio' in r) {
        const ahora = piezasDe(r.cambio.cierre?.saldoDesglose)
        setVisto((v) => ({ d: r.cambio, vez: v.vez + 1 }))
        setEscrito(calcularCaptura((x) => String(ahora[x])))
        return
      }
      avisar(admin ? `Saldo ajustado: ${formatoMoneda(r.hecho.cierre?.saldoAContinuarCentavos ?? sumaDe(debe))}.` : 'Ajuste enviado a Solicitudes.')
      onCerrar()
    } catch (err) {
      setErrores(errorAlAjustar(err))
    }
  }

  const error = errores.cifra && <Typography ref={aLaVista} id="ajuste-error" role="alert" sx={{ my: 1, color: 'error.main' }}>{errores.cifra}</Typography>
  const grupo = (titulo: string, lista: readonly Denominacion[]) => (
    <Box role="group" aria-label={titulo}>
      <Box aria-hidden="true" sx={{ ...COLUMNAS, fontSize: 13, fontWeight: 600, mb: 1, '& > * + *': { textAlign: 'right', whiteSpace: 'nowrap' } }}>
        <span>{titulo}</span><span>Hay</span><span>Debe haber</span><span>Cambio</span>
      </Box>
      {lista.map((x) => {
        const cambio = debe[x] - hay[x]
        const vacia = escrito[x] === ''
        return (
          <Box key={x} sx={{ ...COLUMNAS, minHeight: 50 }}>
            <Typography aria-hidden="true" sx={{ ...MONO, fontSize: 16, fontWeight: 600 }}>{cara(x)}</Typography>
            <Typography aria-hidden="true" sx={{ ...MONO, textAlign: 'right', color: 'text.secondary' }}>{hay[x]}</Typography>
            <Casilla
              id={idDe(x)} nombre={`Debe haber, ${nombreDe(x).toLowerCase()}, hay ${hay[x]}`} valor={escrito[x]} ancho={80} error={!!errores.cifra && vacia}
              describe={errores.cifra && vacia ? 'ajuste-error' : undefined}
              onCambio={(v) => { setEscrito((p) => ({ ...p, [x]: v })); setErrores((e) => ({ ...e, cifra: undefined })) }}
            />
            <Typography sx={{ ...MONO, textAlign: 'right', fontWeight: cambio && !vacia ? 700 : 400, color: cambio && !vacia ? 'text.primary' : 'text.secondary' }}>{vacia ? '—' : cantidadConSigno(cambio)}</Typography>
          </Box>
        )
      })}
      {malEn !== null && lista.includes(malEn) && error}
    </Box>
  )

  return (
    // Un clic afuera no cierra: ahí cae el segundo de un doble clic en el botón que lo abre, y se perdería lo escrito.
    <Dialog open onClose={(_, razon) => { if (razon !== 'backdropClick') cerrar() }} fullWidth fullScreen={completo} aria-labelledby="ajuste-titulo" slotProps={{ paper: { sx: completo ? undefined : { maxWidth: 780 } } }}>
      <TituloDeDialogo id="ajuste-titulo" onCerrar={cerrar}>{admin ? 'Meter o quitar dinero hoy' : 'Pedir ajuste de saldo'} · cierre del {formatoFechaConDia(c.fecha)}</TituloDeDialogo>
      <DialogContent>
        {visto.vez > 0 && <CifrasNuevas key={visto.vez} />}
        <QuePasaConElAjuste admin={admin} />
        <Typography sx={{ mb: 3 }}>Cambia solo las piezas que no coinciden: escribe cuántas <b>debe haber</b>. Lo que se suma o se resta se calcula solo.</Typography>
        <Box sx={{ display: 'grid', gridTemplateColumns: { xs: 'minmax(0, 1fr)', sm: 'repeat(2, minmax(0, 1fr))' }, columnGap: 8, rowGap: 4 }}>
          {grupo('Billetes', BILLETES)}
          {grupo('Monedas', MONEDAS)}
        </Box>
        {/* Lo que rechaza la API no es de una casilla. */}
        {malEn === null && error}
        <Box component="dl" sx={{ m: 0, my: 3 }}>
          <Renglon etiqueta="Saldo a continuar actual">{pesosORaya(c.saldoAContinuarCentavos)}</Renglon>
          <Renglon etiqueta="Ajuste" vivo>{vacias.length ? '—' : sinCambio ? 'Sin cambio' : conSigno(sumaDe(debe) - sumaDe(hay))}</Renglon>
          <Renglon etiqueta="Saldo a continuar" sub={admin ? undefined : 'Cuando se autorice'} fuerte>{vacias.length ? '—' : formatoMoneda(sumaDe(debe))}</Renglon>
        </Box>
        <MotivoDelAjuste motivo={motivo} errores={errores} onCambio={(v) => { setMotivo(v); setErrores((e) => ({ ...e, motivo: undefined })) }} />
      </DialogContent>
      <DialogActions sx={{ ...pieDeFormulario, pt: 3 }}>
        <Button variant="outlined" onClick={cerrar} sx={{ gap: 2, minHeight: 44 }}>Volver <Tecla>Esc</Tecla></Button>
        <Button variant="contained" onClick={() => void enviar()} disabled={ajustar.enviando} sx={{ minHeight: 44 }}>
          {ajustar.enviando ? <CircularProgress size={18} color="inherit" aria-label="Enviando" /> : admin ? 'Aplicar ajuste' : 'Pedir ajuste'}
        </Button>
      </DialogActions>
    </Dialog>
  )
}
