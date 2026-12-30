// Maqueta de la SPEC 053: abrir el corte, contar, retiro y confirmación. No es código de la app: el frontend implementa lo que dice
// spec/053-corte-por-denominacion.md. La pone en la app de hoy `_servir.mjs`.
import Box from '@mui/material/Box'
import Button from '@mui/material/Button'
import CircularProgress from '@mui/material/CircularProgress'
import Dialog from '@mui/material/Dialog'
import DialogActions from '@mui/material/DialogActions'
import DialogContent from '@mui/material/DialogContent'
import Typography from '@mui/material/Typography'
import useMediaQuery from '@mui/material/useMediaQuery'
import { useEffect, useRef, useState } from 'react'
import { Link as RouterLink, useNavigate, useSearchParams } from 'react-router-dom'
import { ErrorDeAccion } from '/src/componentes/AccionDirecta.tsx'
import { useAviso } from '/src/componentes/Avisos.tsx'
import { BarraDeAccion } from '/src/componentes/BarraDeAccion.tsx'
import { Campo } from '/src/componentes/Campo.tsx'
import { CampoMonto } from '/src/componentes/CampoMonto.tsx'
import { Cargando } from '/src/componentes/Estados.tsx'
import { Panel } from '/src/componentes/Panel.tsx'
import { Ruta } from '/src/componentes/Ruta.tsx'
import { Tecla } from '/src/componentes/Tecla.tsx'
import { pieDeFormulario, TituloDeDialogo, useDialogoCompleto } from '/src/componentes/TituloDeDialogo.tsx'
import { formatoFecha, formatoFechaConDia, formatoHora, formatoMoneda } from '/src/lib/formato.ts'
import { useAnchoMinimo } from '/src/lib/medidas.ts'
import { useConfiguracion } from '/src/rutas/configuracion/datos.ts'
import { filasDelFlujo } from '/src/rutas/corte/CapturaDelCierre.tsx'
import { esperadoDe } from '/src/rutas/corte/cierre.ts'
import { useCerrarDia, useCierreDia } from '/src/rutas/corte/datos.ts'
import { MONO } from '/src/rutas/corte/Etiquetas.tsx'
import { Flujo } from '/src/rutas/corte/Flujo.tsx'
import { NUM, TABLA, TOTAL } from '/src/rutas/corte/reporte/piezas.tsx'
import { fuentes } from '/src/tema/tokens.ts'
import { BILLETES, cara, Casilla, Desglose, Diferencia, enLista, MONEDAS, n, nombreDe, nota, Renglon, siguienteDe, suma, TODAS } from './_Comun053.jsx'

const LARGO_NOMBRE = 80
const LARGO_OBS = 300
const titulo2 = { fontSize: 15, fontWeight: 700 }
const gris = { fontFamily: fuentes.ui, color: 'text.secondary' }

// El conteo se guarda en la pestaña mientras se captura: salir a registrar un gasto, recargar o perder la red no lo borra.
const claveBorrador = (privadaId, dia) => `corte:${privadaId}:${dia}`
const leerBorrador = (k) => { try { return JSON.parse(sessionStorage.getItem(k)) } catch { return null } }

