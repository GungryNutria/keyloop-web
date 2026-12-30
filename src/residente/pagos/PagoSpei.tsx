import AccountBalanceIcon from '@mui/icons-material/AccountBalance'
import ArrowBackIcon from '@mui/icons-material/ArrowBack'
import CancelIcon from '@mui/icons-material/CancelOutlined'
import CheckIcon from '@mui/icons-material/Check'
import CheckCircleIcon from '@mui/icons-material/CheckCircle'
import ContentCopyIcon from '@mui/icons-material/ContentCopy'
import DownloadIcon from '@mui/icons-material/Download'
import ErrorIcon from '@mui/icons-material/Error'
import PhoneIcon from '@mui/icons-material/Phone'
import RadioButtonUncheckedIcon from '@mui/icons-material/RadioButtonUnchecked'
import RefreshIcon from '@mui/icons-material/Refresh'
import ScheduleIcon from '@mui/icons-material/Schedule'
import UndoIcon from '@mui/icons-material/Undo'
import WarningIcon from '@mui/icons-material/WarningAmber'
import Box from '@mui/material/Box'
import Button from '@mui/material/Button'
import CircularProgress from '@mui/material/CircularProgress'
import Dialog from '@mui/material/Dialog'
import Typography from '@mui/material/Typography'
import { useMutation, useQueryClient } from '@tanstack/react-query'
import { useEffect, useRef, useState, type ReactNode } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { ErrorDeApi } from '../../api/errores'
import { EstadoCobranza } from '../../componentes/Indicadores'
import { formatoFechaHora, formatoMoneda } from '../../lib/formato'
import { useBajoMd } from '../../lib/medidas'
import { cobranza, pagoEnLinea } from '../../tema/tokens'
import { claves, descargarTicket, pagos, useAPagar } from '../api'
import { Encabezado, Monto, Mono, soloLector, Subtitulo, Tarjeta, textoSutil } from '../piezas'
import { RUTA_BASE, RUTA_PAGAR, rutaDelPago } from '../Shell'
import { type TagResidente } from '../textos'
import { errorDelPagar, motivoDeDevolucion, type PagoEnLinea } from './pago'
import { ResumenDelPago } from './Pagar'
import { DatosDelComercio, TarjetaResultado, TONOS } from './piezasPago'
import {
  celularEnmascarado, conceptoDelPago, enGrupos, esBbva, fechaDeLinea, montoParaCopiar, pagadosHasta, pagasteSpei, pagosDeLaDivision, paraCopiar, vencimiento,
  vencimientoCorto, type DesenlaceSpei,
} from './spei'

// El pago por SPEI en `/residente/pagos/:id` (spec 025, T-8; diseño 025, frames 07, 08 y 10 a 14): la referencia mientras está pendiente
// y el desenlace después. El estado sale siempre de `GET /residente/pagos/:id`; la página lo consulta cada 30 s mientras está visible.

function Titulo({ children, enfocar }: { children: ReactNode; enfocar: string }) {
  const ref = useRef<HTMLHeadingElement>(null)
  // El foco va al título en cada desenlace nuevo: el lector anuncia el resultado sin depender de una región viva.
  useEffect(() => ref.current?.focus(), [enfocar])
  return <Typography ref={ref} tabIndex={-1} variant="h1" sx={{ fontSize: 22, outline: 'none' }}>{children}</Typography>
}

const Botones = ({ children }: { children: ReactNode }) => (
  <Box sx={{ display: 'flex', flexDirection: { xs: 'column', sm: 'row' }, gap: 2, width: '100%', mt: 1 }}>{children}</Box>
)
const IrAInicio = ({ principal = true }: { principal?: boolean }) => (
  <Button component={Link} to={RUTA_BASE} variant={principal ? 'contained' : 'outlined'} size="large" sx={{ minHeight: 48, flex: 1 }}>Ir a Inicio</Button>
)
const parrafo = (t: ReactNode, sutil = false) => <Box component="p" sx={{ m: 0, maxWidth: 480, ...(sutil ? { fontSize: 14, color: 'text.secondary' } : {}) }}>{t}</Box>
const nota = { fontSize: 13, color: 'text.secondary', bgcolor: 'paper', borderRadius: 1.5, px: 2.5, py: 2, width: '100%', textAlign: 'left' } as const

