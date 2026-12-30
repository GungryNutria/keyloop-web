// Maqueta de SCRUM-45 T1: reportes de Mes y de Año. No es código de la app (ver spec/reportes-mes-anio.md).
import ArrowDropDown from '@mui/icons-material/ArrowDropDown'
import ChevronLeft from '@mui/icons-material/ChevronLeft'
import ChevronRight from '@mui/icons-material/ChevronRight'
import Box from '@mui/material/Box'
import Button from '@mui/material/Button'
import IconButton from '@mui/material/IconButton'
import Link from '@mui/material/Link'
import Menu from '@mui/material/Menu'
import MenuItem from '@mui/material/MenuItem'
import Popover from '@mui/material/Popover'
import Typography from '@mui/material/Typography'
import { useQuery } from '@tanstack/react-query'
import { useState } from 'react'
import { Link as EnlaceRuta, useNavigate, useSearchParams } from 'react-router-dom'
import { api } from '/src/api/cliente.ts'
import { Cargando, ErrorConReintento, SinPermiso } from '/src/componentes/Estados.tsx'
import { MuestraDeMetodo } from '/src/componentes/graficas/rellenos.tsx'
import { MarcaEnLinea } from '/src/componentes/MarcaEnLinea.tsx'
import { Panel } from '/src/componentes/Panel.tsx'
import { formatoFecha, formatoFechaConDia, formatoMes, formatoMoneda, formatoMonedaConSigno, formatoNumero, formatoPorcentaje, mesAbreviado } from '/src/lib/formato.ts'
import { useAnchoMinimo } from '/src/lib/medidas.ts'
import { sumarMeses } from '/src/lib/meses.ts'
import { CHIP, ChipNeutro, MONO, NUM, Nota, TABLA, TOTAL } from '/src/rutas/corte/reporte/piezas.tsx'
import { mesLargo, METODO, montoNegativo } from '/src/rutas/corte/reporte/textos.ts'
import { useConfiguracion } from '/src/rutas/configuracion/datos.ts'
import { exigir } from '/src/sesion/sesion.ts'
import { colores, fuentes } from '/src/tema/tokens.ts'
import { grafica } from './_grafica.mjs'

const RAYA = '—'
const OCULTO = { position: 'absolute', width: '1px', height: '1px', overflow: 'hidden', clip: 'rect(0 0 0 0)', whiteSpace: 'nowrap' }
const CHICO = { display: 'block', fontSize: 12, lineHeight: '16px', color: 'text.secondary' }
const T = {
  mes: { nombre: 'Mes', titulo: 'Reporte del mes', enCurso: 'Mes en curso', de: (p) => formatoMes(p), largo: (p) => `${mesLargo(p)} ${p.slice(0, 4)}`, mover: (p, n) => sumarMeses(p, n), anterior: 'Mes anterior', siguiente: 'Mes siguiente', uno: 'Día', toca: 'Toca un día para abrir su reporte.', tabla: 'Día por día' },
  anio: { nombre: 'Año', titulo: 'Reporte del año', enCurso: 'Año en curso', de: (p) => p, largo: (p) => p, mover: (p, n) => String(+p + n), anterior: 'Año anterior', siguiente: 'Año siguiente', uno: 'Mes', toca: 'Toca un mes para abrir su reporte.', tabla: 'Mes por mes' },
}
const nTickets = (n) => `${formatoNumero(n)} ${n === 1 ? 'ticket' : 'tickets'}`
const nDias = (n) => `${n} ${n === 1 ? 'día' : 'días'}`
const diaCorto = (clave) => formatoFechaConDia(clave).split(' ').slice(0, 2).join(' ')

const conSigno = (c) => formatoMonedaConSigno(c).replace('-', '−')
const sinMovimiento = (f) => f.tickets === 0 && f.cobradoCentavos === 0 && f.gastosCentavos === 0 && f.devolucionesCentavos === 0 && f.cortes === 0
const oRaya = (c) => (c === null ? RAYA : formatoMoneda(c))
/** La regla de `diasSinCerrar` de la API, con lo que trae el renglón. */
const sinCerrar = (r, f) => r.tipo === 'mes' && f.cortes === 0 && f.clave !== r.hoy && (f.efectivoCentavos > 0 || f.gastosCentavos > 0)