/** `/corte` con el día abierto, en lugar de `CapturaDelCierre`: el esperado y la puerta a contar. */
export function PanelDiaAbierto({ d, privada, privadaId, admin }) {
  const sinCaptura = d.requiereSaldoInicial && !admin
  const bloqueo = d.ajustePendiente
  const borrador = leerBorrador(claveBorrador(privadaId, d.fecha))
  return (
    <>
      {d.requiereSaldoInicial && (
        <Box role="note" sx={{ ...nota, mb: 3 }}>
          {admin
            ? <Typography><b>Primer cierre de {privada}.</b> No hay un cierre anterior del que arrastrar el saldo: al contar, captura una sola vez el efectivo con el que arrancó la caja.</Typography>
            : <Typography><b>Primer cierre de {privada}:</b> lo hace un administrador, porque hay que capturar el saldo inicial.</Typography>}
        </Box>
      )}
      <Flujo filas={filasDelFlujo(d, null).map((f) => (f.clave === 'saldoInicial' && d.requiereSaldoInicial ? { ...f, monto: null, sub: 'Se captura al contar.' } : f))} />
      {bloqueo && (
        <Box role="note" id="bloqueo" sx={{ ...nota, mb: 3 }}>
          <Typography sx={{ fontWeight: 700 }}>No se puede cerrar este día todavía.</Typography>
          <Typography>El ajuste de saldo del cierre del {formatoFechaConDia(bloqueo.cierreFecha)} espera la autorización de un administrador.</Typography>
        </Box>
      )}
      {!sinCaptura && (
        <Box sx={{ display: 'flex', justifyContent: 'flex-end', alignItems: 'center', gap: 3, flexWrap: 'wrap', borderTop: 1, borderColor: 'hairline', pt: 3 }}>
          <Typography variant="body2" sx={{ color: 'text.secondary', flex: '1 1 200px' }}>
            {borrador ? `Tienes un conteo sin terminar de las ${borrador.hora}.` : 'Se cuentan los billetes y las monedas de la caja.'}
          </Typography>
          <Button component={RouterLink} to={`/corte/contar?dia=${d.fecha}`} variant="contained" disabled={!!bloqueo} sx={{ minHeight: 44, width: { xs: 1, sm: 'auto' } }}>
            {borrador ? 'Seguir contando' : 'Contar y cerrar el día'}
          </Button>
        </Box>
      )}
    </>
  )
}

/** Billetes o monedas: denominación | piezas | importe, con su subtotal. */
function Grupo({ titulo, lista, des, onCambio, faltan, conTeclado, enfocar }) {
  const id = `grupo-${lista[0]}`
  return (
    <Box role="group" aria-labelledby={id} sx={{ minWidth: 0 }}>
      <Typography id={id} variant="subtitle2" component="h2" sx={{ mb: 1 }}>{titulo}</Typography>
      {lista.map((d) => {
        const falta = faltan && des[d] === ''
        return (
          <Box key={d} sx={{ display: 'grid', gridTemplateColumns: '64px 76px minmax(0, 1fr)', columnGap: 2, alignItems: 'center', minHeight: 50 }}>
            <Typography aria-hidden="true" sx={{ ...MONO, fontSize: 16, fontWeight: 600 }}>{cara(d)}</Typography>
            <Casilla id={`c-${d}`} nombre={nombreDe(d)} valor={des[d]} onCambio={(v) => onCambio(d, v)} error={falta} describe={falta ? 'faltan' : undefined} conTeclado={conTeclado} autoFocus={enfocar && d === lista[0]} />
            <Typography sx={{ ...MONO, textAlign: 'right', whiteSpace: 'nowrap', fontSize: 14, color: n(des[d]) ? 'text.primary' : 'text.secondary' }}>{des[d] === '' ? '—' : formatoMoneda(n(des[d]) * d)}</Typography>
          </Box>
        )
      })}
      <Box sx={{ display: 'flex', justifyContent: 'space-between', gap: 2, borderTop: 1, borderColor: 'hairline', mt: 1, pt: 1.5 }}>
        <Typography variant="body2" sx={{ color: 'text.secondary' }}>Total en {titulo.toLowerCase()}</Typography>
        <Typography sx={{ ...MONO, fontWeight: 600, whiteSpace: 'nowrap', fontSize: 14 }}>{formatoMoneda(suma(des, lista))}</Typography>
      </Box>
    </Box>
  )
}

