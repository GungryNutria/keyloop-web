/* global window */
// Maqueta de la SPEC 053: día cerrado con desglose, ajuste por denominación y su solicitud. No es código de la app.
import Box from '@mui/material/Box'
import Button from '@mui/material/Button'
import Dialog from '@mui/material/Dialog'
import DialogActions from '@mui/material/DialogActions'
import DialogContent from '@mui/material/DialogContent'
import Link from '@mui/material/Link'
import Typography from '@mui/material/Typography'
import { useEffect, useRef, useState } from 'react'
import { Link as RouterLink, useLocation } from 'react-router-dom'
import { useAviso } from '/src/componentes/Avisos.tsx'
import { Campo } from '/src/componentes/Campo.tsx'
import { Tecla } from '/src/componentes/Tecla.tsx'
import { pieDeFormulario, TituloDeDialogo, useDialogoCompleto } from '/src/componentes/TituloDeDialogo.tsx'
import { formatoFechaConDia, formatoFechaHora, formatoMoneda } from '/src/lib/formato.ts'
import { NOTA_SOLO_EN_LINEA, origenDelSaldo, soloPagosEnLinea, textoDeMovimiento } from '/src/rutas/corte/cierre.ts'
import { useAjustarCierre } from '/src/rutas/corte/datos.ts'
import { AjustePendiente, MONO } from '/src/rutas/corte/Etiquetas.tsx'
import { ChipNeutro } from '/src/rutas/corte/reporte/piezas.tsx'
import { fuentes } from '/src/tema/tokens.ts'
import { BILLETES, cara, Casilla, Desglose, Diferencia, enLista, MONEDAS, n, nombreDe, nota, pesosConSigno, Renglon, suma, TODAS } from './_Comun053.jsx'

const FILA = { display: 'flex', justifyContent: 'space-between', gap: 2, py: 1, borderBottom: 1, borderColor: 'hairline' }
const esCajero = () => window.MAQUETA?.rol === 'cajero'

/** Una fila del `dl` de hoy: operador | concepto con su sublínea | monto. */
function Fila({ op, k, sub, v, total }) {
  return (
    <Box sx={{ display: 'grid', gridTemplateColumns: 'minmax(0, 1fr) auto', columnGap: 2, py: 0.75, ...(total ? { borderTop: 1, borderColor: 'hairline', pt: 1.5, mt: 0.5 } : {}) }}>
      <Box component="dt" sx={{ display: 'flex', minWidth: 0 }}>
        <Box component="span" aria-hidden="true" sx={{ flex: '0 0 24px', color: 'text.secondary', textAlign: 'center' }}>{op ?? ''}</Box>
        <Box sx={{ minWidth: 0 }}>
          <Typography sx={{ fontWeight: total ? 700 : 400 }}>{k}</Typography>
          {sub && <Typography sx={{ fontSize: 13, color: 'text.secondary' }}>{sub}</Typography>}
        </Box>
      </Box>
      <Box component="dd" sx={{ ...MONO, m: 0, textAlign: 'right', whiteSpace: 'nowrap', fontWeight: total ? 700 : 500 }}>{v}</Box>
    </Box>
  )
}