/** Anterior, el periodo (abre la lista) y siguiente, sin el selector nativo de mes. */
function Selector({ tipo, periodo, hoy, desde, onElegir }) {
  const t = T[tipo]
  const [ancla, setAncla] = useState(null)
  const [anio, setAnio] = useState(+periodo.slice(0, 4))
  const ultimo = hoy.slice(0, periodo.length)
  const primero = desde?.slice(0, periodo.length)
  const flecha = (n, texto, Icono, si) => (
    <IconButton aria-label={si ? `${texto}: ${t.de(t.mover(periodo, n))}` : texto} aria-disabled={!si || undefined} onClick={() => si && onElegir(t.mover(periodo, n))}
      sx={{ width: 44, height: 44, border: 1, borderColor: si ? 'inputBorder' : 'hairline', borderRadius: 1, bgcolor: si ? 'background.paper' : 'transparent', color: si ? 'text.primary' : 'inputBorder', cursor: si ? 'pointer' : 'default' }}>
      <Icono aria-hidden="true" />
    </IconButton>
  )
  const elegir = (p) => { setAncla(null); onElegir(p) }
  const anios = Array.from({ length: Math.max(1, +hoy.slice(0, 4) - +(primero ?? periodo).slice(0, 4) + 1) }, (_, i) => String(+hoy.slice(0, 4) - i))
  return (
    <Box role="group" aria-label={t.nombre} sx={{ width: { xs: 1, sm: 'auto' } }}>
      <Box aria-hidden="true" sx={{ fontSize: 13, fontWeight: 600, height: 22 }}>{t.nombre}</Box>
      <Box sx={{ display: 'flex', gap: 2 }}>
        {flecha(-1, t.anterior, ChevronLeft, !primero || periodo > primero)}
        <Button variant="outlined" endIcon={<ArrowDropDown />} aria-haspopup={tipo === 'mes' ? 'dialog' : 'menu'} aria-expanded={!!ancla} aria-label={`${t.largo(periodo)}, elegir ${t.nombre.toLowerCase()}`}
          onClick={(e) => { setAnio(+periodo.slice(0, 4)); setAncla(e.currentTarget) }}
          sx={{ height: 44, flex: { xs: 1, sm: 'none' }, minWidth: { sm: tipo === 'mes' ? 200 : 120 }, bgcolor: 'background.paper', borderColor: 'inputBorder', color: 'text.primary' }}>
          {t.largo(periodo)}
        </Button>
        {flecha(1, t.siguiente, ChevronRight, periodo < ultimo)}
      </Box>
      {tipo === 'anio' ? (
        <Menu anchorEl={ancla} open={!!ancla} onClose={() => setAncla(null)}>
          {anios.map((a) => <MenuItem key={a} selected={a === periodo} onClick={() => elegir(a)} sx={{ height: 44, minWidth: 120 }}>{a}</MenuItem>)}
        </Menu>
      ) : (
        <Popover anchorEl={ancla} open={!!ancla} onClose={() => setAncla(null)} anchorOrigin={{ vertical: 'bottom', horizontal: 'left' }} slotProps={{ paper: { role: 'dialog', 'aria-label': 'Elegir mes', elevation: 8, sx: { mt: 1, p: 3, width: 300, border: 1, borderColor: 'hairline' } } }}>
          <Box sx={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', mb: 2 }}>
            <IconButton aria-label="Año anterior" disabled={!!primero && anio <= +primero.slice(0, 4)} onClick={() => setAnio(anio - 1)} sx={{ width: 44, height: 44 }}><ChevronLeft /></IconButton>
            <Box aria-live="polite" sx={{ fontWeight: 700 }}>{anio}</Box>
            <IconButton aria-label="Año siguiente" disabled={anio >= +hoy.slice(0, 4)} onClick={() => setAnio(anio + 1)} sx={{ width: 44, height: 44 }}><ChevronRight /></IconButton>
          </Box>
          <Box sx={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: 2 }}>
            {Array.from({ length: 12 }, (_, i) => `${anio}-${String(i + 1).padStart(2, '0')}`).map((m) => (
              <Button key={m} variant={m === periodo ? 'contained' : 'text'} autoFocus={m === periodo} aria-current={m === periodo || undefined} aria-label={formatoMes(m)} disabled={m > ultimo || (!!primero && m < primero)} onClick={() => elegir(m)}
                sx={{ height: 44, minWidth: 0, ...(m === periodo ? {} : { color: 'text.primary' }) }}>{mesAbreviado(m)}</Button>
            ))}
          </Box>
        </Popover>
      )}
    </Box>
  )
}

