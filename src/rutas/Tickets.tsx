import Box from '@mui/material/Box'
import MenuItem from '@mui/material/MenuItem'
import Table from '@mui/material/Table'
import TableBody from '@mui/material/TableBody'
import TableCell from '@mui/material/TableCell'
import TableHead from '@mui/material/TableHead'
import TableRow from '@mui/material/TableRow'
import Typography from '@mui/material/Typography'
import { useQuery } from '@tanstack/react-query'
import Link from '@mui/material/Link'
import { useState } from 'react'
import { Link as EnlaceRuta } from 'react-router-dom'
import { api } from '../api/cliente'
import { Campo } from '../componentes/Campo'
import { Cargando, ErrorConReintento } from '../componentes/Estados'
import { MarcaEnLinea } from '../componentes/MarcaEnLinea'
import { Panel } from '../componentes/Panel'
import { Ruta } from '../componentes/Ruta'
import { ListaDeTarjetas, TarjetaDeLista } from '../componentes/Tarjetas'
import { useBajoSm } from '../lib/medidas'
import { formatoFechaHora, formatoMoneda } from '../lib/formato'
import { cobradoEnLinea, etiquetaDeMetodo } from '../lib/metodoPago'
import { exigir, type SesionVista } from '../sesion/sesion'

const ESTADO: Record<string, string> = { vigente: 'Vigente', anulado: 'Anulado', en_espera: 'En espera', descartado: 'Descartado' }

/** Spec 042: una entrega en $0.00 no tuvo método. Spec 044: «con factura», como en el ticket; de los que no la pidieron no se dice nada. */
const metodoDe = (t: { metodo: string; totalCentavos: number; requiereFactura?: boolean }) => (t.totalCentavos === 0 ? 'Sin cobro' : `${etiquetaDeMetodo(t.metodo)}${t.requiereFactura ? ' · con factura' : ''}`)
type Fila = { metodo: string; cajeroNombre: string }
// Spec 020 F2 (frame 09): quién cobró; un ticket en línea no tiene cajero y lleva la marca «En línea».
const cobro = (t: Fila) => (cobradoEnLinea(t) ? <MarcaEnLinea /> : t.cajeroNombre)

// Spec 043: la fila dice lo que entró ese día, como el corte y el reporte, para que las filas sumen el total. Si es distinto del importe del
// ticket se dice por qué: usó el saldo de un anulado, o está anulado y no cuenta. En uno anulado que conserva su cobro, lo devuelto sale en
// «Devoluciones», el día en que se entregó.
type Dinero = { estado: string; totalCentavos: number; entroCentavos: number }
function notaDeLoQueEntro(t: Dinero): string | null {
  if (t.estado === 'anulado' && t.entroCentavos > 0) return t.entroCentavos === t.totalCentavos ? 'Se cobró y cuenta ese día' : `de ${formatoMoneda(t.totalCentavos)}; se cobró y cuenta ese día`
  if (t.entroCentavos === t.totalCentavos) return null
  return `${t.estado === 'anulado' ? 'era' : 'de'} ${formatoMoneda(t.totalCentavos)}`
}
const NOTA_LISTA = 'Cada ticket cuenta lo que entró ese día. Lo que venía de un ticket anulado no se suma otra vez. Las devoluciones no se restan aquí: salen aparte en el corte.'

