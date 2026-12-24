import Box from '@mui/material/Box'
import Button from '@mui/material/Button'
import Table from '@mui/material/Table'
import TableBody from '@mui/material/TableBody'
import TableCell from '@mui/material/TableCell'
import TableHead from '@mui/material/TableHead'
import TableRow from '@mui/material/TableRow'
import Typography from '@mui/material/Typography'
import { useEffect, useId, useRef, useState, type ReactNode } from 'react'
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
import { useCancelarGastoDirecto } from './cancelarGasto'
import { useGastos, useSolicitarCancelacion } from './datos'
import { cancelable, cancelacionPendiente, gastosQueCuentan, LARGO_MOTIVO, lineaSecundaria, porFolioDescendente, textoDeGastos, type Gasto } from './gastos'

// Encabezado solo para lectores de pantalla (mismo patrón que Carga y el riel).
const OCULTO = { position: 'absolute', width: '1px', height: '1px', overflow: 'hidden', clip: 'rect(0 0 0 0)', whiteSpace: 'nowrap' } as const
const MONO = { fontFamily: "'Atkinson Hyperlegible Mono', monospace", fontVariantNumeric: 'tabular-nums' } as const

/** UX-D14: "Cancelación pendiente" en el par `avisar`. */
function Pendiente() {
  return (
    <Box component="span" sx={{ display: 'inline-flex', alignItems: 'center', height: 24, px: 1.5, borderRadius: '2px', fontSize: 13, fontWeight: 600, whiteSpace: 'nowrap', bgcolor: cobranza.avisar.bg, color: cobranza.avisar.ink }}>
      Cancelación pendiente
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
 * Lista del día (frames 01, 02 y la columna de 06): tabla desde `sm`, tarjetas por debajo. `deSupervision` = supervisor o admin
 * (ve los de todos y quién los registró).
 */
export function ListaDeGastos({ dia, privadaId, zona, deSupervision, admin, resaltado }: {
  dia: string
  privadaId: string | undefined
  zona: string
  deSupervision: boolean
  /** Spec 035: el administrador cancela directo; los demás lo piden. */
  admin: boolean
  /** Id del gasto recién registrado, que se resalta un momento. */
  resaltado: string | null
}) {
  const consulta = useGastos(dia, privadaId)
  const movil = useBajoSm()
  const idTitulo = useId()
  const titulo = useRef<HTMLHeadingElement>(null)
  const [aCancelar, setACancelar] = useState<Gasto | null>(null)
  // Tras enviar, el foco va al encabezado de la lista; en un efecto, porque al cerrarse el diálogo lo devuelve al botón.
  const enfocarTitulo = useRef(false)
  useEffect(() => {
    if (enfocarTitulo.current && !aCancelar) {
      enfocarTitulo.current = false
      titulo.current?.focus()
    }
  }, [aCancelar])

  const items = porFolioDescendente(consulta.data?.items ?? [])
  const nombre = deSupervision ? 'Gastos del día' : 'Mis gastos de hoy'

  return (
    <Marco movil={movil} idTitulo={idTitulo}>
      <Typography ref={titulo} id={idTitulo} tabIndex={-1} variant="h2" component="h2" sx={{ fontSize: 15, fontWeight: 700, mb: 3, outline: 'none' }}>
        {nombre}{consulta.data ? ` (${items.length})` : ''}
      </Typography>
      {consulta.isPending && <Cargando filas={3} />}
      {consulta.isError && <ErrorConReintento error={consulta.error} onReintentar={() => void consulta.refetch()} />}
      {consulta.data && items.length === 0 && (
        <Typography variant="body2" color="text.secondary">{deSupervision ? 'No hay gastos en este día.' : 'Todavía no hay gastos hoy.'}</Typography>
      )}
      {consulta.data && items.length > 0 && (
        <>
          <Box sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'baseline', gap: 2, flexWrap: 'wrap', mb: 2 }}>
            <Typography>
              <Box component="span" sx={{ fontWeight: 700 }}>Total del día <Box component="span" sx={MONO}>{formatoMoneda(consulta.data.totalCentavos)}</Box></Box>
              {' · '}{textoDeGastos(gastosQueCuentan(items))}
            </Typography>
            <Typography variant="body2" color="text.secondary">Los cancelados no cuentan.</Typography>
          </Box>
          {movil ? (
            <ListaDeTarjetas etiqueta={nombre}>
              {items.map((g) => <Tarjeta key={g.id} g={g} zona={zona} deSupervision={deSupervision} resaltado={g.id === resaltado} onCancelar={setACancelar} />)}
            </ListaDeTarjetas>
          ) : (
            <Table aria-labelledby={idTitulo} sx={{ '& .MuiTableCell-root': { px: 1 } }}>
              <TableHead>
                <TableRow>
                  <TableCell>Folio</TableCell>
                  <TableCell>Hora</TableCell>
                  <TableCell>Concepto</TableCell>
                  <TableCell align="right">Monto</TableCell>
                  <TableCell><Box component="span" sx={OCULTO}>Acciones</Box></TableCell>
                </TableRow>
              </TableHead>
              <TableBody>
                {items.map((g) => {
                  const segunda = lineaSecundaria(g, deSupervision)
                  const apagado = g.estado === 'cancelado' ? { color: 'text.secondary' } : {}
                  return (
                    <TableRow key={g.id} sx={g.id === resaltado ? { bgcolor: 'action.selected' } : undefined}>
                      <TableCell sx={{ ...MONO, ...apagado }}>{g.folio}</TableCell>
                      <TableCell sx={{ ...MONO, ...apagado }}>{formatoHora(g.creadoEn, zona)}</TableCell>
                      <TableCell sx={apagado}>
                        {g.concepto}
                        {segunda && <Typography variant="body2" color="text.secondary">{segunda}</Typography>}
                      </TableCell>
                      <TableCell align="right" sx={{ ...MONO, ...apagado, ...tachado(g), whiteSpace: 'nowrap' }}>{formatoMoneda(g.montoCentavos)}</TableCell>
                      <TableCell align="right"><Estado g={g} onCancelar={setACancelar} /></TableCell>
                    </TableRow>
                  )
                })}
              </TableBody>
            </Table>
          )}
        </>
      )}
      {aCancelar && (admin
        ? <CancelarDirecto g={aCancelar} dia={dia} privadaId={privadaId} onCerrar={() => setACancelar(null)} onHecha={() => { enfocarTitulo.current = true; setACancelar(null) }} />
        : <Cancelar g={aCancelar} onCerrar={() => setACancelar(null)} onEnviada={() => { enfocarTitulo.current = true; setACancelar(null) }} />)}
    </Marco>
  )
}