function Resumen({ r }) {
  const enLinea = useAnchoMinimo(600)
  const dev = r.resultados.reembolsos?.totalCentavos ?? 0
  const partes = [
    ['', 'Cobrado', formatoMoneda(r.formaDePago.granTotalCentavos), nTickets(r.tickets)],
    ['−', 'Gastos', formatoMoneda(-r.resultados.totalesColumna[1]), 'en efectivo'],
    ...(dev ? [['−', 'Devoluciones', formatoMoneda(-dev), '']] : []),
    ['=', 'Neto', formatoMoneda(r.resultados.granTotal).replace('-', '−'), ''],
  ]
  return (
    <Panel aria-label="Cobrado, gastos y neto">
      <Box component="dl" sx={{ m: 0, display: enLinea ? 'flex' : 'grid', gap: enLinea ? 4 : 2, justifyContent: enLinea ? 'space-between' : 'stretch' }}>
        {partes.map(([op, nombre, valor, nota], i) => {
          const neto = i === partes.length - 1
          return (
            <Box key={nombre} sx={enLinea ? { minWidth: 0 } : { display: 'flex', alignItems: 'baseline', justifyContent: 'space-between', gap: 2, ...(neto ? { borderTop: 2, borderColor: 'text.primary', pt: 2 } : {}) }}>
              <Box component="dt" sx={{ fontSize: 15, fontWeight: neto ? 700 : 400 }}>
                {op && <Box component="span" aria-hidden="true" sx={{ color: 'text.secondary', mr: 1 }}>{op}</Box>}{nombre}
                {!enLinea && nota && <Box component="span" sx={{ color: 'text.secondary', fontSize: 13 }}> · {nota}</Box>}
              </Box>
              <Box component="dd" sx={{ ...MONO, m: 0, fontSize: enLinea ? 24 : neto ? 22 : 18, fontWeight: neto ? 700 : 500, whiteSpace: 'nowrap', lineHeight: 1.3 }}>
                {valor}
                {enLinea && nota && <Box component="span" sx={{ ...CHICO, fontSize: 13, fontWeight: 400, fontFamily: fuentes.ui }}>{nota}</Box>}
              </Box>
            </Box>
          )
        })}
      </Box>
    </Panel>
  )
}

function FilaDeMetodo({ a, b, c, total }) {
  return (
    <Box component="li" sx={{ py: 2, borderBottom: 1, borderColor: 'hairline', ...(total ? { borderTop: 2, borderTopColor: 'text.primary', fontWeight: 700 } : {}) }}>
      <Box sx={{ display: 'flex', justifyContent: 'space-between', gap: 2 }}><span>{a}</span><Box component="span" sx={{ ...MONO, fontSize: 15 }}>{b}</Box></Box>
      {c && <Box sx={{ ...CHICO, fontSize: 13, fontWeight: 400 }}>{c}</Box>}
    </Box>
  )
}

