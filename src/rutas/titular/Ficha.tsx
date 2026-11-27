import Box from '@mui/material/Box'
import Button from '@mui/material/Button'
import Dialog from '@mui/material/Dialog'
import DialogActions from '@mui/material/DialogActions'
import DialogContent from '@mui/material/DialogContent'
import DialogTitle from '@mui/material/DialogTitle'
import Table from '@mui/material/Table'
import TableBody from '@mui/material/TableBody'
import TableCell from '@mui/material/TableCell'
import TableHead from '@mui/material/TableHead'
import TableRow from '@mui/material/TableRow'
import Typography from '@mui/material/Typography'
import { useMutation, useQueryClient } from '@tanstack/react-query'
import { useState } from 'react'
import { Link, useNavigate, useParams } from 'react-router-dom'
import { api } from '../../api/cliente'
import { Campo } from '../../componentes/Campo'
import { DialogoMotivo } from '../../componentes/DialogoMotivo'
import { exigir, useSesion } from '../../sesion/sesion'
import { mensajeDe } from '../configuracion/datos'
import { Cargando, ErrorConReintento } from '../../componentes/Estados'
import { EstadoAdministrativo, EstadoCobranza } from '../../componentes/Indicadores'
import { Panel } from '../../componentes/Panel'
import { Tecla } from '../../componentes/Tecla'
import { TiraDeMeses } from '../../componentes/TiraDeMeses'
import { formatoFechaHora, formatoMes, formatoMoneda } from '../../lib/formato'
import { mesDeHoy } from '../../lib/meses'
import { useAtajo } from '../shell/Shell'
import { entraEnLaCarga, TIPO_TITULAR, useFicha, type TagVista } from './datos'

const MONO = { fontFamily: "'Atkinson Hyperlegible Mono', monospace", fontVariantNumeric: 'tabular-nums' } as const