// Captura B10 (FX-28). Solo el administrador ve "Todas las privadas"; el resto, solo la activa.
export function Tickets({ sesion }: { sesion: SesionVista }) {
  const esAdmin = sesion.usuario.rol === 'administrador'
  const [privada, setPrivada] = useState<'activa' | 'todas'>('activa')
  const [dia, setDia] = useState('')
  const consulta = useQuery({
    queryKey: ['tickets', privada, dia, sesion.privadaActiva?.id],
    queryFn: () =>
      exigir(api.GET('/api/v1/tickets', { params: { query: { privada, ...(dia ? { desde: dia, hasta: dia } : {}) } } })),
  })
  const todas = privada === 'todas'
  const movil = useBajoSm()

  const datos = consulta.data
  const totalesPorPrivada = (arriba: number) =>
    todas && datos?.totalesPorPrivada && (
      <Box sx={{ mt: arriba }}>
        <Panel titulo="Totales por privada y total general" destacado>
          {datos.totalesPorPrivada.map((t) => (
            <Typography key={t.privadaId} sx={{ display: 'flex', gap: 4, flexWrap: 'wrap' }}>
              <Box component="span" sx={{ minWidth: 140 }}>{t.nombre}</Box>
              <span>{t.tickets} {t.tickets === 1 ? 'ticket' : 'tickets'}</span>
              <span>Entró {formatoMoneda(t.totalCentavos)}</span>
            </Typography>
          ))}
          <Typography sx={{ display: 'flex', gap: 4, fontWeight: 700, mt: 1, flexWrap: 'wrap' }}>
            <Box component="span" sx={{ minWidth: 140 }}>Total general</Box>
            <span>{datos.cantidad} tickets</span>
            <span>Entró {formatoMoneda(datos.totalCentavos)}</span>
          </Typography>
        </Panel>
      </Box>
    )

  return (
    <>
      <Ruta tramos={[{ etiqueta: 'Reportes' }, { etiqueta: 'Tickets' }]} />
      <Typography variant="h1" component="h1" sx={{ mb: 3 }}>
        {todas ? `Todas las privadas de ${sesion.empresa?.nombre ?? ''}` : `Tickets de ${sesion.privadaActiva?.nombre ?? ''}`}
      </Typography>
      {(sesion.usuario.rol === 'supervisor' || esAdmin) && (
        <Typography variant="body2" sx={{ mb: 2, mt: -2 }}>
          Otros reportes: <Link component={EnlaceRuta} to="/reportes/sin-telefono">Titulares sin teléfono</Link> · <Link component={EnlaceRuta} to="/corte/reporte">Reporte de cierre</Link> · <Link component={EnlaceRuta} to="/reportes/proyeccion">Proyección de ingresos</Link>
        </Typography>
      )}
      <Box sx={{ display: 'flex', gap: 3, mb: 3, flexWrap: 'wrap' }}>
        {esAdmin && (
          <Box sx={{ width: { xs: '100%', md: 280 } }}>
            <Campo etiqueta="Privada" select value={privada} onChange={(e) => setPrivada(e.target.value as 'activa' | 'todas')}>
              <MenuItem value="activa">{sesion.privadaActiva?.nombre} (activa)</MenuItem>
              <MenuItem value="todas">Todas las privadas</MenuItem>
            </Campo>
          </Box>
        )}
        <Box sx={{ width: { xs: '100%', md: 200 } }}>
          <Campo etiqueta="Fecha" type="date" value={dia} onChange={(e) => setDia(e.target.value)} slotProps={{ inputLabel: { shrink: true } }} />
        </Box>
      </Box>

      {consulta.isPending && <Cargando />}
      {consulta.isError && <ErrorConReintento error={consulta.error} onReintentar={() => void consulta.refetch()} />}
      {consulta.data && (
        <>
          {/* En móvil los totales van arriba de la lista: el pie de una lista larga queda lejos (UX-D7). */}
          {movil && (
            <Box sx={{ mb: 3 }}>
              <Typography role="status" sx={{ fontWeight: 700, mb: 2 }}>
                {consulta.data.cantidad} {consulta.data.cantidad === 1 ? 'ticket' : 'tickets'} · Entró {formatoMoneda(consulta.data.totalCentavos)}
              </Typography>
              {totalesPorPrivada(0)}
            </Box>
          )}
          {movil && consulta.data.items.length > 0 ? (
            <ListaDeTarjetas etiqueta="Tickets">
              {consulta.data.items.map((t) => (
                <TarjetaDeLista
                  key={t.id}
                  titulo={String(t.folio ?? 'En espera')}
                  pares={[
                    ...(todas ? ([['Privada', t.privada.nombre]] as [string, string][]) : []),
                    ['Fecha', formatoFechaHora(t.fecha)],
                    ['Titular', t.titular],
                    ['Cobró', cobro(t)],
                    ['Método', metodoDe(t)],
                    ['Entró', formatoMoneda(t.entroCentavos), true],
                    ...(notaDeLoQueEntro(t) ? ([[t.estado === 'anulado' && t.entroCentavos > 0 ? 'Nota' : 'Importe', notaDeLoQueEntro(t)!]] as [string, string][]) : []),
                    ['Estado', ESTADO[t.estado] ?? t.estado],
                  ]}
                />
              ))}
            </ListaDeTarjetas>
          ) : (
            <Panel>
              {consulta.data.items.length === 0 ? (
                <Typography color="text.secondary">No hay tickets con estos filtros.</Typography>
              ) : (
                <Table aria-label="Tickets">
                  <TableHead>
                    <TableRow>
                      {todas && <TableCell>Privada</TableCell>}
                      <TableCell>Folio</TableCell>
                      <TableCell>Fecha</TableCell>
                      <TableCell>Titular</TableCell>
                      <TableCell>Cobró</TableCell>
                      <TableCell>Método</TableCell>
                      <TableCell align="right">Entró</TableCell>
                      <TableCell>Estado</TableCell>
                    </TableRow>
                  </TableHead>
                  <TableBody>
                    {consulta.data.items.map((t) => (
                      <TableRow key={t.id}>
                        {todas && <TableCell>{t.privada.nombre}</TableCell>}
                        <TableCell sx={{ fontFamily: "'Atkinson Hyperlegible Mono', monospace" }}>{t.folio ?? 'En espera'}</TableCell>
                        <TableCell>{formatoFechaHora(t.fecha)}</TableCell>
                        <TableCell>{t.titular}</TableCell>
                        <TableCell>{cobro(t)}</TableCell>
                        <TableCell>{metodoDe(t)}</TableCell>
                        <TableCell align="right" sx={{ fontFamily: "'Atkinson Hyperlegible Mono', monospace", fontVariantNumeric: 'tabular-nums' }}>{formatoMoneda(t.entroCentavos)}{notaDeLoQueEntro(t) && <Box component="span" sx={{ display: 'block', fontFamily: 'fontFamily', fontSize: 12, color: 'text.secondary' }}>{notaDeLoQueEntro(t)}</Box>}</TableCell>
                        <TableCell>{ESTADO[t.estado] ?? t.estado}</TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              )}
            </Panel>
          )}
          {!movil && totalesPorPrivada(4)}
          <Typography variant="body2" color="text.secondary" sx={{ mt: 3 }}>
            {NOTA_LISTA} El supervisor y el cajero no ven el filtro de privada.
          </Typography>
        </>
      )}
    </>
  )
}
