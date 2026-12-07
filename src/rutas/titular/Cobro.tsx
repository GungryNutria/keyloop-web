import Box from '@mui/material/Box'
import Button from '@mui/material/Button'
import Checkbox from '@mui/material/Checkbox'
import CircularProgress from '@mui/material/CircularProgress'
import FormControlLabel from '@mui/material/FormControlLabel'
import MenuItem from '@mui/material/MenuItem'
import ToggleButton from '@mui/material/ToggleButton'
import ToggleButtonGroup from '@mui/material/ToggleButtonGroup'
import Typography from '@mui/material/Typography'
import { keepPreviousData, useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { useEffect, useMemo, useRef, useState } from 'react'
import { Navigate, useLocation, useNavigate, useParams } from 'react-router-dom'
import { api } from '../../api/cliente'
import { ErrorDeApi } from '../../api/errores'
import { BarraDeAccion } from '../../componentes/BarraDeAccion'
import { Campo } from '../../componentes/Campo'
import { CampoMonto } from '../../componentes/CampoMonto'
import { useDeclararSinGuardar } from '../../componentes/DatosSinGuardar'
import { Cargando, ErrorConReintento, SinPrecios } from '../../componentes/Estados'
import { EstadoCobranza } from '../../componentes/Indicadores'
import { Ruta } from '../../componentes/Ruta'
import { Tecla } from '../../componentes/Tecla'
import { TiraDeMeses } from '../../componentes/TiraDeMeses'
import { formatoMes, formatoMoneda } from '../../lib/formato'
import { textoDeRenglon } from '../../lib/renglones'
import { useBajoMd } from '../../lib/medidas'
import { mesDeHoy, sumarMeses } from '../../lib/meses'
import { exigir } from '../../sesion/sesion'
import { esSinTarifa, mensajeDe, useConfiguracion, useDescuentos, useTarifa, type MetodoPago } from '../configuracion/datos'
import { useAtajo } from '../shell/Shell'
import type { AltaPayload } from '../alta/datos'
import { useFicha, type Borrador, type Propuesta, type VistaPrevia } from './datos'
import { periodoDe, SelectorMeses, TOPE_MESES } from './SelectorMeses'

const MONO = { fontFamily: "'Atkinson Hyperlegible Mono', monospace", fontVariantNumeric: 'tabular-nums' } as const
const AYUDA_NUMERO = 'Escribe el número del TAG nuevo para ver el total'
const METODO: Record<MetodoPago, string> = { efectivo: 'Efectivo', tarjeta: 'Tarjeta', transferencia: 'Transferencia' }

interface Fila {
  /** Clave estable de la fila: el id del TAG, o `alta-N` si el TAG es nuevo. */
  clave: string
  tagId: string | null
  altaIndice: number | null
  numero: string
  estadoActual: string
  original: 'mensual' | 'ciclo'
  esquema: 'mensual' | 'ciclo' | 'anual'
  desdeMes: string | null
  meses: number
  /** Los meses con que llegó la fila: a ellos vuelve si se quita la reposición. */
  mesesPropuestos: number
  vigenteHasta: string
  anualidad: { desde: string; hasta: string }
  /** Meses vencidos que van antes de la anualidad (REQ-59); sin ellos la API responde 422 ADEUDO_PENDIENTE. */
  vencidas: { desde: string; meses: number } | null
}

const filaDe = (r: Propuesta['renglones'][number]): Fila => ({
  clave: r.tagId,
  tagId: r.tagId,
  altaIndice: null,
  numero: r.numero,
  estadoActual: r.estadoActual,
  original: r.esquema,
  esquema: r.esquema,
  desdeMes: r.desdeMes,
  meses: r.meses,
  mesesPropuestos: r.meses,
  vigenteHasta: r.vigenteHastaSugerida ?? '',
  anualidad: { desde: r.anualidad.desde, hasta: r.anualidad.hasta },
  vencidas: r.anualidad.vencidas?.desde && r.anualidad.vencidas.meses ? { desde: r.anualidad.vencidas.desde, meses: r.anualidad.vencidas.meses } : null,
})

// Talón del cobro (DESIGN.md): banda con guilloché solo en pantalla, renglones por TAG y el total como la cifra más grande.
function Talon({ vista, cargando, error, metodo, onConfirmar, confirmando, onCancelar, errorConfirmar, compacto, numeroNuevoTag, numerosReposicion, ayudaNumero }: {
  vista: VistaPrevia | undefined; cargando: boolean; error: string | null; metodo: string; onConfirmar: () => void
  confirmando: boolean; onCancelar: () => void; errorConfirmar: ErrorDeApi | null
  /** Número del TAG nuevo que se cobra (el alta), cuando el renglón no lo trae. */
  numeroNuevoTag?: string
  /** Falta el número del TAG nuevo de una reposición: no hay total todavía. */
  ayudaNumero?: boolean
  /** Números de los TAGs que se reponen, en el orden de los renglones de reposición. */
  numerosReposicion?: string[]
  /** Por debajo de 1024 px: sin Confirmar ni Cancelar (van en la barra de abajo) y sin región viva (la barra anuncia el total). */
  compacto: boolean
}) {
  let reposicion = 0
  return (
    <Box component="section" aria-label="Vista previa del cobro" sx={{ bgcolor: 'background.paper', border: 1, borderColor: 'hairline', borderRadius: 1.5, overflow: 'hidden', position: compacto ? 'static' : 'sticky', top: 0 }}>
      <Box aria-hidden="true" sx={{ height: 8, bgcolor: 'rgba(14, 59, 54, 0.12)', backgroundImage: 'repeating-linear-gradient(45deg, rgba(14,59,54,0.25) 0 1px, transparent 1px 4px)' }} />
      <Box sx={{ p: 4 }} aria-busy={cargando}>
        <Typography variant="body2" color="text.secondary" sx={{ mb: 2 }}>Vista previa del cobro</Typography>
        {error && <Typography role="alert" color="error" sx={{ mb: 2 }}>{error}</Typography>}
        {vista?.renglones.map((r, i) => (
          <Box key={i} sx={{ mb: 2 }}>
            <Box sx={{ display: 'flex', justifyContent: 'space-between' }}>
              <span>{textoDeRenglon(r, r.tipo === 'nuevo_tag' ? numeroNuevoTag : r.tipo === 'reposicion' ? numerosReposicion?.[reposicion++] : undefined)}{r.tipo === 'mensual' && r.numero && numerosReposicion?.includes(r.numero) ? ' · se aplica al TAG anterior' : ''}</span>
              <span style={MONO}>{formatoMoneda(r.importeCentavos)}</span>
            </Box>
            {r.numero && vista.renglones.findLastIndex((x) => x.numero === r.numero) === i && (() => {
              const t = vista.tags.find((x) => x.numero === r.numero)
              return t ? <Typography variant="body2" color="text.secondary">Pagado hasta {formatoMes(t.pagadoHastaNuevo)} · {t.estadoNuevo}</Typography> : null
            })()}
          </Box>
        ))}
        {vista && (vista.descuentoCentavos > 0 || vista.ajusteCentavos > 0 || vista.ivaCentavos > 0) && (
          <Box sx={{ borderTop: 1, borderColor: 'hairline', pt: 2, mt: 2 }}>
            {vista.descuentoCentavos > 0 && <Linea k="Descuento" v={`-${formatoMoneda(vista.descuentoCentavos)}`} />}
            {vista.ajusteCentavos > 0 && <Linea k="Ajuste" v={formatoMoneda(vista.ajusteCentavos)} />}
            {vista.ivaCentavos > 0 && <Linea k="Subtotal sin IVA" v={formatoMoneda(vista.totalSinIvaCentavos)} />}
            {vista.ivaCentavos > 0 && <Linea k={`IVA ${vista.ivaBp / 100} %`} v={formatoMoneda(vista.ivaCentavos)} />}
          </Box>
        )}
        <Box sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'baseline', borderTop: 1, borderColor: 'hairline', pt: 2, mt: 2 }}>
          <Typography>Total</Typography>
          <Typography variant="cifra" component="span" {...(compacto ? {} : { role: 'status', 'aria-live': 'polite' as const, 'aria-label': vista ? `Total ${formatoMoneda(vista.totalCentavos)}` : 'Calculando total' })}>
            {vista ? formatoMoneda(vista.totalCentavos) : '—'}
          </Typography>
        </Box>
        {ayudaNumero && <Typography variant="body2" color="text.secondary" sx={{ mt: 1 }}>{AYUDA_NUMERO}</Typography>}
        <Typography variant="body2" color="text.secondary" sx={{ mt: 1, mb: 3 }}>{METODO[metodo as MetodoPago] ?? metodo} · sin factura</Typography>
        {errorConfirmar && !compacto && (
          <Box role="alert" sx={{ border: 1, borderColor: 'error.main', borderRadius: 1.5, p: 3, mb: 3 }}>
            <Typography variant="subtitle2" color="error">Error</Typography>
            <Typography>
              {errorConfirmar.estado === 0 ? 'No se registró el ticket. Falló la conexión y no se creó folio. Tus TAGs, meses y extras siguen en pantalla.' : errorConfirmar.message}
            </Typography>
          </Box>
        )}
        {!compacto && (
          <>
            <Button variant="contained" fullWidth disabled={!vista || cargando || confirmando || !!error} onClick={onConfirmar} sx={{ gap: 2, height: 40 }}>
              {confirmando ? <CircularProgress size={18} color="inherit" aria-label="Guardando el ticket" /> : errorConfirmar?.estado === 0 ? 'Reintentar' : 'Confirmar'}
              <Tecla sx={{ bgcolor: 'transparent', color: 'inherit', borderColor: 'currentColor' }}>Enter</Tecla>
            </Button>
            <Button variant="text" fullWidth onClick={onCancelar} sx={{ mt: 1, gap: 2 }}>
              Cancelar <Tecla>Esc</Tecla>
            </Button>
          </>
        )}
      </Box>
    </Box>
  )
}

