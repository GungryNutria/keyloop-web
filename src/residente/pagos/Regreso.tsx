import CheckCircleIcon from '@mui/icons-material/CheckCircle'
import DownloadIcon from '@mui/icons-material/Download'
import ErrorIcon from '@mui/icons-material/Error'
import InfoIcon from '@mui/icons-material/InfoOutlined'
import RefreshIcon from '@mui/icons-material/Refresh'
import UndoIcon from '@mui/icons-material/Undo'
import Box from '@mui/material/Box'
import Button from '@mui/material/Button'
import CircularProgress from '@mui/material/CircularProgress'
import Typography from '@mui/material/Typography'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { useEffect, useRef, useState, type ReactNode } from 'react'
import { Link, useParams } from 'react-router-dom'
import { ErrorDeApi } from '../../api/errores'
import { EstadoCobranza } from '../../componentes/Indicadores'
import { suspendidoVigente } from '../../lib/estadoCobranza'
import { formatoFechaHora, formatoMes, formatoMoneda } from '../../lib/formato'
import { claves, descargarTicket, pagos, useYo } from '../api'
import { useInicio } from '../inicio/Inicio'
import { Dato, Datos, ErrorDeBloque, Esqueleto, Hueso, Monto, Mono, Tarjeta } from '../piezas'
import { RUTA_BASE, RUTA_PAGAR } from '../Shell'
import { numeroDeTag, type TagResidente } from '../textos'
import { CONSULTA_HASTA_MS, DEVOLUCION_POR_ANULACION, desenlace, esAbierto, esDevolucionPorAnulacion, motivoDeDevolucion, resumenDelPago, siguienteConsulta, type ConceptoPago, type Desenlace, type PagoEnLinea } from './pago'
import { ReferenciaSpei, ResultadoSpei } from './PagoSpei'
import { DatosDelComercio, TarjetaResultado, TONOS } from './piezasPago'
import { desenlaceSpei, siguienteConsultaSpei } from './spei'

// Regreso de Openpay (spec 020 F2, T-6; diseño 020-f2, frames 04 a 07): `/residente/pagos/:id` es la `redirect_url`. El estado sale
// siempre de `GET /residente/pagos/:id` (cada 3 s hasta 60 s), nunca de la URL (`?id=` de Openpay se ignora). Sin redirección
// automática: «Ir a Inicio» es un botón (decisión del Chief; WCAG 2.2.1).
// Spec 025 (T-8): un pago por SPEI se pinta con `PagoSpei` (la referencia y sus desenlaces) y se consulta cada 30 s mientras la página
// está visible, sin el tope de 60 s. Lo de tarjeta se queda para los pagos de antes de la 025.

const DESENLACES_QUE_MUEVEN_LA_CUENTA: readonly Desenlace[] = ['aplicado', 'devolviendo', 'devuelto']

function Titulo({ children, enfocar }: { children: ReactNode; enfocar: string }) {
  const ref = useRef<HTMLHeadingElement>(null)
  // El foco va al título en cada desenlace nuevo: el lector anuncia el resultado sin depender de una región viva.
  useEffect(() => ref.current?.focus(), [enfocar])
  return <Typography ref={ref} tabIndex={-1} variant="h1" sx={{ fontSize: 22, outline: 'none' }}>{children}</Typography>
}

const IrAInicio = ({ principal = true }: { principal?: boolean }) => (
  <Button component={Link} to={RUTA_BASE} variant={principal ? 'contained' : 'outlined'} size="large" sx={{ minHeight: 48, flex: 1 }}>Ir a Inicio</Button>
)

const Botones = ({ children }: { children: ReactNode }) => (
  <Box sx={{ display: 'flex', flexDirection: { xs: 'column', sm: 'row' }, gap: 2, width: '100%', mt: 1 }}>{children}</Box>
)

function Paso({ icono, texto, detalle }: { icono: ReactNode; texto: string; detalle: string }) {
  return (
    <Box component="li" sx={{ display: 'flex', gap: 2, alignItems: 'flex-start', textAlign: 'left' }}>
      <Box aria-hidden="true" sx={{ '& svg': { fontSize: 20, mt: '2px' } }}>{icono}</Box>
      <Box>
        <Box>{texto}</Box>
        <Box sx={{ fontSize: 13, color: 'text.secondary' }}>{detalle}</Box>
      </Box>
    </Box>
  )
}

