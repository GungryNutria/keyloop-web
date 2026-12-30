import Box from '@mui/material/Box'
import Button from '@mui/material/Button'
import ButtonBase from '@mui/material/ButtonBase'
import MenuItem from '@mui/material/MenuItem'
import Typography from '@mui/material/Typography'
import { keepPreviousData, useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { useEffect, useState, type FormEvent } from 'react'
import { useSearchParams } from 'react-router-dom'
import { api } from '../../api/cliente'
import { ErrorDeApi } from '../../api/errores'
import { useAviso } from '../../componentes/Avisos'
import { Campo } from '../../componentes/Campo'
import { Cargando, ErrorConReintento } from '../../componentes/Estados'
import { enQue } from '../../lib/anulacion'
import { crearCandado } from '../../lib/candado'
import { descargarArchivo } from '../../lib/descarga'
import { formatoMes, formatoMoneda, ZONA_POR_OMISION } from '../../lib/formato'
import { textoDeRenglon } from '../../lib/renglones'
import { exigir } from '../../sesion/sesion'
import { mensajeDe, useConfiguracion } from '../configuracion/datos'
import { Pie } from '../solicitudes/HistorialDeSolicitudes'
import { useTicket } from '../titular/datos'
import { conPagina, paginaCorregida, paginaDe, paginas as paginasDe } from '../titular/historial'
import { useGuardarDatosFiscales, type CatalogoFiscal, type Factura } from './datos'
import { DatosEnPares } from './DatosEnPares'
import { DatosQueCambiaron, versionesDe, type Versiones } from './DatosQueCambiaron'
import { DialogoFacturacion } from './DialogoFacturacion'
import { EstadoDeFactura } from './EstadoDeFactura'
import { conFiltros, consultaDe, ESTADOS, filtrosDe, mesesParaElegir, normalizarFolio, TAMANO, vacio, type Filtros } from './filtros'
import { AvisoFiscal } from './piezas'
import { paraEditar } from './validar'

const MONO = { fontFamily: "'Atkinson Hyperlegible Mono', monospace", fontVariantNumeric: 'tabular-nums', whiteSpace: 'nowrap' } as const
const CAJA = { bgcolor: 'background.paper', border: 1, borderColor: 'hairline', borderRadius: 1.5 } as const
const CLAVE = ['facturas'] as const
type Lista = { items: Factura[]; total: number }

/** «27 dic», en la zona de la privada. */
const dia = (iso: string, zona: string) => new Intl.DateTimeFormat('es-MX', { timeZone: zona, day: 'numeric', month: 'short' }).format(new Date(iso)).replace('.', '')

/** Spec 044 (frames 17 a 20): lo que hay que facturar ante el SAT. keyloop no timbra ni manda correos: aquí se anota lo que ya se hizo. */
export function Facturas({ catalogo }: { catalogo: CatalogoFiscal }) {
  const [params, setParams] = useSearchParams()
  const f = filtrosDe(params)
  const pagina = paginaDe(params)
  const config = useConfiguracion().data
  const zona = config?.zonaHoraria ?? ZONA_POR_OMISION
  const lista = useQuery({
    queryKey: [...CLAVE, f, pagina],
    queryFn: () => exigir(api.GET('/api/v1/facturas', { params: { query: { pagina, ...consultaDe(f) } } })),
    placeholderData: keepPreviousData,
  })
  const d = lista.data
  const ultima = d && !lista.isPlaceholderData ? paginasDe(d.total, TAMANO) : null
  useEffect(() => {
    const corregidos = paginaCorregida(params, ultima)
    if (corregidos) setParams(corregidos, { replace: true })
  }, [params, ultima, setParams])

  // La que se ve no cambia sola: al atenderla sale de «Por atender», pero se queda a la vista. Si entrara la siguiente, un segundo clic caería en ella.
  const vista = `${f.estado} ${f.mes} ${pagina}`
  // Se elige por su id y se ve la de la lista, que trae los datos de ahora; `copia` es la última que se leyó, para cuando ya salió de la lista.
  const [elegida, setElegida] = useState<{ vista: string; id: string; copia: Factura } | null>(null)
  const elegir = (factura: Factura) => setElegida({ vista, id: factura.id, copia: factura })
  const leidas = d && !lista.isPlaceholderData ? d.items : []
  const actual = elegida?.vista === vista ? elegida : null
  const enLista = actual ? leidas.find((x) => x.id === actual.id) : leidas[0]
  if (enLista && enLista !== actual?.copia) elegir(enLista)
  const suya = enLista ?? actual?.copia

  const filtrar = (c: Partial<Filtros>) => setParams(conFiltros(params, c), { replace: true, flushSync: true })
  const exportar = useMutation({ networkMode: 'always', mutationFn: () => descargarArchivo('/api/v1/facturas/exportar', 'facturas.xlsx', false, consultaDe(f)) })
  return (
    <>
      <Box sx={{ display: 'grid', gridTemplateColumns: { xs: 'minmax(0, 1fr) minmax(0, 1fr)', md: '200px 200px minmax(0, 1fr)' }, gap: 2, alignItems: 'end', mb: 3 }}>
        <Campo etiqueta="Estado" select value={f.estado} onChange={(e) => filtrar({ estado: e.target.value as Filtros['estado'] })}>
          {ESTADOS.map((e) => <MenuItem key={e.valor} value={e.valor}>{e.etiqueta}</MenuItem>)}
        </Campo>
        <Campo etiqueta="Mes" select value={f.mes} onChange={(e) => filtrar({ mes: e.target.value })} slotProps={{ select: { displayEmpty: true } }}>
          <MenuItem value="">Todos</MenuItem>
          {(config ? mesesParaElegir(config.hoy.slice(0, 7), f.mes) : f.mes ? [f.mes] : []).map((m) => <MenuItem key={m} value={m}>{formatoMes(m)}</MenuItem>)}
        </Campo>
        <Button variant="outlined" disabled={exportar.isPending || !d?.total} onClick={() => exportar.mutate()} sx={{ gridColumn: { xs: '1 / -1', md: 'auto' }, justifySelf: { md: 'end' }, minHeight: { xs: 44, md: 36 } }}>
          {exportar.isPending ? 'Generando…' : 'Exportar a Excel'}
        </Button>
      </Box>
      {exportar.error && <Typography role="alert" color="error" sx={{ mb: 3 }}>{mensajeDe(exportar.error)}</Typography>}
      {/* Si solo falla la relectura, el detalle sigue: ahí están el folio escrito y los datos que la persona vio. */}
      {lista.isError && !d ? <ErrorConReintento error={lista.error} onReintentar={() => void lista.refetch()} />
        : !d || (ultima !== null && pagina > ultima) ? <Cargando filas={5} />
        : (
          <Box sx={{ display: 'grid', gridTemplateColumns: { xs: 'minmax(0, 1fr)', md: 'repeat(2, minmax(0, 1fr))' }, gap: { xs: 3, md: 4 }, alignItems: 'start' }}>
            <Box sx={CAJA}>
              {d.items.length === 0 ? <Typography role="status" sx={{ p: 4 }}>{vacio(f)}</Typography> : (
                <Box component="ul" aria-label="Facturas" aria-busy={lista.isPlaceholderData} sx={{ listStyle: 'none', m: 0, p: 2 }}>
                  {d.items.map((x) => <li key={x.id}><Fila f={x} zona={zona} elegida={x.id === suya?.id} onElegir={() => elegir(x)} /></li>)}
                </Box>
              )}
              {d.total > TAMANO && <Pie nombre="Páginas de facturas" pagina={pagina} total={d.total} movil onPagina={(n) => setParams(conPagina(params, n))} />}
            </Box>
            {suya && <Detalle key={suya.id} f={suya} catalogo={catalogo} onCambio={elegir} />}
          </Box>
        )}
    </>
  )
}

function Fila({ f, zona, elegida, onElegir }: { f: Factura; zona: string; elegida: boolean; onElegir: () => void }) {
  return (
    <ButtonBase aria-pressed={elegida} onClick={onElegir} sx={{
      font: 'inherit', display: 'flex', width: '100%', justifyContent: 'space-between', alignItems: 'flex-start', gap: 2, textAlign: 'left', px: 3, py: 2, minHeight: 64, borderLeft: 3, borderColor: elegida ? 'primary.main' : 'transparent', bgcolor: elegida ? '#EEF2F9' : undefined,
      '&:focus-visible': { outline: '2px solid', outlineColor: 'primary.main', outlineOffset: -2 },
    }}>
      <Box component="span" sx={{ minWidth: 0 }}>
        <Box component="span" sx={{ display: 'block', fontWeight: 700 }}>Ticket {f.ticket.folio} · {f.titular.nombre}</Box>
        <Box component="span" sx={{ display: 'block', fontSize: 14, color: 'text.secondary' }}>{f.datosFiscales ? <span style={MONO}>{f.datosFiscales.rfc}</span> : 'Faltan datos'} · pedida el {dia(f.solicitadaEn, zona)}</Box>
      </Box>
      <Box component="span" sx={{ display: 'grid', gap: 1, justifyItems: 'end', flexShrink: 0 }}>
        <span style={MONO}>{formatoMoneda(f.totalCentavos)}</span>
        <EstadoDeFactura estado={f.estado} />
      </Box>
    </ButtonBase>
  )
}

type Accion = { tipo: 'hecha'; folioFiscal: string; /** `usarAnteriores` nunca va sin su id: la API lo rechaza. */ version?: { datosFiscalesId: string; usarAnteriores?: true } } | { tipo: 'rechazar'; motivo: string } | { tipo: 'cancelada' }
const HECHO: Record<Accion['tipo'], string> = { hecha: 'marcada como hecha', rechazar: 'rechazada', cancelada: 'marcada como cancelada' }

function Detalle({ f, catalogo, onCambio }: { f: Factura; catalogo: CatalogoFiscal; onCambio: (f: Factura) => void }) {
  const clientes = useQueryClient()
  const avisar = useAviso()
  // Los renglones y la tasa del IVA son del ticket.
  const ticket = useTicket(f.ticket.id).data
  const [modo, setModo] = useState<'hecha' | 'rechazar' | null>(null)
  const [escrito, setEscrito] = useState('')
  const [falta, setFalta] = useState<string | null>(null)
  const [deOtra, setDeOtra] = useState(false)
  // Los datos que vio quien hace la factura ante el SAT: los de cuando la abrió, aunque la lista se vuelva a leer mientras tanto.
  const [idVisto, setIdVisto] = useState(f.datosFiscales?.id)
  if (!idVisto && f.datosFiscales?.id) setIdVisto(f.datosFiscales.id)
  const [versiones, setVersiones] = useState<Versiones | null>(null)
  // Aquí, y no solo en la ficha: quien ya no factura o está en baja también puede tener una pendiente, y su ficha no deja corregirlos.
  const [corrigiendo, setCorrigiendo] = useState(false)
  const datos = useGuardarDatosFiscales(f.titular.id, (ficha) => {
    setIdVisto(ficha.datosFiscales[0]?.id)
    setCorrigiendo(false)
    avisar('Datos de facturación guardados')
  })
  const params = { params: { path: { id: f.id } } }
  const poner = (x: Factura) => {
    // En las listas ya leídas cambia de una vez; las que se filtran por estado se vuelven a leer.
    clientes.setQueriesData<Lista>({ queryKey: CLAVE }, (l) => l && { ...l, items: l.items.map((y) => (y.id === x.id ? x : y)) })
    void clientes.invalidateQueries({ queryKey: CLAVE })
    void clientes.invalidateQueries({ queryKey: ['ticket', f.ticket.id] })
    setModo(null)
    setVersiones(null)
    onCambio(x)
    // El botón que tenía el foco ya no está.
    setTimeout(() => document.getElementById('factura-titulo')?.focus(), 0)
  }
  const accion = useMutation({
    networkMode: 'always',
    // Repetir la misma acción devuelve la factura como quedó: si se pierde la respuesta, basta con volver a pulsar.
    mutationFn: (a: Accion) => exigir(a.tipo === 'hecha' ? api.POST('/api/v1/facturas/{id}/hecha', { ...params, body: { folioFiscal: a.folioFiscal, ...a.version } })
      : a.tipo === 'rechazar' ? api.POST('/api/v1/facturas/{id}/rechazar', { ...params, body: { motivo: a.motivo } }) : api.POST('/api/v1/facturas/{id}/cancelada', params)),
    onSuccess: (x, a) => { avisar(`Factura del ticket ${x.ticket.folio} ${HECHO[a.tipo]}`); poner(x) },
    onError: async (e) => {
      if (!(e instanceof ErrorDeApi)) return
      const cambio = versionesDe(e)
      if (cambio) {
        setVersiones(cambio)
        void clientes.invalidateQueries({ queryKey: CLAVE })
        for (const clave of [['ticket', f.ticket.id], ['titular', f.titular.id]]) void clientes.invalidateQueries({ queryKey: clave })
        return
      }
      // Lo que contesta la API sobre el folio se corrige en el formulario; sin respuesta, se vuelve a pulsar.
      if (e.estado > 0 && e.estado < 500) setVersiones(null)
      if (e.error.codigo !== 'FACTURA_YA_ATENDIDA') return
      const t = await exigir(api.GET('/api/v1/tickets/{id}', { params: { path: { id: f.ticket.id } } })).catch(() => null)
      if (!t?.factura) return
      setDeOtra(true)
      poner({ ...f, estado: t.factura.estado, datosFiscales: t.factura.datosFiscales, folioFiscal: t.factura.folioFiscal, motivo: t.factura.motivo })
    },
  })
  const abrir = (m: typeof modo) => { accion.reset(); setEscrito(''); setFalta(null); setDeOtra(false); setVersiones(null); setModo(m) }
  // Dos clics antes de que React repinte mandaban dos veces.
  const [candado] = useState(crearCandado)
  const mandar = (a: Accion) => { if (!candado.tomar()) return; setDeOtra(false); accion.mutate(a, { onSettled: candado.soltar }) }
  const enviar = (e: FormEvent) => {
    e.preventDefault()
    if (modo === 'hecha') {
      const folioFiscal = normalizarFolio(escrito)
      if (folioFiscal) mandar({ tipo: 'hecha', folioFiscal, ...(idVisto ? { version: { datosFiscalesId: idVisto } } : {}) })
      else setFalta('El folio fiscal lleva 32 letras y números.')
    } else if (escrito.trim()) mandar({ tipo: 'rechazar', motivo: escrito.trim() })
    else setFalta('Escribe por qué se rechaza.')
  }
  const conVersion = (cual: 'anteriores' | 'vigentes') => {
    const folioFiscal = normalizarFolio(escrito)
    if (!versiones || !folioFiscal) return
    if (cual === 'vigentes') setIdVisto(versiones.vigentes.id)
    mandar({ tipo: 'hecha', folioFiscal, version: { datosFiscalesId: versiones[cual].id, ...(cual === 'anteriores' ? { usarAnteriores: true } : {}) } })
  }
  const error = accion.error && !deOtra ? mensajeDe(accion.error) : null
  // Con el formulario abierto, lo que contesta la API es de ese campo; sin respuesta, no.
  const delCampo = falta ?? (modo && accion.error instanceof ErrorDeApi && accion.error.estado > 0 && accion.error.estado < 500 && accion.error.error.codigo !== 'DATOS_FISCALES_REQUERIDOS' ? error : null)
  const linea = (k: string, v: string, fuerte = false) => <Box sx={{ display: 'flex', justifyContent: 'space-between', gap: 2, fontWeight: fuerte ? 700 : undefined }}><span>{k}</span><span style={MONO}>{v}</span></Box>
  const BOTON = { minHeight: { xs: 44, md: 36 } } as const
  const BOTONES = { display: 'flex', flexDirection: { xs: 'column', md: 'row' }, gap: 3 } as const
  return (
    <Box component="section" aria-labelledby="factura-titulo" sx={{ ...CAJA, p: { xs: 4, md: 4 }, display: 'grid', gridTemplateColumns: 'minmax(0, 1fr)', gap: 3 }}>
      <Box sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 2 }}>
        <Typography id="factura-titulo" tabIndex={-1} variant="h2" component="h2" sx={{ fontSize: 18, fontWeight: 700, outline: 'none' }}>Factura del ticket {f.ticket.folio}</Typography>
        <EstadoDeFactura estado={f.estado} />
      </Box>
      {deOtra && <Typography role="alert" sx={{ fontWeight: 600 }}>Otra persona ya la atendió. Así quedó.</Typography>}
      {f.datosFiscales ? !versiones && <DatosEnPares datos={f.datosFiscales} catalogo={catalogo} /> : (
        <AvisoFiscal tono="rojo" titulo="Faltan los datos de facturación">Sin ellos no se puede marcar como hecha.</AvisoFiscal>
      )}
      {f.estado === 'pendiente' && !modo && (
        <Button variant={f.datosFiscales ? 'text' : 'outlined'} onClick={() => { datos.reset(f.datosFiscales); setCorrigiendo(true) }} sx={{ minHeight: { xs: 44, md: 36 }, justifySelf: { md: 'start' }, ml: { md: f.datosFiscales ? -4 : 0 } }}>{f.datosFiscales ? 'Corregir datos' : 'Agregar datos'}</Button>
      )}
      {corrigiendo && <DialogoFacturacion nota="Se usarán en todas sus facturas pendientes." catalogo={catalogo} inicial={f.datosFiscales && paraEditar(f.datosFiscales)} guardando={datos.isPending} error={datos.error} onGuardar={(d) => { if (!datos.isPending) datos.mutate(d) }} onCerrar={() => setCorrigiendo(false)} />}
      <Box sx={{ borderTop: 1, borderColor: 'hairline', pt: 2, display: 'grid', gap: 1 }}>
        {ticket?.renglones.map((r, i) => <div key={i}>{textoDeRenglon(r)}</div>)}
        {linea('Subtotal', formatoMoneda(f.subtotalCentavos))}
        {linea(ticket?.ivaBp ? `IVA ${ticket.ivaBp / 100} %` : 'IVA', formatoMoneda(f.ivaCentavos))}
        {linea('Total', formatoMoneda(f.totalCentavos), true)}
        <Box sx={{ color: 'text.secondary' }}>Pagó {enQue(f.ticket.metodo)}</Box>
      </Box>
      {f.folioFiscal && <Box sx={{ display: 'grid', gridTemplateColumns: 'minmax(96px, auto) minmax(0, 1fr)', columnGap: 4 }}><Box sx={{ color: 'text.secondary' }}>Folio fiscal</Box><Box sx={{ ...MONO, whiteSpace: 'normal', overflowWrap: 'anywhere' }}>{f.folioFiscal}</Box></Box>}
      {f.motivo && <Box sx={{ overflowWrap: 'anywhere' }}><Box component="span" sx={{ color: 'text.secondary' }}>Motivo del rechazo:</Box> {f.motivo}</Box>}
      {f.estado === 'cancelada' && <div>{f.folioFiscal ? 'Se anuló el ticket y ya se canceló ante el SAT.' : 'Se anuló el ticket antes de hacer la factura.'}</div>}

      {f.estado === 'pendiente' && !modo && (
        <Box sx={BOTONES}>
          {f.datosFiscales && <Button variant="contained" onClick={() => abrir('hecha')} sx={BOTON}>Marcar hecha</Button>}
          <Button variant="outlined" color="error" onClick={() => abrir('rechazar')} sx={BOTON}>Rechazar</Button>
        </Box>
      )}
      {f.estado === 'pendiente' && versiones && (
        <DatosQueCambiaron versiones={versiones} catalogo={catalogo} guardando={accion.isPending} error={accion.error && !versionesDe(accion.error) ? error : null} onElegir={conVersion} onVolver={() => { setIdVisto(versiones.vigentes.id); abrir(null) }} />
      )}
      {f.estado === 'pendiente' && modo && !versiones && (
        <Box component="form" noValidate onSubmit={enviar} onKeyDown={(e) => { if (e.key === 'Escape' && !accion.isPending) abrir(null) }} sx={{ borderTop: 1, borderColor: 'hairline', pt: 3, display: 'grid', gridTemplateColumns: 'minmax(0, 1fr)', gap: 3 }}>
          <Campo key={modo} autoFocus etiqueta={modo === 'hecha' ? 'Folio fiscal de la factura' : 'Motivo del rechazo (obligatorio)'} value={escrito} error={!!delCampo}
            helperText={delCampo ?? (modo === 'hecha' ? 'Viene en la factura: 32 letras y números, con guiones.' : undefined)}
            onChange={(e) => { setEscrito(e.target.value); setFalta(null); if (accion.error) accion.reset() }}
            slotProps={{ htmlInput: modo === 'hecha' ? { style: { fontFamily: MONO.fontFamily }, autoComplete: 'off', autoCorrect: 'off', spellCheck: false } : { maxLength: 300 } }} />
          {modo === 'rechazar' && <AvisoFiscal tono="azul">El cobro no cambia. Avísale a la persona: corrige sus datos y, para otra factura, hay que anular y cobrar de nuevo.</AvisoFiscal>}
          {error && !delCampo && <Typography role="alert" color="error">{error}</Typography>}
          <Box sx={BOTONES}>
            <Button type="submit" variant="contained" color={modo === 'hecha' ? 'primary' : 'error'} loading={accion.isPending} sx={BOTON}>{modo === 'hecha' ? 'Guardar como hecha' : 'Rechazar la factura'}</Button>
            <Button variant="outlined" disabled={accion.isPending} onClick={() => abrir(null)} sx={BOTON}>Volver</Button>
          </Box>
        </Box>
      )}
      {f.estado === 'por_cancelar' && (
        <>
          <Box role="note" sx={{ border: 1, borderLeft: 4, borderColor: 'error.main', borderRadius: 1, px: 3, py: 2 }}><strong>El ticket {f.ticket.folio} se anuló.</strong> Cancela esta factura ante el SAT y luego márcala aquí.</Box>
          {error && <Typography role="alert" color="error">{error}</Typography>}
          <Box sx={BOTONES}><Button variant="contained" loading={accion.isPending} onClick={() => mandar({ tipo: 'cancelada' })} sx={BOTON}>Ya la cancelé</Button></Box>
        </>
      )}
    </Box>
  )
}
