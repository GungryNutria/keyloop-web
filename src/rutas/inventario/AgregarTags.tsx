import CheckCircleIcon from '@mui/icons-material/CheckCircleOutlined'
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
import { useEffect, useRef, useState, type FormEvent, type Ref } from 'react'
import { Link as EnlaceRuta } from 'react-router-dom'
import { api } from '../../api/cliente'
import { ErrorDeApi } from '../../api/errores'
import { BotonDirecto, ErrorDeAccion } from '../../componentes/AccionDirecta'
import { useAviso } from '../../componentes/Avisos'
import { Campo } from '../../componentes/Campo'
import { Cargando, ErrorConReintento } from '../../componentes/Estados'
import { Panel } from '../../componentes/Panel'
import { Ruta } from '../../componentes/Ruta'
import { esSinConexion, useAccionDirecta } from '../../lib/accionDirecta'
import { crearCandado } from '../../lib/candado'
import { useBajoSm } from '../../lib/medidas'
import { exigir } from '../../sesion/sesion'
import { cobranza } from '../../tema/tokens'
import { mensajeDe } from '../configuracion/datos'
import { leerBloques, useBloques, useCrearBloque, useReleerInventario } from './datos'
import { MONO, PIE_DE_DIALOGO, Recuadro, Subtitulo, TarjetaDatos } from './piezas'
import { useEnfocar } from './useEnfocar'
import { botonDeAgregar, diaDe, erroresDeBloque, miles, nTags, registrados, type Bloque, type ErroresDeBloque, type Revision } from './textos'

const soloDigitos = (s: string) => s.replace(/\D/g, '')

/** Spec 041 (frames 05 a 08): agregar un bloque de TAGs con revisión, y deshacerlo. */
export function AgregarTags() {
  const bloques = useBloques()
  return (
    <>
      <Ruta tramos={[{ etiqueta: 'Inventario', a: '/inventario' }, { etiqueta: 'Agregar TAGs' }]} />
      <Typography variant="h1" component="h1" sx={{ mb: 2 }}>Agregar TAGs</Typography>
      {/* El formulario espera a saber cuál sigue: así llega puesto y seleccionado. */}
      {bloques.data ? <Contenido items={bloques.data.items} siguiente={bloques.data.siguienteNumero} />
        : bloques.isError ? <ErrorConReintento error={bloques.error} onReintentar={() => void bloques.refetch()} /> : <Cargando />}
    </>
  )
}

