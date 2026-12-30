import DownloadIcon from '@mui/icons-material/Download'
import ReceiptLongIcon from '@mui/icons-material/ReceiptLong'
import Box from '@mui/material/Box'
import Button from '@mui/material/Button'
import Pagination from '@mui/material/Pagination'
import Table from '@mui/material/Table'
import TableBody from '@mui/material/TableBody'
import TableCell from '@mui/material/TableCell'
import TableHead from '@mui/material/TableHead'
import TableRow from '@mui/material/TableRow'
import { keepPreviousData, useInfiniteQuery, useMutation, useQuery } from '@tanstack/react-query'
import { useState } from 'react'
import { ErrorDeApi } from '../api/errores'
import type { components } from '../api/tipos'
import { formatoFechaHora, formatoMoneda } from '../lib/formato'
import { useBajoMd, useBajoSm } from '../lib/medidas'
import { claves, consultas, descargarTicket } from './api'
import { Encabezado, ErrorDeBloque, Esqueleto, Hueso, Monto, Mono, soloLector, Tarjeta, Vacio, textoSutil } from './piezas'
import { textoDeMetodo } from './textos'

// Mis tickets (maqueta 15): los más recientes primero, de 20 en 20. xs: tarjetas con "Ver más". sm y md: tabla con paginación
// numerada. El anulado va marcado y tachado (D2). El PDF es el mismo de la caja. La API no trae el concepto del ticket.

type Ticket = components['schemas']['TicketResidenteDto']
const TAMANO = 20

const soloFecha = (iso: string) => formatoFechaHora(iso).split(', ')[0]

function Anulado() {
  return (
    <Box component="span" sx={{ display: 'inline-flex', alignItems: 'center', height: 20, px: 1.5, ml: 1.5, border: 1, borderColor: 'text.secondary', borderRadius: '2px', fontSize: 12, fontWeight: 600, color: 'text.secondary', fontFamily: 'inherit' }}>
      Anulado
    </Box>
  )
}

/**
 * Spec 025 (frame 17, D-11): con cargo por servicio (pago por SPEI) el monto es el total pagado, lo que salió de su banco, y debajo, en
 * gris, las cuotas más el cargo.
 */
function MontoDelTicket({ t }: { t: Ticket }) {
  const anulado = t.estado === 'anulado'
  const cargo = t.cargoServicioCentavos
  return (
    <Box component="span" sx={{ display: 'inline-grid', justifyItems: 'end' }}>
      <Monto sx={anulado ? { textDecoration: 'line-through', color: 'text.secondary' } : undefined}>
        {formatoMoneda(t.totalCentavos + cargo)}
        {anulado && <Box component="span" sx={soloLector}> (anulado, no suma)</Box>}
      </Monto>
      {cargo > 0 && <Box component="span" sx={{ fontSize: 12.5, color: 'text.secondary', textAlign: 'right', maxWidth: { xs: 170, md: 'none' }, whiteSpace: { md: 'nowrap' } }}>{formatoMoneda(t.totalCentavos)} + {formatoMoneda(cargo)} de cargo por servicio</Box>}
    </Box>
  )
}

/** `medio` solo viene en los tickets cobrados en línea; en los de la caja es nulo. */
const metodoDe = (t: Ticket) => (t.medio === 'spei' ? 'En línea · SPEI' : textoDeMetodo(t.metodo))


function BotonPdf({ t, largo }: { t: Ticket; largo: boolean }) {
  const descarga = useMutation({ mutationFn: () => descargarTicket(t.id, t.folio) })
  return (
    <Box sx={{ display: 'inline-grid', justifyItems: 'end', gap: 0.5 }}>
      <Button
        variant="outlined"
        startIcon={<DownloadIcon />}
        onClick={() => descarga.mutate()}
        loading={descarga.isPending}
        aria-label={`Descargar el PDF del ticket ${t.folio}`}
        sx={{ minHeight: 44, px: 3, whiteSpace: 'nowrap' }}
      >
        {largo ? 'Descargar PDF' : 'PDF'}
      </Button>
      {descarga.isError && (
        <Box role="alert" sx={{ fontSize: 12, color: 'error.main' }}>{descarga.error instanceof ErrorDeApi ? descarga.error.message : 'No se pudo descargar.'}</Box>
      )}
    </Box>
  )
}

const encabezado = <Encabezado titulo="Mis tickets" apoyo="Tus pagos en la caja y en línea. Descarga el PDF de cada uno." />
const vacio = <Vacio icono={<ReceiptLongIcon aria-hidden="true" />} titulo="Aún no tienes tickets" texto="Aquí aparecen los pagos que hagas en la caja." />

export function Tickets() {
  return useBajoSm() ? <TicketsEnLista /> : <TicketsEnTabla />
}

function Cargando() {
  return (
    <Esqueleto>
      <Tarjeta><Box sx={{ p: 4, display: 'grid', gap: 3 }}>{[70, 60, 65, 55].map((w) => <Hueso key={w} ancho={`${w}%`} alto={20} />)}</Box></Tarjeta>
    </Esqueleto>
  )
}