function PorMetodo({ r }) {
  const ancha = useAnchoMinimo(600)
  const pct = (m) => formatoPorcentaje(r.formaDePago.segmentos.find((s) => s.metodo === m).porcentajeDecimas)
  const dev = r.resultados.reembolsos
  const porMetodo = dev?.porMetodo.filter((x) => x.centavos) ?? []
  const nombre = (m) => (m === 'en_linea' ? <MarcaEnLinea /> : METODO[m])
  const [cobrado, gastos] = r.resultados.totalesColumna
  const nota = 'Todos los gastos son en efectivo.'
  if (!ancha) {
    return (
      <Panel titulo="Por forma de pago">
        <Box component="ul" aria-label="Por forma de pago" sx={{ listStyle: 'none', m: 0, p: 0 }}>
          {r.resultados.filas.map((f) => <FilaDeMetodo key={f.etiqueta} a={nombre(f.etiqueta)} b={formatoMoneda(f.valores[0])} c={[pct(f.etiqueta), ...(f.valores[1] ? [`gastos ${montoNegativo(f.valores[1])}`, `neto ${formatoMoneda(f.total)}`] : [])].join(' · ')} />)}
          <FilaDeMetodo a="Total cobrado" b={formatoMoneda(cobrado)} total />
          {dev && <FilaDeMetodo a="− Devoluciones" b={montoNegativo(dev.totalCentavos)} c={porMetodo.map((x) => `${METODO[x.metodo]} ${montoNegativo(x.centavos)}`).join(' · ')} />}
        </Box>
        <Nota>{nota}</Nota>
      </Panel>
    )
  }
  return (
    <Panel titulo="Por forma de pago" idTitulo="por-metodo">
      <Box component="table" aria-labelledby="por-metodo" sx={{ ...TABLA, '& th, & td': { ...TABLA['& th, & td'], px: 1 } }}>
        <thead><tr>{['Método', 'Cobrado', '%', 'Gastos', 'Neto'].map((k, i) => <Box component="th" key={k} scope="col" sx={{ textAlign: i ? 'right' : 'left' }}>{k}</Box>)}</tr></thead>
        <tbody>
          {r.resultados.filas.map((f) => (
            <tr key={f.etiqueta}>
              <th scope="row">{nombre(f.etiqueta)}</th>
              <Box component="td" sx={NUM}>{formatoMoneda(f.valores[0])}</Box>
              <Box component="td" sx={NUM}>{pct(f.etiqueta)}</Box>
              <Box component="td" sx={NUM}>{f.etiqueta === 'efectivo' ? montoNegativo(f.valores[1]) : RAYA}</Box>
              <Box component="td" sx={NUM}>{formatoMoneda(f.total)}</Box>
            </tr>
          ))}
          {dev && (
            <tr>
              <th scope="row">− Devoluciones</th>
              {[0, 1, 2].map((i) => <Box component="td" key={i} sx={NUM}>{RAYA}</Box>)}
              <Box component="td" sx={NUM}>{montoNegativo(dev.totalCentavos)}{porMetodo.map((x) => <Box key={x.metodo} component="span" sx={{ ...CHICO, whiteSpace: 'normal' }}>{METODO[x.metodo]} <Box component="span" sx={{ whiteSpace: 'nowrap' }}>{montoNegativo(x.centavos)}</Box></Box>)}</Box>
            </tr>
          )}
          <Box component="tr" sx={TOTAL}>
            <th scope="row">Total</th>
            <Box component="td" sx={NUM}>{formatoMoneda(cobrado)}</Box>
            <Box component="td" sx={NUM}>{formatoPorcentaje(cobrado ? 1000 : null)}</Box>
            <Box component="td" sx={NUM}>{montoNegativo(gastos)}</Box>
            <Box component="td" sx={NUM}>{formatoMoneda(r.resultados.granTotal)}</Box>
          </Box>
        </tbody>
      </Box>
      <Nota>{nota}</Nota>
    </Panel>
  )
}

/** Tres cifras sueltas, sin operadores ni total: no son una cuenta. */
function Cortes({ r }) {
  const c = r.cortes
  const pares = [['Retiros para corte', c.retiroCentavos], ['Faltantes', c.faltantesCentavos], ['Sobrantes', c.sobrantesCentavos]]
  return (
    <Panel titulo="Cortes de caja">
      <Box component="dl" sx={{ m: 0 }}>
        {pares.map(([k, v]) => (
          <Box key={k} sx={{ display: 'flex', justifyContent: 'space-between', gap: 2, py: 1.25, borderBottom: 1, borderColor: 'hairline' }}>
            <dt>{k}</dt><Box component="dd" sx={{ ...MONO, fontSize: 15, m: 0 }}>{oRaya(v)}</Box>
          </Box>
        ))}
      </Box>
      <Typography variant="body2" sx={{ mt: 3 }}>
        {c.diasCerrados === 0 ? 'Sin días cerrados: no hay retiros ni diferencias que mostrar.' : `Lo que se guardó al cerrar ${c.diasCerrados === 1 ? 'un día' : `${c.diasCerrados} días`}.`}
      </Typography>
      {c.diasSinCerrar > 0 && <Typography variant="body2" sx={{ mt: 2 }}><b>{nDias(c.diasSinCerrar)} sin cerrar</b>. Lo cobrado y los gastos sí están sumados.</Typography>}
      {c.diasConCambios > 0 && <Typography variant="body2" sx={{ mt: 2 }}><b>{nDias(c.diasConCambios)} con cambios después del cierre</b>: {conSigno(c.efectoPosteriorCentavos)} en efectivo. El neto ya los incluye; el retiro y las diferencias siguen como se guardaron.</Typography>}
      {c.diasCerrados > 0 && <Nota>Un retiro puede llevar efectivo de {r.tipo === 'mes' ? 'meses' : 'años'} anteriores: no se resta del neto.</Nota>}
    </Panel>
  )
}