/** Teclado propio, solo táctil y de 744 px en adelante: el del iPad tapa media pantalla. No le quita el foco a la casilla. */
function Teclado() {
  const [activo, setActivo] = useState(false)
  useEffect(() => {
    const ver = () => setActivo(!!document.activeElement?.matches?.('[data-cuenta]'))
    ver()
    document.addEventListener('focusin', ver)
    document.addEventListener('focusout', ver)
    return () => { document.removeEventListener('focusin', ver); document.removeEventListener('focusout', ver) }
  }, [])
  const pulsar = (k) => {
    const el = document.activeElement
    if (!el?.matches?.('[data-cuenta]')) return
    if (k === 'siguiente') { const s = siguienteDe(el); if (s) s.focus(); else el.blur(); return }
    const fresco = el.dataset.fresco === '1' // recién enfocada: la primera tecla reemplaza lo que había
    el.dataset.fresco = ''
    const v = k === 'borrar' ? (fresco ? '' : el.value.slice(0, -1)) : (fresco ? '' : el.value) + k
    Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set.call(el, v)
    el.dispatchEvent(new Event('input', { bubbles: true }))
  }
  const tecla = (k, texto) => {
    const palabra = texto.length > 1
    return (
      <Button key={k} variant="outlined" tabIndex={-1} aria-disabled={!activo || undefined}
        onPointerDown={(e) => e.preventDefault()} onMouseDown={(e) => e.preventDefault()} onClick={() => pulsar(k)}
        sx={{ height: 52, minWidth: 0, px: 1, ...(palabra ? { fontSize: 15 } : { ...MONO, fontSize: 22 }), ...(k === 'siguiente' ? {} : { color: 'text.primary', borderColor: 'inputBorder' }) }}>
        {texto}
      </Button>
    )
  }
  return (
    <Box role="group" aria-label="Teclado para contar" sx={{ display: 'grid', gridTemplateColumns: 'repeat(3, minmax(0, 1fr))', gap: 2 }}>
      {['1', '2', '3', '4', '5', '6', '7', '8', '9'].map((k) => tecla(k, k))}
      {tecla('borrar', 'Borrar')}
      {tecla('0', '0')}
      {tecla('siguiente', 'Siguiente')}
    </Box>
  )
}

