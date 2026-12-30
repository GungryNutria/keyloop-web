import BlockIcon from '@mui/icons-material/Block'
import SwapIcon from '@mui/icons-material/SwapHoriz'
import CancelIcon from '@mui/icons-material/CancelOutlined'
import CheckIcon from '@mui/icons-material/Check'
import PauseIcon from '@mui/icons-material/PauseCircleOutlined'
import LogoutIcon from '@mui/icons-material/Logout'
import SchoolIcon from '@mui/icons-material/School'
import Box from '@mui/material/Box'
import Button from '@mui/material/Button'
import LinearProgress from '@mui/material/LinearProgress'
import Typography from '@mui/material/Typography'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { useEffect, useRef, useState, type ReactNode } from 'react'
import { api } from '../../api/cliente'
import type { components } from '../../api/tipos'
import { Cargando, ErrorConReintento, SinPermiso } from '../../componentes/Estados'
import { EstadoCobranza } from '../../componentes/Indicadores'
import { Panel } from '../../componentes/Panel'
import { Ruta } from '../../componentes/Ruta'
import { Tecla } from '../../componentes/Tecla'
import { descargarArchivo } from '../../lib/descarga'
import { formatoFechaHora } from '../../lib/formato'
import { exigir, type SesionVista } from '../../sesion/sesion'
import { claveAccesoPadres, mensajeDe } from '../configuracion/datos'
import { AvisoDeCorte } from './AvisoDeCorte'
import { generaCargas } from './corteDelPeriodo'
import { useHistorialDeCargas } from './datos'

type Cambio = components['schemas']['CambioCargaDto']
type Carga = components['schemas']['CargaDto']

const MONO = { fontFamily: "'Atkinson Hyperlegible Mono', monospace", fontVariantNumeric: 'tabular-nums' } as const
const ESPERA_PROGRESO_MS = 2000

const claveVistaPrevia = ['cargas', 'vista-previa'] as const

const bajarCarga = (id: string) => descargarArchivo(`/api/v1/cargas/${id}/archivo`, 'carga-panel.xlsx')

// Razón de cada salida (la API manda un código). Los motivos de CANCELADO que escribió el supervisor y los meses de gracia no
// vienen en la respuesta: hueco anotado en tasks.md. Spec 017 (UX-W2-5): SUSPENDER es "falta de pago" y cada línea lleva la
// píldora de su `suspension` (nula = nunca ha pagado, SIN_PAGO). SACADO desaparece con la D-8: si llega, va con la cancelación.
const SALEN: Record<string, { texto: string; nota?: string; Icono: typeof LogoutIcon }> = {
  // Spec 028 (frame 08): aparte de la suspensión y de la falta de pago; va justo después de «Entran».
  ACCESO_PADRES: { texto: 'Acceso de padres suspendido', nota: 'Siguen al corriente. Regresan al reabrir el acceso.', Icono: SchoolIcon },
  CANCELADO: { texto: 'Salen por cancelación', Icono: CancelIcon },
  REPOSICION: { texto: 'Salen por reposición', nota: 'Sácalos a mano de los paneles si no esperan a la carga.', Icono: SwapIcon },
  // Spec 019 (UX-1, frame 26): la suspensión aprobada es su propio grupo; la píldora no lleva mes (la API no lo manda).
  SUSPENDIDO: { texto: 'Salen por suspensión', Icono: PauseIcon },
  SUSPENDER: { texto: 'Salen por falta de pago', Icono: BlockIcon },
  PENDIENTE_ACTIVAR: { texto: 'Fuera por TAG sin activar', Icono: LogoutIcon },
  otro: { texto: 'Salen por otra razón', Icono: LogoutIcon },
}
const ORDEN_SALEN = ['ACCESO_PADRES', 'CANCELADO', 'SUSPENDIDO', 'SUSPENDER', 'REPOSICION', 'PENDIENTE_ACTIVAR', 'otro']
/** El grupo de cada código: SACADO (anterior a la D-8) cae en la cancelación y un código desconocido en "otra razón". */
const grupoDe = (motivo: string) => (motivo === 'SACADO' ? 'CANCELADO' : motivo in SALEN ? motivo : 'otro')
const ENTRAN: Record<string, string> = { nuevo: 'TAG nuevo', 'pagó': 'pagó', 'marcado como personal escolar': 'marcado como personal escolar' }
/** Spec 028 (frame 09): los que regresan al reabrir son un grupo, no un texto por renglón: pueden ser decenas. */
const REABIERTO = 'acceso de padres reabierto'
// En escritorio la lista cabe en la ventana junto con el encabezado, los totales y Descargar (~29rem); debajo de md, alto fijo.
const LISTA_DESPLAZABLE = {
  maxHeight: { xs: 320, md: 'max(15rem, calc(100vh - 29rem))' },
  overflowY: 'auto',
  overscrollBehavior: 'contain',
  pr: 2,
  '&:focus-visible': { outline: 2, outlineColor: 'primary.main', outlineOffset: 2 },
} as const