// --- Frame 07: la referencia ---

/** Un dato con «Copiar» (D-7): 44 px; al copiar dice «Copiada» en verde 3 s y lo anuncia al lector. */
function Dato({ etiqueta, valor, copia, texto = false, destacado = false }: { etiqueta: string; valor: string; copia: string; texto?: boolean; destacado?: boolean }) {
  const [copiado, setCopiado] = useState(false)
  const bajoMd = useBajoMd()
  useEffect(() => {
    if (!copiado) return
    const t = setTimeout(() => setCopiado(false), 3000)
    return () => clearTimeout(t)
  }, [copiado])
  const copiar = () => {
    void navigator.clipboard?.writeText(copia).then(() => setCopiado(true), () => undefined)
  }
  return (
    <Box component="li" sx={{
      display: 'grid', gridTemplateColumns: 'minmax(0,1fr) auto', columnGap: 3, rowGap: 0.5, alignItems: 'center', py: 2.5, borderBottom: 1, borderColor: 'hairline',
      '&:last-of-type': { borderBottom: 0 }, ...(destacado ? { bgcolor: 'paper', mx: -3, px: 3, borderRadius: 1.5, borderBottom: 0 } : {}),
    }}>
      <Box component="span" sx={{ fontSize: 13, color: 'text.secondary', fontWeight: 600 }}>{etiqueta}</Box>
      <Button
        variant="outlined"
        onClick={copiar}
        startIcon={copiado ? <CheckIcon /> : <ContentCopyIcon />}
        aria-label={copiado ? undefined : `Copiar ${etiqueta === 'CLABE' ? etiqueta : etiqueta.split(' (')[0]!.toLowerCase()}`}
        sx={{
          gridColumn: 2, gridRow: bajoMd ? 1 : '1 / span 2', minHeight: 44, px: 2.5, whiteSpace: 'nowrap',
          ...(copiado ? { color: cobranza.ok.ink, borderColor: cobranza.ok.ink, bgcolor: cobranza.ok.bg } : {}),
        }}
      >
        <span aria-live="polite">{copiado ? 'Copiada' : 'Copiar'}</span>
      </Button>
      <Box component="span" sx={{ gridColumn: bajoMd ? '1 / span 2' : 1, fontSize: 20, fontWeight: 700, overflowWrap: 'anywhere', letterSpacing: texto ? 0 : '.02em' }}>
        {texto ? valor : <Mono>{valor}</Mono>}
      </Box>
    </Box>
  )
}

/** Q2-A, frame 08: la confirmación de «Cancelar referencia»; el foco empieza en «No, conservarla» y Esc cierra sin cancelar. */
function DialogoCancelar({ pago, onCerrar }: { pago: PagoEnLinea; onCerrar: () => void }) {
  const clientes = useQueryClient()
  const cancelar = useMutation({
    mutationFn: () => pagos.cancelar(pago.id),
    onSuccess: (nuevo) => {
      clientes.setQueryData(claves.pago(pago.id), nuevo)
      void clientes.invalidateQueries({ queryKey: claves.aPagar })
      onCerrar()
    },
    // Ya no se podía cancelar (llegó la transferencia o venció): se relee el pago.
    onError: () => void clientes.invalidateQueries({ queryKey: claves.pago(pago.id) }),
  })
  return (
    <Dialog open onClose={onCerrar} aria-labelledby="cancelar-titulo" aria-describedby="cancelar-detalle" slotProps={{ paper: { role: 'alertdialog', sx: { p: 4, maxWidth: 480 } } }}>
      <Box component="h2" id="cancelar-titulo" sx={{ m: 0, mb: 2, fontSize: 18 }}>¿Cancelar la referencia?</Box>
      <Box id="cancelar-detalle" sx={{ fontSize: 15 }}>
        <Box component="p" sx={{ mt: 0 }}>Ya no podrás transferir a esta CLABE con esta referencia.</Box>
        <Box component="ul" sx={{ m: 0, mb: 3, pl: 5, fontSize: 14, display: 'grid', gap: 1.5 }}>
          <li><strong>Si ya transferiste, no la canceles.</strong> La transferencia puede tardar en llegar.</li>
          <li>Si después llega dinero a esta referencia, lo aplicamos si todavía corresponde. Si no, te contactamos para devolverlo.</li>
        </Box>
      </Box>
      {cancelar.isError && <Box role="alert" sx={{ color: 'error.main', fontSize: 14, mb: 2 }}>{cancelar.error instanceof ErrorDeApi ? cancelar.error.message : 'No pudimos cancelarla. Reintenta.'}</Box>}
      <Box sx={{ display: 'flex', justifyContent: 'flex-end', gap: 2, flexWrap: 'wrap' }}>
        <Button variant="outlined" autoFocus onClick={onCerrar} sx={{ minHeight: 44 }}>No, conservarla</Button>
        <Button variant="contained" color="error" loading={cancelar.isPending} onClick={() => cancelar.mutate()} sx={{ minHeight: 44 }}>Sí, cancelar</Button>
      </Box>
    </Dialog>
  )
}

