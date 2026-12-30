import Box from '@mui/material/Box'
import Button from '@mui/material/Button'
import Table from '@mui/material/Table'
import TableBody from '@mui/material/TableBody'
import TableCell from '@mui/material/TableCell'
import TableFooter from '@mui/material/TableFooter'
import TableHead from '@mui/material/TableHead'
import TableRow from '@mui/material/TableRow'
import Typography from '@mui/material/Typography'
import { useEffect, useId, useRef, useState, type ReactNode } from 'react'
import { Link as RouterLink } from 'react-router-dom'
import { useAviso } from '../../componentes/Avisos'
import { ErrorDeAccion } from '../../componentes/AccionDirecta'
import { DialogoMotivo } from '../../componentes/DialogoMotivo'
import { Cargando, ErrorConReintento } from '../../componentes/Estados'
import { EstadoAdministrativo } from '../../componentes/Indicadores'
import { Panel } from '../../componentes/Panel'
import { ListaDeTarjetas } from '../../componentes/Tarjetas'
import { formatoHora, formatoMoneda } from '../../lib/formato'
import { useBajoSm } from '../../lib/medidas'
import { cobranza } from '../../tema/tokens'
import { mensajeDe } from '../configuracion/datos'
import { AgregarGasto } from './AgregarGasto'
import { useCancelarGastoDirecto } from './cancelarGasto'
import { useGastos, useRegistrarGasto, useSolicitarCancelacion } from './datos'
import { ESPERADO_CAMBIO, REVISA_TU_CONTEO, type CambioDelEsperado } from './cierre'
import { AVISO, MONO } from './Etiquetas'
import { cancelable, cancelacionPendiente, gastosQueCuentan, LARGO_MOTIVO, lineaDeTarjeta, porFolioDescendente, textoDeAgregado, textoDeGastos, type Gasto } from './gastos'

// Encabezado solo para lectores de pantalla (mismo patrón que Carga y el riel).
const OCULTO = { position: 'absolute', width: '1px', height: '1px', overflow: 'hidden', clip: 'rect(0 0 0 0)', whiteSpace: 'nowrap' } as const

/** UX-D14: "Cancelación pendiente" en el par `avisar`. En una tabla angosta va en dos renglones: si no, al concepto casi no le queda ancho. */
function Pendiente() {
  return (
    <Box component="span" sx={{ display: 'inline-flex', alignItems: 'center', minHeight: 24, px: 1.5, borderRadius: '2px', fontSize: 13, lineHeight: '18px', fontWeight: 600, textAlign: 'left', overflowWrap: 'normal', bgcolor: cobranza.avisar.bg, color: cobranza.avisar.ink }}>
      Cancelación pendiente
    </Box>
  )
}

/** El conteo que esa persona dejó a medias en este día. */
export interface ConteoAMedias { hora: string; cambio: CambioDelEsperado | null }

/** Frames 12 y 13. Agregar un gasto nunca borra el conteo. */
function AvisoDelConteo({ conteo: { hora, cambio }, agrega }: { conteo: ConteoAMedias; agrega: boolean }) {
  if (!cambio) return <Typography variant="body2" sx={{ color: 'text.secondary', mb: 3 }}>Tienes un conteo sin terminar de las {hora}.{agrega && ' No se pierde si agregas un gasto.'}</Typography>
  return (
    <Box role="status" sx={{ ...AVISO, mb: 3 }}>
      <Typography sx={{ fontWeight: 700 }}>Tu conteo de las {hora} sigue guardado.</Typography>
      <Typography>
        {cambio.cifras
          ? <>El esperado cambió de <Box component="span" sx={MONO}>{formatoMoneda(cambio.cifras.antes)}</Box> a <Box component="span" sx={MONO}>{formatoMoneda(cambio.cifras.ahora)}</Box>. Si ya habías contado ese dinero, corrige tu conteo.</>
          : `${ESPERADO_CAMBIO} ${REVISA_TU_CONTEO}`}
      </Typography>
    </Box>
  )
}