function razonDe(grupo: string, c: Cambio): ReactNode {
  if (grupo === 'SUSPENDIDO') return <EstadoCobranza estado="OK" suspension={null} suspendido={{ desde: null }} />
  if (grupo === 'SUSPENDER') return <EstadoCobranza estado={c.suspension ? 'SUSPENDER' : 'SIN_PAGO'} suspension={c.suspension} />
  if (grupo === 'REPOSICION') return `reposición${c.reemplazadoPor ? ` · Reemplazado por ${c.reemplazadoPor.numero}` : ''}`
  if (grupo === 'CANCELADO') return c.motivo === 'SACADO' ? 'sacado' : 'cancelado'
  return grupo === 'otro' ? 'otra razón' : grupo
}

function Grupo({ titulo, nota, icono, cambios, razon }: { titulo: string; nota?: string; icono: ReactNode; cambios: Cambio[]; /** Sin ella, el título ya dice la razón. */ razon?: (c: Cambio) => ReactNode }) {
  return (
    <Box component="section" aria-label={titulo} sx={{ mb: 2 }}>
      <Typography component="h3" sx={{ fontWeight: 700, display: 'flex', alignItems: 'center', gap: 1, mb: 0.5 }}>{icono}{titulo} ({cambios.length})</Typography>
      {nota && <Typography variant="body2" sx={{ color: 'text.secondary', pl: 3, mb: 0.5 }}>{nota}</Typography>}
      {cambios.map((c) => (
        <Typography key={c.tagId} sx={{ pl: 3, display: 'flex', alignItems: 'center', flexWrap: 'wrap', columnGap: 1, minHeight: 32 }}>
          <span><span style={MONO}>{c.numero}</span> · {c.titular ?? 'Sin titular'}{razon && ' ·'}</span> {razon?.(c)}
        </Typography>
      ))}
    </Box>
  )
}

