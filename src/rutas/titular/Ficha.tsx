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
import { useEffect, useState, type ReactNode } from 'react'
import { Link, useLocation, useNavigate, useParams } from 'react-router-dom'
import { api } from '../../api/cliente'
import type { components } from '../../api/tipos'
import { Campo } from '../../componentes/Campo'
import { DialogoMotivo } from '../../componentes/DialogoMotivo'
import { exigir, useSesion } from '../../sesion/sesion'
import { mensajeDe } from '../configuracion/datos'
import { celularValido, limpiarCelular, MSG_CELULAR, MSG_CORREO, normalizarCorreo } from '../../lib/validar'
import { Cargando, ErrorConReintento } from '../../componentes/Estados'
import { EstadoAdministrativo, EstadoCobranza } from '../../componentes/Indicadores'
import { Panel } from '../../componentes/Panel'
import { Tecla } from '../../componentes/Tecla'
import { TiraDeMeses } from '../../componentes/TiraDeMeses'
import { formatoFechaHora, formatoMes, formatoMoneda } from '../../lib/formato'
import { mesDeHoy } from '../../lib/meses'
import { useAtajo } from '../shell/Shell'
import { ValorCompletable } from './Completar'
import type { CampoCompletable } from './campos'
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
  const completarTitular = useMutation({
    mutationFn: (d: components['schemas']['CompletarTitularDto']) => exigir(api.POST('/api/v1/titulares/{id}/completar', { params: { path: { id } }, body: d })),
    onSuccess: (nueva) => clientes.setQueryData(['titular', id], nueva),
  })
  const completarVehiculo = useMutation({
    mutationFn: ({ vid, d }: { vid: string; d: components['schemas']['CompletarVehiculoDto'] }) => exigir(api.POST('/api/v1/vehiculos/{id}/completar', { params: { path: { id: vid } }, body: d })),
    onSuccess: (nueva) => clientes.setQueryData(['titular', id], nueva),
  })
  const hoy = mesDeHoy()
  const sinTagGuardado = !!(useLocation().state as { sinTag?: boolean } | null)?.sinTag
  const puedeCobrar = !!ficha.data && ficha.data.estado === 'activo' && ficha.data.tags.some((t) => t.estadoAdmin === 'activo' && !t.sinCobro)
  // Sin esperar a que cargue la ficha: la pantalla de cobro trae su propia propuesta y avisa si no hay nada que cobrar.
  const cargada = !!ficha.data
  // Recién guardado sin TAG (FX-9): el foco queda en Agregar TAG, la acción que sigue.
  useEffect(() => {
    if (sinTagGuardado && cargada) document.querySelector<HTMLElement>('[data-accion-principal]')?.focus()
  }, [sinTagGuardado, cargada])
  useAtajo('cobrar', () => { if (!ficha.data || puedeCobrar) navegar(`/titular/${id}/cobrar`) })

  if (ficha.isPending) return <Cargando />
  if (ficha.isError) return <ErrorConReintento error={ficha.error} onReintentar={() => void ficha.refetch()} />
  const f = ficha.data

  const puedeCompletar = f.estado === 'activo'
  const sinTags = f.tags.length === 0
  const releer = () => void clientes.invalidateQueries({ queryKey: ['titular', id] })
  const dato = (campo: CampoCompletable, valor: string | null, opciones: { marcar: boolean; textoVacio?: string; completar?: boolean }) => (
    <ValorCompletable campo={campo} clave={campo} valor={valor} marcar={opciones.marcar} textoVacio={opciones.textoVacio}
      puedeCompletar={puedeCompletar && (opciones.completar ?? true)} onGuardar={(v) => completarTitular.mutateAsync({ [campo]: v })} onConflicto={releer} />
  )
  // Visita programada y personal especial: el celular vacío se lee "Sin celular", sin ícono ni acción (REQ-126).
  const celularMarcado = f.tipo !== 'visita_programada' && f.tipo !== 'personal_especial'
  type Par = [etiqueta: string, clave: string, valor: ReactNode]
  const datos: Par[] = [
    ...(f.unidad ? [['Unidad', 'unidad', <Link to={`/unidad/${f.unidad.id}`}>{f.unidad.clave}</Link>] as Par] : []),
    ['Celular', 'celular', dato('celular', f.celular, { marcar: celularMarcado, textoVacio: 'Sin celular', completar: celularMarcado })],
    ...(f.tipo === 'residente' ? [['Tenencia', 'tenencia', dato('tenencia', f.tenencia, { marcar: true })] as Par] : []),
    ...(f.tipo === 'proveedor' ? [['Razón social', 'razonSocial', dato('razonSocial', f.razonSocial, { marcar: true })] as Par] : []),
    ...(f.tipo === 'escolar' ? ([
      ['Escuela', 'escuela', dato('escuela', f.escuela, { marcar: true })],
      ['Alumno', 'alumno', dato('alumno', f.alumno, { marcar: true })],
      ['Nivel', 'nivel', dato('nivel', f.nivel, { marcar: true })],
    ] as Par[]) : []),
    ['Correo', 'correo', dato('correo', f.correo, { marcar: false, textoVacio: 'Sin correo' })],
  ]

  return (
    <Box sx={{ display: 'grid', gap: 4, maxWidth: 1100 }}>
      {sinTagGuardado && <Typography role="status" sx={{ fontWeight: 700 }}>Titular guardado sin TAG</Typography>}
      <Panel>
        <Box sx={{ display: 'flex', justifyContent: 'space-between', gap: 4 }}>
          <Box>
            <Typography variant="h1" component="h1">{f.nombre}</Typography>
            <Typography color="text.secondary">
              {TIPO_TITULAR[f.tipo]}
              {f.estado === 'baja' && <> · <strong>Dado de baja{f.motivoBaja ? `: ${f.motivoBaja}` : ''}</strong></>}
            </Typography>
            <Box component="dl" sx={{ display: 'flex', flexWrap: 'wrap', columnGap: 5, rowGap: 1, m: 0, mt: 1 }}>
              {datos.map(([etiqueta, clave, valor]) => (
                <Box key={clave} sx={{ display: 'flex', alignItems: 'center', gap: 1.5, minHeight: 32 }}>
                  <Typography component="dt" color="text.secondary">{etiqueta}</Typography>
                  <Box component="dd" sx={{ m: 0, display: 'flex', alignItems: 'center', flexWrap: 'wrap', ...(clave === 'celular' && f.celular ? MONO : {}) }}>{valor}</Box>
                </Box>
              ))}
            </Box>
            {f.vehiculos.length > 0 && (
              <Box component="ul" aria-label="Vehículos" sx={{ m: 0, mt: 1, p: 0, listStyle: 'none' }}>
                {f.vehiculos.map((v) => {
                  const parte = (campo: 'marcaModelo' | 'placas', valor: string | null) => (
                    <ValorCompletable campo={campo} clave={`${campo}-${v.id}`} valor={valor} marcar puedeCompletar={puedeCompletar}
                      onGuardar={(x) => completarVehiculo.mutateAsync({ vid: v.id, d: { [campo]: x } })} onConflicto={releer} />
                  )
                  return (
                    <Box key={v.id} component="li" sx={{ display: 'flex', alignItems: 'center', flexWrap: 'wrap', gap: 1, minHeight: 32 }}>
                      <Typography component="span" color="text.secondary">Vehículo:</Typography>
                      {/* El mismo elemento antes y después de guardar: así el foco puede pasar al siguiente dato. */}
                      <Box component="span" sx={{ display: 'inline-flex', alignItems: 'center' }}>{!v.marcaModelo && 'Marca: '}{parte('marcaModelo', v.marcaModelo)}</Box>
                      <span aria-hidden="true">·</span>
                      <Box component="span" sx={{ display: 'inline-flex', alignItems: 'center', ...(v.placas ? MONO : {}) }}>{!v.placas && 'Placas: '}{parte('placas', v.placas)}</Box>
                    </Box>
                  )
                })}
              </Box>
            )}
          </Box>
          <Box sx={{ display: 'flex', gap: 3, alignItems: 'flex-start' }}>
            {supervisa && f.estado === 'activo' && <Button variant="outlined" onClick={() => setAccion('editar')}>Editar</Button>}
            {supervisa && f.estado === 'activo' && <Button variant="outlined" color="error" onClick={() => setAccion('baja')}>Dar de baja</Button>}
            {f.estado === 'activo' && !sinTags && <Button variant="outlined" onClick={() => navegar(`/titular/${id}/agregar-tag`)}>Agregar TAG</Button>}
            {/* Sin TAGs no hay nada que cobrar: Cobrar no aparece y Agregar TAG, la acción principal, vive en el panel de TAGs. */}
            {!sinTags && (
              <Button variant="contained" data-accion-principal disabled={!puedeCobrar} onClick={() => navegar(`/titular/${id}/cobrar`)} sx={{ gap: 2 }}>
                Cobrar <Tecla sx={{ bgcolor: 'transparent', color: 'inherit', borderColor: 'currentColor' }}>F2</Tecla>
              </Button>
            )}
          </Box>
        </Box>
      </Panel>

      <Panel titulo={`Sus TAGs (${f.tags.length}) · cada TAG se cobra y cambia de estado por separado`}>
        {sinTags ? (
          <Box sx={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 3 }}>
            <Typography color="text.secondary">Sin TAG: no se cobra hasta que tenga uno.</Typography>
            {f.estado === 'activo' && <Button variant="contained" data-accion-principal onClick={() => navegar(`/titular/${id}/agregar-tag`)}>Agregar TAG</Button>}
          </Box>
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
  const [errores, setErrores] = useState<{ celular?: string; correo?: string }>({})
  const guardar = useMutation({
    // Vacío es null: la API lo entiende como "quitar el dato" (REQ-52).
    mutationFn: () => exigir(api.PATCH('/api/v1/titulares/{id}', { params: { path: { id: ficha.id } }, body: { nombre: nombre.trim(), celular: celular.trim() ? limpiarCelular(celular) : null, correo: correo.trim() ? normalizarCorreo(correo) : null } })),
    onSuccess: onGuardado,
  })
  const enviar = () => {
    const e: typeof errores = {}
    if (celular.trim() && !celularValido(celular)) e.celular = MSG_CELULAR
    if (correo.trim() && !normalizarCorreo(correo)) e.correo = MSG_CORREO
    setErrores(e)
    if (!e.celular && !e.correo) guardar.mutate()
  }
  return (
    <Dialog open onClose={onCerrar} maxWidth="xs" fullWidth aria-labelledby="editar-titular">
      <DialogTitle id="editar-titular" sx={{ fontWeight: 700 }}>Editar a {ficha.nombre}</DialogTitle>
      <DialogContent sx={{ display: 'grid', gap: 3, pt: 1 }}>
        <Campo etiqueta="Nombre" autoFocus value={nombre} onChange={(e) => setNombre(e.target.value)} />
        <Campo etiqueta="Celular (opcional, 10 dígitos)" inputMode="tel" value={celular} onChange={(e) => setCelular(e.target.value)} error={!!errores.celular} helperText={errores.celular} />
        <Campo etiqueta="Correo (opcional)" value={correo} onChange={(e) => setCorreo(e.target.value)} error={!!errores.correo} helperText={errores.correo} />
        {mensajeDe(guardar.error) && <Typography role="alert" color="error">{mensajeDe(guardar.error)}</Typography>}
      </DialogContent>
      <DialogActions sx={{ p: 4, pt: 0 }}>
        <Button variant="outlined" onClick={onCerrar}>Cancelar</Button>
        <Button variant="contained" disabled={!nombre.trim() || guardar.isPending} onClick={enviar}>Guardar</Button>
      </DialogActions>
    </Dialog>
  )
}