/** «Retiro para corte»: opcional y cerrado por omisión. Un renglón por cada denominación contada, con su tope a la vista. */
function Retiro({ contado, r, setR, errores, listo, conTeclado }) {
  const contadas = TODAS.filter((d) => n(contado[d]) > 0 || n(r?.des[d]) > 0)
  const poner = (d, v) => setR({ ...r, des: { ...r.des, [d]: v } })
  const abrir = () => { setR({ nombre: '', des: {} }); setTimeout(() => document.querySelector('input[id^="r-"]')?.focus()) }
  const titulo = <Typography variant="h2" component="h2" sx={titulo2}>Retiro para corte <Box component="span" sx={{ fontWeight: 400, color: 'text.secondary' }}>(opcional)</Box></Typography>
  if (!r) {
    return (
      <Panel aria-label="Retiro para corte">
        <Box sx={{ display: 'flex', alignItems: 'center', gap: 3, flexWrap: 'wrap' }}>
          <Box sx={{ flex: '1 1 240px' }}>
            {titulo}
            <Typography id="ayuda-retiro" variant="body2" sx={{ color: 'text.secondary' }}>Solo si alguien se lleva efectivo ahora. {listo ? 'Si no, déjalo así.' : 'Primero termina de contar.'}</Typography>
          </Box>
          <Button variant="outlined" aria-disabled={!listo || undefined} aria-describedby="ayuda-retiro" onClick={() => { if (listo) abrir() }}
            sx={{ minHeight: 44, ...(listo ? {} : { color: 'text.disabled', borderColor: 'action.disabledBackground', cursor: 'default' }) }}>
            Agregar retiro
          </Button>
        </Box>
      </Panel>
    )
  }
  const sale = suma(r.des)
  const algunoPasa = contadas.some((d) => n(r.des[d]) > n(contado[d]))
  return (
    <Panel aria-label="Retiro para corte">
      <Box sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 2, mb: 1 }}>
        {titulo}
        <Button variant="text" onClick={() => setR(null)} sx={{ minHeight: 44 }}>Quitar retiro</Button>
      </Box>
      <Typography variant="body2" sx={{ color: 'text.secondary', mb: 2 }}>Escribe cuántas piezas salen. Las que dejes vacías se quedan en la caja.</Typography>
      <Box component="table" aria-label="Qué sale y qué queda" sx={{ ...TABLA, '& th, & td': { ...TABLA['& th, & td'], px: { xs: 0.5, md: 1.5 }, py: 0.75 }, '& thead th': { ...TABLA['& thead th'], textAlign: 'right' }, '& thead th:first-of-type': { textAlign: 'left' } }}>
        <thead><tr><th scope="col">Pieza</th><th scope="col">Hay</th><th scope="col">Sale</th><td /><th scope="col">Queda</th></tr></thead>
        <tbody>
          {contadas.map((d) => {
            const hay = n(contado[d])
            const pasa = n(r.des[d]) > hay
            return (
              <tr key={d}>
                <Box component="th" scope="row" sx={{ ...MONO, fontSize: 16, '&&': { fontWeight: 600 } }}>{cara(d)}</Box>
                <Box component="td" sx={{ ...NUM, fontSize: 15 }}>{hay}</Box>
                <td>
                  <Box sx={{ display: 'flex', justifyContent: 'flex-end' }}>
                    <Casilla id={`r-${d}`} nombre={`Salen, ${nombreDe(d).toLowerCase()}, de ${hay} que hay`} valor={r.des[d] ?? ''} onCambio={(v) => poner(d, v)} error={pasa} describe={pasa ? `r-${d}-error` : undefined} conTeclado={conTeclado} ancho={72} />
                  </Box>
                </td>
                <Box component="td" sx={{ width: { xs: 56, md: 72 } }}>
                  <Button variant="text" aria-label={`Todas, ${hay} ${nombreDe(d).toLowerCase()}`} onClick={() => poner(d, String(hay))} sx={{ minHeight: 44, px: { xs: 1, md: 2 }, minWidth: 44, whiteSpace: 'nowrap' }}>Todas</Button>
                </Box>
                <Box component="td" sx={{ ...NUM, fontSize: 15, minWidth: { xs: 0, md: 84 }, ...(pasa ? { fontFamily: 'inherit', color: 'error.main', fontWeight: 600 } : {}) }}>
                  {pasa ? <span id={`r-${d}-error`} role="alert">Solo hay {hay}</span> : hay - n(r.des[d])}
                </Box>
              </tr>
            )
          })}
          <Box component="tr" sx={TOTAL}>
            <th scope="row">Total</th>
            <Box component="td" sx={NUM}><Box component="span" sx={{ display: { xs: 'none', md: 'inline' } }}>{formatoMoneda(suma(contado))}</Box></Box>
            <Box component="td" sx={NUM}>{formatoMoneda(sale)}</Box>
            <td />
            <Box component="td" sx={NUM}>{algunoPasa ? '—' : formatoMoneda(suma(contado) - sale)}</Box>
          </Box>
        </tbody>
      </Box>
      {errores.retiro && <Typography role="alert" sx={{ color: 'error.main', mt: 2 }}>{errores.retiro}</Typography>}
      <Box sx={{ mt: 3 }}>
        <Campo
          id="retiro-nombre" etiqueta="Nombre de quien lo recibe" placeholder="Nombre y apellido" autoComplete="off" value={r.nombre}
          onChange={(e) => setR({ ...r, nombre: e.target.value.slice(0, LARGO_NOMBRE) })} error={!!errores.nombre} helperText={errores.nombre ?? 'Queda en el corte.'}
          slotProps={{ htmlInput: { maxLength: LARGO_NOMBRE } }} sx={{ '& .MuiOutlinedInput-root': { minHeight: 44 } }}
        />
      </Box>
    </Panel>
  )
}

