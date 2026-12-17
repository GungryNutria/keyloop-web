import ArrowDropDownIcon from '@mui/icons-material/ArrowDropDown'
import ArrowRightIcon from '@mui/icons-material/ArrowRight'
import MoreVertIcon from '@mui/icons-material/MoreVert'
import Box from '@mui/material/Box'
import Button from '@mui/material/Button'
import Dialog from '@mui/material/Dialog'
import Divider from '@mui/material/Divider'
import DialogActions from '@mui/material/DialogActions'
import DialogContent from '@mui/material/DialogContent'
import IconButton from '@mui/material/IconButton'
import Menu from '@mui/material/Menu'
import Tab from '@mui/material/Tab'
import MenuItem from '@mui/material/MenuItem'
import Table from '@mui/material/Table'
import TableBody from '@mui/material/TableBody'
import TableCell from '@mui/material/TableCell'
import TableHead from '@mui/material/TableHead'
import TableRow from '@mui/material/TableRow'
import Tabs from '@mui/material/Tabs'
import Typography from '@mui/material/Typography'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { useEffect, useState, type ReactNode } from 'react'
import { Link, useLocation, useNavigate, useParams, useSearchParams } from 'react-router-dom'
import { api } from '../../api/cliente'
import type { components } from '../../api/tipos'
import { BarraDeAccion } from '../../componentes/BarraDeAccion'
import { Campo } from '../../componentes/Campo'
import { DialogoMotivo } from '../../componentes/DialogoMotivo'
import { useAviso } from '../../componentes/Avisos'
import { NotaDelTitular } from '../../componentes/NotaDelTitular'
import { Ruta } from '../../componentes/Ruta'
import { exigir, useSesion } from '../../sesion/sesion'
import { mensajeDe, useConfiguracion } from '../configuracion/datos'
import { errorCelular, limpiarCelular, MSG_CELULAR, MSG_CORREO, normalizarCorreo } from '../../lib/validar'
import { Cargando, ErrorConReintento } from '../../componentes/Estados'
import { EstadoAdministrativo, EstadoCobranza } from '../../componentes/Indicadores'
import { ListaDeTarjetas, TarjetaDeLista, type AccionDeTarjeta } from '../../componentes/Tarjetas'
import { pieDeFormulario, TituloDeDialogo, useDialogoCompleto } from '../../componentes/TituloDeDialogo'
import { Tecla } from '../../componentes/Tecla'
import { TiraDeMeses } from '../../componentes/TiraDeMeses'
import { formatoAdeudo, formatoFechaHora, formatoMes, formatoMoneda } from '../../lib/formato'
import { useAnchoMinimo, useBajoMd, useBajoSm } from '../../lib/medidas'
import { colores } from '../../tema/tokens'
import { useAtajo } from '../shell/Shell'
import { CambiarTipo } from './CambiarTipo'
import { ValorCompletable } from './Completar'
import type { CampoCompletable } from './campos'
import { entraEnLaCarga, TIPO_TITULAR, useFicha, type TagVista } from './datos'
import { CuotaDeLaCasa, titularesCubiertos } from './CuotaDeLaCasa'
import { CubiertoPorCasa } from '../../componentes/CubiertoPorCasa'
import { conVista, vistaDe, type Vista } from './historial'
import { HistorialDelTitular } from './HistorialDelTitular'
import { Seccion, SUPERFICIE } from './Seccion'

// Panel de cada pestaña: la misma rejilla y el mismo espacio que la ficha sin pestañas.
const PANEL = { display: 'grid', gridTemplateColumns: 'minmax(0, 1fr)', gap: 'inherit' } as const
// Fila de la cabecera (nombre a la izquierda, acciones a la derecha), igual que antes de la spec 016.
const FILA_CABECERA = { display: 'flex', flexDirection: { xs: 'column', md: 'row' }, justifyContent: 'space-between', alignItems: { xs: 'stretch', md: 'center' }, gap: { xs: 2, md: 4 } } as const
const MONO = { fontFamily: "'Atkinson Hyperlegible Mono', monospace", fontVariantNumeric: 'tabular-nums' } as const

// Renglón de Datos y de Vehículos: altura pareja, filete arriba y el Completar fijo a la derecha.
const FILA = {
  position: 'relative', display: 'flex', alignItems: 'center', gap: 3, boxSizing: 'border-box', px: 4, minHeight: { xs: 48, md: 44 },
  borderTop: 1, borderColor: 'hairline',
  '& [data-completar]': { position: 'absolute', right: 8, top: '50%', transform: 'translateY(-50%)', m: 0 },
} as const

/** Fecha de baja ("6 dic 2026") de un instante ISO, en la zona de la privada. */
const diaDeBaja = (instante: string) => formatoFechaHora(instante).split(',')[0]
const MOTIVO_SIN_DATO = 'Sin motivo'
const conInicialMayuscula = (t: string) => t.charAt(0).toUpperCase() + t.slice(1)

