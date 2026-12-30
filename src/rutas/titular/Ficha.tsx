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
import { ErrorDeApi } from '../../api/errores'
import type { components } from '../../api/tipos'
import { BarraDeAccion } from '../../componentes/BarraDeAccion'
import { Campo } from '../../componentes/Campo'
import { CampoTelefono, ETIQUETA_TELEFONO } from '../../componentes/CampoTelefono'
import { DialogoMotivo } from '../../componentes/DialogoMotivo'
import { useAviso } from '../../componentes/Avisos'
import { CampoNota } from '../../componentes/CampoNota'
import { NotaDelTitular } from '../../componentes/NotaDelTitular'
import { Ruta } from '../../componentes/Ruta'
import { exigir, useSesion } from '../../sesion/sesion'
import { esSinTarifa, mensajeDe, useAccesoPadres, useConfiguracion, useTarifa } from '../configuracion/datos'
import { errorCelular, limpiarCelular, MSG_CELULAR, MSG_CORREO, normalizarCorreo } from '../../lib/validar'
import { Cargando, ErrorConReintento } from '../../componentes/Estados'
import { EstadoAdministrativo, EstadoCobranza, MarcaAccesoPadres, MarcaSuspensionPendiente } from '../../componentes/Indicadores'
import { ListaDeTarjetas, TarjetaDeLista } from '../../componentes/Tarjetas'
import { pieDeFormulario, TituloDeDialogo, useDialogoCompleto } from '../../componentes/TituloDeDialogo'
import { Tecla } from '../../componentes/Tecla'
import { TiraDeMeses } from '../../componentes/TiraDeMeses'
import { ENTRA_AL_REABRIR, esPadreDeFamilia } from '../../lib/accesoPadres'
import { suspendidoVigente } from '../../lib/estadoCobranza'
import { precioDelServicio } from '../../lib/reanudar'
import { formatoAdeudo, formatoFechaHora, formatoMes, formatoMoneda } from '../../lib/formato'
import { useAnchoMinimo, useBajoMd, useBajoSm } from '../../lib/medidas'
import { colores } from '../../tema/tokens'
import { useAtajo } from '../shell/Shell'
import { AvisosDelTitular } from './AvisosDelTitular'
import { AVISO_CAMBIO_DE_TELEFONO, cambioQuitaAceptacion, llevaAvisos } from './avisosWhatsapp'
import { CambiarTipo } from './CambiarTipo'
import { ValorCompletable } from './Completar'
import { camposDeEscolar, type CampoCompletable } from './campos'
import { entraEnLaCarga, TIPO_TITULAR, useFicha, type TagVista } from './datos'
import { CuotaDeLaCasa, titularesCubiertos } from './CuotaDeLaCasa'
import { textoReactivar } from './reactivar'
import { AvisoEnUso, rechazoPorCelular, useCelularEnUso } from './celularEnUso'
import { avisoDelPortal, MSG_SIN_DECIDIR, PIERDE_EL_PORTAL, preguntaPorLaCuenta, usaElPortal, type CuentaPortal } from './cuentaPortal'
import { PreguntaCuentaPortal } from './PreguntaCuentaPortal'
import { DialogoRestablecerPortal, PortalDelTitular } from './PortalDelTitular'
import { RelacionEscolar } from './RelacionEscolar'
import { BotonDadosDeBaja, CuerpoDadosDeBaja, TagsDadosDeBaja } from './TagsDadosDeBaja'
import { cobraComo } from './cambioDeTipo'
import { AccionesDelTagEnTabla, AccionesDelTagEnTarjeta, idPendiente, type Manejadores } from './AccionesDelTag'
import { AccionEstadoCasa } from './AccionEstadoCasa'
import { DialogoReanudar, DialogoSolicitarSuspension, enfocarSolicitar } from './DialogosSuspension'
import { DialogoSuspender, useFocoTrasSuspender } from './DialogoSuspender'
import { useSuspensionesPendientes } from '../solicitudes/datos'
import { CubiertoPorCasa } from '../../componentes/CubiertoPorCasa'
import { llevaFactura, useFacturacion } from '../facturacion/datos'
import { SeccionFacturacion } from '../facturacion/SeccionFacturacion'
import { useDocumentos } from '../documentos/datos'
import { FaltanDocumentos, SeccionDocumentos } from '../documentos/SeccionDocumentos'
import { llevaDocumentos } from '../documentos/seccion'
import { cuantosFaltan } from '../documentos/textos'
import { SinSaberFacturacion } from '../facturacion/SinSaberFacturacion'
import { conVista, vistaDe, type Vista } from './historial'
import { HistorialDelTitular } from './HistorialDelTitular'
import { Seccion, SUPERFICIE } from './Seccion'

/** Un grupo de tarjetas, una debajo de otra. */
const COLUMNA = { display: 'grid', gridTemplateColumns: 'minmax(0, 1fr)', gap: 'inherit', minWidth: 0 } as const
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

// Spec 019: suspender ya no es directo (se solicita) y reanudar tiene su propio diálogo (DialogosSuspension).
type AccionDeTag = Exclude<components['schemas']['CambiarEstadoTagDto']['accion'], 'suspender' | 'reanudar'>