function Grafica({ r }) {
  const ancha = useAnchoMinimo(600)
  if (r.formaDePago.granTotalCentavos === 0) return null
  const mes = r.tipo === 'mes'
  const mayor = r.filas.reduce((a, b) => (b.cobradoCentavos > a.cobradoCentavos ? b : a))
  const titulo = `Cobrado por ${mes ? 'día' : 'mes'} y forma de pago`
  return (
    <Panel titulo={titulo}>
      <Box sx={{ display: 'flex', flexWrap: 'wrap', columnGap: 5, rowGap: 1, mb: 2, fontSize: 14 }}>
        <Box component="span" sx={{ color: 'text.secondary' }}>De abajo hacia arriba:</Box>
        {r.metodos.map((m) => <span key={m}><MuestraDeMetodo clave={m} />{METODO[m]}</span>)}
        {mes && <span><Box component="span" aria-hidden="true" sx={{ display: 'inline-block', width: 11, height: 11, mr: 1, bgcolor: colores.paper, outline: `1px solid ${colores.hairline}` }} />Domingo</span>}
      </Box>
      <div dangerouslySetInnerHTML={{ __html: grafica(r, { ancho: ancha ? 1040 : 326, alto: ancha ? 230 : 190, nombre: `${titulo}. Los montos están en la lista ${T[r.tipo].tabla.toLowerCase()}.` }) }} />
      <Nota>{mes ? 'Día' : 'Mes'} con más cobro: {mes ? formatoFechaConDia(mayor.clave) : formatoMes(mayor.clave)}, {formatoMoneda(mayor.cobradoCentavos)}.</Nota>
    </Panel>
  )
}

const destino = (r, clave) => (r.tipo === 'mes' ? `/reportes/dia?fecha=${clave}` : `/reportes/mes?mes=${clave}`)
const nombreDeFila = (r, clave) => (r.tipo === 'mes' ? diaCorto(clave) : mesLargo(clave))
const nombreCompleto = (r, clave) => (r.tipo === 'mes' ? `${formatoFechaConDia(clave)}, ver el día` : `${mesLargo(clave)} ${clave.slice(0, 4)}, ver el mes`)

/** Los de antes de `datosDesde` se juntan en un renglón. */
function separar(r) {
  const limite = r.datosDesde ? r.datosDesde.slice(0, r.filas[0].clave.length) : ''
  const antes = r.filas.filter((f) => f.clave < limite)
  const n = antes.length
  const texto = !n ? null : r.tipo === 'anio' ? (n === 1 ? mesLargo(antes[0].clave) : `${mesLargo(antes[0].clave)} a ${mesLargo(antes[n - 1].clave).toLowerCase()}`) : n === 1 ? diaCorto(antes[0].clave) : `1 al ${n}`
  return { antes: texto, filas: r.filas.slice(n) }
}