export function ReferenciaSpei({ pago }: { pago: PagoEnLinea & { spei: NonNullable<PagoEnLinea['spei']> } }) {
  const bajoMd = useBajoMd()
  const [cancelando, setCancelando] = useState(false)
  const s = pago.spei
  const importe = formatoMoneda(s.importeCentavos)
  const qp = conceptoDelPago(pago.conceptos)
  const division = pago.division ? ` · pago ${pago.division.numero} de ${pago.division.de}` : ''

  const datos = (
    <Tarjeta titulo={`Datos para tu transferencia${division}`} etiqueta="Datos para tu transferencia">
      <Box sx={{ px: 4, pb: 4, display: 'grid', gap: 3 }}>
        <Box component="ul" sx={{ listStyle: 'none', m: 0, p: 0 }}>
          <Dato etiqueta="CLABE" valor={enGrupos(s.clabe)} copia={paraCopiar(s.clabe)} />
          {s.banco && <Dato etiqueta="Banco" valor={s.banco} copia={s.banco} texto />}
          {s.referencia && <Dato etiqueta="Referencia (escríbela en el concepto)" valor={enGrupos(s.referencia)} copia={paraCopiar(s.referencia)} />}
          <Dato etiqueta="Monto exacto" valor={importe} copia={montoParaCopiar(s.importeCentavos)} destacado />
        </Box>
        <Box sx={{ display: 'flex', gap: 2, alignItems: 'center', fontSize: 15, fontWeight: 600 }}>
          <ScheduleIcon aria-hidden="true" sx={{ fontSize: 20, color: 'primary.main' }} />Vence el {vencimiento(s.venceEn)}
        </Box>
        {esBbva(s) && (
          <Box sx={{ display: 'flex', gap: 2.5, alignItems: 'flex-start', bgcolor: 'paper', borderRadius: 1.5, px: 3, py: 2.5, fontSize: 14 }}>
            <AccountBalanceIcon aria-hidden="true" sx={{ fontSize: 20, color: 'primary.main', mt: '1px' }} />
            <span><strong>¿Tu banco es BBVA?</strong> Paga en «Pago de servicios» con el convenio <Mono>{s.convenio}</Mono> y la referencia de arriba, en lugar de transferir a la CLABE.</span>
          </Box>
        )}
        <Box role="note" sx={{ display: 'flex', gap: 2.5, alignItems: 'flex-start', border: `1px solid ${cobranza.avisar.ink}`, borderLeft: `4px solid ${cobranza.avisar.ink}`, bgcolor: cobranza.avisar.bg, borderRadius: 1.5, px: 3, py: 2.5, fontSize: 14 }}>
          <WarningIcon aria-hidden="true" sx={{ fontSize: 20, color: cobranza.avisar.ink, mt: '1px' }} />
          <span><Box component="strong" sx={{ display: 'block', fontSize: 15 }}>Transfiere el monto exacto: {importe}</Box>
            En una sola transferencia y con la referencia en el concepto. Si llega otro monto, no podemos aplicarlo y te lo devolvemos.</span>
        </Box>
      </Box>
    </Tarjeta>
  )
  const lado = (
    <Tarjeta etiqueta="Qué pagas" sx={{ p: 4, display: 'grid', gap: 2.5, alignContent: 'start' }}>
      <Box role="status" sx={{ display: 'flex', gap: 2, alignItems: 'center', fontSize: 14, color: pagoEnLinea.enProceso.ink, bgcolor: pagoEnLinea.enProceso.bg, borderRadius: 1.5, px: 3, py: 2 }}>
        <CircularProgress size={18} thickness={5} aria-hidden="true" />Esperando tu transferencia
      </Box>
      <Subtitulo>Qué pagas</Subtitulo>
      <ResumenDelPago lineas={[{ ...qp, centavos: pago.totalCentavos }]} ivaCentavos={0} cargoCentavos={pago.cargoServicioCentavos} totalCentavos={pago.importeCentavos} />
      <Box component="ol" sx={{ m: 0, pl: 5, fontSize: 14, display: 'grid', gap: 1 }}>
        <li>Abre la app de tu banco y elige transferir (SPEI).</li>
        <li>Agrega la CLABE. Pon el monto exacto y la referencia en el concepto.</li>
        <li>Listo: cuando llegue, lo aplicamos y aquí verás tu ticket.</li>
      </Box>
      <Box component="p" sx={{ ...textoSutil, m: 0 }}>Esta página se actualiza sola. Puedes cerrarla: tu referencia sigue en Inicio.</Box>
      <Button variant="outlined" color="error" size="large" onClick={() => setCancelando(true)} sx={{ minHeight: 48 }}>Cancelar referencia</Button>
    </Tarjeta>
  )
  return (
    <>
      <Box component={Link} to={RUTA_BASE} sx={{ display: 'inline-flex', alignItems: 'center', gap: 1.5, minHeight: 44, color: 'primary.main', fontWeight: 600, textDecoration: 'none', justifySelf: 'start' }}>
        <ArrowBackIcon aria-hidden="true" sx={{ fontSize: 20 }} />Inicio
      </Box>
      <Encabezado titulo={`Transfiere ${importe}`} apoyo="Desde la app o la banca en línea de tu banco, antes de que venza la referencia." />
      {bajoMd ? <>{datos}{lado}</> : (
        <Box sx={{ display: 'grid', gridTemplateColumns: 'minmax(0,1fr) 400px', gap: 6, alignItems: 'start' }}>
          {datos}
          <Box sx={{ position: 'sticky', top: 16 }}>{lado}</Box>
        </Box>
      )}
      {cancelando && <DialogoCancelar pago={pago} onCerrar={() => setCancelando(false)} />}
    </>
  )
}