function TicketsEnLista() {
  const q = useInfiniteQuery({
    queryKey: [...claves.tickets, 'lista'],
    queryFn: ({ pageParam }) => consultas.tickets(pageParam, TAMANO),
    initialPageParam: 1,
    getNextPageParam: (ultima) => (ultima.pagina * ultima.tamano < ultima.cantidad ? ultima.pagina + 1 : undefined),
  })
  const items = q.data?.pages.flatMap((p) => p.items) ?? []
  return (
    <>
      {encabezado}
      {q.isPending ? <Cargando /> : q.isError && items.length === 0 ? (
        <ErrorDeBloque error={q.error} texto="No pudimos cargar tus tickets. Reintenta." onReintentar={() => void q.refetch()} />
      ) : items.length === 0 ? vacio : (
        <>
          <Tarjeta>
            <Box component="ul" aria-label="Tickets" sx={{ listStyle: 'none', m: 0, p: 0 }}>
              {items.map((t) => (
                <Box component="li" key={t.id} sx={{ display: 'grid', gridTemplateColumns: 'minmax(0,1fr) auto', columnGap: 3, rowGap: 0.5, alignItems: 'center', px: 4, py: 3, borderBottom: 1, borderColor: 'hairline', '&:last-of-type': { borderBottom: 0 } }}>
                  <Box sx={{ fontWeight: 600 }}>Ticket <Mono>{t.folio}</Mono>{t.estado === 'anulado' && <Anulado />}</Box>
                  <Box sx={{ ...textoSutil, gridColumn: 1 }}>{soloFecha(t.fecha)} · {metodoDe(t)}</Box>
                  <Box sx={{ gridColumn: 2, gridRow: '1 / span 2', display: 'flex', flexDirection: 'column', alignItems: 'flex-end', gap: 1 }}>
                    <MontoDelTicket t={t} />
                    <BotonPdf t={t} largo={false} />
                  </Box>
                </Box>
              ))}
            </Box>
          </Tarjeta>
          {q.hasNextPage && (
            <Button variant="outlined" size="large" fullWidth onClick={() => void q.fetchNextPage()} loading={q.isFetchingNextPage} sx={{ bgcolor: 'background.paper', minHeight: 48 }}>
              Ver más
            </Button>
          )}
          {q.isError && items.length > 0 && <Box role="alert" sx={{ color: 'error.main' }}>No pudimos cargar más tickets. Reintenta.</Box>}
        </>
      )}
    </>
  )
}

function TicketsEnTabla() {
  const [pagina, setPagina] = useState(1)
  const largo = !useBajoMd()
  const q = useQuery({ queryKey: [...claves.tickets, 'pagina', pagina], queryFn: () => consultas.tickets(pagina, TAMANO), placeholderData: keepPreviousData })
  const d = q.data
  return (
    <>
      {encabezado}
      {q.isPending ? <Cargando /> : q.isError && !d ? (
        <ErrorDeBloque error={q.error} texto="No pudimos cargar tus tickets. Reintenta." onReintentar={() => void q.refetch()} />
      ) : !d || d.cantidad === 0 ? vacio : (
        <Tarjeta>
          <Table aria-label="Tickets" sx={{ '& td, & th': { px: 4 }, '& tbody td': { height: 52, fontSize: 15 } }}>
            <TableHead>
              <TableRow>
                <TableCell>Ticket</TableCell>
                <TableCell>Fecha</TableCell>
                <TableCell>Método</TableCell>
                <TableCell align="right">Monto</TableCell>
                <TableCell><Box component="span" sx={soloLector}>PDF</Box></TableCell>
              </TableRow>
            </TableHead>
            <TableBody>
              {d.items.map((t) => (
                <TableRow key={t.id}>
                  <TableCell><Mono>{t.folio}</Mono>{t.estado === 'anulado' && <Anulado />}</TableCell>
                  <TableCell sx={{ whiteSpace: 'nowrap' }}>{soloFecha(t.fecha)}</TableCell>
                  <TableCell sx={{ whiteSpace: 'nowrap' }}>{metodoDe(t)}</TableCell>
                  <TableCell align="right"><MontoDelTicket t={t} /></TableCell>
                  {/* `width: 1` es 100 %: el PDF se queda con el sobrante. Fecha, método y monto van sin partir (antes de la 025 se partían). */}
                  <TableCell align="right" sx={{ width: 1 }}><BotonPdf t={t} largo={largo} /></TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
          <Box sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 2, px: 4, py: 2, borderTop: 1, borderColor: 'hairline', fontSize: 14, color: 'text.secondary' }}>
            <span>{(d.pagina - 1) * d.tamano + 1}-{(d.pagina - 1) * d.tamano + d.items.length} de {d.cantidad}</span>
            {d.cantidad > d.tamano && (
              <Pagination count={Math.ceil(d.cantidad / d.tamano)} page={pagina} onChange={(_, p) => setPagina(p)} color="primary"
                aria-label="Páginas de tickets"
                getItemAriaLabel={(tipo, p, actual) => (tipo === 'page' ? `${actual ? 'Página' : 'Ir a la página'} ${p}` : tipo === 'next' ? 'Página siguiente' : tipo === 'previous' ? 'Página anterior' : tipo === 'first' ? 'Primera página' : 'Última página')}
              />
            )}
          </Box>
        </Tarjeta>
      )}
    </>
  )
}