function DescargarTicket({ ticketId, folio }: { ticketId: string; folio: number | null }) {
  const descarga = useMutation({ mutationFn: () => descargarTicket(ticketId, folio ?? undefined) })
  return (
    <Box sx={{ flex: 1, display: 'grid', gap: 0.5 }}>
      <Button variant="outlined" size="large" startIcon={<DownloadIcon />} loading={descarga.isPending} onClick={() => descarga.mutate()} sx={{ minHeight: 48 }}>
        Descargar el ticket
      </Button>
      {descarga.isError && <Box role="alert" sx={{ fontSize: 13, color: 'error.main' }}>{descarga.error.message}</Box>}
    </Box>
  )
}

/** Un renglón por TAG (o la casa) del aplicado (frame 05): su estado de hoy, de Inicio (se relee al aplicarse), y hasta cuándo quedó. */
function DatoDelConcepto({ concepto: c, tags }: { concepto: ConceptoPago; tags: TagResidente[] }) {
  const tag = c.tipo === 'mensual' ? tags.find((t) => t.id === c.tagId) : undefined
  const etiqueta = c.tipo === 'cuota_unidad' ? `Casa ${c.unidad ?? ''}`.trim() : `TAG ${numeroDeTag(c.numero ?? '')}`
  return (
    <Dato etiqueta={etiqueta}>
      <Box sx={{ display: 'grid', justifyItems: 'end', gap: 0.5 }}>
        {tag && <EstadoCobranza estado={tag.estadoCobranza} suspendido={suspendidoVigente(tag.suspendido)} />}
        <Box component="span" sx={{ fontSize: 13, color: 'text.secondary' }}>pagado hasta {formatoMes(c.hastaMes)}</Box>
      </Box>
    </Dato>
  )
}