function TablaDeFilas({ r }) {
  const ir = useNavigate()
  const mes = r.tipo === 'mes'
  const { antes, filas } = separar(r)
  const dev = !!r.resultados.reembolsos
  const columnas = ['Cobrado', 'Gastos', ...(dev ? ['Devoluciones'] : []), 'Neto', 'Tickets']
  const cifras = (f) => [formatoMoneda(f.cobradoCentavos), montoNegativo(f.gastosCentavos), ...(dev ? [montoNegativo(f.devolucionesCentavos)] : []), formatoMoneda(f.netoCentavos).replace('-', '−'), formatoNumero(f.tickets)]
  const total = { cobradoCentavos: r.formaDePago.granTotalCentavos, gastosCentavos: -r.resultados.totalesColumna[1], devolucionesCentavos: -(r.resultados.reembolsos?.totalCentavos ?? 0), netoCentavos: r.resultados.granTotal, tickets: r.tickets }
  const CORTE = mes ? { pl: '32px !important', width: 140 } : NUM
  const corte = (f) => (!mes ? f.cortes : f.cortes ? 'Cerrado' : sinCerrar(r, f) ? <ChipNeutro>Sin cerrar</ChipNeutro> : f.clave === r.hoy ? 'En curso' : RAYA)
  return (
    <Box component="table" aria-labelledby="filas" sx={{ ...TABLA, '& th, & td': { ...TABLA['& th, & td'], py: 0, height: 44 }, '& thead th': { ...TABLA['& thead th'], bgcolor: 'background.paper' } }}>
      <Box component="thead" sx={{ position: 'sticky', top: { xs: '-16px', sm: '-24px' }, zIndex: 1, boxShadow: `0 1px 0 ${colores.hairline}` }}>
        <tr>
          <th scope="col" style={{ textAlign: 'left' }}>{T[r.tipo].uno}</th>
          {columnas.map((k) => <th key={k} scope="col" style={{ textAlign: 'right' }}>{k}</th>)}
          <Box component="th" scope="col" sx={mes ? { ...CORTE, textAlign: 'left' } : { textAlign: 'right' }}>{mes ? 'Corte' : 'Días cerrados'}</Box>
        </tr>
      </Box>
      <tbody>
        {antes && (
          <Box component="tr" sx={{ '& > *': { color: 'text.secondary' } }}>
            <th scope="row">{antes}</th>
            {columnas.map((k) => <Box component="td" key={k} sx={NUM}>{RAYA}</Box>)}
            <Box component="td" sx={CORTE}>{RAYA}</Box>
          </Box>
        )}
        {filas.map((f) => {
          const nada = sinMovimiento(f)
          return (
            <Box component="tr" key={f.clave} aria-current={f.clave === r.hoy.slice(0, f.clave.length) ? 'date' : undefined} onClick={(e) => { if (!e.target.closest('a')) ir(destino(r, f.clave)) }}
              sx={{ cursor: 'pointer', '&:hover': { bgcolor: colores.railText }, ...(nada ? { '& > td': { color: 'text.secondary' } } : {}) }}>
              <th scope="row">
                <Link component={EnlaceRuta} to={destino(r, f.clave)} aria-label={nombreCompleto(r, f.clave)} sx={{ display: 'flex', alignItems: 'center', minHeight: 44, minWidth: 56 }}>{nombreDeFila(r, f.clave)}</Link>
              </th>
              {/* El cero va en gris: lo que hubo resalta. */}
              {cifras(f).map((v, i) => <Box component="td" key={columnas[i]} sx={{ ...NUM, ...(columnas[i] === 'Neto' && !nada ? { fontWeight: 700 } : v === '$0.00' ? { color: 'text.secondary' } : {}) }}>{nada ? RAYA : v}</Box>)}
              <Box component="td" sx={CORTE}>{nada ? RAYA : corte(f)}</Box>
            </Box>
          )
        })}
        <Box component="tr" sx={TOTAL}>
          <th scope="row">Total</th>
          {cifras(total).map((v, i) => <Box component="td" key={columnas[i]} sx={NUM}>{v}</Box>)}
          <Box component="td" sx={CORTE}>{r.cortes.diasCerrados}{mes && (r.cortes.diasCerrados === 1 ? ' cerrado' : ' cerrados')}</Box>
        </Box>
      </tbody>
    </Box>
  )
}

const REJILLA = { display: 'grid', gridTemplateColumns: { xs: 'minmax(0, 1fr) auto auto 16px', sm: 'minmax(0, 1fr) 150px 150px 20px' }, columnGap: 2, alignItems: 'baseline' }