// --- Frames 10 a 14: los desenlaces ---

function DescargarTicket({ ticketId, folio, principal = false }: { ticketId: string; folio: number | null; principal?: boolean }) {
  const descarga = useMutation({ mutationFn: () => descargarTicket(ticketId, folio ?? undefined) })
  return (
    <Box sx={{ flex: 1, display: 'grid', gap: 0.5 }}>
      <Button variant={principal ? 'contained' : 'outlined'} size="large" startIcon={<DownloadIcon />} loading={descarga.isPending} onClick={() => descarga.mutate()} sx={{ minHeight: 48 }}>
        Descargar el ticket
      </Button>
      {descarga.isError && <Box role="alert" sx={{ fontSize: 13, color: 'error.main' }}>{descarga.error.message}</Box>}
    </Box>
  )
}

/** D-13: el detalle del aplicado en el orden del PDF de la T-1 (total del ticket, cargo, total pagado); los TAGs en un renglón. */
function DetalleAplicado({ pago, tags }: { pago: PagoEnLinea; tags: TagResidente[] }) {
  const fila = (etiqueta: ReactNode, valor: ReactNode) => (
    <Box sx={{ display: 'flex', justifyContent: 'space-between', gap: 3, py: 1, minHeight: 36, alignItems: 'center', borderBottom: 1, borderColor: 'hairline', '&:last-of-type': { borderBottom: 0 } }}>
      {/* Frame 10 a 360: la etiqueta no se encoge ni se parte («Pagast / e»); el valor es el que se acomoda en varias líneas. */}
      <Box component="dt" sx={{ color: 'text.secondary', flexShrink: 0, whiteSpace: 'nowrap' }}>{etiqueta}</Box>
      <Box component="dd" sx={{ m: 0, textAlign: 'right', minWidth: 0 }}>{valor}</Box>
    </Box>
  )
  const hasta = pagadosHasta(pago.conceptos)
  const estados = new Set(tags.filter((t) => pago.conceptos.some((c) => c.tagId === t.id)).map((t) => t.estadoCobranza))
  const pagaste = pagasteSpei(pago.conceptos)
  return (
    <Box component="dl" sx={{ m: 0, width: '100%', textAlign: 'left', borderTop: 1, borderColor: 'hairline' }}>
      {pago.folio !== null && fila('Ticket', <><Mono>{pago.folio}</Mono>{pago.aplicadoEn ? ` · ${formatoFechaHora(pago.aplicadoEn)}` : ''}</>)}
      {pagaste && fila('Pagaste', pagaste)}
      {fila('Total del ticket', <Mono>{formatoMoneda(pago.totalCentavos)}</Mono>)}
      {fila('Cargo por servicio en línea', <Mono>{formatoMoneda(pago.cargoServicioCentavos)}</Mono>)}
      {fila(<strong>Total pagado</strong>, <Mono><strong>{formatoMoneda(pago.importeCentavos)}</strong></Mono>)}
      {hasta.length > 0 && fila('Tus TAGs', (
        <Box sx={{ display: 'grid', justifyItems: 'end', gap: 0.5 }}>
          {estados.size === 1 && <EstadoCobranza estado={[...estados][0]!} />}
          {hasta.map(([mes, numeros]) => (
            <Box key={mes} component="span" sx={textoSutil}>{numeros.map((n, i) => <span key={n}>{i > 0 ? ', ' : ''}<Mono>{n}</Mono></span>)} · pagados hasta {mes}</Box>
          ))}
        </Box>
      ))}
      {fila('Método', 'En línea · transferencia SPEI')}
    </Box>
  )
}