// Captura 13 (T-21) y FX-13: genera la carga al panel, dice qué entra y qué sale respecto a la anterior, y la descarga.
export function Carga({ sesion }: { sesion: SesionVista }) {
  const clientes = useQueryClient()
  const privada = sesion.privadaActiva?.nombre ?? ''
  const permitido = generaCargas(sesion.usuario.rol)
  const vista = useQuery({ queryKey: claveVistaPrevia, enabled: permitido, queryFn: () => exigir(api.POST('/api/v1/cargas/vista-previa')), gcTime: 0 })
  const historial = useHistorialDeCargas(permitido)
  const [tardando, setTardando] = useState(false)
  const [ultima, setUltima] = useState<{ tags: number; segundos: number } | null>(null)
  const boton = useRef<HTMLButtonElement>(null)

  const generar = useMutation({
    mutationFn: async () => {
      const inicio = Date.now()
      const generada = await exigir(api.POST('/api/v1/cargas'))
      // Las listas se actualizan antes de bajar el archivo: al guardarlo, Safari (iPad) corta las consultas en vuelo y quedaba un error de
      // red en pantalla con la descarga bien hecha. Si alguna falla de verdad, lo dice su panel y el archivo se baja igual.
      // Spec 028: `cargaPendiente` cambia con cada carga.
      await Promise.all([['cargas'], claveAccesoPadres].map((queryKey) => clientes.invalidateQueries({ queryKey })))
      await bajarCarga(generada.id)
      return { tags: generada.tags, segundos: Math.max(1, Math.round((Date.now() - inicio) / 1000)) }
    },
    onSettled: () => setTardando(false),
    onSuccess: setUltima,
  })
  const bajar = useMutation({ mutationFn: bajarCarga })

  // Si tarda más de 2 s se ve el progreso (FX-13 paso 2). La API no da el porcentaje: la barra es indeterminada.
  useEffect(() => {
    if (!generar.isPending) return
    const t = setTimeout(() => setTardando(true), ESPERA_PROGRESO_MS)
    return () => clearTimeout(t)
  }, [generar.isPending])
  useEffect(() => { if (vista.isSuccess) boton.current?.focus() }, [vista.isSuccess])

  if (!permitido) return <SinPermiso pantalla="Carga al panel" quien="del supervisor y el administrador" rol={sesion.usuario.rol} />

  const anterior: Carga | undefined = historial.data?.find((c) => c.id === vista.data?.cargaAnteriorId)
  const salen = (vista.data?.salen ?? []).reduce<Record<string, Cambio[]>>((g, c) => ({ ...g, [grupoDe(c.motivo)]: [...(g[grupoDe(c.motivo)] ?? []), c] }), {})
  const reabiertos = (vista.data?.entran ?? []).filter((c) => c.motivo === REABIERTO)
  const entran = (vista.data?.entran ?? []).filter((c) => c.motivo !== REABIERTO)
  const hayCambios = !!vista.data && (vista.data.entran.length > 0 || vista.data.salen.length > 0)

  return (
    <>
      <Ruta tramos={[{ etiqueta: 'Carga al panel' }]} />
      <Typography variant="h1" component="h1">Carga al panel</Typography>
      <Typography variant="body2" sx={{ color: 'text.secondary', mb: 3 }}>Genera, revisa qué entra y qué sale de {privada}, y descarga.</Typography>
      <AvisoDeCorte sesion={sesion} en="carga" />
      <Box sx={{ display: 'grid', gridTemplateColumns: { xs: '1fr', md: 'minmax(0, 1.5fr) minmax(0, 1fr)' }, gap: 4, alignItems: 'start' }}>
        <Box sx={{ display: 'grid', gap: 3 }}>
          <Panel titulo={vista.data ? (anterior ? `Resumen contra la carga anterior (${formatoFechaHora(anterior.generadaEn)} · ${anterior.generadaPor.nombre})` : 'Resumen: primera carga') : 'Resumen'}>
            {vista.isPending && <Cargando filas={4} />}
            {vista.isError && <ErrorConReintento error={vista.error} onReintentar={() => void vista.refetch()} />}
            {vista.data && (
              <>
                {!vista.data.cargaAnteriorId && <Typography sx={{ mb: 2 }}>Es la primera carga de {privada}: todo aparece como alta.</Typography>}
                {vista.data.cargaAnteriorId && !hayCambios && <Typography role="status" sx={{ mb: 2 }}>Sin cambios: no entra ni sale ningún TAG respecto a la carga anterior.</Typography>}
                {hayCambios && (
                  // Con cientos de TAGs la lista se desplaza dentro de la tarjeta: totales y Descargar siguen a la vista.
                  <Box role="region" aria-label="Cambios de la carga, desplazable" tabIndex={0} sx={LISTA_DESPLAZABLE}>
                    {entran.length > 0 && <Grupo titulo="Entran" icono={<CheckIcon fontSize="small" aria-hidden="true" />} cambios={entran} razon={(c) => ENTRAN[c.motivo] ?? c.motivo} />}
                    {reabiertos.length > 0 && <Grupo titulo="Acceso de padres reabierto" nota="Regresan los que siguen al corriente. Los que deben entran cuando paguen." icono={<SchoolIcon fontSize="small" aria-hidden="true" />} cambios={reabiertos} />}
                    {ORDEN_SALEN.filter((k) => salen[k]).map((k) => {
                      const { texto, nota, Icono } = SALEN[k]!
                      return <Grupo key={k} titulo={texto} nota={nota} icono={<Icono fontSize="small" aria-hidden="true" />} cambios={salen[k]!} razon={k === 'ACCESO_PADRES' ? undefined : (c) => razonDe(k, c)} />
                    })}
                  </Box>
                )}
                <Box sx={{ borderTop: 1, borderColor: 'hairline', pt: 2, mt: 2 }}>
                  <Typography component="h3" sx={{ fontWeight: 700 }}>Totales</Typography>
                  <Typography>{vista.data.filas} filas · {vista.data.tags} TAGs</Typography>
                  {vista.data.porOrganizacion.length > 0 && (
                    <Box component="ul" aria-label="Totales por organización" sx={{ listStyle: 'none', m: 0, mt: 1, p: 0 }}>
                      {vista.data.porOrganizacion.map((o) => (
                        <Typography key={`${o.tipo}-${o.organizacion}`} component="li" variant="body2">
                          {o.organizacion} · {o.filas} {o.filas === 1 ? 'fila' : 'filas'} · {o.tags} TAGs
                        </Typography>
                      ))}
                    </Box>
                  )}
                </Box>
                <Box sx={{ display: 'flex', alignItems: 'center', gap: 3, mt: 3 }}>
                  <Button ref={boton} variant="contained" disabled={generar.isPending} onClick={() => generar.mutate()} sx={{ gap: 2 }}>
                    Descargar <Tecla sx={{ bgcolor: 'transparent', color: 'inherit', borderColor: 'currentColor' }}>Enter</Tecla>
                  </Button>
                  {ultima && !generar.isPending && <Typography role="status" variant="body2" sx={{ color: 'text.secondary' }}>Carga descargada: {ultima.tags} TAGs, generada en {ultima.segundos} s.</Typography>}
                </Box>
                {mensajeDe(generar.error) && <Typography role="alert" color="error" sx={{ mt: 2 }}>{mensajeDe(generar.error)}</Typography>}
              </>
            )}
          </Panel>
          {tardando && (
            <Panel aria-label="Progreso de la carga">
              <Typography role="status" sx={{ mb: 1 }}>Generando la carga…</Typography>
              <LinearProgress aria-label="Generando la carga" />
            </Panel>
          )}
        </Box>
        <Panel titulo="Historial de cargas">
          {historial.isPending && <Cargando filas={3} />}
          {historial.isError && <ErrorConReintento error={historial.error} onReintentar={() => void historial.refetch()} />}
          {historial.data && (historial.data.length === 0
            ? <Typography sx={{ color: 'text.secondary' }}>Todavía no hay cargas.</Typography>
            : (
              <Box component="table" aria-label="Historial de cargas" sx={{ width: '100%', borderCollapse: 'collapse', '& th, & td': { textAlign: 'left', py: 1 }, '& td.num, & th.num': { textAlign: 'right' } }}>
                <thead><tr><th scope="col">Fecha</th><th scope="col">Usuario</th><th scope="col" className="num">TAGs</th><th scope="col"><span style={{ position: 'absolute', width: 1, height: 1, overflow: 'hidden', clip: 'rect(0 0 0 0)' }}>Descarga</span></th></tr></thead>
                <tbody>
                  {historial.data.map((c) => (
                    <tr key={c.id}>
                      <td>{formatoFechaHora(c.generadaEn)}</td>
                      <td>{c.generadaPor.nombre}</td>
                      <td className="num" style={MONO}>{c.tags}</td>
                      <td><Button variant="text" size="small" aria-label={`Descargar la carga del ${formatoFechaHora(c.generadaEn)}`} onClick={() => bajar.mutate(c.id)}>Descargar</Button></td>
                    </tr>
                  ))}
                </tbody>
              </Box>
            ))}
          {mensajeDe(bajar.error) && <Typography role="alert" color="error" sx={{ mt: 2 }}>{mensajeDe(bajar.error)}</Typography>}
          <Typography variant="body2" sx={{ color: 'text.secondary', mt: 2 }}>Una carga anterior se descarga igual que se generó. Primera carga: todo aparece como alta.</Typography>
        </Panel>
      </Box>
    </>
  )
}