function Contenido({ items, siguiente }: { items: Bloque[]; siguiente: string | null }) {
  const releerInventario = useReleerInventario()
  const crear = useCrearBloque()
  /** `null`: el que sigue del último bloque. */
  const [escrito, setEscrito] = useState<string | null>(null)
  const [cantidad, setCantidad] = useState('')
  const [errores, setErrores] = useState<ErroresDeBloque>({})
  const [revision, setRevision] = useState<Revision | null>(null)
  const [cambio, setCambio] = useState(false)
  const [revisando, setRevisando] = useState(false)
  const [rechazo, setRechazo] = useState<string | null>(null)
  const [hecho, setHecho] = useState<{ bloque: Bloque; enUso: number } | null>(null)
  const [porDeshacer, setPorDeshacer] = useState<Bloque | null>(null)
  const [candado] = useState(crearCandado)
  /** Cambiar un campo descarta la revisión que venía en camino. */
  const vuelta = useRef(0)
  const tituloRevision = useRef<HTMLHeadingElement>(null)
  const resultado = useRef<HTMLDivElement>(null)
  const primero = escrito ?? siguiente ?? ''

  useEffect(() => { if (revision) tituloRevision.current?.focus() }, [revision])
  useEffect(() => { if (hecho) resultado.current?.focus() }, [hecho])
  const enfocar = useEnfocar()

  const cerrarRevision = () => { vuelta.current++; setRevisando(false); setRevision(null); setCambio(false); setErrores({}); setRechazo(null); crear.reset() }
  const pedirRevision = async (porCambio: boolean) => {
    const esta = ++vuelta.current
    setRevisando(true)
    setRechazo(null)
    try {
      const r = await exigir(api.POST('/api/v1/inventario/bloques/vista-previa', { body: { primero, cantidad: Number(cantidad) } }))
      if (esta !== vuelta.current) return
      setCambio(porCambio)
      setRevision(r)
      setHecho(null)
    } catch (e) {
      if (esta !== vuelta.current) return
      setRevision(null)
      setRechazo(mensajeDe(e as Error))
    } finally {
      if (esta === vuelta.current) setRevisando(false)
    }
  }
  const revisar = (e: FormEvent) => {
    e.preventDefault()
    if (revisando || crear.isPending) return
    const mal = erroresDeBloque(primero, cantidad)
    setErrores(mal)
    if (mal.primero || mal.cantidad) { enfocar(mal.primero ? 'bloque-primero' : 'bloque-cantidad'); return }
    crear.reset()
    void pedirRevision(false)
  }
  const agregar = () => {
    if (!revision || !candado.tomar()) return
    crear.mutate({ primero: revision.primero, cantidad: revision.cantidad, nuevosEsperados: revision.nuevos }, {
      onSuccess: (bloque) => {
        candado.soltar()
        cerrarRevision()
        setEscrito(null)
        setCantidad('')
        setHecho({ bloque, enUso: revision.enUsoSinRegistrar })
        void releerInventario()
      },
      onError: (e) => {
        candado.soltar()
        if (!(e instanceof ErrorDeApi) || (e.error.codigo !== 'BLOQUE_CAMBIO' && e.error.codigo !== 'BLOQUE_SIN_NUEVOS')) return
        crear.reset()
        void releerInventario()
        void pedirRevision(true)
      },
    })
  }

  return (
    <>
      {hecho && <Resultado ref={resultado} {...hecho} onDeshacer={() => setPorDeshacer(items.find((b) => b.id === hecho.bloque.id) ?? hecho.bloque)} />}
      <Panel aria-label="Qué TAGs se agregan">
        <Box component="form" noValidate onSubmit={revisar} sx={{ display: 'flex', flexDirection: { xs: 'column', sm: 'row' }, alignItems: { xs: 'stretch', sm: 'flex-start' }, gap: 3, '& input': MONO }}>
          <Box sx={{ width: { sm: 320 } }}>
            {/* Un número de más no se corta: sería el de otro bloque. */}
            <Campo etiqueta="Primer número (8 dígitos)" id="bloque-primero" autoFocus value={primero} autoComplete="off" disabled={crear.isPending} slotProps={{ htmlInput: { inputMode: 'numeric' } }} onFocus={(e) => e.target.select()}
              onChange={(e) => { const n = soloDigitos(e.target.value); if (n.length <= 8) { setEscrito(n); cerrarRevision() } }}
              error={!!errores.primero} helperText={errores.primero ?? (siguiente && primero === siguiente ? 'Sigue del último bloque. Cámbialo si no es el tuyo.' : undefined)} />
          </Box>
          <Box sx={{ width: { sm: 160 } }}>
            <Campo etiqueta="Cuántos TAGs" id="bloque-cantidad" value={cantidad} autoComplete="off" disabled={crear.isPending} slotProps={{ htmlInput: { inputMode: 'numeric' } }}
              onChange={(e) => { const n = soloDigitos(e.target.value); if (n.length <= 4) { setCantidad(n); cerrarRevision() } }} error={!!errores.cantidad} helperText={errores.cantidad ?? 'De 1 a 1,000'} />
          </Box>
          <Button type="submit" variant={revision ? 'outlined' : 'contained'} disabled={revisando || crear.isPending} sx={{ mt: { sm: '21px' }, minHeight: { xs: 48, md: 36 } }}>{revisando ? 'Revisando…' : 'Revisar'}</Button>
        </Box>
        {rechazo && <Typography role="alert" color="error" sx={{ mt: 2 }}>{rechazo}</Typography>}
      </Panel>

      {revision && (
        <Box component="section" aria-labelledby="revision-titulo" sx={{ mt: 3, p: 4, bgcolor: 'background.paper', border: 2, borderColor: 'primary.main', borderRadius: 1.5, display: 'grid', gridTemplateColumns: 'minmax(0, 1fr)', gap: 2 }}>
          {cambio && <Typography role="alert" color="error" sx={{ fontWeight: 700 }}>El inventario cambió. Revisa de nuevo.</Typography>}
          <Typography ref={tituloRevision} id="revision-titulo" tabIndex={-1} variant="h2" component="h2" sx={{ fontSize: 17, fontWeight: 700, '&:focus': { outline: 'none' } }}>Del <span style={MONO}>{revision.primero}</span> al <span style={MONO}>{revision.ultimo}</span></Typography>
          <LoQuePasa r={revision} />
          {!!crear.error && <ErrorDeAccion error={crear.error} titulo="No se agregaron." detalle={mensajeDe(crear.error)} noSeRepite="No se agregarán dos veces." />}
          <Box sx={{ display: 'flex', flexDirection: { xs: 'column-reverse', sm: 'row' }, justifyContent: 'flex-end', gap: 3, mt: 1, '& .MuiButton-root': { minHeight: { xs: 48, md: 36 } } }}>
            <Button variant="outlined" onClick={() => { cerrarRevision(); enfocar('bloque-primero') }} disabled={crear.isPending}>Volver</Button>
            <BotonDirecto enviando={crear.isPending} textoEnviando="Agregando…" enDuda={esSinConexion(crear.error)} disabled={revisando} onClick={agregar}>{botonDeAgregar(revision)}</BotonDirecto>
          </Box>
        </Box>
      )}

      {items.length > 0 && <Subtitulo id="bloques-agregados">Bloques agregados</Subtitulo>}
      {items.length > 0 && <ListaDeBloques items={items} onDeshacer={setPorDeshacer} />}
      {porDeshacer && (
        <Deshacer b={porDeshacer} onCerrar={() => setPorDeshacer(null)}
          onHecho={() => { if (hecho?.bloque.id === porDeshacer.id) setHecho(null); setPorDeshacer(null); enfocar('bloques-agregados') }} />
      )}
    </>
  )
}