function Estado({ g, onCancelar }: { g: Gasto; onCancelar: (g: Gasto) => void }) {
  if (g.estado === 'cancelado') return <EstadoAdministrativo estado="cancelado" />
  if (cancelacionPendiente(g)) return <Pendiente />
  if (!cancelable(g)) return null
  // El nombre lleva el folio: "Cancelar" a secas choca con otros botones de la app (gotcha de getByRole sin `exact`).
  return <Button variant="text" color="error" aria-label={`Cancelar el gasto ${g.folio}`} onClick={() => onCancelar(g)} sx={{ minHeight: 44 }}>Cancelar</Button>
}

const tachado = (g: Gasto) => (g.estado === 'cancelado' ? { textDecoration: 'line-through' } : {})

/**
 * «Gastos del día» (SCRUM-83, frames 08 a 13): arriba, «Agregar gasto» y «Contar la caja»; abajo, tabla desde `sm` y tarjetas en celular.
 * `deSupervision` = supervisor o admin (ve los de todos y quién los registró).
 */
export function ListaDeGastos({ dia, esHoy, privadaId, usuarioId, zona, deSupervision, admin, agrega, contar, conteo, onAgregado }: {
  dia: string
  esHoy: boolean
  privadaId: string | undefined
  usuarioId: string
  zona: string
  deSupervision: boolean
  /** Spec 035: el administrador cancela directo; los demás lo piden. */
  admin: boolean
  /** Solo en hoy sin cerrar: el alta toma la fecha y la hora del servidor (D-4, Q3). */
  agrega: boolean
  /** A dónde lleva «Contar la caja»; `null` si este día no se puede contar. */
  contar: string | null
  conteo: ConteoAMedias | null
  onAgregado: (g: Gasto) => void
}) {
  const consulta = useGastos(dia, privadaId)
  const avisar = useAviso()
  const movil = useBajoSm()
  const idTitulo = useId()
  const titulo = useRef<HTMLHeadingElement>(null)
  const botonAgregar = useRef<HTMLButtonElement>(null)
  const [agregando, setAgregando] = useState(false)
  const [resaltado, setResaltado] = useState<string | null>(null)
  useEffect(() => {
    if (!resaltado) return
    const t = setTimeout(() => setResaltado(null), 3000)
    return () => clearTimeout(t)
  }, [resaltado])
  // Se perdió la respuesta de un gasto y la lista releída lo trae: quedó guardado.
  const [guardado, setGuardado] = useState<{ cuerpo: string; texto: string } | null>(null)
  const registrar = useRegistrarGasto({
    dia, privadaId, usuarioId,
    alSaberse: (g, cuerpo) => { const texto = textoDeAgregado(g); avisar(texto); setGuardado({ cuerpo, texto }); setResaltado(g.id); onAgregado(g) },
  })
  const [aCancelar, setACancelar] = useState<Gasto | null>(null)
  // En un efecto, porque al cerrarse el diálogo regresa el foco a su botón y esto va después: tras cancelar, al encabezado; al salir de la
  // ventana, a «Agregar gasto», que ya no está si mientras tanto cerraron el día.
  const enfocar = useRef<'titulo' | 'agregar' | null>(null)
  useEffect(() => {
    if (agregando || aCancelar || !enfocar.current) return
    const destino = (enfocar.current === 'agregar' && botonAgregar.current) || titulo.current
    enfocar.current = null
    destino?.focus()
  }, [aCancelar, agregando])
  const cerrarVentana = () => { enfocar.current = 'agregar'; setAgregando(false) }
  const abrirVentana = () => { setGuardado(null); setAgregando(true) }
  const trasCancelar = () => { enfocar.current = 'titulo'; setACancelar(null) }

  const items = porFolioDescendente(consulta.data?.items ?? [])
  const nombre = deSupervision ? 'Gastos del día' : 'Mis gastos de hoy'
  const total = consulta.data && items.length > 0 ? formatoMoneda(consulta.data.totalCentavos) : null
  const vacia = consulta.data && items.length === 0 ? (esHoy ? 'Todavía no hay gastos hoy.' : 'No hay gastos en este día.') : null
  const etiquetaDelTotal = (
    <>
      <b>{deSupervision ? 'Total' : 'Total de tus gastos'}</b> · {textoDeGastos(gastosQueCuentan(items))}
      {items.some((g) => g.estado === 'cancelado') && ' · Los cancelados no cuentan'}
    </>
  )

  return (
    <Panel aria-label={nombre}>
      <Box sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 2, flexWrap: 'wrap', mb: 3 }}>
        <Typography ref={titulo} id={idTitulo} tabIndex={-1} variant="h2" component="h2" sx={{ fontSize: 15, fontWeight: 700, outline: 'none' }}>{nombre}</Typography>
        {(agrega || contar) && (
          <Box sx={{ display: 'flex', gap: 2, width: { xs: 1, sm: 'auto' }, '& > *': { minHeight: 44, flex: { xs: '1 1 0', sm: 'none' }, px: { xs: 1, sm: 4 }, whiteSpace: 'nowrap' } }}>
            {agrega && (
              <Button
                // Sin la lista leída no se sabría, al perderse una respuesta, si el gasto quedó.
                ref={botonAgregar} variant="outlined" disabled={!consulta.data} onClick={abrirVentana}
                // Con Enter sostenido al guardar, el foco regresa aquí y la ventana se abriría otra vez.
                onKeyDown={(e) => { if (e.key === 'Enter' && e.repeat) e.preventDefault() }}
              >
                Agregar gasto
              </Button>
            )}
            {contar && <Button component={RouterLink} to={contar} variant="contained">{conteo ? 'Seguir contando' : 'Contar la caja'}</Button>}
          </Box>
        )}
      </Box>
      {contar && conteo && <AvisoDelConteo conteo={conteo} agrega={agrega} />}
      {consulta.isPending && <Cargando filas={3} />}
      {consulta.isError && <ErrorConReintento error={consulta.error} onReintentar={() => void consulta.refetch()} />}
      {consulta.data && (movil ? (
        <>
          {vacia && <Typography sx={{ color: 'text.secondary', textAlign: 'center', borderTop: 1, borderColor: 'hairline', py: 4 }}>{vacia}</Typography>}
          {total && (
            <>
              <ListaDeTarjetas etiqueta={nombre}>
                {items.map((g) => <Tarjeta key={g.id} g={g} zona={zona} deSupervision={deSupervision} resaltado={g.id === resaltado} onCancelar={setACancelar} />)}
              </ListaDeTarjetas>
              <Box sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'baseline', gap: 2, borderTop: 2, borderColor: 'text.primary', mt: 2, pt: 2 }}>
                <Typography>{etiquetaDelTotal}</Typography>
                <Box component="span" sx={{ ...MONO, fontWeight: 700, whiteSpace: 'nowrap' }}>{total}</Box>
              </Box>
            </>
          )}
        </>
      ) : (
        <Tabla idTitulo={idTitulo} items={items} zona={zona} deSupervision={deSupervision} resaltado={resaltado} vacia={vacia} total={total} etiquetaDelTotal={etiquetaDelTotal} onCancelar={setACancelar} />
      ))}
      {agregando && <AgregarGasto registrar={registrar} guardado={guardado} onCerrar={cerrarVentana} onAgregado={(g) => { setResaltado(g.id); onAgregado(g); cerrarVentana() }} />}
      {aCancelar && (admin
        ? <CancelarDirecto g={aCancelar} dia={dia} privadaId={privadaId} onCerrar={() => setACancelar(null)} onHecha={trasCancelar} />
        : <Cancelar g={aCancelar} onCerrar={() => setACancelar(null)} onEnviada={trasCancelar} />)}
    </Panel>
  )
}