// Spec 017 (D-8): Sacar y Reintegrar ya no existen; un cancelado se reactiva (UX-W3-3) y su texto depende de su pagado.
const ACCION_DE_TAG: Record<AccionDeTag, { verbo: string; texto?: string; placeholder: string }> = {
  cancelar: { verbo: 'Cancelar', texto: 'Sale de la carga al panel; su historial se conserva. Puedes reactivarlo aquí mismo, en «Dados de baja».', placeholder: 'Por qué se cancela' },
  activar: { verbo: 'Activar', texto: 'Queda activo y entra en la siguiente carga al panel. Se cobra con normalidad.', placeholder: 'Por qué se activa' },
  reactivar: { verbo: 'Reactivar', placeholder: 'Por qué se reactiva' },
}

/** Spec 028: el mismo texto de Activar para un padre con el acceso suspendido. */
const ACTIVAR_SIN_ACCESO = `Queda activo y ${ENTRA_AL_REABRIR}. Se cobra con normalidad.`

/** Párrafo y nota del diálogo Reactivar (la nota con el patrón de `NOTA_SIN_PAGOS`: borde en tinta, `role="note"`). */
function TextoReactivar({ tag, casa, periodoEnCurso, sinAcceso }: { tag: TagVista; casa?: Parameters<typeof textoReactivar>[0]['casa']; periodoEnCurso: string; sinAcceso: boolean }) {
  const t = textoReactivar({ tag, casa, periodoEnCurso, sinAcceso })
  return (
    <>
      <Typography component="p" sx={{ m: 0 }}>{t.parrafo}</Typography>
      <Typography role="note" variant="body2" sx={{ mt: 2, px: 2, py: 1.5, border: 1, borderColor: 'text.primary', borderRadius: 1 }}>
        <Box component="strong" sx={{ fontWeight: 700 }}>{t.nota}</Box>{t.notaResto && ` ${t.notaResto}`}
      </Typography>
    </>
  )
}

// Captura 11 (T-18, con la tira de meses de T-19). El cajero no ve Editar, Cancelar ni Reactivar (T-25, spec 017 UX-W3-2).
const LO_ENTREGA_OTRO = 'Un TAG nuevo lo entrega un supervisor o un administrador.'