function LoQuePasa({ r }: { r: Revision }) {
  const [unNuevo, unoEnUso, unRegistrado] = [r.nuevos === 1, r.enUsoSinRegistrar === 1, r.yaRegistrados === 1]
  return (
    <>
      {r.nuevos > 0 && <Typography><strong>{miles(r.nuevos)} {unNuevo ? 'nuevo' : 'nuevos'}.</strong> {unNuevo ? 'Queda Libre.' : 'Quedan Libres.'}</Typography>}
      {/* Los tiene alguien y faltaban en el inventario: se registran, pero no se venden. */}
      {r.enUsoSinRegistrar > 0 && <Typography><strong>{miles(r.enUsoSinRegistrar)} ya {unoEnUso ? 'lo' : 'los'} tiene alguien.</strong> {unoEnUso ? 'Queda' : 'Quedan'} En uso; no se {unoEnUso ? 'puede' : 'pueden'} vender.</Typography>}
      {r.yaRegistrados > 0 && <Typography><strong>{miles(r.yaRegistrados)} ya {unRegistrado ? 'estaba registrado' : 'estaban registrados'}.</strong> No {unRegistrado ? 'cambia' : 'cambian'}: <span style={MONO}>{registrados(r)}</span></Typography>}
      {r.nuevos > 0 && <Recuadro titulo={unNuevo ? 'Confirma que lo tienes en la caja' : 'Confirma que los tienes en la caja'}>Compara el primer y el último número con tus TAGs.</Recuadro>}
    </>
  )
}

function Resultado({ ref, bloque, enUso, onDeshacer }: { ref: Ref<HTMLDivElement>; bloque: Bloque; enUso: number; onDeshacer: () => void }) {
  const n = bloque.agregados
  return (
    <Box ref={ref} role="status" tabIndex={-1} sx={{ bgcolor: cobranza.ok.bg, border: 1, borderColor: cobranza.ok.ink, borderRadius: 1.5, px: 4, py: 3, mb: 3, display: 'flex', flexDirection: { xs: 'column', md: 'row' }, justifyContent: 'space-between', alignItems: { xs: 'stretch', md: 'center' }, gap: 3, '&:focus': { outline: 'none' } }}>
      <Box>
        <Box sx={{ display: 'flex', alignItems: 'center', gap: 1.5, fontWeight: 700, color: cobranza.ok.ink }}><CheckCircleIcon aria-hidden="true" sx={{ fontSize: 20 }} />{n > 0 ? `Se ${n === 1 ? 'agregó' : 'agregaron'} ${nTags(n)}` : `Se ${enUso === 1 ? 'registró' : 'registraron'} ${nTags(enUso)} en uso`}</Box>
        <div>Del <span style={MONO}>{bloque.primero}</span> al <span style={MONO}>{bloque.ultimo}</span>.{n > 0 && (n === 1 ? ' Ya se puede vender.' : ' Ya se pueden vender.')}</div>
      </Box>
      <Box sx={{ display: 'flex', gap: 2, '& .MuiButton-root': { bgcolor: 'background.paper', flex: { xs: 1, md: 'none' }, minHeight: { xs: 44, md: 36 } } }}>
        {bloque.porQuitar > 0 && <Button variant="outlined" onClick={onDeshacer}>Deshacer</Button>}
        <Button component={EnlaceRuta} to="/inventario" variant="outlined">Ver inventario</Button>
      </Box>
    </Box>
  )
}

const OCULTO = { position: 'absolute', width: '1px', height: '1px', overflow: 'hidden', clip: 'rect(0 0 0 0)' } as const