export function DiaCerrado053({ d, privadaId, admin, zona }) {
  const c = d.cierre
  const otro = useLocation().state?.otroCerro
  const [ajustando, setAjustando] = useState(false)
  const avisoRef = useRef(null)
  useEffect(() => { avisoRef.current?.focus() }, [])
  const con = !!c.contadoDesglose
  const ajustado = c.ajusteSaldoCentavos !== 0
  return (
    <>
      {otro && (
        <Box ref={avisoRef} tabIndex={-1} role="alert" sx={{ ...nota, mb: 3, outline: 'none' }}>
          <Typography sx={{ fontWeight: 700 }}>{c.cerradoPor.nombre} cerró este día mientras contabas.</Typography>
          <Typography>Tu conteo no se guardó. Contaste {formatoMoneda(otro.contado)} y el cierre dice {formatoMoneda(c.contadoCentavos)}.</Typography>
        </Box>
      )}
      <Typography sx={{ mt: otro ? 0 : -2, mb: 2, color: 'text.secondary' }}>Cerró {c.cerradoPor.nombre} · {formatoFechaHora(c.cerradoEn, zona)}. Solo lectura.</Typography>
      <Box sx={{ display: 'grid', gridTemplateColumns: { xs: 'minmax(0, 1fr)', md: 'repeat(2, minmax(0, 1fr))', lg: 'minmax(0, 1fr)' }, columnGap: 8, rowGap: 4, alignItems: 'start', mb: 3 }}>
        <Box component="dl" sx={{ m: 0 }}>
          <Fila k="Saldo inicial" sub={origenDelSaldo(d, true)} v={formatoMoneda(d.saldoInicial?.centavos ?? 0)} />
          <Fila op="+" k="Efectivo cobrado" v={formatoMoneda(d.efectivoCobradoCentavos)} />
          <Fila op="−" k="Gastos en efectivo" v={formatoMoneda(d.gastosEfectivoCentavos)} />
          <Fila op="−" k="Devoluciones en efectivo" v={formatoMoneda(d.reembolsosEfectivoCentavos)} />
          <Fila op="=" k="Esperado en caja" v={formatoMoneda(d.esperadoCentavos)} total />
          <Fila k="Contado" v={formatoMoneda(c.contadoCentavos)} />
          <Fila k="Diferencia" v={<Diferencia contado={c.contadoCentavos} esperado={d.esperadoCentavos} />} />
          <Fila op="−" k="Retiro para corte" sub={c.retiroRecibe ? `Lo recibió ${c.retiroRecibe}` : undefined}
            v={c.retiroBancoCentavos ? formatoMoneda(c.retiroBancoCentavos) : <Box component="span" sx={{ fontFamily: fuentes.ui, color: 'text.secondary' }}>Sin retiro</Box>} />
          {!con && <Fila k="Saldo calculado" sub="Esperado − retiro" v={formatoMoneda(c.saldoCalculadoCentavos)} />}
          {(ajustado || !con) && <Fila op="±" k="Ajuste de saldo" sub={c.ajuste ? `Motivo: ${c.ajuste.motivo} · Autorizó ${c.ajuste.autorizoPor.nombre}` : undefined} v={pesosConSigno(c.ajusteSaldoCentavos)} />}
          <Fila op="=" k="Saldo a continuar" sub={con ? (ajustado ? 'Contado − retiro ± ajuste' : 'Contado − retiro') : undefined} v={formatoMoneda(c.saldoAContinuarCentavos)} total />
        </Box>
        <Box>
          <Box sx={{ display: 'flex', alignItems: 'center', gap: 2, mb: 1 }}>
            <Typography variant="subtitle2" component="h3">Billetes y monedas</Typography>{!con && <ChipNeutro>Sin desglose</ChipNeutro>}
          </Box>
          {con
            ? <Desglose des={c.contadoDesglose} retiro={c.retiroDesglose} ajuste={ajustado ? c.ajusteDesglose : null} etiqueta="Billetes y monedas del cierre" />
            : <Typography sx={{ color: 'text.secondary' }}>Este cierre se hizo antes de contar por billetes y monedas: solo se guardaron los totales.</Typography>}
          {c.observaciones && <Typography sx={{ mt: 3 }}><b>Observaciones:</b> {c.observaciones}</Typography>}
        </Box>
      </Box>
      {d.movimientosPosteriores.length > 0 && (
        <Box role="note" aria-labelledby="movs" sx={{ border: 1, borderColor: 'text.primary', borderRadius: 1.5, p: 2, mb: 3 }}>
          <Typography id="movs" sx={{ fontWeight: 700, mb: 1 }}>Movimientos después del cierre</Typography>
          {d.movimientosPosteriores.map((m) => <Box key={m.folio} sx={FILA}><Typography>{textoDeMovimiento(m)}</Typography><Typography sx={{ ...MONO, whiteSpace: 'nowrap' }}>{pesosConSigno(m.efectoCentavos)}</Typography></Box>)}
          <Typography variant="body2" sx={{ mt: 1.5 }}>
            {soloPagosEnLinea(d.movimientosPosteriores) ? NOTA_SOLO_EN_LINEA : (
              <>El cierre no cambia. Con estos movimientos, el saldo a continuar sería <Box component="b" sx={MONO}>{formatoMoneda(d.saldoConMovimientosCentavos)}</Box>; {admin ? 'si así es, ajusta el saldo.' : esCajero() ? 'si así es, avisa a un supervisor.' : 'si así es, pide un ajuste de saldo.'}</>
            )}
          </Typography>
        </Box>
      )}
      {!esCajero() && (
        <Box sx={{ display: 'flex', justifyContent: 'flex-end', alignItems: 'center', gap: 2, flexWrap: 'wrap' }}>
          {!d.esUltimoCierre ? <Typography sx={{ color: 'text.secondary' }}>Solo se ajusta el último cierre.</Typography>
            : d.ajustePendiente ? <><AjustePendiente />{admin && <Link component={RouterLink} to="/solicitudes">Ver en Solicitudes</Link>}</>
            : <Button variant="outlined" onClick={() => setAjustando(true)} sx={{ minHeight: 44 }}>{admin ? 'Ajustar saldo' : 'Pedir ajuste de saldo'}</Button>}
        </Box>
      )}
      {ajustando && <Ajuste d={d} privadaId={privadaId} admin={admin} onCerrar={() => setAjustando(false)} />}
    </>
  )
}