/** Por debajo de `md`: día (o mes), Cobrado y Neto; debajo, solo lo que hubo. */
function ListaDeFilas({ r }) {
  const { antes, filas } = separar(r)
  const mes = r.tipo === 'mes'
  const ancha = useAnchoMinimo(600)
  // Cada dato entero: «−» y su monto nunca quedan en renglones distintos.
  const enteras = (l) => l.map((x, i) => <span key={x}>{i > 0 && ' · '}<Box component="span" sx={{ whiteSpace: 'nowrap' }}>{x}</Box></span>)
  const ANCHO = { xs: mes ? 92 : 104, sm: 0 }
  const cifra = (nombre, v, extra) => <Box component="span" sx={{ ...MONO, fontSize: { xs: 13, sm: 14 }, textAlign: 'right', whiteSpace: 'nowrap', minWidth: ANCHO, ...extra }}><Box component="span" sx={OCULTO}>{nombre} </Box>{v}</Box>
  return (
    <>
      <Box aria-hidden="true" sx={{ ...REJILLA, position: 'sticky', top: { xs: '-16px', sm: '-24px' }, zIndex: 1, bgcolor: 'background.paper', borderBottom: 1, borderColor: 'inputBorder', py: 2, fontSize: 13, fontWeight: 600 }}>
        <span>{T[r.tipo].uno}</span><Box sx={{ textAlign: 'right', minWidth: ANCHO }}>Cobrado</Box><Box sx={{ textAlign: 'right', minWidth: ANCHO }}>Neto</Box><span />
      </Box>
      <Box component="ul" aria-labelledby="filas" sx={{ listStyle: 'none', m: 0, p: 0 }}>
        {antes && <Box component="li" sx={{ ...REJILLA, position: 'relative', minHeight: 44, alignContent: 'center', borderBottom: 1, borderColor: 'hairline', color: 'text.secondary' }}><span>{antes}</span>{cifra('Cobrado', RAYA)}{cifra('Neto', RAYA)}<span /></Box>}
        {filas.map((f) => {
          const nada = sinMovimiento(f)
          const datos = nada ? [] : [nTickets(f.tickets), f.gastosCentavos && `gastos ${montoNegativo(f.gastosCentavos)}`, f.devolucionesCentavos && `devoluciones ${montoNegativo(f.devolucionesCentavos)}`, !mes && `${nDias(f.cortes)} ${f.cortes === 1 ? 'cerrado' : 'cerrados'}`].filter(Boolean)
          const marcas = [sinCerrar(r, f) && 'Sin cerrar', mes && f.clave === r.hoy && !f.cortes && 'En curso'].filter(Boolean)
          return (
            <Box component="li" key={f.clave} sx={{ borderBottom: 1, borderColor: 'hairline' }}>
              <Box component={EnlaceRuta} to={destino(r, f.clave)} sx={{ ...REJILLA, position: 'relative', minHeight: 44, alignContent: 'center', py: nada ? 0 : 2, color: nada ? 'text.secondary' : 'text.primary', textDecoration: 'none', '&:hover': { bgcolor: colores.railText } }}>
                <Box component="span" sx={{ color: 'primary.dark', textDecoration: 'underline', textUnderlineOffset: 2 }}>{mes || ancha ? nombreDeFila(r, f.clave) : mesAbreviado(f.clave)}</Box>
                {cifra('Cobrado', nada ? RAYA : formatoMoneda(f.cobradoCentavos))}
                {cifra('Neto', nada ? RAYA : formatoMoneda(f.netoCentavos).replace('-', '−'), { fontWeight: nada ? 400 : 700 })}
                <ChevronRight aria-hidden="true" sx={{ fontSize: 18, color: 'text.secondary', alignSelf: 'center' }} />
                {datos.length > 0 && <Box component="span" sx={{ gridColumn: '1 / 4', fontSize: 13, color: 'text.secondary', mt: 1 }}>{enteras(datos)}</Box>}
                {marcas.length > 0 && <Box component="span" sx={{ gridColumn: '1 / 4', fontSize: 13, fontWeight: 600, mt: 0.5 }}>{enteras(marcas)}</Box>}
              </Box>
            </Box>
          )
        })}
      </Box>
      <Box sx={{ ...REJILLA, position: 'relative', borderTop: 2, borderColor: 'text.primary', pt: 2, fontWeight: 700 }}>
        <span>Total</span>{cifra('Cobrado', formatoMoneda(r.formaDePago.granTotalCentavos))}{cifra('Neto', formatoMoneda(r.resultados.granTotal).replace('-', '−'))}<span />
      </Box>
    </>
  )
}

function Filas({ r }) {
  const tabla = useAnchoMinimo(1024)
  const t = T[r.tipo]
  return (
    <Panel titulo={t.tabla} idTitulo="filas">
      <Typography variant="body2" sx={{ mt: -2, mb: 2 }}>{t.toca}</Typography>
      {tabla ? <TablaDeFilas r={r} /> : <ListaDeFilas r={r} />}
      <Nota>Estas cifras se calculan al momento. «—» es que no hubo movimientos.</Nota>
    </Panel>
  )
}

function Estado({ r }) {
  return (
    <>
      <Typography component="div" sx={{ color: 'text.secondary', display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: 1 }}>
        {r.privada.nombre} · 1 {r.tipo === 'mes' ? '' : 'ene '}al {formatoFecha(r.hasta)}
        {r.enCurso && <Box component="span" sx={{ ...CHIP, color: colores.rail, bgcolor: colores.railText }}>{T[r.tipo].enCurso}</Box>}
        {r.cortes.diasSinCerrar > 0 && <ChipNeutro>{nDias(r.cortes.diasSinCerrar)} sin cerrar</ChipNeutro>}
      </Typography>
      {r.datosDesde > r.desde && <Typography variant="body2" sx={{ mt: 0.5, color: 'text.secondary' }}>Datos registrados desde el {formatoFecha(r.datosDesde)}; no incluye lo anterior.</Typography>}
    </>
  )
}