/** Desde `sm` la lista va en un Panel; por debajo, las tarjetas van sueltas (frame 02: sin tarjeta dentro de tarjeta). */
function Marco({ movil, idTitulo, children }: { movil: boolean; idTitulo: string; children: ReactNode }) {
  if (!movil) return <Panel>{children}</Panel>
  return <Box component="section" aria-labelledby={idTitulo}>{children}</Box>
}

function Tarjeta({ g, zona, deSupervision, resaltado, onCancelar }: { g: Gasto; zona: string; deSupervision: boolean; resaltado: boolean; onCancelar: (g: Gasto) => void }) {
  const segunda = lineaSecundaria(g, deSupervision)
  return (
    <Box component="li" sx={{ bgcolor: resaltado ? 'action.selected' : 'background.paper', border: 1, borderColor: 'hairline', borderRadius: 1.5, p: 3 }}>
      <Box sx={{ display: 'flex', justifyContent: 'space-between', gap: 2 }}>
        <Box component="span" sx={{ ...MONO, fontWeight: 700 }}>Gasto {g.folio}</Box>
        <Box component="span" sx={{ ...MONO, ...tachado(g) }}>{formatoMoneda(g.montoCentavos)}</Box>
      </Box>
      <Typography sx={{ mt: 1 }}>{g.concepto}</Typography>
      {segunda && <Typography variant="body2" color="text.secondary">{segunda}</Typography>}
      <Box sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 2, flexWrap: 'wrap' }}>
        <Typography variant="body2" color="text.secondary">{formatoHora(g.creadoEn, zona)}</Typography>
        {g.estado === 'cancelado' && <EstadoAdministrativo estado="cancelado" />}
      </Box>
      {g.estado !== 'cancelado' && <Box sx={{ mt: 2 }}><Estado g={g} onCancelar={onCancelar} /></Box>}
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