function Tabla({ idTitulo, items, zona, deSupervision, resaltado, vacia, total, etiquetaDelTotal, onCancelar }: {
  idTitulo: string
  items: Gasto[]
  zona: string
  deSupervision: boolean
  resaltado: string | null
  vacia: string | null
  total: string | null
  etiquetaDelTotal: ReactNode
  onCancelar: (g: Gasto) => void
}) {
  const antesDelMonto = deSupervision ? 4 : 3
  return (
    <Box sx={{ border: 1, borderColor: 'hairline', borderRadius: 1, overflow: 'hidden' }}>
      <Table aria-labelledby={idTitulo} sx={{ overflowWrap: 'normal', '& .MuiTableCell-root': { px: 1.5 }, '& > :last-child > tr:last-of-type > .MuiTableCell-root': { borderBottom: 0 } }}>
        <TableHead sx={{ bgcolor: 'background.default' }}>
          <TableRow>
            <TableCell>Folio</TableCell>
            <TableCell>Hora</TableCell>
            <TableCell>Concepto</TableCell>
            {deSupervision && <TableCell>Registró</TableCell>}
            <TableCell align="right">Monto</TableCell>
            <TableCell sx={{ position: 'relative' }}><Box component="span" sx={OCULTO}>Acciones</Box></TableCell>
          </TableRow>
        </TableHead>
        <TableBody>
          {vacia && <TableRow><TableCell colSpan={antesDelMonto + 2} align="center" sx={{ color: 'text.secondary', py: 4 }}>{vacia}</TableCell></TableRow>}
          {items.map((g) => {
            const apagado = g.estado === 'cancelado' ? { color: 'text.secondary' } : {}
            return (
              <TableRow key={g.id} sx={g.id === resaltado ? { bgcolor: 'action.selected' } : undefined}>
                <TableCell sx={{ ...MONO, ...apagado, fontWeight: 700 }}>{g.folio}</TableCell>
                <TableCell sx={{ ...MONO, ...apagado }}>{formatoHora(g.creadoEn, zona)}</TableCell>
                <TableCell sx={{ ...apagado, overflowWrap: 'anywhere' }}>
                  {g.concepto}
                  {g.autorizo && <Box component="span" sx={{ display: 'block' }}>Autorizó: {g.autorizo}</Box>}
                </TableCell>
                {deSupervision && <TableCell sx={{ ...apagado, maxWidth: 160, overflowWrap: 'break-word' }}>{g.registradoPor.nombre}</TableCell>}
                <TableCell align="right" sx={{ ...MONO, ...apagado, ...tachado(g), whiteSpace: 'nowrap' }}>{formatoMoneda(g.montoCentavos)}</TableCell>
                <TableCell align="right"><Estado g={g} onCancelar={onCancelar} /></TableCell>
              </TableRow>
            )
          })}
        </TableBody>
        {total && (
          <TableFooter>
            <TableRow sx={{ '& > .MuiTableCell-root': { borderTop: 2, borderTopColor: 'text.primary', color: 'text.primary', fontSize: 'inherit' } }}>
              <TableCell colSpan={antesDelMonto}>{etiquetaDelTotal}</TableCell>
              <TableCell align="right" sx={{ ...MONO, fontWeight: 700, whiteSpace: 'nowrap' }}>{total}</TableCell>
              <TableCell />
            </TableRow>
          </TableFooter>
        )}
      </Table>
    </Box>
  )
}