function SinDatos({ r, onElegir }) {
  const t = T[r.tipo]
  const primero = r.datosDesde?.slice(0, r.periodo.length)
  return (
    <Box sx={{ maxWidth: 480, mt: 4, p: 5, bgcolor: 'background.paper', border: 1, borderColor: 'hairline', borderRadius: 1.5 }}>
      <Typography variant="subtitle2" sx={{ color: 'primary.main', mb: 2 }}>Sin datos</Typography>
      <Typography>No hay movimientos en {t.de(r.periodo)}.</Typography>
      {r.datosDesde && r.hasta < r.datosDesde && (
        <>
          <Typography sx={{ mt: 1, color: 'text.secondary' }}>Los datos de {r.privada.nombre} empiezan el {formatoFecha(r.datosDesde)}.</Typography>
          <Button variant="outlined" onClick={() => onElegir(primero)} sx={{ mt: 3, height: 44 }}>Ver {t.de(primero)}</Button>
        </>
      )}
    </Box>
  )
}

export function ReporteDePeriodo({ sesion, tipo }) {
  const t = T[tipo]
  const permitido = sesion.usuario.rol !== 'cajero'
  const config = useConfiguracion()
  const [params, setParams] = useSearchParams()
  const hoy = config.data?.hoy
  const actual = hoy?.slice(0, tipo === 'mes' ? 7 : 4)
  const pedido = params.get(tipo) ?? actual
  const consulta = useQuery({ queryKey: ['reporte-periodo', tipo, pedido, sesion.privadaActiva?.id], enabled: permitido && !!pedido, retry: false, queryFn: () => exigir(api.GET(`/api/v1/reportes/${tipo}`, { params: { query: { [tipo]: pedido } } })) })
  if (!permitido) return <SinPermiso pantalla={t.titulo} quien="del supervisor y el administrador" rol={sesion.usuario.rol} />
  if (!hoy) return <Cargando />
  const elegir = (p) => setParams({ [tipo]: p }, { replace: true, flushSync: true })
  const rechazo = consulta.error?.estado === 422 || consulta.error?.estado === 400
  const r = consulta.data
  const vacio = r && r.filas.every(sinMovimiento)
  return (
    <>
      <Typography variant="h1" component="h1">{t.titulo}{rechazo ? '' : ` · ${t.de(pedido)}`}</Typography>
      {r && !vacio && <Estado r={r} />}
      <Box sx={{ display: 'flex', flexWrap: 'wrap', alignItems: 'flex-end', gap: 3, mt: 3 }}>
        <Selector tipo={tipo} periodo={rechazo ? actual : pedido} hoy={hoy} desde={r?.datosDesde ?? window.MAQUETA?.datosDesde} onElegir={elegir} />
        <Button variant="contained" disabled={!r || vacio} sx={{ height: 44 }}>Descargar PDF</Button>
      </Box>
      {consulta.isPending && <Cargando filas={8} />}
      {rechazo && (
        <Box role="alert" sx={{ mt: 4, maxWidth: 480 }}>
          <Typography>{consulta.error.message}</Typography>
          <Button variant="outlined" onClick={() => elegir(actual)} sx={{ mt: 2, height: 44 }}>Ver {t.de(actual)}</Button>
        </Box>
      )}
      {consulta.isError && !rechazo && <Box sx={{ mt: 4, '& button': { height: 44 } }}><ErrorConReintento error={consulta.error} onReintentar={() => void consulta.refetch()} /></Box>}
      {vacio && <SinDatos r={r} onElegir={elegir} />}
      {r && !vacio && (
        <Box sx={{ display: 'grid', gridTemplateColumns: 'minmax(0, 1fr)', gap: 4, mt: 4 }}>
          <Resumen r={r} />
          <Box sx={{ display: 'grid', gridTemplateColumns: 'minmax(0, 1fr)', '@media (min-width: 1180px)': { gridTemplateColumns: 'minmax(0, 1.8fr) minmax(0, 1fr)' }, gap: 4, alignItems: 'start' }}>
            <PorMetodo r={r} />
            <Cortes r={r} />
          </Box>
          <Grafica r={r} />
          <Filas r={r} />
        </Box>
      )}
    </>
  )
}