function Resultado({ pago, d, onRevisar, tags }: { pago: PagoEnLinea; d: Desenlace; onRevisar: () => void; tags: TagResidente[] }) {
  const monto = <Monto sx={{ fontSize: 30 }}>{formatoMoneda(pago.totalCentavos)}</Monto>
  const texto = (t: ReactNode, sutil = false) => <Box component="p" sx={{ m: 0, maxWidth: 460, ...(sutil ? { fontSize: 14, color: 'text.secondary' } : {}) }}>{t}</Box>
  switch (d) {
    case 'preparando':
    case 'confirmando':
      return (
        <TarjetaResultado tono="azul" icono={<CircularProgress size={30} aria-hidden="true" />}>
          <Titulo enfocar={d}>{d === 'preparando' ? 'Preparando tu pago…' : 'Confirmando tu pago…'}</Titulo>
          {texto(d === 'preparando'
            ? <>Estamos creando tu pago de <Monto>{formatoMoneda(pago.totalCentavos)}</Monto> con Openpay. Tarda unos segundos.</>
            : <>Estamos revisando con Openpay que el cargo de <Monto>{formatoMoneda(pago.totalCentavos)}</Monto> quedó hecho. Tarda unos segundos.</>)}
          {texto('No cierres esta página ni vuelvas a pagar.', true)}
        </TarjetaResultado>
      )
    case 'sin_respuesta':
      return (
        <TarjetaResultado tono="azul" icono={<InfoIcon />}>
          <Titulo enfocar={d}>Tu pago sigue en confirmación</Titulo>
          {texto(<>Todavía no tenemos la respuesta de Openpay sobre tu pago de <Monto>{formatoMoneda(pago.totalCentavos)}</Monto>.</>)}
          {texto('No pagues otra vez. Si se aplica, lo verás en Tickets en unos minutos.', true)}
          <Botones>
            <IrAInicio />
            <Button variant="outlined" size="large" startIcon={<RefreshIcon />} onClick={onRevisar} sx={{ minHeight: 48, flex: 1 }}>Revisar otra vez</Button>
          </Botones>
        </TarjetaResultado>
      )
    case 'aplicado':
      return (
        <TarjetaResultado tono="verde" icono={<CheckCircleIcon />}>
          <Titulo enfocar={d}>Pago aplicado</Titulo>
          {monto}
          {texto('Listo. Tu pago ya está en tu cuenta y el ticket en Mis tickets.')}
          <Box sx={{ width: '100%', borderTop: 1, borderColor: 'hairline', textAlign: 'left', '& > dl > div': { px: 0 } }}>
            <Datos>
              {pago.folio !== null && (
                <Dato etiqueta="Ticket"><Mono>{pago.folio}</Mono>{pago.aplicadoEn ? ` · ${formatoFechaHora(pago.aplicadoEn)}` : ''}</Dato>
              )}
              {resumenDelPago(pago.conceptos) && <Dato etiqueta="Pagaste">{resumenDelPago(pago.conceptos)}</Dato>}
              {pago.conceptos.map((c) => <DatoDelConcepto key={`${c.tipo}-${c.tagId ?? c.unidad}`} concepto={c} tags={tags} />)}
              <Dato etiqueta="Método">Tarjeta en línea · Openpay</Dato>
            </Datos>
          </Box>
          <Botones>
            <IrAInicio />
            {pago.ticketId && <DescargarTicket ticketId={pago.ticketId} folio={pago.folio} />}
          </Botones>
        </TarjetaResultado>
      )
    case 'rechazado':
    case 'expirado':
      return (
        <TarjetaResultado tono="rojo" icono={<ErrorIcon />}>
          <Titulo enfocar={d}>{d === 'rechazado' ? 'Tu pago no se completó' : 'El intento de pago venció'}</Titulo>
          {monto}
          {d === 'rechazado' ? (
            <>
              {texto('Openpay o tu banco no autorizaron el cargo. No se aplicó ningún pago a tu cuenta.')}
              {texto('Revisa los datos de tu tarjeta o usa otra. Si tu banco te pide confirmar la compra, acéptala en su app.', true)}
            </>
          ) : (
            texto('No se hizo ningún cargo. Puedes intentarlo otra vez.')
          )}
          <Botones>
            <Button component={Link} to={RUTA_PAGAR} variant="contained" size="large" startIcon={<RefreshIcon />} sx={{ minHeight: 48, flex: 1 }}>Intentar otra vez</Button>
            <IrAInicio principal={false} />
          </Botones>
          {texto('También puedes pagar en la caja de tu privada.', true)}
        </TarjetaResultado>
      )
    case 'devolviendo':
    case 'devuelto': {
      const motivo = motivoDeDevolucion(pago.motivo, pago.conceptos)
      const anulado = esDevolucionPorAnulacion(pago.motivo)
      return (
        <TarjetaResultado tono="violeta" icono={<UndoIcon />}>
          <Titulo enfocar={d}>{d === 'devuelto' ? 'Te devolvimos tu pago' : 'Estamos devolviendo tu pago'}</Titulo>
          {monto}
          {texto(anulado
            ? <><strong>{DEVOLUCION_POR_ANULACION.texto}</strong> a la misma tarjeta.</>
            : motivo
              ? <>Openpay cobró tu pago, pero ya no aplicaba: <strong>{motivo}</strong>. Te lo devolvemos completo a la misma tarjeta.</>
              : 'Openpay cobró tu pago, pero ya no aplicaba (por ejemplo, esos meses ya se pagaron en la caja). Te lo devolvemos completo a la misma tarjeta.')}
          <Box component="ul" sx={{ listStyle: 'none', m: 0, p: 0, display: 'grid', gap: 2, justifySelf: 'stretch' }}>
            <Paso icono={<CheckCircleIcon sx={{ color: TONOS.verde.tinta }} />} texto="Pago cobrado por Openpay" detalle={anulado ? DEVOLUCION_POR_ANULACION.detalle : 'Ya no aplicaba a tu cuenta.'} />
            <Paso
              icono={<UndoIcon sx={{ color: TONOS.violeta.tinta }} />}
              texto={anulado ? DEVOLUCION_POR_ANULACION.paso : 'Devolución completa a la misma tarjeta'}
              detalle={d !== 'devuelto' ? 'En proceso.' : pago.reembolsadoEn
                ? `${formatoFechaHora(pago.reembolsadoEn)} · tu banco la refleja en 1 a 3 días hábiles, o según tu banco.`
                : 'Tu banco la refleja en 1 a 3 días hábiles, o según tu banco.'}
            />
          </Box>
          <Botones><IrAInicio /></Botones>
          <DatosDelComercio corto />
        </TarjetaResultado>
      )
    }
  }
}