const Linea = ({ k, v }: { k: string; v: string }) => (
  <Box sx={{ display: 'flex', justifyContent: 'space-between' }}><span>{k}</span><span style={MONO}>{v}</span></Box>
)

interface EntradaCobro {
  titularId?: string
  nombre: string
  filas: Fila[]
  avisos: Propuesta['avisos']
  alta?: AltaPayload
  /** TAG existente cuya reposición se abre desde la ficha. */
  reponerInicial?: string
  /** Tipo del titular: decide los atajos de meses (residente: Anualidad; los demás: 12). */
  tipo?: string
}

const NUMERO = /^\d{8}$/

function FormCobro({ titularId, nombre, filas: filasIniciales, avisos, alta, reponerInicial, tipo }: EntradaCobro) {
  const navegar = useNavigate()
  const bajoMd = useBajoMd()
  const clientes = useQueryClient()
  const hoy = mesDeHoy()
  const tarifa = useTarifa()
  const descuentos = useDescuentos()
  const config = useConfiguracion()
  const [filas, setFilas] = useState(filasIniciales)
  // El alta cobra el TAG nuevo por omisión (P2-11); el cajero lo puede quitar.
  const [nuevoTag, setNuevoTag] = useState(!!alta)
  // Reposiciones: id del TAG que se repone -> número del TAG nuevo que se está escribiendo.
  const [reponiendo, setReponiendo] = useState<Record<string, string>>(() => (reponerInicial ? { [reponerInicial]: '' } : {}))
  const [portaTag, setPortaTag] = useState(false)
  // Título y ruta salen de lo que lleva el ticket, no de cómo se llegó (REQ-23).
  const llevaReposicion = Object.keys(reponiendo).length > 0
  const operacion = llevaReposicion ? (nuevoTag ? 'Reposición y TAG nuevo' : 'Reposición de TAG') : nuevoTag ? 'Venta de TAG nuevo' : 'Cobro'
  const [descuentoId, setDescuentoId] = useState('')
  const [ajuste, setAjuste] = useState<number | null>(null)
  const [motivo, setMotivo] = useState('')
  const [metodoElegido, setMetodoElegido] = useState<MetodoPago | null>(null)
  const contenedor = useRef<HTMLDivElement>(null)
  const selectorDescuento = useRef<HTMLInputElement>(null)

  const metodos = config.data?.metodosPago.activos ?? []
  const metodo: MetodoPago = metodoElegido && metodos.includes(metodoElegido) ? metodoElegido : config.data?.metodosPago.porOmision ?? 'efectivo'

  const borrador = useMemo<Borrador>(() => ({
    ...(titularId ? { titularId } : {}),
    ...(alta ? { alta: { ...(alta.titular ? { titular: alta.titular } : {}), ...(alta.vehiculos?.length ? { vehiculos: alta.vehiculos } : {}), tags: alta.tags } } : {}),
    metodo,
    // Con reposición los meses empiezan en 0: sin meses no hay renglón de mensualidad.
    renglones: filas.filter((f) => f.esquema !== 'mensual' || f.meses > 0).flatMap((f) => {
      const tag = f.tagId ? { tagId: f.tagId } : { tagIndiceAlta: f.altaIndice! }
      // La anualidad lleva primero los meses vencidos como mensualidades (REQ-59).
      const vencidas = f.esquema === 'anual' && f.vencidas ? [{ ...tag, esquema: 'mensual' as const, desde: f.vencidas.desde, meses: f.vencidas.meses }] : []
      return [...vencidas, {
        ...tag,
        esquema: f.esquema,
        ...(f.esquema === 'mensual' ? { meses: f.meses } : {}),
        ...(f.esquema === 'ciclo' && f.vigenteHasta ? { vigenteHasta: f.vigenteHasta } : {}),
      }]
    }),
    ...(nuevoTag || portaTag || Object.keys(reponiendo).length > 0
      ? {
          extras: {
            ...(nuevoTag ? { nuevoTag: alta ? alta.tags.length : 1 } : {}),
            ...(portaTag ? { portaTag: 1 } : {}),
            ...(Object.keys(reponiendo).length > 0
              ? { reposicion: Object.entries(reponiendo).map(([tagAnteriorId, numeroNuevo]) => ({ tagAnteriorId, numeroNuevo })) }
              : {}),
          },
        }
      : {}),
    ...(descuentoId ? { descuento: { descuentoId } } : {}),
    ...(ajuste ? { ajuste: { montoCentavos: ajuste, ...(motivo.trim() ? { motivo: motivo.trim() } : {}) } } : {}),
  }), [titularId, alta, metodo, filas, nuevoTag, portaTag, reponiendo, descuentoId, ajuste, motivo])

  // La cuenta la hace siempre el servidor; se pide 150 ms después del último cambio.
  const [pedido, setPedido] = useState(borrador)
  useEffect(() => {
    const t = setTimeout(() => setPedido(borrador), 150)
    return () => clearTimeout(t)
  }, [borrador])
  const actual = JSON.stringify(borrador)
  // Hasta que el número del TAG nuevo esté completo no hay total (la consulta no sale y no se muestra el anterior).
  const incompleto = Object.values(reponiendo).some((n) => !NUMERO.test(n))
  const vistaPrevia = useQuery({
    queryKey: ['vista-previa', JSON.stringify(pedido)],
    queryFn: () => exigir(api.POST('/api/v1/cobro/vista-previa', { body: pedido })),
    placeholderData: keepPreviousData,
    enabled: (filas.length > 0 || nuevoTag || portaTag || Object.keys(reponiendo).length > 0) && Object.values(reponiendo).every((n) => NUMERO.test(n)),
    retry: false,
  })
  const calculando = JSON.stringify(pedido) !== actual || vistaPrevia.isFetching
  const vista = incompleto ? undefined : vistaPrevia.data

  // Una llave de idempotencia por ticket: si se pierde la respuesta, el reintento no duplica (AC-UX-7).
  const llave = useRef<{ cuerpo: string; clave: string } | null>(null)
  const confirmar = useMutation({
    mutationFn: () => {
      const cuerpo = JSON.stringify({ ...borrador, total: vista?.totalCentavos })
      if (llave.current?.cuerpo !== cuerpo) llave.current = { cuerpo, clave: crypto.randomUUID() }
      return exigir(api.POST('/api/v1/tickets', {
        body: { ...borrador, totalEsperadoCentavos: vista!.totalCentavos },
        headers: { 'Idempotency-Key': llave.current.clave },
      }))
    },
    onSuccess: (t) => {
      if (titularId) void clientes.invalidateQueries({ queryKey: ['titular', titularId] })
      void clientes.invalidateQueries({ queryKey: ['busqueda'] })
      navegar(`/ticket/${t.id}`, { replace: true, state: { reposicionPendiente: t.reposicionPendiente } })
    },
    onError: (e) => {
      // El total cambió mientras se armaba (precio nuevo): se vuelve a calcular y el cajero lo ve antes de confirmar.
      if (e instanceof ErrorDeApi && e.error.codigo === 'TOTAL_CAMBIO') void vistaPrevia.refetch()
    },
  })
  const errorConfirmar = confirmar.error instanceof ErrorDeApi ? confirmar.error : null

  const total = vista?.totalCentavos
  useDeclararSinGuardar(`${alta ? 'El alta en curso' : 'El cobro en curso'} se descarta: ${nombre}, ${filas.length} ${filas.length === 1 ? 'TAG' : 'TAGs'}${total !== undefined ? `, ${formatoMoneda(total)}` : ''} sin confirmar.`)

  const intentarConfirmar = () => { if (vista && !calculando && !vistaPrevia.isError && !confirmar.isPending) confirmar.mutate() }
  const cancelar = () => navegar(titularId ? `/titular/${titularId}` : '/')

  // Enter confirma y Esc cancela, salvo que el foco esté en un campo o un botón que ya hace lo suyo.
  const teclas = useRef({ intentarConfirmar, cancelar })
  useEffect(() => { teclas.current = { intentarConfirmar, cancelar } })
  useEffect(() => {
    const alTeclear = (e: KeyboardEvent) => {
      const destino = e.target as HTMLElement
      if (e.defaultPrevented || document.querySelector('[role="dialog"], [role="listbox"]')) return
      if (e.key === 'Enter' && !destino.closest('input, textarea, select, button, a, [role=combobox]')) { e.preventDefault(); teclas.current.intentarConfirmar() }
      else if (e.key === 'Escape' && !destino.closest('input, textarea, select')) { e.preventDefault(); teclas.current.cancelar() }
    }
    window.addEventListener('keydown', alTeclear)
    return () => window.removeEventListener('keydown', alTeclear)
  }, [])
  useEffect(() => contenedor.current?.focus(), [])

  const todasAnuales = filas.length > 0 && filas.every((f) => f.esquema === 'anual')
  const cambiar = (i: number, cambio: Partial<Fila>) => setFilas((fs) => fs.map((f, k) => (k === i ? { ...f, ...cambio } : f)))
  // Cambiar los meses de un TAG: si estaba en anualidad vuelve a mensual. Lo anuncia la región `polite` (AC-UX-6).
  const [anuncio, setAnuncio] = useState('')
  const cambiarMeses = (i: number, meses: number) => {
    const f = filas[i]!
    cambiar(i, { meses, esquema: 'mensual' })
    const cuenta = `${meses} ${meses === 1 ? 'mes' : 'meses'}`
    setAnuncio(f.desdeMes && meses > 0 ? `${filas.length > 1 ? `${f.numero}, ` : ''}${cuenta}, ${periodoDe(f.desdeMes, sumarMeses(f.desdeMes, meses - 1))}` : `${filas.length > 1 ? `${f.numero}, ` : ''}${cuenta}`)
  }
  useAtajo('cobro-anualidad', () => setFilas((fs) => fs.map((f) => ({ ...f, esquema: todasAnuales ? f.original : 'anual' }))))
  useAtajo('cobro-metodo', () => { if (metodos.length > 1) setMetodoElegido(metodos[(metodos.indexOf(metodo) + 1) % metodos.length]!) })
  useAtajo('cobro-descuento', () => selectorDescuento.current?.focus())

  const porTag = (numero: string) => ({
    // Un TAG con anualidad y adeudo lleva dos renglones: lo que cobra la tarjeta es la suma.
    importe: vista?.renglones.filter((r) => r.numero === numero && r.tipo !== 'reposicion').reduce<number | null>((s, r) => (s ?? 0) + r.importeCentavos, null),
    tag: vista?.tags.find((t) => t.numero === numero),
  })
  const aplicables = (descuentos.data ?? []).filter((d) => d.activo)

  const sinFactura = `${METODO[metodo] ?? metodo} · sin factura`
  const errorDeRed = errorConfirmar?.estado === 0
  return (
    <>
    <Box ref={contenedor} tabIndex={-1} sx={{ outline: 'none', display: 'grid', gridTemplateColumns: { xs: 'minmax(0, 1fr)', md: 'minmax(0, 1fr) 360px', lg: 'minmax(0, 1fr) 420px' }, gap: 4, alignItems: 'start' }}>
      <Box sx={{ minWidth: 0 }}>
        <Box id="anuncio-meses" role="status" aria-live="polite" sx={{ position: 'absolute', width: '1px', height: '1px', overflow: 'hidden', clip: 'rect(0 0 0 0)', whiteSpace: 'nowrap' }}>{anuncio}</Box>
        <Box sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 2 }}>
          <Box>
            <Ruta tramos={alta?.titular ? [{ etiqueta: 'Caja', a: '/' }, { etiqueta: 'Alta de titular', a: '/alta', estado: { restaurar: alta.borrador } }, { etiqueta: 'Cobro' }] : [{ etiqueta: 'Caja', a: '/' }, { etiqueta: nombre, a: `/titular/${titularId}` }, { etiqueta: operacion }]} />
            <Typography variant="h1" component="h1">{alta?.titular ? `Alta y cobro de ${nombre}` : operacion}</Typography>
          </Box>
          {bajoMd && <Button variant="text" onClick={cancelar} sx={{ whiteSpace: 'nowrap', flexShrink: 0, alignSelf: 'flex-start' }}>Cancelar</Button>}
        </Box>
        <Typography variant="body2" color="text.secondary" sx={{ mb: 3 }}>
          Un ticket es de un solo titular. Ya trae {filas.length === 1 ? 'su TAG' : `sus ${filas.length} TAGs`} que {filas.length === 1 ? 'debe' : 'deben'}, con los meses propuestos.
        </Typography>
        {avisos.map((a) => (
          <Typography key={a.tagId} role="note" variant="body2" color="text.secondary">
            El TAG {a.numero} no se cobra: {{ SACADO: 'está SACADO', SIN_COBRO: 'es sin cobro', CANCELADO: 'está CANCELADO', PENDIENTE_ACTIVAR: 'está pendiente de activar' }[a.motivo]}.
          </Typography>
        ))}

        <Box sx={{ display: 'grid', gap: 3, mt: 2 }}>
          {filas.length === 0 && <Typography color="text.secondary">No hay TAGs por cobrar en este ticket.</Typography>}
          {filas.map((f, i) => {
            const { importe, tag } = porTag(f.numero)
            const repone = !!f.tagId && f.tagId in reponiendo
            const hasta = f.esquema === 'mensual' && f.desdeMes && f.meses > 0 ? sumarMeses(f.desdeMes, f.meses - 1) : null
            const tira = <TiraDeMeses pagadoHasta={tag?.pagadoHastaAnterior ?? null} hoy={hoy} estado={f.estadoActual as 'OK'} porCobrar={f.desdeMes && hasta ? { desde: f.desdeMes, hasta } : f.esquema === 'anual' ? f.anualidad : null} />
            return (
              <Box
                key={f.clave}
                role="group"
                aria-label={`TAG ${f.numero}`}
                tabIndex={0}
                onKeyDown={(e) => {
                  if (f.esquema !== 'mensual') return
                  if (e.key === 'ArrowUp' && f.meses < TOPE_MESES) { e.preventDefault(); cambiarMeses(i, f.meses + 1) }
                  else if (e.key === 'ArrowDown' && f.meses > (f.tagId && f.tagId in reponiendo ? 0 : 1)) { e.preventDefault(); cambiarMeses(i, f.meses - 1) }
                }}
                sx={{ bgcolor: 'background.paper', border: 1, borderColor: 'hairline', borderRadius: 1.5, p: 3 }}
              >
                {/* Encabezado de la tarjeta: el importe cambia con los meses y no debe hacer que algo salte de renglón (REQ-17). */}
                <Box sx={{ display: 'grid', gridTemplateColumns: { xs: 'minmax(0, 1fr) auto', md: 'auto minmax(0, 1fr) auto' }, columnGap: 2, rowGap: 1, alignItems: 'center' }}>
                  <span style={MONO}>{f.numero}</span>
                  <Box sx={{ display: 'flex', gap: 2, alignItems: 'center', gridRow: { xs: 2, md: 1 }, gridColumn: { xs: '1 / -1', md: 2 } }}>
                    <EstadoCobranza estado={f.estadoActual as 'OK'} />
                    {tag && <><span aria-hidden="true">›</span><EstadoCobranza estado={tag.estadoNuevo as 'OK'} /></>}
                  </Box>
                  <span style={{ ...MONO, whiteSpace: 'nowrap', gridRow: 1, gridColumn: -2 }}>{importe != null ? formatoMoneda(importe) : '—'}</span>
                </Box>
                {f.esquema === 'ciclo' ? (
                  <Box sx={{ display: 'flex', alignItems: 'center', gap: 2, mt: 2, flexWrap: 'wrap' }}>
                    {tira}
                    <Box sx={{ width: { xs: '100%', md: 200 } }}>
                      <Campo etiqueta="Vigente hasta" type="date" value={f.vigenteHasta} onChange={(e) => cambiar(i, { vigenteHasta: e.target.value })} slotProps={{ inputLabel: { shrink: true } }} />
                    </Box>
                  </Box>
                ) : (
                  <SelectorMeses
                    numero={f.numero}
                    conAnualidad={tipo === 'residente'}
                    meses={f.meses}
                    minimo={repone ? 0 : 1}
                    anual={f.esquema === 'anual'}
                    vencidas={f.esquema === 'anual' ? f.vencidas : null}
                    periodo={f.esquema === 'anual' ? { desde: f.anualidad.desde, hasta: f.anualidad.hasta } : f.desdeMes && hasta ? { desde: f.desdeMes, hasta } : null}
                    tira={tira}
                    sinPeriodo={repone ? 'Sin mensualidades: solo se cobra la reposición.' : undefined}
                    onMeses={(n) => cambiarMeses(i, n)}
                    onAnualidad={() => cambiar(i, f.esquema === 'anual' ? { esquema: f.original } : { esquema: 'anual' })}
                  />
                )}
                {bajoMd && importe != null && <Typography variant="body2" color="text.secondary" sx={{ mt: 1 }}>{f.esquema === 'anual' ? 'Anualidad' : 'Mensualidad'} {formatoMoneda(importe)}</Typography>}
                <Box sx={{ display: 'flex', alignItems: 'center', gap: 2, mt: 1, flexWrap: 'wrap' }}>
                  {repone && f.esquema === 'mensual' && hasta && <Typography variant="body2" color="text.secondary" sx={{ flex: '1 1 100%' }}>Los meses se aplican al TAG anterior {f.numero}, que se cancela al activar el nuevo.</Typography>}
                  {f.tagId && (
                    <Button variant="text" size="small" aria-pressed={f.tagId in reponiendo}
                      onClick={() => {
                        // Al reponer, los meses de ese TAG empiezan en 0: solo se cobra la reposición.
                        if (f.esquema === 'mensual') cambiar(i, { meses: repone ? f.mesesPropuestos : 0 })
                        setReponiendo((r) => (f.tagId! in r ? Object.fromEntries(Object.entries(r).filter(([k]) => k !== f.tagId)) : { ...r, [f.tagId!]: '' }))
                      }}>
                      {f.tagId in reponiendo ? 'No reponer' : 'Reponer'}
                    </Button>
                  )}
                  <Button variant="text" size="small" onClick={() => setFilas((fs) => fs.filter((_, k) => k !== i))} aria-label={`Quitar el TAG ${f.numero} del ticket`}>Quitar</Button>
                  {f.tagId && f.tagId in reponiendo && (
                    <Box sx={{ width: '100%' }}>
                      <Campo etiqueta={`Número del TAG nuevo que repone al ${f.numero} (8 dígitos)`} value={reponiendo[f.tagId]} inputMode="numeric"
                        error={reponiendo[f.tagId] !== '' && !NUMERO.test(reponiendo[f.tagId]!)}
                        helperText={reponiendo[f.tagId] !== '' && !NUMERO.test(reponiendo[f.tagId]!) ? 'Faltan dígitos: un TAG tiene 8.' : 'El TAG nuevo queda pendiente de activar hasta que un supervisor lo apruebe.'}
                        onChange={(e) => setReponiendo((r) => ({ ...r, [f.tagId!]: e.target.value.replace(/\D/g, '').slice(0, 8) }))} />
                    </Box>
                  )}
                </Box>
              </Box>
            )
          })}
        </Box>

        <Box sx={{ bgcolor: 'background.paper', border: 1, borderColor: 'hairline', borderRadius: 1.5, p: 3, mt: 3, display: 'grid', gap: 3 }}>
          <Box sx={{ display: 'flex', gap: { xs: 0, md: 4 }, alignItems: { xs: 'flex-start', md: 'center' }, flexDirection: { xs: 'column', md: 'row' }, flexWrap: 'wrap' }} role="group" aria-label="Extras">
            <Typography variant="body2" color="text.secondary" sx={{ mb: { xs: 1, md: 0 } }}>Extras</Typography>
            <FormControlLabel label={`Nuevo TAG ${tarifa.data ? formatoMoneda(tarifa.data.nuevoTag) : ''}`} control={<Checkbox checked={nuevoTag} onChange={(e) => setNuevoTag(e.target.checked)} />} />
            <FormControlLabel label={`Porta tag ${tarifa.data ? formatoMoneda(tarifa.data.portaTag) : ''}`} control={<Checkbox checked={portaTag} onChange={(e) => setPortaTag(e.target.checked)} />} />
          </Box>
          <Box sx={{ display: 'grid', gridTemplateColumns: { xs: '1fr', md: 'minmax(0, 1fr) minmax(0, 1fr)', lg: '220px 180px 1fr' }, gap: 3 }}>
            <Campo etiqueta={bajoMd ? 'Descuento' : 'Descuento (Alt S)'} select slotProps={{ select: { displayEmpty: true } }} value={descuentoId} onChange={(e) => setDescuentoId(e.target.value)} inputRef={selectorDescuento}>
              <MenuItem value="">Sin descuento</MenuItem>
              {aplicables.map((d) => <MenuItem key={d.id} value={d.id}>{d.nombre}</MenuItem>)}
            </Campo>
            <CampoMonto etiqueta="Ajuste (solo positivo)" valor={ajuste} onCambio={setAjuste} />
            <Box sx={{ gridColumn: { md: '1 / -1', lg: 'auto' } }}><Campo etiqueta="Motivo del ajuste" value={motivo} onChange={(e) => setMotivo(e.target.value)} placeholder="Obligatorio si hay ajuste" error={!!ajuste && !motivo.trim()} helperText={ajuste && !motivo.trim() ? 'Escribe el motivo del ajuste.' : undefined} /></Box>
          </Box>
          <Box sx={{ display: 'flex', gap: 3, alignItems: { xs: 'stretch', md: 'center' }, flexDirection: { xs: 'column', md: 'row' } }}>
            <Typography variant="body2" color="text.secondary" id="metodo-etiqueta">{bajoMd ? 'Método' : 'Método (Alt M)'}</Typography>
            <ToggleButtonGroup exclusive size="small" color="primary" fullWidth={bajoMd} value={metodo} aria-labelledby="metodo-etiqueta" onChange={(_, v: MetodoPago | null) => v && setMetodoElegido(v)}>
              {metodos.map((m) => <ToggleButton key={m} value={m} sx={{ textTransform: 'none', height: { xs: 44, md: 36 }, px: 4 }}>{METODO[m]}</ToggleButton>)}
            </ToggleButtonGroup>
          </Box>
        </Box>
        {!bajoMd && (
          <Typography variant="body2" color="text.secondary" sx={{ mt: 2 }}>
            Alt A anualidad para todos los TAGs. {todasAnuales ? 'Activada.' : ''}
          </Typography>
        )}
      </Box>

      <Talon
        vista={vista}
        ayudaNumero={incompleto}
        cargando={calculando}
        error={vistaPrevia.isError ? mensajeDe(vistaPrevia.error) : null}
        metodo={metodo}
        onConfirmar={intentarConfirmar}
        confirmando={confirmar.isPending}
        onCancelar={cancelar}
        errorConfirmar={errorConfirmar}
        compacto={bajoMd}
        numeroNuevoTag={alta?.tags.map((t) => t.numero).join(', ')}
        numerosReposicion={Object.keys(reponiendo).map((id) => filas.find((f) => f.tagId === id)?.numero ?? '')}
      />
    </Box>
    {bajoMd && (
      <BarraDeAccion aria-label="Total y confirmar">
        {errorConfirmar && (
          <Typography role="alert" color="error" variant="body2" sx={{ mb: 2 }}>
            {errorDeRed ? 'No se registró el ticket. Falló la conexión y no se creó folio. Tus TAGs, meses y extras siguen en pantalla.' : errorConfirmar.message}
          </Typography>
        )}
        {incompleto && <Typography variant="body2" color="text.secondary" sx={{ mb: 1 }}>{AYUDA_NUMERO}</Typography>}
        <Box sx={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 3 }}>
          <Box sx={{ minWidth: 0 }}>
            <Typography variant="subtitle2" component="span" sx={{ display: 'block' }}>Total</Typography>
            <Typography variant="cifra" component="span" role="status" aria-live="polite" aria-label={total !== undefined ? `Total ${formatoMoneda(total)}` : 'Calculando total'} sx={{ fontSize: 24, display: 'block' }}>
              {total !== undefined ? formatoMoneda(total) : '—'}
            </Typography>
            <Typography variant="body2" color="text.secondary" sx={{ '@media (max-height: 359.95px)': { display: 'none' } }}>{sinFactura}</Typography>
          </Box>
          <Button variant="contained" disabled={!vista || calculando || confirmar.isPending || vistaPrevia.isError} onClick={intentarConfirmar} sx={{ minHeight: 48, minWidth: 140, flexShrink: 0 }}>
            {confirmar.isPending ? <CircularProgress size={18} color="inherit" aria-label="Guardando el ticket" /> : errorDeRed ? 'Reintentar' : 'Confirmar'}
          </Button>
        </Box>
      </BarraDeAccion>
    )}
    </>
  )
}