/** "TAGs dados de baja (N)": colapsada por omisión; el botón del encabezado la abre (UX-D8, FX-2 paso 4). */
function TagsDadosDeBaja({ tags, enTarjetas }: { tags: TagVista[]; enTarjetas: boolean }) {
  const [abierta, setAbierta] = useState(false)
  const cuerpo = 'tags-baja-cuerpo'
  const dato = (t: TagVista) => ({
    baja: t.bajaEn ? diaDeBaja(t.bajaEn) : '—',
    motivo: t.motivoEstado ? conInicialMayuscula(t.motivoEstado) : MOTIVO_SIN_DATO,
    reemplazo: t.reemplazadoPor ? `Reemplazado por ${t.reemplazadoPor.numero}` : '—',
  })
  return (
    <Box component="section" aria-labelledby="sec-tags-baja" sx={{ minWidth: 0, ...SUPERFICIE }}>
      <Typography id="sec-tags-baja" component="h2" sx={{ m: 0, fontSize: 16, fontWeight: 700, lineHeight: 1.25 }}>
        <Box component="button" type="button" aria-expanded={abierta} aria-controls={cuerpo} onClick={() => setAbierta((a) => !a)}
          sx={{ all: 'unset', boxSizing: 'border-box', width: '100%', display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 2, px: 4, minHeight: 44, cursor: 'pointer', borderRadius: 1.5,
            '&:focus-visible': { outline: '2px solid', outlineColor: 'primary.main', outlineOffset: -2 } }}>
          <Box component="span" sx={{ display: 'inline-flex', alignItems: 'center', gap: 1 }}>
            {abierta ? <ArrowDropDownIcon aria-hidden="true" /> : <ArrowRightIcon aria-hidden="true" />}
            TAGs dados de baja ({tags.length})
          </Box>
          <Box component="span" aria-hidden="true" sx={{ fontSize: 14, fontWeight: 400, color: 'text.secondary' }}>{abierta ? 'Ocultar' : 'Mostrar'}</Box>
        </Box>
      </Typography>
      <Box id={cuerpo} hidden={!abierta}>
        {abierta && (enTarjetas ? (
          <Box sx={{ px: 3, pb: 3 }}>
            <ListaDeTarjetas etiqueta="TAGs dados de baja">
              {tags.map((t) => {
                const d = dato(t)
                return (
                  <TarjetaDeLista key={t.id} titulo={t.numero} indicadores={<EstadoAdministrativo estado={t.estadoAdmin} />}
                    pares={[['Baja', d.baja], ['Motivo', d.motivo], ...(t.reemplazadoPor ? [['Reemplazo', d.reemplazo] as [string, string]] : [])]} />
                )
              })}
            </ListaDeTarjetas>
          </Box>
        ) : (
          <Table aria-label="TAGs dados de baja" sx={{ '& .MuiTableCell-root': { px: 2 }, '& .MuiTableCell-root:first-of-type': { pl: 4 }, '& .MuiTableCell-root:last-of-type': { pr: 4 } }}>
            <TableHead>
              <TableRow>
                <TableCell>TAG</TableCell>
                <TableCell>Baja</TableCell>
                <TableCell>Motivo</TableCell>
                <TableCell>Reemplazo</TableCell>
                <TableCell align="right">Estado</TableCell>
              </TableRow>
            </TableHead>
            <TableBody>
              {tags.map((t) => {
                const d = dato(t)
                return (
                  <TableRow key={t.id} sx={{ height: 48 }}>
                    <TableCell sx={MONO}>{t.numero}</TableCell>
                    <TableCell>{d.baja}</TableCell>
                    <TableCell>{d.motivo}</TableCell>
                    <TableCell>{d.reemplazo}</TableCell>
                    <TableCell align="right"><EstadoAdministrativo estado={t.estadoAdmin} /></TableCell>
                  </TableRow>
                )
              })}
            </TableBody>
          </Table>
        ))}
      </Box>
    </Box>
  )
}

/** "Reemplaza a 10000002" en la línea secundaria del TAG nuevo. */
const reemplazaA = (t: TagVista) => (t.reemplazaA ? `Reemplaza a ${t.reemplazaA.numero}` : null)

/** "Más acciones del titular": 44 × 44. "Cambiar tipo" solo para el administrador (SPEC 005); "Dar de baja" va al final, en color de error. */
function MenuDelTitular({ onBaja, onCambiarTipo }: { onBaja: () => void; onCambiarTipo?: () => void }) {
  const [ancla, setAncla] = useState<HTMLElement | null>(null)
  return (
    <>
      <IconButton aria-label="Más acciones del titular" aria-haspopup="menu" aria-expanded={!!ancla} onClick={(e) => setAncla(e.currentTarget)}
        sx={{ width: 44, height: 44, border: 1, borderColor: 'primary.main', borderRadius: 1.5, color: 'primary.main' }}>
        <MoreVertIcon aria-hidden="true" />
      </IconButton>
      <Menu anchorEl={ancla} open={!!ancla} onClose={() => setAncla(null)}>
        {onCambiarTipo && [
          <MenuItem key="tipo" onClick={() => { setAncla(null); onCambiarTipo() }}>Cambiar tipo</MenuItem>,
          <Divider key="sep" />,
        ]}
        <MenuItem onClick={() => { setAncla(null); onBaja() }} sx={{ color: 'error.main' }}>Dar de baja</MenuItem>
      </Menu>
    </>
  )
}