/** Frame 11 (Q1-A, Q-3 B): falta el siguiente pago de la división; el servidor guardó la elección y el botón genera directo su referencia. */
function SiguientePago({ pago }: { pago: PagoEnLinea & { division: NonNullable<PagoEnLinea['division']> } }) {
  const navegar = useNavigate()
  const clientes = useQueryClient()
  const aPagar = useAPagar(true, null)
  const llave = useRef<string | null>(null)
  const crear = useMutation({
    mutationFn: () => pagos.crear((llave.current ??= crypto.randomUUID()), null),
    onSuccess: (nuevo) => {
      llave.current = null
      void clientes.invalidateQueries({ queryKey: claves.aPagar })
      clientes.setQueryData(claves.pago(nuevo.id), nuevo)
      navegar(rutaDelPago(nuevo.id))
    },
    onError: (e) => { if (e instanceof ErrorDeApi && e.estado >= 400 && e.estado < 500) llave.current = null },
  })
  const a = aPagar.data
  if (a?.pagoEnCurso) {
    return (
      <Box sx={{ width: '100%', textAlign: 'left', border: '2px solid', borderColor: 'primary.main', borderRadius: 1.5, p: 3, bgcolor: 'paper' }}>
        <Button component={Link} to={rutaDelPago(a.pagoEnCurso.id)} variant="contained" fullWidth sx={{ minHeight: 48 }}>Ver la referencia del siguiente pago</Button>
      </Box>
    )
  }
  const sig = a?.division[0]
  // Solo si la API sigue la misma división (lo que falta pudo pagarse en la caja o cambiar): no se inventa el siguiente pago.
  if (!a || !sig || sig.numero !== pago.division.numero + 1) return null
  const grupo = pagosDeLaDivision(a, { conPeriodo: true })[0]!
  const error = crear.isError ? errorDelPagar(crear.error) : null
  return (
    <Box component="section" aria-labelledby="siguiente-pago" sx={{ width: '100%', textAlign: 'left', border: '2px solid', borderColor: 'primary.main', borderRadius: 1.5, p: 3, display: 'grid', gap: 1.5, bgcolor: 'paper' }}>
      <Box component="strong" id="siguiente-pago" sx={{ fontSize: 15 }}>Falta el pago {grupo.numero} de {grupo.de}</Box>
      {grupo.lineas.map((l) => <Box key={l} component="span">{l}</Box>)}
      <Box component="span" sx={textoSutil}>
        Cuotas {formatoMoneda(grupo.cuotasCentavos)} + cargo por servicio en línea {formatoMoneda(grupo.cargoCentavos)} = <Monto>{formatoMoneda(grupo.importeCentavos)}</Monto>
      </Box>
      {error && <Box role="alert" sx={{ fontSize: 14, color: error.tipo === 'error' ? 'error.main' : 'text.primary' }}>{error.tipo === 'bloqueo' ? `${error.titulo} ${error.texto}` : error.texto}</Box>}
      <Button variant="contained" size="large" startIcon={<AccountBalanceIcon />} loading={crear.isPending} onClick={() => crear.mutate()} sx={{ minHeight: 48, height: 'auto', py: 1.25, lineHeight: 1.3 }}>
        Generar referencia del pago {grupo.numero}
      </Button>
    </Box>
  )
}