// FX-8 y capturas 13 a 15: un ticket es de un solo titular; ya trae sus TAGs que deben con los meses propuestos.
// También cobra el alta (REQ-54): llega con `state.alta` desde el alta guiada o desde "Agregar TAG".
export function Cobro() {
  const { id } = useParams()
  const { state } = useLocation() as { state: { alta?: AltaPayload; reponer?: string } | null }
  const alta = state?.alta
  const propuesta = useQuery({
    queryKey: ['propuesta', id],
    queryFn: () => exigir(api.GET('/api/v1/cobro/propuesta', { params: { query: { titularId: id! } } })),
    gcTime: 0,
    enabled: !!id && !alta,
  })
  const config = useConfiguracion()
  const tarifa = useTarifa()
  const hoy = mesDeHoy()
  // Los atajos dependen del tipo: el del alta ya lo trae; en los demás casos sale de la ficha.
  const idFicha = alta ? (alta.titular ? undefined : alta.titularId) : id
  const ficha = useFicha(idFicha ?? '', !!idFicha)
  const tipo = alta?.titular?.tipo ?? ficha.data?.tipo

  if (esSinTarifa(tarifa.error)) return <SinPrecios />
  if (alta) {
    if (config.isPending || (idFicha && ficha.isPending)) return <Cargando />
    const filas: Fila[] = alta.tags.map((t, i) => ({
      clave: `alta-${i}`, tagId: null, altaIndice: i, numero: t.numero, estadoActual: 'SIN_PAGO', original: 'mensual', esquema: 'mensual',
      desdeMes: hoy, meses: 1, mesesPropuestos: 1, vigenteHasta: '', anualidad: { desde: hoy, hasta: sumarMeses(hoy, 11) }, vencidas: null,
    }))
    return <FormCobro titularId={alta.titularId} nombre={alta.nombre} filas={filas} avisos={[]} alta={alta} tipo={tipo} />
  }
  if (!id) return <Navigate to="/" replace />
  if (propuesta.isPending || config.isPending || ficha.isPending) return <Cargando />
  if (propuesta.isError) return <ErrorConReintento error={propuesta.error} onReintentar={() => void propuesta.refetch()} />
  if (config.isError) return <ErrorConReintento error={config.error} onReintentar={() => void config.refetch()} />
  const p = propuesta.data
  return <FormCobro key={propuesta.dataUpdatedAt} titularId={id} nombre={p.nombre} filas={p.renglones.map(filaDe)} avisos={p.avisos} reponerInicial={state?.reponer} tipo={tipo} />
}
