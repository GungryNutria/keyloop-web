import Box from '@mui/material/Box'
import MenuItem from '@mui/material/MenuItem'
import Table from '@mui/material/Table'
import TableBody from '@mui/material/TableBody'
import TableCell from '@mui/material/TableCell'
import TableHead from '@mui/material/TableHead'
import TableRow from '@mui/material/TableRow'
import Typography from '@mui/material/Typography'
import { useQuery } from '@tanstack/react-query'
import { useState } from 'react'
import { api } from '../api/cliente'
import { Campo } from '../componentes/Campo'
import { Cargando, ErrorConReintento } from '../componentes/Estados'
import { Panel } from '../componentes/Panel'
import { formatoFechaHora, formatoMoneda } from '../lib/formato'
import { exigir, type SesionVista } from '../sesion/sesion'

const ESTADO: Record<string, string> = { vigente: 'Vigente', anulado: 'Anulado', en_espera: 'En espera', descartado: 'Descartado' }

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

  return (
    <>
      <Typography variant="h1" component="h1" sx={{ mb: 3 }}>
        {todas ? `Todas las privadas de ${sesion.empresa?.nombre ?? ''}` : `Tickets de ${sesion.privadaActiva?.nombre ?? ''}`}
      </Typography>
      <Box sx={{ display: 'flex', gap: 3, mb: 3 }}>
        {esAdmin && (
          <Box sx={{ width: 280 }}>
            <Campo etiqueta="Privada" select value={privada} onChange={(e) => setPrivada(e.target.value as 'activa' | 'todas')}>
              <MenuItem value="activa">{sesion.privadaActiva?.nombre} (activa)</MenuItem>
              <MenuItem value="todas">Todas las privadas</MenuItem>
            </Campo>
          </Box>
        )}
        <Box sx={{ width: 200 }}>
          <Campo etiqueta="Fecha" type="date" value={dia} onChange={(e) => setDia(e.target.value)} slotProps={{ inputLabel: { shrink: true } }} />
        </Box>
      </Box>

      {consulta.isPending && <Cargando />}
      {consulta.isError && <ErrorConReintento error={consulta.error} onReintentar={() => void consulta.refetch()} />}
      {consulta.data && (
        <>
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
                    <TableCell>Método</TableCell>
                    <TableCell align="right">Total</TableCell>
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
                      <TableCell>{t.metodo}</TableCell>
                      <TableCell align="right" sx={{ fontFamily: "'Atkinson Hyperlegible Mono', monospace", fontVariantNumeric: 'tabular-nums' }}>{formatoMoneda(t.totalCentavos)}</TableCell>
                      <TableCell>{ESTADO[t.estado] ?? t.estado}</TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            )}
          </Panel>
          {todas && consulta.data.totalesPorPrivada && (
            <Box sx={{ mt: 4 }}>
              <Panel titulo="Totales por privada y total general" destacado>
                {consulta.data.totalesPorPrivada.map((t) => (
                  <Typography key={t.privadaId} sx={{ display: 'flex', gap: 4 }}>
                    <Box component="span" sx={{ minWidth: 140 }}>{t.nombre}</Box>
                    <span>{t.tickets} {t.tickets === 1 ? 'ticket' : 'tickets'}</span>
                    <span>Total {formatoMoneda(t.totalCentavos)}</span>
                  </Typography>
                ))}
                <Typography sx={{ display: 'flex', gap: 4, fontWeight: 700, mt: 1 }}>
                  <Box component="span" sx={{ minWidth: 140 }}>Total general</Box>
                  <span>{consulta.data.cantidad} tickets</span>
                  <span>Total {formatoMoneda(consulta.data.totalCentavos)}</span>
                </Typography>
              </Panel>
            </Box>
          )}
          <Typography variant="body2" color="text.secondary" sx={{ mt: 3 }}>
            El supervisor y el cajero no ven el filtro de privada.
          </Typography>
        </>
      )}
    </>
  )
}