/** `/corte/contar?dia=`: contar, retiro opcional y observaciones, con la cuenta al lado. */
export function ContarLaCaja({ sesion }) {
  const config = useConfiguracion()
  const [params] = useSearchParams()
  const hoy = config.data?.hoy
  const dia = (sesion.usuario.rol !== 'cajero' && params.get('dia')) || hoy || ''
  const privadaId = sesion.privadaActiva?.id
  const cierre = useCierreDia(dia, privadaId, !!hoy)
  if (!cierre.data) return <Cargando />
  return <Captura key={dia} d={cierre.data} refrescar={() => cierre.refetch()} privadaId={privadaId} zona={config.data.zonaHoraria} />
}

function Captura({ d, refrescar, privadaId, zona }) {
  const ir = useNavigate()
  const avisar = useAviso()
  const cerrar = useCerrarDia(privadaId)
  const clave = claveBorrador(privadaId, d.fecha)
  const [b] = useState(() => leerBorrador(clave))
  const [inicial, setInicial] = useState(b?.inicial ?? null)
  const [des, setDes] = useState(b?.des ?? Object.fromEntries(TODAS.map((x) => [x, ''])))
  const [r, setR] = useState(b?.r ?? null)
  const [obs, setObs] = useState(b?.obs ?? '')
  const [errores, setErrores] = useState({})
  const [revisando, setRevisando] = useState(false)
  const [falla, setFalla] = useState(null)
  const terminado = useRef(false)
  const dosColumnas = useAnchoMinimo(744)
  const conTeclado = useMediaQuery('(pointer: coarse)', { noSsr: true }) && dosColumnas

  const faltan = TODAS.filter((x) => des[x] === '')
  const listo = faltan.length === 0
  const empezo = faltan.length < TODAS.length
  const contado = suma(des)
  const esperado = d.requiereSaldoInicial && inicial === null ? null : esperadoDe(d, inicial)
  const sale = suma(r?.des)
  const saldo = contado - sale
  const hayRetiro = !!r && sale > 0
  const quePasa = r ? TODAS.find((x) => n(r.des[x]) > n(des[x])) : undefined
  const difiere = listo && esperado !== null && contado !== esperado

  useEffect(() => {
    if (!terminado.current && empezo) sessionStorage.setItem(clave, JSON.stringify({ inicial, des, r, obs, hora: formatoHora(new Date(), zona) }))
  }, [clave, empezo, inicial, des, r, obs, zona])

  const limpiar = (...ks) => setErrores((e) => ({ ...e, ...Object.fromEntries(ks.map((k) => [k, undefined])) }))
  const contar = (x, v) => { setDes((y) => ({ ...y, [x]: v })); limpiar('obs') }

  const revisar = () => {
    const e = {}
    let foco = null
    const mal = (k, texto, id) => { e[k] = texto; foco ??= id }
    if (d.requiereSaldoInicial && inicial === null) mal('inicial', 'Escribe el saldo inicial de la caja.', 'cierre-saldo-inicial')
    if (!listo) mal('faltan', 'Faltan', `c-${faltan[0]}`)
    if (quePasa) foco ??= `r-${quePasa}`
    if (r && r.nombre.trim() && sale === 0) mal('retiro', 'Escribe cuántas piezas salen o quita el retiro.', `r-${TODAS.find((x) => n(des[x]) > 0)}`)
    if (hayRetiro && !r.nombre.trim()) mal('nombre', 'Escribe el nombre de quien lo recibe.', 'retiro-nombre')
    if (difiere && !obs.trim()) mal('obs', 'Escribe observaciones: el efectivo contado no coincide con el esperado.', 'cierre-observaciones')
    setErrores(e)
    if (foco) { document.getElementById(foco)?.focus(); return }
    setFalla(null)
    setRevisando(true)
  }

  const confirmar = async () => {
    try {
      const x = await cerrar.mutateAsync({
        fecha: d.fecha, esperadoCentavos: esperado, contadoCentavos: contado, retiroBancoCentavos: hayRetiro ? sale : 0, contadoDesglose: des,
        ...(hayRetiro ? { retiroDesglose: r.des, retiroRecibe: r.nombre.trim() } : {}), ...(obs.trim() ? { observaciones: obs.trim() } : {}),
        ...(d.requiereSaldoInicial ? { saldoInicialCentavos: inicial } : {}),
      })
      terminado.current = true
      sessionStorage.removeItem(clave)
      avisar(`Día ${formatoFecha(d.fecha)} cerrado. Saldo a continuar: ${formatoMoneda(x.cierre.saldoAContinuarCentavos)}.`)
      ir(`/corte?dia=${d.fecha}`, { replace: true })
    } catch (err) {
      if (err?.error?.codigo !== 'DIA_CERRADO') { setFalla(err); return }
      terminado.current = true
      sessionStorage.removeItem(clave)
      ir(`/corte?dia=${d.fecha}`, { replace: true, state: { otroCerro: { contado } } })
      await refrescar()
    }
  }

  const boton = <Button variant="contained" onClick={revisar} sx={{ minHeight: 44, width: 1 }}>Revisar cierre</Button>
  const cuenta = (
    <Box component="dl" sx={{ m: 0 }}>
      <Renglon etiqueta="Esperado en caja">{esperado === null ? '—' : formatoMoneda(esperado)}</Renglon>
      <Renglon etiqueta="Contado">{empezo ? formatoMoneda(contado) : '—'}</Renglon>
      <Renglon etiqueta="Diferencia" vivo>{listo ? <Diferencia contado={contado} esperado={esperado} /> : <Box component="span" sx={gris}>{empezo ? `${faltan.length} sin contar` : '—'}</Box>}</Renglon>
      {r && <Renglon op="−" etiqueta="Retiro para corte">{formatoMoneda(sale)}</Renglon>}
      <Renglon etiqueta="Saldo a continuar" sub="Para mañana" fuerte>{listo && !quePasa ? formatoMoneda(saldo) : '—'}</Renglon>
    </Box>
  )

  return (
    <>
      <Ruta tramos={[{ etiqueta: 'Corte de caja', a: `/corte?dia=${d.fecha}` }, { etiqueta: 'Contar y cerrar' }]} />
      <Typography variant="h1" component="h1" sx={{ mb: 3 }}>Contar la caja · {formatoFechaConDia(d.fecha)}</Typography>
      <Box sx={{ display: 'grid', gridTemplateColumns: dosColumnas ? 'minmax(0, 1fr) 300px' : 'minmax(0, 1fr)', gap: 4, alignItems: 'start' }}>
        <Box sx={{ display: 'grid', gridTemplateColumns: 'minmax(0, 1fr)', gap: 4 }}>
          {d.requiereSaldoInicial && (
            <Panel aria-label="Saldo inicial">
              <CampoMonto
                id="cierre-saldo-inicial" etiqueta="Saldo inicial (solo en el primer cierre)" placeholder="$0.00" valor={inicial} autoFocus
                onCambio={(v) => { setInicial(v); limpiar('inicial') }} error={!!errores.inicial} sx={{ '& .MuiOutlinedInput-root': { minHeight: 44 } }}
                helperText={errores.inicial ?? 'En pesos, sin contar piezas: el efectivo que había en la caja al empezar este día.'}
              />
            </Panel>
          )}
          <Panel aria-label="Billetes y monedas">
            <Typography variant="body2" sx={{ color: 'text.secondary', mb: 2 }}>Escribe cuántas piezas hay de cada una. Cuenta todo antes de sacar un retiro.</Typography>
            <Box sx={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(min(100%, 250px), 1fr))', columnGap: 6, rowGap: 4 }}>
              <Grupo titulo="Billetes" lista={BILLETES} des={des} faltan={!!errores.faltan} conTeclado={conTeclado} enfocar={!d.requiereSaldoInicial} onCambio={contar} />
              <Grupo titulo="Monedas" lista={MONEDAS} des={des} faltan={!!errores.faltan} conTeclado={conTeclado} onCambio={contar} />
            </Box>
            {!listo && (empezo || errores.faltan) && (
              <Box sx={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 2, flexWrap: 'wrap', mt: 3, pt: 2, borderTop: 1, borderColor: 'hairline' }}>
                <Typography id="faltan" role={errores.faltan ? 'alert' : undefined} sx={{ flex: '1 1 200px', ...(errores.faltan ? { color: 'error.main' } : {}) }}>
                  {empezo ? `${faltan.length === 1 ? 'Falta' : 'Faltan'} por contar: ${enLista(faltan.map(cara))}.` : 'Cuenta los billetes y las monedas de la caja.'}
                </Typography>
                {empezo && <Button variant="outlined" onClick={() => { setDes(Object.fromEntries(TODAS.map((x) => [x, des[x] || '0']))); limpiar('faltan') }} sx={{ minHeight: 44 }}>Poner 0 en las vacías</Button>}
              </Box>
            )}
          </Panel>
          <Retiro contado={des} r={r} setR={(x) => { setR(x); limpiar('retiro', 'nombre') }} errores={errores} listo={listo} conTeclado={conTeclado} />
          <Panel aria-label="Observaciones">
            <Campo
              id="cierre-observaciones" etiqueta={difiere ? 'Observaciones (obligatorias: hay diferencia)' : 'Observaciones (obligatorias si hay diferencia)'} multiline minRows={2}
              placeholder="Qué pasó con la diferencia" value={obs} onChange={(e) => { setObs(e.target.value.slice(0, LARGO_OBS)); limpiar('obs') }}
              slotProps={{ htmlInput: { maxLength: LARGO_OBS } }} error={!!errores.obs}
              helperText={<Box component="span" sx={{ display: 'flex', justifyContent: 'space-between', gap: 2 }}><span>{errores.obs}</span><span>{obs.length}/{LARGO_OBS}</span></Box>}
            />
          </Panel>
          {!dosColumnas && <Panel aria-label="Cuenta del corte">{cuenta}</Panel>}
        </Box>
        {dosColumnas && (
          <Box sx={{ position: 'sticky', top: 0 }}>
            <Panel aria-label="Cuenta del corte">
              {cuenta}
              {conTeclado && <Box sx={{ mt: 3 }}><Teclado /></Box>}
              <Box sx={{ mt: 4 }}>{boton}</Box>
              {!conTeclado && <Typography variant="body2" sx={{ mt: 3, color: 'text.secondary' }}><Tecla>Enter</Tecla> pasa a la siguiente casilla.</Typography>}
            </Panel>
          </Box>
        )}
      </Box>
      {!dosColumnas && (
        <>
          <Box sx={{ height: 16, flexShrink: 0 }} />
          <BarraDeAccion aria-label="Contado y revisar">
            <Box sx={{ display: 'grid', gridTemplateColumns: 'minmax(0, 1fr) auto', gap: 3, alignItems: 'center' }}>
              <Box>
                <Box sx={{ fontSize: 13, color: 'text.secondary' }}>Contado</Box>
                <Box sx={{ ...MONO, fontWeight: 700, fontSize: 18 }}>{empezo ? formatoMoneda(contado) : '—'}</Box>
              </Box>
              {boton}
            </Box>
          </BarraDeAccion>
        </>
      )}
      {revisando && (
        <Confirmar d={d} inicial={inicial} des={des} r={hayRetiro ? r : null} contado={contado} esperado={esperado} saldo={saldo} obs={obs.trim()} cargando={cerrar.isPending} falla={falla} onVolver={() => setRevisando(false)} onConfirmar={() => void confirmar()} />
      )}
    </>
  )
}