export function FichaTitular() {
  const { id = '' } = useParams()
  const navegar = useNavigate()
  const ficha = useFicha(id)
  const sesion = useSesion().data
  const rol = sesion?.usuario.rol
  const supervisa = rol === 'supervisor' || rol === 'administrador'
  const esAdmin = rol === 'administrador'
  const [params, setParams] = useSearchParams()
  const vista = vistaDe(params, supervisa)
  const clientes = useQueryClient()
  const [accion, setAccion] = useState<{ tag: TagVista; tipo: AccionDeTag } | 'baja' | 'editar' | 'nota' | 'tipo' | 'portal' | null>(null)
  const [suspension, setSuspension] = useState<{ tag: TagVista; tipo: 'solicitar' | 'reanudar' } | null>(null)
  const pedirFocoEnTags = useFocoTrasSuspender(suspension !== null)
  const [bajasAbiertas, setBajasAbiertas] = useState(false)
  const pendientes = useSuspensionesPendientes()
  const avisar = useAviso()
  const refrescar = () => { void clientes.invalidateQueries({ queryKey: ['titular', id] }); setAccion(null) }
  const estado = useMutation({
    mutationFn: ({ tag, tipo, motivo }: { tag: TagVista; tipo: AccionDeTag; motivo: string }) =>
      exigir(api.POST('/api/v1/tags/{id}/estado', { params: { path: { id: tag.id } }, body: { accion: tipo, motivo } })),
    onSuccess: async (_, { tag, tipo }) => {
      if (tipo !== 'reactivar') return refrescar()
      // UX-W3-3: el TAG vuelve a "TAGs" con su etiqueta; el foco pasa a Cobrar cuando la ficha ya lo trae activo. Si Cobrar
      // está deshabilitado (p. ej. el único TAG es sin cobro), va al encabezado "TAGs" (review de W-3, N1).
      setAccion(null)
      await clientes.invalidateQueries({ queryKey: ['titular', id] })
      avisar(`Se reactivó el TAG ${tag.numero}.`)
      setTimeout(() => (document.querySelector<HTMLElement>('[data-accion-principal]:not(:disabled)') ?? document.getElementById('sec-tags'))?.focus(), 0)
    },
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
  // Spec 045: depende de su tipo y su tenencia; al corregirlos se vuelve a leer.
  const documentos = useDocumentos(id, ficha.data ? `${ficha.data.tipo} ${ficha.data.tenencia ?? ''}` : '', !!ficha.data)
  const config = useConfiguracion()
  const tarifa = useTarifa()
  // Spec 044: `null` mientras la API no tenga facturación; entonces la ficha queda como antes.
  const { catalogo, fallo: falloFacturacion, reintentar: saberFacturacion } = useFacturacion(!!ficha.data && llevaFactura(ficha.data.tipo))
  // Spec 028: solo un escolar necesita saber si el acceso está suspendido. Si no se puede leer, la ficha queda como antes.
  const acceso = useAccesoPadres(ficha.data?.tipo === 'escolar')
  // Spec 008: en una privada por casa, la unidad dice qué TAGs cubre la casa (también los de otros residentes).
  const idCasa = ficha.data?.casa?.unidadId
  const unidadCasa = useQuery({ queryKey: ['unidad', idCasa], queryFn: () => exigir(api.GET('/api/v1/unidades/{id}', { params: { path: { id: idCasa! } } })), enabled: !!idCasa })
  const bajoMd = useBajoMd()
  const bajoSm = useBajoSm()
  // La tabla de TAGs (6 columnas) no cabe por debajo de 1280 px: hasta ahí, tarjetas (UX-D7).
  const tagsEnTarjetas = !useAnchoMinimo(1280)
  const sinTagGuardado = !!(useLocation().state as { sinTag?: boolean } | null)?.sinTag
  // Spec 042: a quien no paga mensualidad se le entregan TAGs y se le venden porta tag. Un especial nuevo solo lo entrega quien supervisa.
  const entrega = !!ficha.data && cobraComo(ficha.data.tipo, tarifa.data?.mensualPersonalEspecial ?? null) === false
  const puedeCobrar = !!ficha.data && ficha.data.estado === 'activo' && (entrega || ficha.data.tags.some((t) => t.estadoAdmin === 'activo' && !t.sinCobro))
  const agregaOtro = entrega && ficha.data?.tipo === 'personal_especial' && rol === 'cajero'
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

  const accesoSuspendido = f.tipo === 'escolar' && acceso.data?.suspendido === true
  /** Padre con el acceso suspendido: aunque pague o se active, no entra hasta que se reabra. */
  const sinAcceso = accesoSuspendido && esPadreDeFamilia(f)

  // Spec 036: con tarifa en $0 no hay ticket que lo reactive. Mientras no se sepa el precio, se cobra: la API es la que decide.
  const cobrable = tarifa.data ? precioDelServicio(f.tipo, tarifa.data) > 0 : !esSinTarifa(tarifa.error)

  const puedeCompletar = f.estado === 'activo'
  // REQ-21: "TAGs" lleva los activos y los pendientes de activar; los cancelados (incluidos los sacados migrados, D-8) van aparte.
  const tagsVigentes = f.tags.filter((t) => t.estadoAdmin !== 'cancelado')
  const tagsDeBaja = f.tags.filter((t) => t.estadoAdmin === 'cancelado')
  const sinTags = tagsVigentes.length === 0
  const releer = () => void clientes.invalidateQueries({ queryKey: ['titular', id] })
  const dato = (campo: CampoCompletable, valor: string | null, opciones: { marcar: boolean; textoVacio?: string; completar?: boolean }) => (
    <ValorCompletable campo={campo} clave={campo} valor={valor} marcar={opciones.marcar} textoVacio={opciones.textoVacio}
      puedeCompletar={puedeCompletar && (opciones.completar ?? true)} onGuardar={(v) => completarTitular.mutateAsync({ [campo]: v })} onConflicto={releer} />
  )
  // Spec 040 (A9): de un escolar se marca lo que pide su relación con la escuela; lo demás solo se ve si ya estaba guardado.
  const pideEscolar = camposDeEscolar(f.puesto)
  const escolar = ([['Escuela', 'escuela'], ['Alumno', 'alumno'], ['Nivel', 'nivel']] as const).filter(([, c]) => pideEscolar.includes(c) || f[c])
  // `reserva`: la fila tiene un Completar a la derecha; se le deja su lugar para que no tape el valor.
  type Par = { etiqueta: string; clave: string; nodo: ReactNode; reserva: boolean }
  const par = (etiqueta: string, clave: CampoCompletable, valor: string | null, opciones: { marcar: boolean; textoVacio?: string; completar?: boolean }): Par => ({
    etiqueta, clave, nodo: dato(clave, valor, opciones), reserva: !valor && puedeCompletar && (opciones.completar ?? true),
  })
  const datos: Par[] = [
    par(ETIQUETA_TELEFONO, 'celular', f.celular, { marcar: true }),
    // Spec 021 (D-4): debajo del Teléfono, porque el consentimiento es de ese número.
    ...(llevaAvisos(f.tipo) ? [{ etiqueta: 'Avisos por WhatsApp', clave: 'avisos', nodo: <AvisosDelTitular ficha={f} editable={f.estado === 'activo'} zona={config.data.zonaHoraria} />, reserva: false }] : []),
    // Spec 031: la cuenta del portal también es de ese celular. Sin `portal` en la respuesta, la fila no sale.
    ...(f.portal ? [{ etiqueta: 'Portal', clave: 'portal', nodo: <PortalDelTitular portal={f.portal} zona={config.data.zonaHoraria} onRestablecer={() => setAccion('portal')} />, reserva: false }] : []),
    ...(f.tipo === 'residente' ? [par('Residente', 'tenencia', f.tenencia, { marcar: true })] : []),
    ...(f.tipo === 'proveedor' ? [par('Razón social', 'razonSocial', f.razonSocial, { marcar: true })] : []),
    // Spec 040 (A10). Completarlo necesita la keyloop-api que acepta `dependenciaMotivo` en `POST /titulares/{id}/completar`.
    ...(f.tipo === 'personal_especial' ? [par('Dependencia o motivo', 'dependenciaMotivo', f.dependenciaMotivo, { marcar: true })] : []),
    ...(f.tipo === 'escolar' ? escolar.map(([etiqueta, c]) => par(etiqueta, c, f[c], { marcar: true })) : []),
    par('Correo', 'correo', f.correo, { marcar: false, textoVacio: 'Sin correo' }),
  ]

  // Un titular dado de baja es de solo consulta (UX-Q28): sin Cobrar, Editar, Agregar TAG ni acciones de TAG.
  const activo = f.estado === 'activo'
  const conDocumentos = llevaDocumentos(documentos, f.tipo, rol, activo)
  // En la cabecera, a la altura de Editar y del menú (44 px); en la barra fija de abajo, 48.
  const cobrar = !sinTags && activo && (
    <Button variant="contained" data-accion-principal disabled={!puedeCobrar} onClick={() => navegar(`/titular/${id}/cobrar`)} fullWidth={bajoMd} sx={{ gap: 2, minHeight: bajoMd ? 48 : 44 }}>
      Cobrar <Tecla sx={{ bgcolor: 'transparent', color: 'inherit', borderColor: 'currentColor' }}>F2</Tecla>
    </Button>
  )
  // Acciones del TAG (spec 019, UX-2): las mismas decisiones en la tabla y en la tarjeta.
  const manejadores: Manejadores = {
    onReponer: (t) => navegar(`/titular/${id}/cobrar`, { state: { reponer: t.id } }),
    onSolicitar: (t) => setSuspension({ tag: t, tipo: 'solicitar' }),
    onReanudar: (t) => setSuspension({ tag: t, tipo: 'reanudar' }),
    onCancelar: (t) => setAccion({ tag: t, tipo: 'cancelar' }),
  }
  const accionesDe = (t: TagVista, enTarjeta: boolean) => {
    if (!activo) return null
    const props = { t, supervisa, directo: esAdmin, pendiente: pendientes.tags.has(t.id), cobrable, entrega, periodoEnCurso: hoy, m: manejadores }
    return enTarjeta ? <AccionesDelTagEnTarjeta {...props} /> : <AccionesDelTagEnTabla {...props} />
  }
  const estadoDe = (t: TagVista, enTabla: boolean) => (
    <Box sx={{ display: 'flex', gap: 1, flexWrap: 'wrap', ...(enTabla ? { flexDirection: 'column', alignItems: 'flex-start' } : {}) }}>
      <Box sx={{ display: 'flex', gap: 1.5, flexWrap: 'wrap' }}>
        <EstadoCobranza estado={t.estadoCobranza} suspension={t.suspension} suspendido={suspendidoVigente(t.suspendido)} sinCobro={t.sinCobro} />
        <EstadoAdministrativo estado={t.estadoAdmin} />
      </Box>
      {t.accesoPadresSuspendido === true && <MarcaAccesoPadres />}
      {pendientes.tags.has(t.id) && <MarcaSuspensionPendiente id={idPendiente(t.id)} />}
    </Box>
  )
  const atrasoDe = (t: TagVista, largo: boolean) => suspendidoVigente(t.suspendido) ? 'No corre'
    : t.mesesAtraso > 0 ? `${t.mesesAtraso} ${t.mesesAtraso === 1 ? 'mes' : 'meses'}${largo ? ' de atraso' : ''}` : 'Sin atraso'
  const entran = tagsVigentes.filter(entraEnLaCarga).length
  // Spec 028 (frames 10 y 14): un padre sin acceso lo dice en lugar del conteo; en personal escolar se aclara que no le aplica.
  const conteo = `${entran} de ${tagsVigentes.length} ${entran === 1 && tagsVigentes.length === 1 ? 'entra' : 'entran'} en la siguiente carga al panel`
  const subtituloDeTags = f.accesoPadresSuspendido === true ? 'Sin acceso mientras siga suspendido el acceso de padres. Se le puede cobrar.'
    : accesoSuspendido && !esPadreDeFamilia(f) ? `${conteo}. Es personal escolar: no le aplica la suspensión de padres.` : conteo
  // Supervisor: solo "Dar de baja"; el administrador además "Cambiar tipo" (SPEC 005, R-9). El cajero no ve el menú.
  const hayMenu = supervisa && activo
  const aMasAcciones = () => setTimeout(() => document.querySelector<HTMLElement>('[aria-label="Más acciones del titular"]')?.focus(), 0)

  const nombre = <Typography variant="h1" component="h1" sx={{ overflowWrap: 'break-word', minWidth: 0 }}>{f.nombre} · {TIPO_TITULAR[f.tipo]}</Typography>
  // Nombre, unidad y acciones: la misma fila con o sin pestañas debajo.
  const cabecera = (
    <>
      <Box sx={{ minWidth: 0 }}>
        <Ruta tramos={[{ etiqueta: 'Caja', a: '/' }, { etiqueta: f.nombre }]} />
        {/* Spec 028: en un escolar, la relación con la escuela va junto al nombre. */}
        {f.tipo === 'escolar' ? (
          <Box sx={{ display: 'flex', alignItems: 'center', flexWrap: 'wrap', columnGap: 3 }}>
            {nombre}
            <RelacionEscolar ficha={f} supervisa={supervisa} />
          </Box>
        ) : nombre}
        {activo && documentos.vigente && cuantosFaltan(documentos.vigente) > 0 && <FaltanDocumentos />}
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
    <Box sx={{ display: 'grid', gridTemplateColumns: 'minmax(0, 1fr)', gap: { xs: 4, md: 3 } }}>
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

      {f.casa && (
        <CuotaDeLaCasa casa={f.casa} hoy={hoy} conClave cierre="Al cobrar, la cuota se paga una vez para toda la casa."
          titulares={unidadCasa.data ? titularesCubiertos(unidadCasa.data) : null}
          pendiente={pendientes.casas.has(f.casa.unidadId)}
          accionEstado={activo && (
            <AccionEstadoCasa casa={f.casa} supervisa={supervisa} directo={esAdmin} pendiente={pendientes.casas.has(f.casa.unidadId)} periodoEnCurso={hoy}
              tags={unidadCasa.data ? titularesCubiertos(unidadCasa.data).length : tagsVigentes.filter((t) => t.cubiertoPorCasa).length} sinContar={!unidadCasa.data} titularId={id} />
          )}
          accion={<Button component={Link} to={`/unidad/${f.casa.unidadId}`} variant="text" size={bajoMd ? 'medium' : 'small'} aria-label={`Ver la casa ${f.casa.clave}`} sx={{ minHeight: { xs: 44, md: 32 }, whiteSpace: 'nowrap' }}>Ver la casa</Button>} />
      )}

      {/* Spec 019 (UX-3): los TAGs van arriba; con la tabla, "Dados de baja" se pliega en su cabecera y abre dentro de la sección. */}
      <Seccion id="sec-tags" enfocable titulo={`TAGs (${tagsVigentes.length})`} superficie={!tagsEnTarjetas || sinTags}
        subtitulo={sinTags ? undefined : agregaOtro ? `${subtituloDeTags}. ${LO_ENTREGA_OTRO}` : subtituloDeTags}
        accion={(!sinTags && activo) || (!tagsEnTarjetas && tagsDeBaja.length > 0) ? (
          <Box sx={{ display: 'flex', alignItems: 'center', gap: 1 }}>
            {!tagsEnTarjetas && tagsDeBaja.length > 0 && <BotonDadosDeBaja n={tagsDeBaja.length} abierta={bajasAbiertas} onAlternar={() => setBajasAbiertas((x) => !x)} />}
            {!sinTags && activo && !agregaOtro && <Button variant="text" size={bajoMd ? 'medium' : 'small'} onClick={() => navegar(`/titular/${id}/agregar-tag`)} sx={{ minHeight: { xs: 44, md: 32 } }}>Agregar TAG</Button>}
          </Box>
        ) : undefined}>
        {sinTags ? (
          <Box sx={{ ...FILA, justifyContent: 'space-between', py: 2 }}>
            <Typography sx={{ color: 'text.secondary' }}>{agregaOtro ? `Sin TAG. ${LO_ENTREGA_OTRO}` : entrega ? 'Sin TAG.' : 'Sin TAG: no se cobra hasta que tenga uno.'}</Typography>
            {activo && !agregaOtro && <Button variant="contained" data-accion-principal onClick={() => navegar(`/titular/${id}/agregar-tag`)}>Agregar TAG</Button>}
          </Box>
        ) : (
          tagsEnTarjetas ? (
            <ListaDeTarjetas etiqueta="TAGs del titular">
              {tagsVigentes.map((t) => (
                <TarjetaDeLista
                  key={t.id}
                  titulo={t.numero}
                  nota={reemplazaA(t) ?? undefined}
                  indicadores={<>
                    <EstadoCobranza estado={t.estadoCobranza} suspension={t.suspension} suspendido={suspendidoVigente(t.suspendido)} sinCobro={t.sinCobro} />
                    <EstadoAdministrativo estado={t.estadoAdmin} />
                    {t.accesoPadresSuspendido === true && <MarcaAccesoPadres />}
                    {pendientes.tags.has(t.id) && <MarcaSuspensionPendiente id={idPendiente(t.id)} />}
                  </>}
                  extra={
                    // Spec 008 (D-7): un TAG cubierto no lleva tira (vive en la cuota de la casa); su pagado es el de la casa.
                    <Box sx={{ display: 'flex', alignItems: 'center', gap: 2, flexWrap: 'wrap' }}>
                      {t.cubiertoPorCasa ? <CubiertoPorCasa /> : <TiraDeMeses pagadoHasta={t.pagadoHasta} hoy={hoy} estado={t.estadoCobranza} suspension={t.suspension} suspendido={suspendidoVigente(t.suspendido)} />}
                      <span>{t.pagadoHasta ? `Pagado hasta ${formatoMes(t.pagadoHasta)}` : 'Sin pagos'}</span>
                    </Box>
                  }
                  pares={[
                    ...(t.vehiculo ? [['Vehículo', t.vehiculo.descripcion] as [string, string]] : []),
                    ['Atraso', atrasoDe(t, true)],
                    ...(t.adeudoPrevio && !t.cubiertoPorCasa ? [['Adeudo anterior', formatoAdeudo(t.adeudoPrevio)] as [string, string]] : []),
                    ['Próxima carga', t.accesoPadresSuspendido === true ? 'Fuera: acceso suspendido' : entraEnLaCarga(t) ? 'Entra en la carga' : 'Sale de la carga'],
                  ]}
                  pie={accionesDe(t, true)}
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
                  <TableCell>
                    {t.vehiculo?.descripcion}
                    {t.vehiculo?.placas && <Box component="span" sx={{ ...MONO, display: 'block', fontSize: 13, lineHeight: '18px', color: 'text.secondary' }}>{t.vehiculo.placas}</Box>}
                  </TableCell>
                  <TableCell>{estadoDe(t, true)}</TableCell>
                  <TableCell>
                    <Box sx={{ display: 'flex', alignItems: 'center', gap: 2 }}>
                      <span>{t.pagadoHasta ? formatoMes(t.pagadoHasta) : 'Sin pagos'}</span>
                      {t.cubiertoPorCasa ? <CubiertoPorCasa /> : <TiraDeMeses pagadoHasta={t.pagadoHasta} hoy={hoy} estado={t.estadoCobranza} suspension={t.suspension} suspendido={suspendidoVigente(t.suspendido)} />}
                    </Box>
                    {/* SPEC 005 (R-7): lo que debía al dejar de cobrarse; solo se ve. Tinta normal, sin color de cobranza. Cubierto: no (P-15). */}
                    {t.adeudoPrevio && !t.cubiertoPorCasa && (
                      <Box sx={{ fontSize: 13, lineHeight: '18px', mt: 0.5, whiteSpace: 'nowrap' }}>
                        <Box component="span" sx={{ color: 'text.secondary' }}>Adeudo anterior:</Box> {formatoAdeudo(t.adeudoPrevio)}
                      </Box>
                    )}
                  </TableCell>
                  <TableCell sx={suspendidoVigente(t.suspendido) ? { color: 'text.secondary', fontSize: 13 } : undefined}>{atrasoDe(t, false)}</TableCell>
                  <TableCell sx={{ py: 0.5 }}>{accionesDe(t, false)}</TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
          )
        )}
        {/* Fuera de la tabla: sin ningún TAG vigente también se ven, y de ahí se reactiva el único cancelado. */}
        {!tagsEnTarjetas && tagsDeBaja.length > 0 && <CuerpoDadosDeBaja tags={tagsDeBaja} enTarjetas={false} abierta={bajasAbiertas} conTitulo onReactivar={supervisa && activo ? (t) => setAccion({ tag: t, tipo: 'reactivar' }) : undefined} />}
      </Seccion>

      {tagsEnTarjetas && tagsDeBaja.length > 0 && <TagsDadosDeBaja tags={tagsDeBaja} enTarjetas onReactivar={supervisa && activo ? (t) => setAccion({ tag: t, tipo: 'reactivar' }) : undefined} />}

      {f.tags.some((t) => t.estadoAdmin === 'pendiente_activar') && (
        <Box role="note" sx={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: 2 }}>
          <Typography variant="body2" sx={{ color: 'text.secondary' }}>
            {f.tags.filter((t) => t.estadoAdmin === 'pendiente_activar').map((t) => t.numero).join(', ')} quedó pendiente de activar antes de que la reposición dejara el TAG nuevo activo al cobrar. {supervisa ? 'Actívalo aquí.' : 'Un supervisor lo resuelve a mano.'} Hasta entonces queda fuera de la carga al panel.
          </Typography>
          {supervisa && activo && f.tags.filter((t) => t.estadoAdmin === 'pendiente_activar').map((t) => (
            <Button key={t.id} variant="outlined" size="small" onClick={() => setAccion({ tag: t, tipo: 'activar' })} aria-label={`Activar el TAG ${t.numero}`}>Activar</Button>
          ))}
        </Box>
      )}

      {/* Spec 048: la persona · sus documentos · vehículos y tickets, en 3 columnas desde lg, 2 en md y 1 en móvil. Se lee en el orden del DOM. */}
      <Box sx={{ display: 'grid', gridTemplateColumns: { xs: 'minmax(0, 1fr)', md: 'repeat(2, minmax(0, 1fr))', lg: 'repeat(3, minmax(0, 1fr))' }, gap: 'inherit', alignItems: 'start' }}>
        <Box sx={COLUMNA}>
        <Seccion id="sec-datos" enfocable titulo="Datos"
          accion={!f.nota && activo ? <Button variant="text" size={bajoMd ? 'medium' : 'small'} data-agregar-nota onClick={() => setAccion('nota')} sx={{ minHeight: { xs: 44, md: 32 } }}>Agregar nota</Button> : undefined}>
          <Box component="dl" sx={{ m: 0 }}>
            {datos.map((d) => (
              <Box key={d.clave} sx={{ ...FILA, ...(d.reserva ? { pr: 28 } : {}) }}>
                {/* Dos renglones de 20 px caben en los 44 de la fila. Ensanchar la columna no sirve: a 1366 parte en dos «Falta dato». */}
                <Typography component="dt" sx={{ color: 'text.secondary', width: 96, flexShrink: 0, lineHeight: '20px' }}>{d.etiqueta}</Typography>
                <Box component="dd" sx={{ m: 0, minWidth: 0, flex: 1, overflowWrap: 'anywhere', ...(d.clave === 'celular' && f.celular ? MONO : {}) }}>{d.nodo}</Box>
              </Box>
            ))}
          </Box>
        </Seccion>
        {falloFacturacion && <SinSaberFacturacion titulo="No se pudo abrir la facturación" texto="Lo demás de la ficha está al día." onReintentar={saberFacturacion} />}
        {catalogo && <SeccionFacturacion titularId={id} guardados={f.datosFiscales[0] ?? null} catalogo={catalogo} activo={activo} supervisa={supervisa} />}
        {/* Nunca sale junto con Facturación: ocupa su lugar. */}
        {!catalogo && f.datosFiscales.length > 0 && (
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
        {conDocumentos && <Box sx={{ minWidth: 0, containerType: 'inline-size', '&:empty': { display: { xs: 'none', md: 'block' } } }}>
        <SeccionDocumentos titularId={id} tipo={f.tipo} nombre={f.nombre} documentos={documentos} rol={rol} zona={config.data.zonaHoraria} activo={activo} />
        </Box>}

        {/* Con Documentos, en md son la segunda fila y en lg la tercera columna; sin él, al revés: así ninguna columna queda vacía. */}
        <Box sx={{ ...COLUMNA, display: conDocumentos ? { xs: 'grid', md: 'contents', lg: 'grid' } : { xs: 'grid', lg: 'contents' } }}>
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
          // UX-3 (frame 02): renglón compacto "folio · fecha" | total | Ver, para que quepa en un tercio de la ficha.
          <Box component="ul" aria-label="Últimos tickets" sx={{ m: 0, p: 0, listStyle: 'none' }}>
            {f.ultimosTickets.map((t) => (
              <Box key={t.id} component="li" sx={{ ...FILA, pr: 2, justifyContent: 'space-between' }}>
                <Box component="span" sx={{ minWidth: 0 }}>
                  <Box component="span" sx={MONO}>{t.folio ?? 'En espera'}</Box> · {formatoFechaHora(t.creadoEn)}
                  {t.estado !== 'vigente' && <Box component="span" sx={{ fontWeight: 700 }}> · {t.estado === 'anulado' ? 'ANULADO' : t.estado}</Box>}
                </Box>
                <Box sx={{ display: 'flex', alignItems: 'center', gap: 1, flexShrink: 0 }}>
                  <Box component="span" sx={MONO}>{formatoMoneda(t.totalCentavos)}</Box>
                  {t.folio !== null && <Button variant="text" size="small" aria-label={`Ver ticket ${t.folio}`} onClick={() => navegar(`/ticket/${t.id}`)} sx={{ minWidth: 0 }}>Ver</Button>}
                </Box>
              </Box>
            ))}
          </Box>
          )
        )}
      </Seccion>
        </Box>
      </Box>
      </Box>
      )}
      {suspension?.tipo === 'solicitar' && esAdmin && (
        <DialogoSuspender periodoEnCurso={hoy} titularId={id}
          objetivo={{ tipo: 'tag', id: suspension.tag.id, numero: suspension.tag.numero, pagadoHasta: suspension.tag.pagadoHasta }}
          encabezado={[f.nombre, f.unidad?.clave, [suspension.tag.vehiculo?.descripcion, suspension.tag.vehiculo?.placas].filter(Boolean).join(' ')].filter(Boolean).join(' · ')}
          onCerrar={() => setSuspension(null)} onSuspendida={() => { pedirFocoEnTags(); setSuspension(null) }} />
      )}
      {suspension?.tipo === 'solicitar' && !esAdmin && (
        <DialogoSolicitarSuspension objetivo={{ tipo: 'tag', id: suspension.tag.id, numero: suspension.tag.numero, pagadoHasta: suspension.tag.pagadoHasta }} periodoEnCurso={hoy}
          onCerrar={() => setSuspension(null)} onEnviada={() => { setSuspension(null); enfocarSolicitar(suspension.tag.id) }} />
      )}
      {suspension?.tipo === 'reanudar' && suspension.tag.suspendido && (
        <DialogoReanudar objetivo={{ tipo: 'tag', id: suspension.tag.id, numero: suspension.tag.numero, pagadoHasta: suspension.tag.pagadoHasta }} suspendido={suspension.tag.suspendido}
          periodoEnCurso={hoy} titularId={cobrable && !suspension.tag.sinCobro ? id : null} residenteId={id} escolar={f.tipo === 'escolar'}
          onReanudada={() => { pedirFocoEnTags(); setSuspension(null) }} onCerrar={() => setSuspension(null)} />
      )}
      {typeof accion === 'object' && accion !== null && (
        <DialogoMotivo
          titulo={`${ACCION_DE_TAG[accion.tipo].verbo} el TAG ${accion.tag.numero}`}
          texto={accion.tipo === 'reactivar' ? <TextoReactivar tag={accion.tag} casa={f.casa ?? undefined} periodoEnCurso={hoy} sinAcceso={sinAcceso} /> : accion.tipo === 'activar' && sinAcceso ? ACTIVAR_SIN_ACCESO : ACCION_DE_TAG[accion.tipo].texto}
          etiquetaAccion={`${ACCION_DE_TAG[accion.tipo].verbo} TAG`}
          placeholder={ACCION_DE_TAG[accion.tipo].placeholder}
          cargando={estado.isPending}
          error={mensajeDe(estado.error)}
          onConfirmar={(motivo) => estado.mutate({ tag: accion.tag, tipo: accion.tipo, motivo })}
          // Sin reset, el error del intento anterior reaparece al abrir el diálogo de otro TAG (review de W-3, N4).
          onCerrar={() => { estado.reset(); setAccion(null) }}
        />
      )}
      {accion === 'baja' && (
        <DialogoMotivo titulo={`Dar de baja a ${f.nombre}`} texto={`El titular deja de aparecer en la búsqueda normal; su historial se conserva.${usaElPortal(f) ? ` ${PIERDE_EL_PORTAL}` : ''}`} etiquetaAccion="Dar de baja"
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
      {accion === 'editar' && <EditarTitular ficha={f} onCerrar={() => setAccion(null)}
        onGuardado={(nueva, decision) => { refrescar(); const aviso = avisoDelPortal(nueva, decision); if (aviso) avisar(aviso) }} />}
      {accion === 'portal' && <DialogoRestablecerPortal ficha={f} onCerrar={() => setAccion(null)} />}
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

function EditarTitular({ ficha, onCerrar, onGuardado }: { ficha: FichaCargada; onCerrar: () => void; onGuardado: (f: FichaCargada, decision: CuentaPortal | null) => void }) {
  const clientes = useQueryClient()
  const [nombre, setNombre] = useState(ficha.nombre)
  const [celular, setCelular] = useState(ficha.celular ?? '')
  const [correo, setCorreo] = useState(ficha.correo ?? '')
  const [errores, setErrores] = useState<{ celular?: string; correo?: string; cuenta?: string }>({})
  const [cuenta, setCuenta] = useState<CuentaPortal | null>(null)
  const [exigida, setExigida] = useState(false)
  const [vecesMarcada, setVecesMarcada] = useState(0)
  const { enUso, rechazo } = useCelularEnUso(celular, { excepto: ficha.id, propio: ficha.celular })
  const enfocarCelular = () => document.getElementById('editar-celular')?.focus()
  // No se pregunta por un número que se va a rechazar.
  const pregunta = !enUso && preguntaPorLaCuenta(ficha, celular, exigida)
  // FX-6: en visita programada y personal especial se puede guardar lo demás si ya faltaba (spec 040, A9), pero no borrar el que tiene.
  // Con teléfono provisional se avisa al abrir.
  const exigeTelefono = ficha.tipo !== 'visita_programada' && ficha.tipo !== 'personal_especial'
  const provisional = ficha.telefonoProvisional
  const guardar = useMutation({
    // Vacío es null: la API lo entiende como "quitar el dato" (REQ-52).
    mutationFn: () => exigir(api.PATCH('/api/v1/titulares/{id}', { params: { path: { id: ficha.id } }, body: { nombre: nombre.trim(), celular: celular.trim() ? limpiarCelular(celular) : null, correo: correo.trim() ? normalizarCorreo(correo) : null, ...(pregunta && cuenta ? { cuentaPortal: cuenta } : {}) } })),
    onSuccess: (f) => onGuardado(f, pregunta ? cuenta : null),
    onError: (e) => {
      if (!(e instanceof ErrorDeApi)) return
      if (rechazo(e)) enfocarCelular()
      // Activó el portal después de abrir la ficha: se pregunta ahora, sin perder lo escrito.
      if (e.error.codigo === 'CUENTA_PORTAL_SIN_DECIDIR') { setExigida(true); marcarCuenta() }
      if (e.error.codigo === 'TITULAR_CAMBIO') void clientes.invalidateQueries({ queryKey: ['titular', ficha.id] })
    },
  })
  const marcarCuenta = () => {
    setErrores((x) => ({ ...x, cuenta: MSG_SIN_DECIDIR }))
    setVecesMarcada((n) => n + 1)
  }
  // Tras el 422 la pregunta apenas se va a pintar: el foco espera a que exista.
  useEffect(() => { if (vecesMarcada) document.getElementById('editar-cuenta-portal')?.focus() }, [vecesMarcada])
  const error = (exigida && errores.cuenta) || rechazoPorCelular(guardar.error) ? null : mensajeDe(guardar.error)
  const enviar = () => {
    const e: typeof errores = {}
    if (celular.trim()) e.celular = errorCelular(celular) ?? undefined
    else if (exigeTelefono || provisional || ficha.celular) e.celular = MSG_CELULAR
    if (correo.trim() && !normalizarCorreo(correo)) e.correo = MSG_CORREO
    setErrores(e)
    if (e.celular || enUso) enfocarCelular()
    else if (e.correo) return
    else if (pregunta && !cuenta) marcarCuenta()
    else guardar.mutate()
  }
  const completo = useDialogoCompleto()
  return (
    <Dialog open onClose={onCerrar} maxWidth="xs" fullWidth fullScreen={completo} aria-labelledby="editar-titular">
      <TituloDeDialogo id="editar-titular" onCerrar={onCerrar}>Editar a {ficha.nombre}</TituloDeDialogo>
      <DialogContent sx={{ display: 'grid', gap: 3, pt: 1, alignContent: 'start' }}>
        <Campo etiqueta="Nombre" autoFocus value={nombre} onChange={(e) => setNombre(e.target.value)} />
        <Box>
          {provisional && <Typography id="editar-celular-aviso" sx={{ mb: 1.5 }}>Este titular no tiene teléfono registrado. Para guardar cualquier cambio, escriba su teléfono.</Typography>}
          <CampoTelefono id="editar-celular" valor={celular} onCambio={setCelular} error={enUso ? <AvisoEnUso de={enUso} /> : errores.celular} descritoPor={provisional ? 'editar-celular-aviso' : undefined} />
          {!enUso && cambioQuitaAceptacion(ficha.avisosWhatsapp.acepta, ficha.celular, celular) && (
            <Typography role="status" variant="body2" sx={{ mt: 1.5, px: 2, py: 1.5, border: 1, borderColor: 'text.primary', borderRadius: 1 }}>{AVISO_CAMBIO_DE_TELEFONO}</Typography>
          )}
        </Box>
        {pregunta && <PreguntaCuentaPortal id="editar-cuenta-portal" valor={cuenta} error={errores.cuenta} onCambio={(v) => { setCuenta(v); setErrores((x) => ({ ...x, cuenta: undefined })); guardar.reset() }} />}
        <Campo etiqueta="Correo (opcional)" value={correo} onChange={(e) => setCorreo(e.target.value)} error={!!errores.correo} helperText={errores.correo} />
        {error && <Typography role="alert" color="error">{error}</Typography>}
      </DialogContent>
      <DialogActions sx={pieDeFormulario}>
        <Button variant="outlined" onClick={onCerrar}>Cancelar</Button>
        <Button variant="contained" disabled={!nombre.trim() || guardar.isPending} onClick={enviar}>Guardar</Button>
      </DialogActions>
    </Dialog>
  )
}

type FichaCargada = NonNullable<ReturnType<typeof useFicha>['data']>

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
        <CampoNota etiqueta="Nota (máximo 300 caracteres)" id="dialogo-nota-campo" autoFocus valor={nota} onCambio={setNota} />
        {mensajeDe(guardar.error) && <Typography role="alert" color="error">{mensajeDe(guardar.error)}</Typography>}
      </DialogContent>
      <DialogActions sx={pieDeFormulario}>
        <Button variant="outlined" onClick={onCerrar}>Cancelar</Button>
        <Button variant="contained" disabled={guardar.isPending} onClick={() => guardar.mutate()}>Guardar</Button>
      </DialogActions>
    </Dialog>
  )
}