const COLUMNAS = { display: 'grid', gridTemplateColumns: '64px 40px 80px 64px', columnGap: 2, alignItems: 'center' }

/** Se escribe cuántas piezas debe haber; la suma o la resta de cada denominación sale sola, y nada puede quedar negativo. */
function Ajuste({ d, privadaId, admin, onCerrar }) {
  const c = d.cierre
  const avisar = useAviso()
  const completo = useDialogoCompleto()
  const ajustar = useAjustarCierre(privadaId)
  // `base` es contado − retiro; `hay`, lo que quedó después de un ajuste anterior. A la API va el ajuste total, contra `base`.
  const base = Object.fromEntries(TODAS.map((x) => [x, n(c.contadoDesglose[x]) - n(c.retiroDesglose?.[x])]))
  const hay = Object.fromEntries(TODAS.map((x) => [x, base[x] + n(c.ajusteDesglose?.[x])]))
  const [debe, setDebe] = useState(() => Object.fromEntries(TODAS.map((x) => [x, String(hay[x])])))
  const [motivo, setMotivo] = useState('')
  const [errores, setErrores] = useState({})
  const cambio = (x) => n(debe[x]) - hay[x]
  const total = suma(debe) - suma(hay)
  const sinCambio = TODAS.every((x) => cambio(x) === 0)
  const meta = d.movimientosPosteriores.length > 0 && !soloPagosEnLinea(d.movimientosPosteriores) ? d.saldoConMovimientosCentavos : null

  const enviar = async () => {
    const e = {}
    if (sinCambio) e.piezas = 'No cambiaste ninguna cantidad.'
    if (!motivo.trim()) e.motivo = 'Escribe el motivo del ajuste de saldo.'
    setErrores(e)
    if (sinCambio || e.motivo) { document.getElementById(sinCambio ? `a-${TODAS[0]}` : 'ajuste-motivo')?.focus(); return }
    try {
      await ajustar.mutateAsync({ id: c.id, cuerpo: { ajusteCentavos: suma(debe) - suma(base), motivo: motivo.trim(), ajusteDesglose: Object.fromEntries(TODAS.map((x) => [x, n(debe[x]) - base[x]])) } })
      avisar(admin ? `Saldo ajustado: ${formatoMoneda(suma(debe))}.` : 'Ajuste enviado a Solicitudes.')
      onCerrar()
    } catch (err) { setErrores({ general: err.message }) }
  }
  const lista = (titulo, xs) => (
    <Box role="group" aria-label={titulo}>
      <Box aria-hidden="true" sx={{ ...COLUMNAS, fontSize: 13, fontWeight: 600, mb: 1, '& > * + *': { textAlign: 'right', whiteSpace: 'nowrap' } }}>
        <span>{titulo}</span><span>Hay</span><span>Debe haber</span><span>Cambio</span>
      </Box>
      {xs.map((x) => (
        <Box key={x} sx={{ ...COLUMNAS, minHeight: 50 }}>
          <Typography aria-hidden="true" sx={{ ...MONO, fontSize: 16, fontWeight: 600 }}>{cara(x)}</Typography>
          <Typography aria-hidden="true" sx={{ ...MONO, textAlign: 'right', color: 'text.secondary' }}>{hay[x]}</Typography>
          <Casilla id={`a-${x}`} nombre={`Debe haber, ${nombreDe(x).toLowerCase()}, hay ${hay[x]}`} valor={debe[x]} onCambio={(v) => { setDebe({ ...debe, [x]: v }); setErrores({ ...errores, piezas: undefined }) }} ancho={80} />
          <Typography sx={{ ...MONO, textAlign: 'right', fontWeight: cambio(x) ? 700 : 400, color: cambio(x) ? 'text.primary' : 'text.secondary' }}>
            {cambio(x) ? `${cambio(x) > 0 ? '+' : '−'}${Math.abs(cambio(x))}` : '0'}
          </Typography>
        </Box>
      ))}
    </Box>
  )
  const cerrar = () => { if (!ajustar.isPending) onCerrar() }
  return (
    <Dialog open onClose={cerrar} fullWidth fullScreen={completo} aria-labelledby="ajuste-titulo" slotProps={{ paper: { sx: completo ? undefined : { maxWidth: 780 } } }}>
      <TituloDeDialogo id="ajuste-titulo" onCerrar={cerrar}>{admin ? 'Ajustar saldo' : 'Pedir ajuste de saldo'} · cierre del {formatoFechaConDia(c.fecha)}</TituloDeDialogo>
      <DialogContent>
        <Typography sx={{ mb: 2 }}>
          {admin ? 'El ajuste se aplica de inmediato y cambia el saldo inicial del día siguiente.' : 'Un administrador autoriza el ajuste en Solicitudes. Mientras esté pendiente no se puede cerrar el día siguiente.'}
        </Typography>
        <Typography sx={{ mb: 3 }}>Cambia solo las piezas que no coinciden: escribe cuántas <b>debe haber</b>. Lo que se suma o se resta se calcula solo.</Typography>
        <Box sx={{ display: 'grid', gridTemplateColumns: { xs: 'minmax(0, 1fr)', sm: 'repeat(2, minmax(0, 1fr))' }, columnGap: 8, rowGap: 4 }}>{lista('Billetes', BILLETES)}{lista('Monedas', MONEDAS)}</Box>
        {errores.piezas && <Typography role="alert" sx={{ mt: 2, color: 'error.main' }}>{errores.piezas}</Typography>}
        <Box component="dl" sx={{ m: 0, my: 3 }}>
          <Renglon etiqueta="Saldo a continuar actual">{formatoMoneda(c.saldoAContinuarCentavos)}</Renglon>
          {meta !== null && <Renglon etiqueta="Con los movimientos posteriores">{formatoMoneda(meta)}</Renglon>}
          <Renglon etiqueta="Ajuste" vivo>{sinCambio ? 'Sin cambio' : pesosConSigno(total)}</Renglon>
          <Renglon etiqueta="Saldo a continuar" sub={admin ? undefined : 'Cuando se autorice'} fuerte>{formatoMoneda(suma(debe))}</Renglon>
        </Box>
        <Campo
          id="ajuste-motivo" etiqueta="Motivo (obligatorio)" multiline minRows={2} value={motivo} onChange={(e) => { setMotivo(e.target.value.slice(0, 300)); setErrores({ ...errores, motivo: undefined }) }}
          error={!!errores.motivo} slotProps={{ htmlInput: { maxLength: 300 } }}
          helperText={<Box component="span" sx={{ display: 'flex', justifyContent: 'space-between', gap: 2 }}><span>{errores.motivo}</span><span>{motivo.length}/300</span></Box>}
        />
        {errores.general && <Typography role="alert" sx={{ mt: 2, color: 'error.main' }}>{errores.general}</Typography>}
      </DialogContent>
      <DialogActions sx={{ ...pieDeFormulario, pt: 3 }}>
        <Button variant="outlined" onClick={cerrar} sx={{ gap: 2, minHeight: 44 }}>Volver <Tecla>Esc</Tecla></Button>
        <Button variant="contained" onClick={() => void enviar()} disabled={ajustar.isPending} sx={{ minHeight: 44 }}>{admin ? 'Aplicar ajuste' : 'Pedir ajuste'}</Button>
      </DialogActions>
    </Dialog>
  )
}

/** En el detalle de Solicitudes: «Cambia: +1 billete de $50.» */
export function CambioDePiezas({ a }) {
  if (!a?.ajusteDesglose) return null
  const xs = TODAS.filter((d) => n(a.ajusteDesglose[d])).map((d) => {
    const v = n(a.ajusteDesglose[d])
    return `${v > 0 ? '+' : '−'}${Math.abs(v)} ${BILLETES.includes(d) ? 'billete' : 'moneda'}${Math.abs(v) === 1 ? '' : 's'} de ${cara(d)}`
  })
  return <Typography>Cambia: {enLista(xs)}.</Typography>
}