function Tarjeta({ g, zona, deSupervision, resaltado, onCancelar }: { g: Gasto; zona: string; deSupervision: boolean; resaltado: boolean; onCancelar: (g: Gasto) => void }) {
  const apagado = g.estado === 'cancelado' ? { color: 'text.secondary' } : {}
  return (
    <Box component="li" sx={{ bgcolor: resaltado ? 'action.selected' : undefined, borderTop: 1, borderColor: 'hairline', pt: 2 }}>
      <Box sx={{ display: 'flex', justifyContent: 'space-between', gap: 2, fontWeight: 700, ...apagado }}>
        <Box component="span" sx={{ overflowWrap: 'anywhere', minWidth: 0 }}>{g.concepto}</Box>
        <Box component="span" sx={{ ...MONO, ...tachado(g), whiteSpace: 'nowrap' }}>{formatoMoneda(g.montoCentavos)}</Box>
      </Box>
      <Box sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', columnGap: 2, flexWrap: cancelacionPendiente(g) ? 'wrap' : 'nowrap', minHeight: 44 }}>
        <Typography variant="body2" sx={{ overflowWrap: 'anywhere', minWidth: 0 }}>{lineaDeTarjeta(g, formatoHora(g.creadoEn, zona), deSupervision)}</Typography>
        <Box sx={{ flexShrink: 0 }}><Estado g={g} onCancelar={onCancelar} /></Box>
      </Box>
    </Box>
  )
}