// Captura 11 (T-18, con la tira de meses de T-19). El cajero no ve Editar, Sacar ni Reintegrar (T-25).
export function FichaTitular() {
  const { id = '' } = useParams()
  const navegar = useNavigate()
  const ficha = useFicha(id)
  const rol = useSesion().data?.usuario.rol
  const supervisa = rol === 'supervisor' || rol === 'administrador'
  const [params, setParams] = useSearchParams()
  const vista = vistaDe(params, supervisa)
  const clientes = useQueryClient()
  const [accion, setAccion] = useState<{ tag: TagVista; tipo: 'sacar' | 'reintegrar' | 'cancelar' | 'activar' } | 'baja' | 'editar' | 'nota' | 'tipo' | null>(null)
  const avisar = useAviso()
  const refrescar = () => { void clientes.invalidateQueries({ queryKey: ['titular', id] }); setAccion(null) }
  const estado = useMutation({
    mutationFn: ({ tag, tipo, motivo }: { tag: TagVista; tipo: 'sacar' | 'reintegrar' | 'cancelar' | 'activar'; motivo: string }) =>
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
  const config = useConfiguracion()
  // Spec 008: en una privada por casa, la unidad dice qué TAGs cubre la casa (también los de otros residentes).
  const idCasa = ficha.data?.casa?.unidadId
  const unidadCasa = useQuery({ queryKey: ['unidad', idCasa], queryFn: () => exigir(api.GET('/api/v1/unidades/{id}', { params: { path: { id: idCasa! } } })), enabled: !!idCasa })
  const bajoMd = useBajoMd()
  const bajoSm = useBajoSm()
  // La tabla de TAGs (6 columnas) no cabe por debajo de 1280 px: hasta ahí, tarjetas (UX-D7).
  const tagsEnTarjetas = !useAnchoMinimo(1280)
  const sinTagGuardado = !!(useLocation().state as { sinTag?: boolean } | null)?.sinTag
  const puedeCobrar = !!ficha.data && ficha.data.estado === 'activo' && ficha.data.tags.some((t) => t.estadoAdmin === 'activo' && !t.sinCobro)
  // Sin esperar a que cargue la ficha: la pantalla de cobro trae su propia propuesta y avisa si no hay nada que cobrar.
  // La ficha se pinta cuando llegan ella y la configuración (el periodo en curso de la tira); antes no hay botón que enfocar.
  const cargada = !!ficha.data && !!config.data
  // Recién guardado sin TAG (FX-9): el foco queda en Agregar TAG, la acción que sigue.
  useEffect(() => {
    if (sinTagGuardado && cargada) document.querySelector<HTMLElement>('[data-accion-principal]')?.focus()
  }, [sinTagGuardado, cargada])
  useAtajo('cobrar', () => { if (!ficha.data || puedeCobrar) navegar(`/titular/${id}/cobrar`) })

  if (ficha.isPending || config.isPending) return <Cargando />
  if (ficha.isError) return <ErrorConReintento error={ficha.error} onReintentar={() => void ficha.refetch()} />
  if (config.isError) return <ErrorConReintento error={config.error} onReintentar={() => void config.refetch()} />
  const f = ficha.data
  // El periodo en curso lo da la API anclado al día de inicio de la privada, no el reloj de la caja (spec 007, R-7).
  const hoy = config.data.periodoEnCurso

  const puedeCompletar = f.estado === 'activo'
  // REQ-21: "TAGs" lleva los activos y los SACADOS (y el legado pendiente); los CANCELADOS van aparte.
  const tagsVigentes = f.tags.filter((t) => t.estadoAdmin !== 'cancelado')
  const tagsDeBaja = f.tags.filter((t) => t.estadoAdmin === 'cancelado')
  const sinTags = tagsVigentes.length === 0
  const releer = () => void clientes.invalidateQueries({ queryKey: ['titular', id] })
  const dato = (campo: CampoCompletable, valor: string | null, opciones: { marcar: boolean; textoVacio?: string; completar?: boolean }) => (
    <ValorCompletable campo={campo} clave={campo} valor={valor} marcar={opciones.marcar} textoVacio={opciones.textoVacio}
      puedeCompletar={puedeCompletar && (opciones.completar ?? true)} onGuardar={(v) => completarTitular.mutateAsync({ [campo]: v })} onConflicto={releer} />
  )
  // Visita programada y personal especial: el teléfono vacío se lee "Sin teléfono", sin ícono ni acción (REQ-126).
  const celularMarcado = f.tipo !== 'visita_programada' && f.tipo !== 'personal_especial'
  // `reserva`: la fila tiene un Completar a la derecha; se le deja su lugar para que no tape el valor.
  type Par = { etiqueta: string; clave: string; nodo: ReactNode; reserva: boolean }
  const par = (etiqueta: string, clave: CampoCompletable, valor: string | null, opciones: { marcar: boolean; textoVacio?: string; completar?: boolean }): Par => ({
    etiqueta, clave, nodo: dato(clave, valor, opciones), reserva: !valor && puedeCompletar && (opciones.completar ?? true),
  })
  const datos: Par[] = [
    par('Teléfono', 'celular', f.celular, { marcar: celularMarcado, textoVacio: 'Sin teléfono', completar: celularMarcado }),
    ...(f.tipo === 'residente' ? [par('Residente', 'tenencia', f.tenencia, { marcar: true })] : []),
    ...(f.tipo === 'proveedor' ? [par('Razón social', 'razonSocial', f.razonSocial, { marcar: true })] : []),
    ...(f.tipo === 'escolar' ? [
      par('Escuela', 'escuela', f.escuela, { marcar: true }),
      par('Alumno', 'alumno', f.alumno, { marcar: true }),
      par('Nivel', 'nivel', f.nivel, { marcar: true }),
    ] : []),
    par('Correo', 'correo', f.correo, { marcar: false, textoVacio: 'Sin correo' }),
  ]

  // Un titular dado de baja es de solo consulta (UX-Q28): sin Cobrar, Editar, Agregar TAG ni acciones de TAG.
  const activo = f.estado === 'activo'
  // En la cabecera, a la altura de Editar y del menú (44 px); en la barra fija de abajo, 48.
  const cobrar = !sinTags && activo && (
    <Button variant="contained" data-accion-principal disabled={!puedeCobrar} onClick={() => navegar(`/titular/${id}/cobrar`)} fullWidth={bajoMd} sx={{ gap: 2, minHeight: bajoMd ? 48 : 44 }}>
      Cobrar <Tecla sx={{ bgcolor: 'transparent', color: 'inherit', borderColor: 'currentColor' }}>F2</Tecla>
    </Button>
  )
  // Acciones del TAG: las mismas en la tabla y en la tarjeta.
  const accionesDe = (t: TagVista): AccionDeTarjeta[] => !activo ? [] : [
    ...(t.estadoAdmin === 'activo' && !t.sinCobro ? [{ etiqueta: 'Reponer', nombre: `Reponer el TAG ${t.numero}`, onClick: () => navegar(`/titular/${id}/cobrar`, { state: { reponer: t.id } }) }] : []),
    ...(supervisa && t.estadoAdmin === 'activo' ? [{ etiqueta: 'Sacar', nombre: `Sacar el TAG ${t.numero}`, onClick: () => setAccion({ tag: t, tipo: 'sacar' }) }] : []),
    ...(supervisa && t.estadoAdmin === 'sacado' ? [{ etiqueta: 'Reintegrar', nombre: `Reintegrar el TAG ${t.numero}`, onClick: () => setAccion({ tag: t, tipo: 'reintegrar' }) }] : []),
    ...(supervisa && (t.estadoAdmin === 'activo' || t.estadoAdmin === 'sacado') ? [{ etiqueta: 'Cancelar', nombre: `Cancelar el TAG ${t.numero}`, onClick: () => setAccion({ tag: t, tipo: 'cancelar' }), peligro: true }] : []),
  ]
  // Supervisor: solo "Dar de baja"; el administrador además "Cambiar tipo" (SPEC 005, R-9). El cajero no ve el menú.
  const hayMenu = supervisa && activo
  const aMasAcciones = () => setTimeout(() => document.querySelector<HTMLElement>('[aria-label="Más acciones del titular"]')?.focus(), 0)

  // Nombre, unidad y acciones: la misma fila con o sin pestañas debajo.
  const cabecera = (
    <>
      <Box sx={{ minWidth: 0 }}>
        <Ruta tramos={[{ etiqueta: 'Caja', a: '/' }, { etiqueta: f.nombre }]} />
        <Typography variant="h1" component="h1" sx={{ overflowWrap: 'break-word' }}>{f.nombre} · {TIPO_TITULAR[f.tipo]}</Typography>
        <Box sx={{ display: 'flex', flexDirection: { xs: 'column', md: 'row' }, alignItems: { xs: 'flex-start', md: 'center' }, columnGap: 1.5 }}>
          {f.unidad && (
            <>
              <Box sx={{ display: 'flex', alignItems: 'center', columnGap: 1.5, minHeight: 44, maxWidth: '100%' }}>
                <Typography component="span" sx={{ color: 'text.secondary' }}>Unidad</Typography>
                <Link to={`/unidad/${f.unidad.id}`} style={{ ...MONO, fontSize: 14, fontWeight: 600, display: 'inline-flex', alignItems: 'center', minHeight: 44, color: colores.primary, minWidth: 0 }}>
                  {f.unidad.clave}<span aria-hidden="true" style={{ whiteSpace: 'nowrap' }}>&nbsp;›</span>
                </Link>
              </Box>
            </>
          )}
        </Box>
      </Box>
      <Box sx={{ display: 'flex', gap: 2, alignItems: 'center' }}>
        {supervisa && activo && <Button variant="outlined" onClick={() => setAccion('editar')} sx={{ minHeight: 44 }}>Editar</Button>}
        {/* Sin TAGs no hay nada que cobrar: Cobrar no aparece y Agregar TAG, la acción principal, vive en la sección de TAGs. */}
        {!bajoMd && cobrar}
        {hayMenu && <MenuDelTitular onBaja={() => setAccion('baja')} onCambiarTipo={rol === 'administrador' ? () => setAccion('tipo') : undefined} />}
      </Box>
    </>
  )

  return (
    <>
    <Box sx={{ display: 'grid', gridTemplateColumns: 'minmax(0, 1fr)', gap: { xs: 4, md: 3 }, maxWidth: 1100 }}>
      {sinTagGuardado && <Typography role="status" sx={{ fontWeight: 700 }}>Titular guardado sin TAG</Typography>}
      {f.estado === 'baja' && (
        <Box sx={{ bgcolor: colores.skeleton, border: 1, borderColor: 'hairline', borderRadius: 1.5, px: 4, py: 2 }}>
          <Typography sx={{ fontWeight: 700 }}>Dado de baja{f.motivoBaja ? ` · ${f.motivoBaja}` : ''}</Typography>
        </Box>
      )}
      {/* Spec 016 (UX-D1 rev. 2): con `bitacora.ver`, las pestañas son la última franja de la cabecera; para el cajero queda como estaba. */}
      <Box sx={supervisa ? { ...SUPERFICIE, p: 4, pb: 0, display: 'flex', flexDirection: 'column', gap: 0 } : { ...SUPERFICIE, p: 4, ...FILA_CABECERA }}>
        {supervisa ? <Box sx={FILA_CABECERA}>{cabecera}</Box> : cabecera}
        {supervisa && (
          <Tabs value={vista} onChange={(_, v: Vista) => setParams(conVista(params, v))} aria-label="Ficha del titular" variant={bajoSm ? 'fullWidth' : 'standard'}
            // Sin relleno propio y cada pestaña con 16 px a los lados (sin el ancho mínimo de MUI): el texto de "Ficha" cae justo en el del título.
            sx={{ mx: -4, px: 0, mt: 0, minHeight: 36, borderTop: 1, borderColor: 'hairline', '& .MuiTab-root': { minHeight: { xs: 44, md: 36 }, minWidth: { md: 0 }, px: 4, py: 0, textTransform: 'none', fontSize: 15 } }}>
            <Tab value="ficha" label="Ficha" id="pestana-ficha" aria-controls={vista === 'ficha' ? 'panel-ficha' : undefined} />
            <Tab value="historial" label="Historial" id="pestana-historial" aria-controls={vista === 'historial' ? 'panel-historial' : undefined} />
          </Tabs>
        )}
      </Box>
      {vista === 'historial' ? (
        <Box role="tabpanel" id="panel-historial" aria-labelledby="pestana-historial" sx={PANEL}>
          <HistorialDelTitular id={id} zona={config.data.zonaHoraria} />
        </Box>
      ) : (
      <Box {...(supervisa ? { role: 'tabpanel', id: 'panel-ficha', 'aria-labelledby': 'pestana-ficha' } : {})} sx={PANEL}>

      {/* SPEC 004: la nota va entre la cabecera y la rejilla; de un titular en baja solo se lee. */}
      <NotaDelTitular nota={f.nota} accion={activo && <Button variant="text" size="small" data-editar-nota onClick={() => setAccion('nota')} sx={{ minHeight: { xs: 44, md: 32 } }}>Editar nota</Button>} />

      <Box sx={{ display: 'grid', gridTemplateColumns: { xs: 'minmax(0, 1fr)', md: 'repeat(2, minmax(0, 1fr))' }, gap: 'inherit', alignItems: 'start' }}>
        <Seccion id="sec-datos" titulo="Datos"
          accion={!f.nota && activo ? <Button variant="text" size={bajoMd ? 'medium' : 'small'} data-agregar-nota onClick={() => setAccion('nota')} sx={{ minHeight: { xs: 44, md: 32 } }}>Agregar nota</Button> : undefined}>
          <Box component="dl" sx={{ m: 0 }}>
            {datos.map((d) => (
              <Box key={d.clave} sx={{ ...FILA, ...(d.reserva ? { pr: 28 } : {}) }}>
                <Typography component="dt" sx={{ color: 'text.secondary', width: { xs: 96, md: 112 }, flexShrink: 0 }}>{d.etiqueta}</Typography>
                <Box component="dd" sx={{ m: 0, minWidth: 0, flex: 1, overflowWrap: 'anywhere', ...(d.clave === 'celular' && f.celular ? MONO : {}) }}>{d.nodo}</Box>
              </Box>
            ))}
          </Box>
        </Seccion>

        <Seccion id="sec-vehiculos" titulo={`Vehículos (${f.vehiculos.length})`}>
          {f.vehiculos.length === 0 ? (
            <Box sx={{ ...FILA, minHeight: { xs: 48, md: 44 } }}><Typography sx={{ color: 'text.secondary' }}>Sin vehículos registrados</Typography></Box>
          ) : (
            <Box component="ul" aria-label="Vehículos del titular" sx={{ m: 0, p: 0, listStyle: 'none' }}>
              {f.vehiculos.map((v) => {
                const parte = (campo: 'marcaModelo' | 'placas', valor: string | null) => (
                  <ValorCompletable campo={campo} clave={`${campo}-${v.id}`} valor={valor} marcar puedeCompletar={puedeCompletar}
                    de={campo === 'placas' ? v.marcaModelo ?? undefined : undefined}
                    onGuardar={(x) => completarVehiculo.mutateAsync({ vid: v.id, d: { [campo]: x } })} onConflicto={releer} />
                )
                const reserva = puedeCompletar && (!v.marcaModelo || !v.placas)
                return (
                  <Box key={v.id} component="li" sx={{ ...FILA, minHeight: { xs: 64, md: 44 }, py: { xs: 1, md: 0 }, ...(reserva ? { pr: 28 } : {}) }}>
                    <Box sx={{ minWidth: 0 }}>
                      {/* El mismo elemento antes y después de guardar: así el foco puede pasar al siguiente dato. */}
                      <Box component="span" sx={{ display: 'block', fontWeight: 600, lineHeight: '20px', overflowWrap: 'anywhere' }}>{!v.marcaModelo && <Box component="span" sx={{ fontWeight: 400, color: 'text.secondary' }}>Marca: </Box>}{parte('marcaModelo', v.marcaModelo)}</Box>
                      <Box component="span" sx={{ display: 'block', fontSize: 14, lineHeight: '18px', ...(v.placas ? MONO : {}) }}>
                        {!v.placas && <Box component="span" sx={{ color: 'text.secondary' }}>Placas: </Box>}
                        {parte('placas', v.placas)}
                        {v.placas && v.marbete && <> · Marbete {v.marbete}</>}
                      </Box>
                    </Box>
                  </Box>
                )
              })}
            </Box>
          )}
        </Seccion>
      </Box>

      {f.casa && (
        <CuotaDeLaCasa casa={f.casa} hoy={hoy} conClave cierre="Al cobrar, la cuota se paga una vez para toda la casa."
          titulares={unidadCasa.data ? titularesCubiertos(unidadCasa.data) : null}
          // A 360 el enlace baja bajo el título: el -16 px de margen alinea su texto con el del título (el botón tiene 16 px de relleno).
          accion={<Button component={Link} to={`/unidad/${f.casa.unidadId}`} variant="text" size={bajoMd ? 'medium' : 'small'} aria-label={`Ver la casa ${f.casa.clave}`} sx={{ minHeight: { xs: 44, md: 32 }, whiteSpace: 'nowrap', ml: { xs: -4, md: 0 } }}>Ver la casa</Button>} />
      )}

      <Seccion id="sec-tags" titulo={`TAGs (${tagsVigentes.length})`} superficie={!tagsEnTarjetas || sinTags}
        accion={!sinTags && activo ? <Button variant="text" size={bajoMd ? 'medium' : 'small'} onClick={() => navegar(`/titular/${id}/agregar-tag`)} sx={{ minHeight: { xs: 44, md: 32 } }}>Agregar TAG</Button> : undefined}>
        {sinTags ? (
          <Box sx={{ ...FILA, justifyContent: 'space-between', py: 2 }}>
            <Typography sx={{ color: 'text.secondary' }}>Sin TAG: no se cobra hasta que tenga uno.</Typography>
            {activo && <Button variant="contained" data-accion-principal onClick={() => navegar(`/titular/${id}/agregar-tag`)}>Agregar TAG</Button>}
          </Box>
        ) : (
          tagsEnTarjetas ? (
            <ListaDeTarjetas etiqueta="TAGs del titular">
              {tagsVigentes.map((t) => (
                <TarjetaDeLista
                  key={t.id}
                  titulo={t.numero}
                  nota={reemplazaA(t) ?? undefined}
                  indicadores={<><EstadoCobranza estado={t.estadoCobranza} suspension={t.suspension} sinCobro={t.sinCobro} /><EstadoAdministrativo estado={t.estadoAdmin} /></>}
                  extra={
                    // Spec 008 (D-7): un TAG cubierto no lleva tira (vive en la cuota de la casa); su pagado es el de la casa.
                    <Box sx={{ display: 'flex', alignItems: 'center', gap: 2, flexWrap: 'wrap' }}>
                      {t.cubiertoPorCasa ? <CubiertoPorCasa /> : <TiraDeMeses pagadoHasta={t.pagadoHasta} hoy={hoy} estado={t.estadoCobranza} suspension={t.suspension} />}
                      <span>{t.pagadoHasta ? `Pagado hasta ${formatoMes(t.pagadoHasta)}` : 'Sin pagos'}</span>
                    </Box>
                  }
                  pares={[
                    ...(t.vehiculo ? [['Vehículo', t.vehiculo.descripcion] as [string, string]] : []),
                    // UX-W2-3: con 0 meses dice "Sin atraso", no "Al corriente", que chocaría con la píldora "Por vencer".
                    ['Atraso', t.mesesAtraso > 0 ? `${t.mesesAtraso} ${t.mesesAtraso === 1 ? 'mes' : 'meses'} de atraso` : 'Sin atraso'],
                    ...(t.adeudoPrevio && !t.cubiertoPorCasa ? [['Adeudo anterior', formatoAdeudo(t.adeudoPrevio)] as [string, string]] : []),
                    ['Próxima carga', entraEnLaCarga(t) ? 'Entra en la carga' : 'Sale de la carga'],
                  ]}
                  acciones={accionesDe(t)}
                />
              ))}
            </ListaDeTarjetas>
          ) : (
          <Table aria-label="TAGs del titular" sx={{ '& .MuiTableCell-root': { px: 2 }, '& .MuiTableCell-root:not(:nth-of-type(2)):not(:nth-of-type(3))': { whiteSpace: 'nowrap' } }}>
            <TableHead>
              <TableRow>
                <TableCell>TAG</TableCell>
                <TableCell>Vehículo</TableCell>
                <TableCell>Estado</TableCell>
                <TableCell>Pagado hasta</TableCell>
                <TableCell>Atraso</TableCell>
                <TableCell>Próxima carga</TableCell>
                <TableCell>Acciones</TableCell>
              </TableRow>
            </TableHead>
            <TableBody>
              {tagsVigentes.map((t) => (
                <TableRow key={t.id} sx={{ height: 48 }}>
                  <TableCell sx={MONO}>
                    {t.numero}
                    {reemplazaA(t) && <Box component="span" sx={{ display: 'block', fontSize: 12, lineHeight: '16px', color: 'text.secondary', fontFamily: (tema) => tema.typography.fontFamily }}>{reemplazaA(t)}</Box>}
                  </TableCell>
                  <TableCell>{t.vehiculo?.descripcion}</TableCell>
                  <TableCell>
                    <Box sx={{ display: 'flex', gap: 1.5, flexWrap: 'wrap' }}>
                      <EstadoCobranza estado={t.estadoCobranza} suspension={t.suspension} sinCobro={t.sinCobro} />
                      <EstadoAdministrativo estado={t.estadoAdmin} />
                    </Box>
                  </TableCell>
                  <TableCell>
                    <Box sx={{ display: 'flex', alignItems: 'center', gap: 2 }}>
                      <span>{t.pagadoHasta ? formatoMes(t.pagadoHasta) : 'Sin pagos'}</span>
                      {t.cubiertoPorCasa ? <CubiertoPorCasa /> : <TiraDeMeses pagadoHasta={t.pagadoHasta} hoy={hoy} estado={t.estadoCobranza} suspension={t.suspension} />}
                    </Box>
                    {/* SPEC 005 (R-7): lo que debía al dejar de cobrarse; solo se ve. Tinta normal, sin color de cobranza. Cubierto: no (P-15). */}
                    {t.adeudoPrevio && !t.cubiertoPorCasa && (
                      <Box sx={{ fontSize: 13, lineHeight: '18px', mt: 0.5, whiteSpace: 'nowrap' }}>
                        <Box component="span" sx={{ color: 'text.secondary' }}>Adeudo anterior:</Box> {formatoAdeudo(t.adeudoPrevio)}
                      </Box>
                    )}
                  </TableCell>
                  <TableCell>{t.mesesAtraso > 0 ? `${t.mesesAtraso} ${t.mesesAtraso === 1 ? 'mes' : 'meses'}` : 'Sin atraso'}</TableCell>
                  <TableCell>{entraEnLaCarga(t) ? 'Entra en la carga' : 'Sale de la carga'}</TableCell>
                  <TableCell>
                    <Box sx={{ display: 'flex', gap: 1 }}>
                      {accionesDe(t).map((a) => (
                        <Button key={a.etiqueta} variant="text" size="small" color={a.peligro ? 'error' : 'primary'} aria-label={a.nombre} onClick={a.onClick}>{a.etiqueta}</Button>
                      ))}
                    </Box>
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
          )
        )}
      </Seccion>

      {tagsDeBaja.length > 0 && <TagsDadosDeBaja tags={tagsDeBaja} enTarjetas={tagsEnTarjetas} />}

      {f.tags.some((t) => t.estadoAdmin === 'pendiente_activar') && (
        <Box role="note" sx={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: 2 }}>
          <Typography variant="body2" sx={{ color: 'text.secondary' }}>
            {f.tags.filter((t) => t.estadoAdmin === 'pendiente_activar').map((t) => t.numero).join(', ')} quedó pendiente de activar antes de que la reposición dejara el TAG nuevo activo al cobrar. Un supervisor lo resuelve a mano. Hasta entonces queda fuera de la carga al panel.
          </Typography>
          {supervisa && activo && f.tags.filter((t) => t.estadoAdmin === 'pendiente_activar').map((t) => (
            <Button key={t.id} variant="outlined" size="small" onClick={() => setAccion({ tag: t, tipo: 'activar' })} aria-label={`Activar el TAG ${t.numero}`}>Activar</Button>
          ))}
        </Box>
      )}

      <Box sx={{ display: 'grid', gridTemplateColumns: { xs: 'minmax(0, 1fr)', md: f.datosFiscales.length > 0 ? 'repeat(2, minmax(0, 1fr))' : 'minmax(0, 1fr)' }, gap: 'inherit', alignItems: 'start' }}>
      <Seccion id="sec-tickets" titulo="Últimos tickets" superficie={!bajoSm || f.ultimosTickets.length === 0}>
        {f.ultimosTickets.length === 0 ? (
          <Box sx={FILA}><Typography sx={{ color: 'text.secondary' }}>Todavía no hay tickets.</Typography></Box>
        ) : (
          bajoSm ? (
            <ListaDeTarjetas etiqueta="Últimos tickets">
              {f.ultimosTickets.map((t) => (
                <TarjetaDeLista
                  key={t.id}
                  titulo={String(t.folio ?? 'En espera')}
                  pares={[
                    ['Fecha', formatoFechaHora(t.creadoEn)],
                    ['Total', formatoMoneda(t.totalCentavos), true],
                    ['Estado', t.estado === 'vigente' ? 'Vigente' : t.estado === 'anulado' ? 'ANULADO' : t.estado],
                  ]}
                  acciones={t.folio !== null ? [{ etiqueta: 'Ver ticket', nombre: `Ver ticket ${t.folio}`, onClick: () => navegar(`/ticket/${t.id}`) }] : []}
                />
              ))}
            </ListaDeTarjetas>
          ) : (
          <Table aria-label="Últimos tickets">
            <TableHead>
              <TableRow>
                <TableCell>Folio</TableCell>
                <TableCell>Fecha</TableCell>
                <TableCell align="right">Total</TableCell>
                <TableCell>Estado</TableCell>
                <TableCell>Acciones</TableCell>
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
          )
        )}
      </Seccion>
      {f.datosFiscales.length > 0 && (
        <Seccion id="sec-fiscales" titulo="Datos fiscales">
          <Box component="ul" aria-label="Datos fiscales del titular" sx={{ m: 0, p: 0, listStyle: 'none' }}>
            {f.datosFiscales.map((d) => (
              <Box key={d.id} component="li" sx={{ ...FILA, minHeight: 56 }}>
                <Box sx={{ minWidth: 0 }}>
                  <Box component="span" sx={{ display: 'block', ...MONO }}>{d.rfc}</Box>
                  <Box component="span" sx={{ display: 'block', color: 'text.secondary', fontSize: 14, overflowWrap: 'anywhere' }}>{d.razonSocial}</Box>
                </Box>
              </Box>
            ))}
          </Box>
        </Seccion>
      )}
      </Box>
      </Box>
      )}
      {typeof accion === 'object' && accion !== null && (
        <DialogoMotivo
          titulo={`${{ sacar: 'Sacar', reintegrar: 'Reintegrar', cancelar: 'Cancelar', activar: 'Activar' }[accion.tipo]} el TAG ${accion.tag.numero}`}
          texto={{
            sacar: 'Sale de la siguiente carga al panel. Su estado de cobranza sigue calculándose. Un supervisor puede reintegrarlo.',
            reintegrar: 'Vuelve a entrar en la carga al panel y se puede cobrar de nuevo. Solo aparece en TAGs SACADOS.',
            cancelar: 'Se cancela y no se puede reintegrar. Sale de la carga al panel; su historial se conserva.',
            activar: 'Queda activo y entra en la siguiente carga al panel. Se cobra con normalidad.',
          }[accion.tipo]}
          etiquetaAccion={`${{ sacar: 'Sacar', reintegrar: 'Reintegrar', cancelar: 'Cancelar', activar: 'Activar' }[accion.tipo]} TAG`}
          placeholder={{ sacar: 'Por qué sale el TAG', reintegrar: 'Por qué se reintegra', cancelar: 'Por qué se cancela', activar: 'Por qué se activa' }[accion.tipo]}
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
      {accion === 'tipo' && (
        <CambiarTipo ficha={f} periodoEnCurso={hoy} onCerrar={() => { setAccion(null); aMasAcciones() }}
          onCambiado={(nueva) => {
            clientes.setQueryData(['titular', id], nueva)
            // El cambio deja un movimiento nuevo: sin esto, el historial en caché no lo muestra hasta cambiar de filtro.
            void clientes.invalidateQueries({ queryKey: ['titular', id, 'historial'] })
            setAccion(null)
            avisar('Tipo cambiado')
            aMasAcciones()
          }} />
      )}
      {accion === 'editar' && <EditarTitular ficha={f} onCerrar={() => setAccion(null)} onGuardado={refrescar} />}
      {accion === 'nota' && (
        <DialogoNota ficha={f} onCerrar={() => setAccion(null)}
          onGuardada={(nueva) => {
            clientes.setQueryData(['titular', id], nueva)
            setAccion(null)
            // Al guardar, "Agregar nota" pasa a ser "Editar nota" (o al revés si se borró): el foco va al que quede.
            setTimeout(() => document.querySelector<HTMLElement>('[data-editar-nota], [data-agregar-nota]')?.focus(), 0)
          }} />
      )}
    </Box>
    {bajoMd && cobrar && <BarraDeAccion>{cobrar}</BarraDeAccion>}
    </>
  )
}

function EditarTitular({ ficha, onCerrar, onGuardado }: { ficha: NonNullable<ReturnType<typeof useFicha>['data']>; onCerrar: () => void; onGuardado: () => void }) {
  const [nombre, setNombre] = useState(ficha.nombre)
  const [celular, setCelular] = useState(ficha.celular ?? '')
  const [correo, setCorreo] = useState(ficha.correo ?? '')
  const [errores, setErrores] = useState<{ celular?: string; correo?: string }>({})
  // FX-6: obligatorio salvo en visita programada y personal especial; con teléfono provisional se avisa al abrir.
  const exigeTelefono = ficha.tipo !== 'visita_programada' && ficha.tipo !== 'personal_especial'
  const provisional = ficha.telefonoProvisional
  const guardar = useMutation({
    // Vacío es null: la API lo entiende como "quitar el dato" (REQ-52).
    mutationFn: () => exigir(api.PATCH('/api/v1/titulares/{id}', { params: { path: { id: ficha.id } }, body: { nombre: nombre.trim(), celular: celular.trim() ? limpiarCelular(celular) : null, correo: correo.trim() ? normalizarCorreo(correo) : null } })),
    onSuccess: onGuardado,
  })
  const enviar = () => {
    const e: typeof errores = {}
    if (celular.trim()) e.celular = errorCelular(celular) ?? undefined
    else if (exigeTelefono || provisional) e.celular = MSG_CELULAR
    if (correo.trim() && !normalizarCorreo(correo)) e.correo = MSG_CORREO
    setErrores(e)
    if (e.celular) document.getElementById('editar-celular')?.focus()
    else if (!e.correo) guardar.mutate()
  }
  const completo = useDialogoCompleto()
  return (
    <Dialog open onClose={onCerrar} maxWidth="xs" fullWidth fullScreen={completo} aria-labelledby="editar-titular">
      <TituloDeDialogo id="editar-titular" onCerrar={onCerrar}>Editar a {ficha.nombre}</TituloDeDialogo>
      <DialogContent sx={{ display: 'grid', gap: 3, pt: 1, alignContent: 'start' }}>
        <Campo etiqueta="Nombre" autoFocus value={nombre} onChange={(e) => setNombre(e.target.value)} />
        <Box>
          {provisional && <Typography id="editar-celular-aviso" sx={{ mb: 1.5 }}>Este titular no tiene teléfono registrado. Para guardar cualquier cambio, escriba su teléfono.</Typography>}
          <Campo etiqueta={exigeTelefono ? 'Teléfono' : 'Teléfono (opcional)'} id="editar-celular" inputMode="numeric" value={celular} onChange={(e) => setCelular(e.target.value)} error={!!errores.celular} helperText={errores.celular}
            slotProps={provisional ? { htmlInput: { 'aria-describedby': errores.celular ? 'editar-celular-aviso editar-celular-helper-text' : 'editar-celular-aviso' } } : undefined} />
        </Box>
        <Campo etiqueta="Correo (opcional)" value={correo} onChange={(e) => setCorreo(e.target.value)} error={!!errores.correo} helperText={errores.correo} />
        {mensajeDe(guardar.error) && <Typography role="alert" color="error">{mensajeDe(guardar.error)}</Typography>}
      </DialogContent>
      <DialogActions sx={pieDeFormulario}>
        <Button variant="outlined" onClick={onCerrar}>Cancelar</Button>
        <Button variant="contained" disabled={!nombre.trim() || guardar.isPending} onClick={enviar}>Guardar</Button>
      </DialogActions>
    </Dialog>
  )
}

type FichaCargada = NonNullable<ReturnType<typeof useFicha>['data']>
const NOTA_MAXIMO = 300

/** "Nota de X" (SPEC 004, mockups 07 y 08): la ve la caja al cobrar; si se guarda vacía, se borra. */
function DialogoNota({ ficha, onCerrar, onGuardada }: { ficha: FichaCargada; onCerrar: () => void; onGuardada: (f: FichaCargada) => void }) {
  const [nota, setNota] = useState(ficha.nota ?? '')
  const guardar = useMutation({
    mutationFn: () => exigir(api.PUT('/api/v1/titulares/{id}/nota', { params: { path: { id: ficha.id } }, body: { nota: nota.trim() } })),
    onSuccess: onGuardada,
  })
  const completo = useDialogoCompleto()
  return (
    <Dialog open onClose={onCerrar} maxWidth="xs" fullWidth fullScreen={completo} aria-labelledby="dialogo-nota">
      <TituloDeDialogo id="dialogo-nota" onCerrar={onCerrar}>Nota de {ficha.nombre}</TituloDeDialogo>
      <DialogContent sx={{ display: 'grid', gap: 3, pt: 1, alignContent: 'start' }}>
        <Typography variant="body2" sx={{ color: 'text.secondary' }}>La ve la caja al cobrar. Para quitarla, borra el texto y guarda.</Typography>
        <Box>
          <Campo etiqueta="Nota (máximo 300 caracteres)" autoFocus multiline minRows={3} value={nota} onChange={(e) => setNota(e.target.value)}
            slotProps={{ htmlInput: { maxLength: NOTA_MAXIMO, 'aria-describedby': 'dialogo-nota-contador' } }} />
          <Typography id="dialogo-nota-contador" aria-live="polite" sx={{ fontSize: 12, color: 'text.secondary', textAlign: 'right', mt: 1, mx: 3 }}>{nota.length} de {NOTA_MAXIMO}</Typography>
        </Box>
        {mensajeDe(guardar.error) && <Typography role="alert" color="error">{mensajeDe(guardar.error)}</Typography>}
      </DialogContent>
      <DialogActions sx={pieDeFormulario}>
        <Button variant="outlined" onClick={onCerrar}>Cancelar</Button>
        <Button variant="contained" disabled={guardar.isPending} onClick={() => guardar.mutate()}>Guardar</Button>
      </DialogActions>
    </Dialog>
  )
}