// Captura 11 (T-18, con la tira de meses de T-19). El cajero no ve Editar, Sacar ni Reintegrar (T-25).
export function FichaTitular() {
  const { id = '' } = useParams()
  const navegar = useNavigate()
  const ficha = useFicha(id)
  const rol = useSesion().data?.usuario.rol
  const supervisa = rol === 'supervisor' || rol === 'administrador'
  const clientes = useQueryClient()
  const [accion, setAccion] = useState<{ tag: TagVista; tipo: 'sacar' | 'reintegrar' | 'cancelar' } | 'baja' | 'editar' | null>(null)
  const refrescar = () => { void clientes.invalidateQueries({ queryKey: ['titular', id] }); setAccion(null) }
  const estado = useMutation({
    mutationFn: ({ tag, tipo, motivo }: { tag: TagVista; tipo: 'sacar' | 'reintegrar' | 'cancelar'; motivo: string }) =>
      exigir(api.POST('/api/v1/tags/{id}/estado', { params: { path: { id: tag.id } }, body: { accion: tipo, motivo } })),
    onSuccess: refrescar,
  })
  const baja = useMutation({
    mutationFn: (motivo: string) => exigir(api.POST('/api/v1/titulares/{id}/baja', { params: { path: { id } }, body: { motivo } })),
    onSuccess: refrescar,
  })
  const hoy = mesDeHoy()
  const puedeCobrar = !!ficha.data && ficha.data.estado === 'activo' && ficha.data.tags.some((t) => t.estadoAdmin === 'activo' && !t.sinCobro)
  // Sin esperar a que cargue la ficha: la pantalla de cobro trae su propia propuesta y avisa si no hay nada que cobrar.
  useAtajo('cobrar', () => { if (!ficha.data || puedeCobrar) navegar(`/titular/${id}/cobrar`) })

  if (ficha.isPending) return <Cargando />
  if (ficha.isError) return <ErrorConReintento error={ficha.error} onReintentar={() => void ficha.refetch()} />
  const f = ficha.data

  return (
    <Box sx={{ display: 'grid', gap: 4, maxWidth: 1100 }}>
      <Panel>
        <Box sx={{ display: 'flex', justifyContent: 'space-between', gap: 4 }}>
          <Box>
            <Typography variant="h1" component="h1">{f.nombre}</Typography>
            <Typography color="text.secondary">
              {TIPO_TITULAR[f.tipo]}
              {f.unidad && <> · Unidad <Link to={`/unidad/${f.unidad.id}`}>{f.unidad.clave}</Link></>}
              {f.celular && <> · <span style={MONO}>{f.celular}</span></>}
              {f.estado === 'baja' && <> · <strong>Dado de baja{f.motivoBaja ? `: ${f.motivoBaja}` : ''}</strong></>}
            </Typography>
            {f.vehiculos.length > 0 && (
              <Typography>
                Vehículos: {f.vehiculos.map((v) => `${v.marcaModelo ?? 'Sin marca'} · ${v.placas}`).join('   ')}
              </Typography>
            )}
          </Box>
          <Box sx={{ display: 'flex', gap: 3, alignItems: 'flex-start' }}>
            {supervisa && f.estado === 'activo' && <Button variant="outlined" onClick={() => setAccion('editar')}>Editar</Button>}
            {supervisa && f.estado === 'activo' && <Button variant="outlined" color="error" onClick={() => setAccion('baja')}>Dar de baja</Button>}
            {f.estado === 'activo' && <Button variant="outlined" onClick={() => navegar(`/titular/${id}/agregar-tag`)}>Agregar TAG</Button>}
            <Button variant="contained" disabled={!puedeCobrar} onClick={() => navegar(`/titular/${id}/cobrar`)} sx={{ gap: 2 }}>
              Cobrar <Tecla sx={{ bgcolor: 'transparent', color: 'inherit', borderColor: 'currentColor' }}>F2</Tecla>
            </Button>
          </Box>
        </Box>
      </Panel>

      <Panel titulo={`Sus TAGs (${f.tags.length}) · cada TAG se cobra y cambia de estado por separado`}>
        {f.tags.length === 0 ? (
          <Typography color="text.secondary">Este titular no tiene TAGs.</Typography>
        ) : (
          <Table aria-label="TAGs del titular">
            <TableHead>
              <TableRow>
                <TableCell>TAG</TableCell>
                <TableCell>Estado de cobranza y administrativo</TableCell>
                <TableCell>Pagado hasta</TableCell>
                <TableCell>Atraso</TableCell>
                <TableCell>Próxima carga</TableCell>
                <TableCell>Acciones</TableCell>
              </TableRow>
            </TableHead>
            <TableBody>
              {f.tags.map((t) => (
                <TableRow key={t.id} sx={{ height: 48 }}>
                  <TableCell sx={MONO}>{t.numero}</TableCell>
                  <TableCell>
                    <Box sx={{ display: 'flex', gap: 1.5, flexWrap: 'wrap' }}>
                      <EstadoCobranza estado={t.estadoCobranza} />
                      <EstadoAdministrativo estado={t.estadoAdmin} />
                    </Box>
                  </TableCell>
                  <TableCell>
                    <Box sx={{ display: 'flex', alignItems: 'center', gap: 2 }}>
                      <span>{t.pagadoHasta ? formatoMes(t.pagadoHasta) : 'Sin pagos'}</span>
                      <TiraDeMeses pagadoHasta={t.pagadoHasta} hoy={hoy} estado={t.estadoCobranza} />
                    </Box>
                  </TableCell>
                  <TableCell>{t.mesesAtraso > 0 ? `${t.mesesAtraso} ${t.mesesAtraso === 1 ? 'mes' : 'meses'} de atraso` : 'Al corriente'}</TableCell>
                  <TableCell>{entraEnLaCarga(t) ? 'Entra en la carga' : 'Sale de la carga'}</TableCell>
                  <TableCell>
                    <Box sx={{ display: 'flex', gap: 1, flexWrap: 'wrap' }}>
                      {t.estadoAdmin === 'activo' && !t.sinCobro && (
                        <Button variant="text" size="small" aria-label={`Reponer el TAG ${t.numero}`} onClick={() => navegar(`/titular/${id}/cobrar`, { state: { reponer: t.id } })}>Reponer</Button>
                      )}
                      {supervisa && t.estadoAdmin === 'activo' && <Button variant="text" size="small" aria-label={`Sacar el TAG ${t.numero}`} onClick={() => setAccion({ tag: t, tipo: 'sacar' })}>Sacar</Button>}
                      {supervisa && t.estadoAdmin === 'sacado' && <Button variant="text" size="small" aria-label={`Reintegrar el TAG ${t.numero}`} onClick={() => setAccion({ tag: t, tipo: 'reintegrar' })}>Reintegrar</Button>}
                      {supervisa && (t.estadoAdmin === 'activo' || t.estadoAdmin === 'sacado') && <Button variant="text" size="small" color="error" aria-label={`Cancelar el TAG ${t.numero}`} onClick={() => setAccion({ tag: t, tipo: 'cancelar' })}>Cancelar</Button>}
                    </Box>
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        )}
      </Panel>

      {f.tags.some((t) => t.estadoAdmin === 'pendiente_activar') && (
        <Typography role="note" variant="body2" color="text.secondary">
          {f.tags.filter((t) => t.estadoAdmin === 'pendiente_activar').map((t) => t.numero).join(', ')} queda pendiente de activar hasta que un supervisor lo apruebe (Solicitudes). Si lo aprueba, queda activo y el TAG anterior pasa a CANCELADO con motivo "reposición"; si lo rechaza con motivo, no se activa y el anterior sigue como estaba. Hasta entonces queda fuera de la carga al panel.
        </Typography>
      )}

      <Panel titulo="Últimos tickets">
        {f.ultimosTickets.length === 0 ? (
          <Typography color="text.secondary">Todavía no hay tickets.</Typography>
        ) : (
          <Table aria-label="Últimos tickets">
            <TableHead>
              <TableRow>
                <TableCell>Folio</TableCell>
                <TableCell>Fecha</TableCell>
                <TableCell align="right">Total</TableCell>
                <TableCell>Estado</TableCell>
                <TableCell>Ticket</TableCell>
              </TableRow>
            </TableHead>
            <TableBody>
              {f.ultimosTickets.map((t) => (
                <TableRow key={t.id}>
                  <TableCell sx={MONO}>{t.folio ?? 'En espera'}</TableCell>
                  <TableCell>{formatoFechaHora(t.creadoEn)}</TableCell>
                  <TableCell align="right" sx={MONO}>{formatoMoneda(t.totalCentavos)}</TableCell>
                  <TableCell>{t.estado === 'vigente' ? 'Vigente' : t.estado === 'anulado' ? 'ANULADO' : t.estado}</TableCell>
                  <TableCell>{t.folio !== null && <Button variant="text" size="small" aria-label={`Ver ticket ${t.folio}`} onClick={() => navegar(`/ticket/${t.id}`)}>Ver ticket</Button>}</TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        )}
      </Panel>
      {accion && accion !== 'baja' && accion !== 'editar' && (
        <DialogoMotivo
          titulo={`${{ sacar: 'Sacar', reintegrar: 'Reintegrar', cancelar: 'Cancelar' }[accion.tipo]} el TAG ${accion.tag.numero}`}
          texto={{
            sacar: 'Sale de la siguiente carga al panel. Su estado de cobranza sigue calculándose. Un supervisor puede reintegrarlo.',
            reintegrar: 'Vuelve a entrar en la carga al panel y se puede cobrar de nuevo. Solo aparece en TAGs SACADOS.',
            cancelar: 'Se cancela y no se puede reintegrar. Sale de la carga al panel; su historial se conserva.',
          }[accion.tipo]}
          etiquetaAccion={`${{ sacar: 'Sacar', reintegrar: 'Reintegrar', cancelar: 'Cancelar' }[accion.tipo]} TAG`}
          placeholder={{ sacar: 'Por qué sale el TAG', reintegrar: 'Por qué se reintegra', cancelar: 'Por qué se cancela' }[accion.tipo]}
          cargando={estado.isPending}
          error={mensajeDe(estado.error)}
          onConfirmar={(motivo) => estado.mutate({ tag: accion.tag, tipo: accion.tipo, motivo })}
          onCerrar={() => setAccion(null)}
        />
      )}
      {accion === 'baja' && (
        <DialogoMotivo titulo={`Dar de baja a ${f.nombre}`} texto="El titular deja de aparecer en la búsqueda normal; su historial se conserva." etiquetaAccion="Dar de baja"
          placeholder="Por qué se da de baja" cargando={baja.isPending} error={mensajeDe(baja.error)} onConfirmar={(m) => baja.mutate(m)} onCerrar={() => setAccion(null)} />
      )}
      {accion === 'editar' && <EditarTitular ficha={f} onCerrar={() => setAccion(null)} onGuardado={refrescar} />}
    </Box>
  )
}

function EditarTitular({ ficha, onCerrar, onGuardado }: { ficha: NonNullable<ReturnType<typeof useFicha>['data']>; onCerrar: () => void; onGuardado: () => void }) {
  const [nombre, setNombre] = useState(ficha.nombre)
  const [celular, setCelular] = useState(ficha.celular ?? '')
  const [correo, setCorreo] = useState(ficha.correo ?? '')
  const guardar = useMutation({
    mutationFn: () => exigir(api.PATCH('/api/v1/titulares/{id}', { params: { path: { id: ficha.id } }, body: { nombre: nombre.trim(), ...(celular.trim() ? { celular: celular.replace(/\s/g, '') } : {}), ...(correo.trim() ? { correo: correo.trim() } : {}) } })),
    onSuccess: onGuardado,
  })
  return (
    <Dialog open onClose={onCerrar} maxWidth="xs" fullWidth aria-labelledby="editar-titular">
      <DialogTitle id="editar-titular" sx={{ fontWeight: 700 }}>Editar a {ficha.nombre}</DialogTitle>
      <DialogContent sx={{ display: 'grid', gap: 3, pt: 1 }}>
        <Campo etiqueta="Nombre" autoFocus value={nombre} onChange={(e) => setNombre(e.target.value)} />
        <Campo etiqueta="Celular (10 dígitos)" value={celular} onChange={(e) => setCelular(e.target.value)} />
        <Campo etiqueta="Correo (opcional)" value={correo} onChange={(e) => setCorreo(e.target.value)} />
        {mensajeDe(guardar.error) && <Typography role="alert" color="error">{mensajeDe(guardar.error)}</Typography>}
      </DialogContent>
      <DialogActions sx={{ p: 4, pt: 0 }}>
        <Button variant="outlined" onClick={onCerrar}>Cancelar</Button>
        <Button variant="contained" disabled={!nombre.trim() || guardar.isPending} onClick={() => guardar.mutate()}>Guardar</Button>
      </DialogActions>
    </Dialog>
  )
}