export function RegresoDelPago() {
  const { id = '' } = useParams()
  const clientes = useQueryClient()
  const tags = useInicio().data?.tags ?? []
  const celular = useYo().data?.celular ?? null
  const [desde, setDesde] = useState(() => Date.now())
  const [agotado, setAgotado] = useState(false)
  const pago = useQuery({
    queryKey: claves.pago(id),
    queryFn: () => pagos.ver(id),
    refetchInterval: (q) => {
      const p = q.state.data
      return p?.medio === 'spei' ? siguienteConsultaSpei(desenlaceSpei(p)) : siguienteConsulta(p?.estado, Date.now() - desde)
    },
    // Un 404 (pago ajeno o inexistente) no se reintenta.
    retry: (n, e) => !(e instanceof ErrorDeApi && e.estado === 404) && n < 2,
  })

  useEffect(() => {
    const t = setTimeout(() => setAgotado(true), CONSULTA_HASTA_MS)
    return () => clearTimeout(t)
  }, [desde])

  const spei = pago.data?.medio === 'spei' ? desenlaceSpei(pago.data) : null
  const d = pago.data ? desenlace(pago.data.estado, spei === null && agotado && esAbierto(pago.data.estado)) : null
  useEffect(() => {
    // Lo que debe, los TAGs y los tickets cambian con el desenlace: Inicio y Tickets se releen.
    if (d && DESENLACES_QUE_MUEVEN_LA_CUENTA.includes(d)) {
      void clientes.invalidateQueries({ queryKey: claves.adeudo })
      void clientes.invalidateQueries({ queryKey: claves.aPagar })
      void clientes.invalidateQueries({ queryKey: claves.inicio })
      void clientes.invalidateQueries({ queryKey: claves.tickets })
    }
  }, [d, clientes])

  const revisar = () => {
    setAgotado(false)
    setDesde(Date.now())
    void pago.refetch()
  }

  let contenido: ReactNode
  if (pago.isPending) {
    contenido = <Esqueleto><Tarjeta sx={{ maxWidth: 600, mx: 'auto', width: '100%' }}><Box sx={{ p: 4, display: 'grid', gap: 2.5, justifyItems: 'center' }}><Hueso ancho="20%" alto={56} /><Hueso ancho="60%" alto={24} /><Hueso ancho="80%" /></Box></Tarjeta></Esqueleto>
  } else if (pago.isError && !pago.data) {
    contenido = pago.error instanceof ErrorDeApi && pago.error.estado === 404 ? (
      <TarjetaResultado tono="azul" icono={<InfoIcon />}>
        <Titulo enfocar="no-encontrado">No encontramos este pago</Titulo>
        <Box component="p" sx={{ m: 0 }}>Revisa tus pagos en Tickets o vuelve a Inicio.</Box>
        <Botones><IrAInicio /></Botones>
      </TarjetaResultado>
    ) : (
      <Box sx={{ maxWidth: 600, mx: 'auto', width: '100%' }}>
        <ErrorDeBloque error={pago.error} texto="No pudimos consultar tu pago. Reintenta; no pagues otra vez." onReintentar={revisar} />
      </Box>
    )
  } else if (pago.data && spei) {
    const p = pago.data
    contenido = spei === 'esperando' && p.spei ? <ReferenciaSpei pago={{ ...p, spei: p.spei }} /> : <ResultadoSpei pago={p} d={spei} tags={tags} celular={celular} />
  } else if (pago.data && d) {
    contenido = <Resultado pago={pago.data} d={d} onRevisar={revisar} tags={tags} />
  }

  // La referencia es una pantalla con encabezado (como Pagar); los desenlaces, una tarjeta centrada.
  if (spei === 'esperando') return <>{contenido}</>
  return <Box sx={{ pt: { xs: 0, md: 4 } }}>{contenido}</Box>
}