/** Las anualidades del pago, para volver a Pagar con lo mismo elegido (frame 12: «Generar otra referencia»). */
const anualesDe = (pago: PagoEnLinea) => [...new Set(pago.conceptos.flatMap((c) => (c.tipo === 'anual' && c.tagId ? [c.tagId] : [])))]

function OtraReferencia({ pago }: { pago: PagoEnLinea }) {
  return (
    <Button component={Link} to={RUTA_PAGAR} state={{ anual: anualesDe(pago) }} variant="contained" size="large" startIcon={<RefreshIcon />} sx={{ minHeight: 48, flex: 1 }}>
      Generar otra referencia
    </Button>
  )
}

const SI_LLEGA = (
  <Box component="p" sx={{ ...nota, m: 0 }}>
    <strong>¿Ya transferiste?</strong> No transfieras otra vez. Si el dinero llega, lo aplicamos si todavía corresponde; si no, te contactamos para devolverlo.
  </Box>
)

function Paso({ icono, texto, detalle }: { icono: ReactNode; texto: ReactNode; detalle: string | null }) {
  return (
    <Box component="li" sx={{ display: 'flex', gap: 2, alignItems: 'flex-start', textAlign: 'left' }}>
      <Box aria-hidden="true" sx={{ '& svg': { fontSize: 20, mt: '2px' } }}>{icono}</Box>
      <Box><Box>{texto}</Box>{detalle && <Box sx={{ fontSize: 13, color: 'text.secondary' }}>{detalle}</Box>}</Box>
    </Box>
  )
}