/** Frame 05: una solicitud (D-1, UX-D4), igual para cajero y supervisor. */
function Cancelar({ g, onCerrar, onEnviada }: { g: Gasto; onCerrar: () => void; onEnviada: () => void }) {
  const avisar = useAviso()
  const solicitar = useSolicitarCancelacion()
  return (
    <DialogoMotivo
      titulo={`Cancelar el gasto ${g.folio}`}
      texto={
        <>
          <Typography sx={{ mb: 2 }}>{g.concepto} · <Box component="span" sx={MONO}>{formatoMoneda(g.montoCentavos)}</Box></Typography>
          <Typography>Otra persona autoriza la cancelación en Solicitudes. Mientras tanto, el gasto sigue contando.</Typography>
        </>
      }
      etiquetaAccion="Pedir cancelación"
      placeholder="Por ejemplo: se capturó dos veces"
      maxLength={LARGO_MOTIVO}
      cargando={solicitar.isPending}
      error={mensajeDe(solicitar.error)}
      onCerrar={onCerrar}
      onConfirmar={(motivo) =>
        solicitar.mutate({ id: g.id, motivo }, {
          onSuccess: () => {
            avisar(`Cancelación del gasto ${g.folio} enviada a Solicitudes.`)
            onEnviada()
          },
        })
      }
    />
  )
}

/** Spec 035 (frames 07, 08 y 12): el administrador cancela al confirmar; no queda nada pendiente. */
function CancelarDirecto({ g, dia, privadaId, onCerrar, onHecha }: { g: Gasto; dia: string; privadaId: string | undefined; onCerrar: () => void; onHecha: () => void }) {
  const avisar = useAviso()
  const { enviar, enviando, enDuda, error, refrescar } = useCancelarGastoDirecto(g, dia, privadaId, (estado) => {
    avisar(estado === 'aprobada' ? `Gasto ${g.folio} cancelado.` : `Cancelación del gasto ${g.folio} enviada a Solicitudes.`)
    onHecha()
  })
  return (
    <DialogoMotivo
      titulo={`Cancelar el gasto ${g.folio}`}
      texto={
        <>
          <Typography sx={{ mb: 2 }}>{g.concepto} · <Box component="span" sx={MONO}>{formatoMoneda(g.montoCentavos)}</Box></Typography>
          <Typography>El gasto deja de contar en la caja. No se puede deshacer.</Typography>
        </>
      }
      etiquetaAccion="Cancelar gasto"
      placeholder="Por ejemplo: se capturó dos veces"
      maxLength={LARGO_MOTIVO}
      directa={{
        enviando, enDuda, textoEnviando: 'Cancelando…',
        error: error ? <ErrorDeAccion error={error} titulo="No se canceló el gasto." detalle={mensajeDe(error)} noSeRepite="No se cancelará dos veces." /> : null,
      }}
      // Cerrarlo con la respuesta en duda: la lista se relee, para que diga lo que de verdad quedó.
      onCerrar={() => { if (error) refrescar(); onCerrar() }}
      onConfirmar={enviar}
    />
  )
}