/** Resumen de lo que se congela. El foco inicial va en Volver, como hoy. */
function Confirmar({ d, inicial, des, r, contado, esperado, saldo, obs, cargando, falla, onVolver, onConfirmar }) {
  const completo = useDialogoCompleto()
  const cerrar = () => { if (!cargando) onVolver() }
  const red = falla?.error?.codigo === 'SIN_CONEXION'
  const avisoRef = useRef(null)
  useEffect(() => { if (falla) avisoRef.current?.scrollIntoView({ block: 'nearest' }) }, [falla])
  return (
    <Dialog open onClose={cerrar} fullWidth fullScreen={completo} aria-labelledby="confirmar-cierre-titulo" slotProps={{ paper: { sx: completo ? undefined : { maxWidth: 860 } } }}>
      <TituloDeDialogo id="confirmar-cierre-titulo" onCerrar={cerrar}>Cerrar el día {formatoFechaConDia(d.fecha)}</TituloDeDialogo>
      <DialogContent tabIndex={0} role="region" aria-label="Resumen del cierre">
        <Typography sx={{ mb: 2 }}>Las cifras se congelan al cerrar. Lo que pase después (anulaciones, cancelaciones) se muestra aparte y se corrige con un ajuste.</Typography>
        <Box sx={{ display: 'grid', gridTemplateColumns: { xs: 'minmax(0, 1fr)', sm: 'repeat(2, minmax(0, 1fr))' }, columnGap: 8, rowGap: 4, alignItems: 'start' }}>
          <Box>
            <Box component="dl" sx={{ m: 0 }}>
              <Renglon etiqueta="Saldo inicial">{formatoMoneda(d.requiereSaldoInicial ? inicial ?? 0 : d.saldoInicial.centavos)}</Renglon>
              <Renglon op="+" etiqueta="Efectivo cobrado">{formatoMoneda(d.efectivoCobradoCentavos)}</Renglon>
              <Renglon op="−" etiqueta="Gastos en efectivo">{formatoMoneda(d.gastosEfectivoCentavos)}</Renglon>
              <Renglon op="−" etiqueta="Devoluciones en efectivo">{formatoMoneda(d.reembolsosEfectivoCentavos)}</Renglon>
              <Renglon etiqueta={<b>Esperado en caja</b>}><b>{formatoMoneda(esperado)}</b></Renglon>
              <Renglon etiqueta="Contado">{formatoMoneda(contado)}</Renglon>
              <Renglon etiqueta="Diferencia"><Diferencia contado={contado} esperado={esperado} /></Renglon>
              <Renglon op={r ? '−' : ''} etiqueta="Retiro para corte" sub={r ? `Lo recibe ${r.nombre.trim()}` : undefined}>{r ? formatoMoneda(suma(r.des)) : <Box component="span" sx={gris}>Sin retiro</Box>}</Renglon>
              <Renglon etiqueta="Saldo a continuar" fuerte>{formatoMoneda(saldo)}</Renglon>
            </Box>
            {obs && <Typography sx={{ mt: 2 }}><b>Observaciones:</b> {obs}</Typography>}
          </Box>
          <Desglose des={des} retiro={r?.des} etiqueta="Billetes y monedas" />
        </Box>
        <Box sx={{ ...nota, mt: 3 }}><Typography>Mañana arranca con <Box component="b" sx={MONO}>{formatoMoneda(saldo)}</Box> de saldo inicial.</Typography></Box>
        {falla && <Box ref={avisoRef} sx={{ mt: 3 }}><ErrorDeAccion error={falla} titulo="No se cerró el día." detalle={falla.message} noSeRepite="Tu conteo sigue aquí y el día no se cerrará dos veces." /></Box>}
      </DialogContent>
      <DialogActions sx={{ ...pieDeFormulario, pt: 3 }}>
        <Button variant="outlined" autoFocus onClick={cerrar} sx={{ gap: 2, minHeight: 44 }}>Volver <Tecla>Esc</Tecla></Button>
        <Button variant="contained" onClick={onConfirmar} disabled={cargando} sx={{ minHeight: 44 }}>
          {cargando ? <CircularProgress size={18} color="inherit" aria-label="Cerrando" /> : red ? 'Reintentar' : 'Cerrar el día'}
        </Button>
      </DialogActions>
    </Dialog>
  )
}