export function ResultadoSpei({ pago, d, tags, celular }: { pago: PagoEnLinea; d: DesenlaceSpei; tags: TagResidente[]; celular: string | null }) {
  const monto = (centavos: number) => <Monto sx={{ fontSize: 30 }}>{formatoMoneda(centavos)}</Monto>
  switch (d) {
    case 'preparando':
    case 'esperando':
      return (
        <TarjetaResultado tono="azul" icono={<CircularProgress size={30} aria-hidden="true" />}>
          <Titulo enfocar={d}>Preparando tu referencia…</Titulo>
          {parrafo(<>Estamos generando la CLABE y la referencia de tu pago de <Monto>{formatoMoneda(pago.importeCentavos)}</Monto>. Tarda unos segundos.</>)}
        </TarjetaResultado>
      )
    case 'aplicado': {
      const parte = pago.division && pago.division.numero < pago.division.de ? pago.division : null
      return (
        <TarjetaResultado tono="verde" icono={<CheckCircleIcon />}>
          <Titulo enfocar={d}>{pago.division ? `Pago ${pago.division.numero} de ${pago.division.de} aplicado` : 'Pago aplicado'}</Titulo>
          {monto(pago.importeCentavos)}
          {parrafo(parte ? 'Recibimos tu transferencia. Ya está en tu cuenta y el ticket en Mis tickets.' : 'Recibimos tu transferencia. Tu pago ya está en tu cuenta y el ticket en Mis tickets.')}
          {parte && <SiguientePago pago={{ ...pago, division: parte }} />}
          <DetalleAplicado pago={pago} tags={tags} />
          <Botones>
            <IrAInicio principal={!parte} />
            {pago.ticketId && <DescargarTicket ticketId={pago.ticketId} folio={pago.folio} />}
          </Botones>
        </TarjetaResultado>
      )
    }
    case 'vencida':
    case 'cancelada':
      return (
        <TarjetaResultado tono="gris" icono={d === 'vencida' ? <ScheduleIcon /> : <CancelIcon />}>
          <Titulo enfocar={d}>{d === 'vencida' ? 'Tu referencia venció' : 'Cancelaste la referencia'}</Titulo>
          {monto(pago.importeCentavos)}
          {parrafo(d === 'vencida'
            ? `No recibimos tu transferencia antes del ${vencimientoCorto(pago.expiraEn)}. No se aplicó ningún pago a tu cuenta.`
            : 'Ya no transfieras a esa CLABE con esa referencia.')}
          {SI_LLEGA}
          <Botones><OtraReferencia pago={pago} /><IrAInicio principal={false} /></Botones>
          {d === 'vencida' && parrafo('También puedes pagar en la caja de tu privada, sin cargo por servicio.', true)}
        </TarjetaResultado>
      )
    case 'devolviendo':
    case 'devuelta': {
      const devuelta = d === 'devuelta'
      const aDevolver = pago.aDevolverCentavos ?? pago.recibidoCentavos ?? pago.importeCentavos
      const motivo = motivoDeDevolucion(pago.motivo, pago.conceptos)
      const distinto = pago.motivo === 'MONTO_DISTINTO' && pago.recibidoCentavos !== null
      return (
        <TarjetaResultado tono="violeta" icono={<UndoIcon />}>
          <Titulo enfocar={d}>{devuelta ? 'Te devolvimos tu transferencia' : 'Te vamos a devolver tu transferencia'}</Titulo>
          {monto(aDevolver)}
          {parrafo(distinto
            ? <>Llegaron <strong>{formatoMoneda(pago.recibidoCentavos!)}</strong> y la referencia era por <strong>{formatoMoneda(pago.importeCentavos)}</strong>. Como el monto no coincide, no pudimos aplicarlo. Lo que debías sigue pendiente.</>
            : motivo
              ? <>Llegó tu transferencia, pero ya no aplicaba: <strong>{motivo}</strong>.</>
              : 'Llegó tu transferencia, pero ya no se podía aplicar (por ejemplo, ya había otro pago de esos meses).')}
          <Box component="ul" sx={{ listStyle: 'none', m: 0, p: 0, display: 'grid', gap: 2, justifySelf: 'stretch' }}>
            <Paso icono={<CheckCircleIcon sx={{ color: TONOS.verde.tinta }} />} texto="Recibimos tu transferencia" detalle={pago.recibidoEn ? fechaDeLinea(pago.recibidoEn) : null} />
            <Paso
              icono={devuelta ? <CheckCircleIcon sx={{ color: TONOS.verde.tinta }} /> : <PhoneIcon sx={{ color: TONOS.violeta.tinta }} />}
              texto={<>Te llamamos{celular ? <> al <Mono>{celularEnmascarado(celular)}</Mono></> : ''} para pedirte la CLABE de tu cuenta</>}
              detalle={devuelta ? 'Hecho.' : 'en los próximos días hábiles'}
            />
            <Paso
              icono={devuelta ? <CheckCircleIcon sx={{ color: TONOS.verde.tinta }} /> : <RadioButtonUncheckedIcon sx={{ color: 'text.secondary' }} />}
              texto={`Te transferimos ${formatoMoneda(aDevolver)} a tu cuenta`}
              detalle={devuelta
                ? [pago.reembolsadoEn ? fechaDeLinea(pago.reembolsadoEn) : null, pago.claveRastreo ? `clave de rastreo ${pago.claveRastreo}` : null].filter(Boolean).join(' · ')
                : 'en un máximo de 10 días hábiles desde que nos das tu cuenta'}
            />
          </Box>
          {!devuelta && <Box component="p" sx={{ ...nota, m: 0 }}><strong>Cuídate:</strong> solo te pediremos tu CLABE. Nunca tu NIP, contraseñas ni códigos.</Box>}
          <Botones><IrAInicio /></Botones>
          <DatosDelComercio corto />
          <Box component="span" sx={soloLector}>{devuelta ? 'Devolución hecha.' : 'Devolución pendiente.'}</Box>
        </TarjetaResultado>
      )
    }
    case 'rechazado':
      return (
        <TarjetaResultado tono="rojo" icono={<ErrorIcon />}>
          <Titulo enfocar={d}>No pudimos generar tu referencia</Titulo>
          {monto(pago.importeCentavos)}
          {parrafo('No se hizo ningún cargo. Puedes intentarlo otra vez.')}
          <Botones><OtraReferencia pago={pago} /><IrAInicio principal={false} /></Botones>
          {parrafo('También puedes pagar en la caja de tu privada, sin cargo por servicio.', true)}
        </TarjetaResultado>
      )
  }
}