function ListaDeBloques({ items, onDeshacer }: { items: Bloque[]; onDeshacer: (b: Bloque) => void }) {
  const movil = useBajoSm()
  const rango = (b: Bloque) => <Box component="span" sx={{ ...MONO, whiteSpace: 'nowrap' }}>{b.primero} a {b.ultimo}</Box>
  const accion = (b: Bloque) => (b.porQuitar > 0 ? <Button variant="text" aria-label={`Deshacer el bloque ${b.primero} a ${b.ultimo}`} onClick={() => onDeshacer(b)} sx={{ minHeight: { xs: 44, md: 32 } }}>Deshacer</Button>
    : b.deshechoEn ? <Box component="span" sx={{ color: 'text.secondary' }}>Deshecho: se {b.quitados === 1 ? 'quitó' : 'quitaron'} {miles(b.quitados)}</Box> : null)
  if (movil) {
    return (
      <Box component="ul" aria-labelledby="bloques-agregados" sx={{ listStyle: 'none', m: 0, p: 0, display: 'grid', gridTemplateColumns: 'minmax(0, 1fr)', gap: 2 }}>
        {items.map((b) => (
          <TarjetaDatos key={b.id} titulo={rango(b)} pares={[['TAGs', miles(b.agregados)], ['Agregó', [b.por?.nombre, diaDe(b.en)].filter(Boolean).join(' · ')]]}>
            {accion(b) && <Box sx={{ display: 'flex', justifyContent: 'flex-end', mt: 1 }}>{accion(b)}</Box>}
          </TarjetaDatos>
        ))}
      </Box>
    )
  }
  return (
    <Panel>
      <Table aria-labelledby="bloques-agregados">
        <TableHead><TableRow>{['Bloque', 'TAGs', 'Fecha', 'Agregó'].map((k) => <TableCell key={k}>{k}</TableCell>)}<TableCell><Box component="span" sx={OCULTO}>Acciones</Box></TableCell></TableRow></TableHead>
        <TableBody>
          {items.map((b) => (
            <TableRow key={b.id}><TableCell>{rango(b)}</TableCell><TableCell>{miles(b.agregados)}</TableCell><TableCell>{diaDe(b.en)}</TableCell><TableCell>{b.por?.nombre ?? '—'}</TableCell><TableCell align="right">{accion(b)}</TableCell></TableRow>
          ))}
        </TableBody>
      </Table>
    </Panel>
  )
}

function Deshacer({ b, onCerrar, onHecho }: { b: Bloque; onCerrar: () => void; onHecho: () => void }) {
  const avisar = useAviso()
  const releerInventario = useReleerInventario()
  const { enviar, enviando, enDuda, error } = useAccionDirecta<undefined, number>({
    enviar: async () => (await exigir(api.POST('/api/v1/inventario/bloques/{id}/deshacer', { params: { path: { id: b.id } } }))).quitados,
    releer: async (cabeceras) => { const x = (await leerBloques(cabeceras)).items.find((y) => y.id === b.id); return x?.deshechoEn && x.porQuitar === 0 ? x.quitados : null },
    yaHecha: ['BLOQUE_SIN_LIBRES'],
    alTerminar: (n) => { avisar(`Se ${n === 1 ? 'quitó' : 'quitaron'} ${nTags(n)}.`); void releerInventario(); onHecho() },
    alFallar: () => void releerInventario(),
  })
  const cerrar = () => { if (!enviando) onCerrar() }
  const uno = b.porQuitar === 1
  return (
    <Dialog open onClose={cerrar} maxWidth="xs" fullWidth aria-labelledby="deshacer-titulo">
      <DialogTitle id="deshacer-titulo" sx={{ fontWeight: 700 }}>Deshacer el bloque {b.primero} a {b.ultimo}</DialogTitle>
      <DialogContent sx={{ display: 'grid', gap: 2 }}>
        <Typography><strong>Se {uno ? 'quita' : 'quitan'} {nTags(b.porQuitar)} {uno ? 'libre' : 'libres'}.</strong> Ya no se {uno ? 'podrá' : 'podrán'} vender.</Typography>
        {b.seQuedan > 0 && <Typography><strong>{miles(b.seQuedan)} se {b.seQuedan === 1 ? 'queda' : 'quedan'} en el inventario:</strong> ya se {b.seQuedan === 1 ? 'entregó o está bloqueado' : 'entregaron o están bloqueados'}.</Typography>}
        {!!error && <ErrorDeAccion error={error} titulo="No se deshizo el bloque." detalle={mensajeDe(error)} noSeRepite="No se deshará dos veces." />}
      </DialogContent>
      <DialogActions sx={PIE_DE_DIALOGO}>
        <Button variant="outlined" autoFocus onClick={cerrar} disabled={enviando}>Volver</Button>
        <BotonDirecto color="error" enviando={enviando} textoEnviando="Deshaciendo…" enDuda={enDuda} onClick={() => enviar(undefined)}>Deshacer bloque</BotonDirecto>
      </DialogActions>
    </Dialog>
  )
}
