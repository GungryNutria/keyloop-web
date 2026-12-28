import Box from '@mui/material/Box'
import Button from '@mui/material/Button'
import Dialog from '@mui/material/Dialog'
import DialogActions from '@mui/material/DialogActions'
import DialogContent from '@mui/material/DialogContent'
import DialogTitle from '@mui/material/DialogTitle'
import Typography from '@mui/material/Typography'
import { useEffect, useState, type ReactNode } from 'react'
import { ErrorDeApi } from '../../api/errores'
import { BotonDirecto, ErrorDeAccion } from '../../componentes/AccionDirecta'
import { Campo } from '../../componentes/Campo'
import { esSinConexion } from '../../lib/accionDirecta'
import { crearCandado } from '../../lib/candado'
import { mensajeDe } from '../configuracion/datos'
import { useCrearBase, useReleerInventario, useVistaBase, type EntradaDeBase } from './datos'
import { ConNumeros, MONO, OCULTO, PIE_DE_DIALOGO, Recuadro } from './piezas'
import { miles, nTags, soloDigitos, type Bloque } from './textos'
import { enOtraPrivada, erroresDeBase, faltanEntreEllos, NO_CABEN, seGeneran, type VistaBase } from './textosBase'
import { useEnfocar } from './useEnfocar'

const DE_ENTRADA = 2000
const ESPERA_MS = 500
const SIN_TAGS: VistaBase = { registrados: 0, ultimoRegistrado: null, desdeSugerido: null, huecos: 0, rellenados: 0, siguientes: 0, primero: null, ultimo: null, yaRegistrados: 0, enOtraPrivada: 0, nuevos: 0 }
/** Al abrir, el foco va al título: en el celular, en un campo abriría el teclado. */
const enfocarAlMontar = (n: HTMLElement | null) => { n?.focus() }
const codigoDe = (e: unknown) => (e instanceof ErrorDeApi ? e.error.codigo : null)

/** Spec 049 (frames 02 a 05): cuántos generar y desde dónde, qué pasaría, y crearlo. */
export function CrearBase({ privada, onCerrar, onHecho }: { privada: string; onCerrar: () => void; onHecho: (b: Bloque, v: VistaBase) => Promise<void> }) {
  const crear = useCrearBase()
  const releerInventario = useReleerInventario()
  const enfocar = useEnfocar()
  const [candado] = useState(crearCandado)
  const [cuantos, setCuantos] = useState(String(DE_ENTRADA))
  /** `null`: el que sugiere la API. */
  const [escrito, setEscrito] = useState<string | null>(null)
  const [marcar, setMarcar] = useState(false)
  const [cambio, setCambio] = useState(false)
  const [terminando, setTerminando] = useState(false)

  // Lo primero que contestó la API sigue diciendo si hay TAGs y qué número sugerir mientras se escribe.
  const inicio = useVistaBase({ siguientes: DE_ENTRADA })
  const [pedida, setPedida] = useState<EntradaDeBase | null>({ siguientes: DE_ENTRADA })
  const vista = useVistaBase(pedida)
  const vacio = [vista, inicio].some((x) => x.data?.registrados === 0 || codigoDe(x.error) === 'INVENTARIO_VACIO')
  const sugerido = vista.data?.desdeSugerido ?? inicio.data?.desdeSugerido ?? null
  const desde = escrito ?? sugerido ?? ''

  const errores = erroresDeBase(cuantos, desde, vacio)
  const siguientes = Number(cuantos)
  // Sin tocar el número se pide sin él: la API sugiere el que sigue.
  const entrada: EntradaDeBase | null = errores.cuantos || (escrito !== null && errores.desde) ? null : { siguientes, ...(escrito?.length === 8 ? { desde: escrito } : {}) }
  const texto = JSON.stringify(entrada)
  const alDia = texto === JSON.stringify(pedida)
  useEffect(() => {
    const t = setTimeout(() => setPedida(JSON.parse(texto) as EntradaDeBase | null), ESPERA_MS)
    return () => clearTimeout(t)
  }, [texto])

  const codigo = alDia ? codigoDe(vista.error) : null
  const revisando = entrada !== null && (!alDia || vista.isFetching)
  /** Lo que contestó la API para lo que se ve escrito. */
  const v = revisando || entrada === null ? null : vista.data ?? null
  const visto = v ?? (vacio && !revisando ? SIN_TAGS : null)
  const noCaben = errores.desde === NO_CABEN || codigo === 'BLOQUE_FUERA_DE_RANGO'
  const faltaNumero = !!errores.desde && !noCaben
  const rechazo = !revisando && entrada !== null && codigo !== 'INVENTARIO_VACIO' && codigo !== 'BLOQUE_FUERA_DE_RANGO' ? vista.error : null
  const enviando = crear.isPending || terminando
  // Falta algo por escribir: el botón se deja pulsar y dice qué.
  const incompleto = entrada === null || codigo === 'INVENTARIO_VACIO'
  const libres = v?.nuevos ?? 0

  const alEscribir = (poner: (n: string) => void, tope: number) => (e: { target: { value: string } }) => {
    const n = soloDigitos(e.target.value)
    // Un número de más no se corta: sería otro.
    if (n.length > tope) return
    poner(n)
    setMarcar(false)
    setCambio(false)
    crear.reset()
  }
  const alPulsar = () => {
    if (incompleto) { setMarcar(true); enfocar(errores.cuantos ? 'base-cuantos' : 'base-desde'); return }
    if (!v || libres === 0 || !candado.tomar()) return
    // Va el número que se ve: si otro registrara un paquete, «el que sigue» ya sería otro tramo.
    crear.mutate({ siguientes: v.siguientes, ...(v.primero ? { desde: v.primero } : {}), nuevosEsperados: v.nuevos }, {
      // El diálogo se cierra con la lista ya al día.
      onSuccess: (b) => { setTerminando(true); void onHecho(b, v) },
      onError: (e) => {
        candado.soltar()
        if (codigoDe(e) !== 'INVENTARIO_CAMBIO' && codigoDe(e) !== 'BASE_SIN_NUEVOS') return
        crear.reset()
        setCambio(true)
        void vista.refetch()
        void releerInventario()
      },
    })
  }
  const cerrar = () => { if (!enviando) onCerrar() }
  const cifra = (n: number | undefined) => (revisando ? '…' : n === undefined ? '—' : miles(n))
  const generados = v && seGeneran(v)
  const erroresVisibles = { cuantos: marcar || cuantos !== '' ? errores.cuantos : undefined, desde: noCaben ? NO_CABEN : marcar ? errores.desde : undefined }
  const ayudaDesde = vacio ? 'Escribe el primer número de tu paquete.' : sugerido && desde === sugerido ? 'Sigue del último registrado. Cámbialo si tus paquetes traen otros números.' : undefined

  return (
    <Dialog open onClose={cerrar} maxWidth="sm" fullWidth aria-labelledby="base-titulo">
      <DialogTitle ref={enfocarAlMontar} id="base-titulo" tabIndex={-1} sx={{ fontWeight: 700, overflowWrap: 'anywhere', '&:focus': { outline: 'none' } }}>Crear inventario base de {privada}</DialogTitle>
      <DialogContent sx={{ display: 'grid', gridTemplateColumns: 'minmax(0, 1fr)', gap: 3 }}>
        <Box sx={{ display: 'grid', gridTemplateColumns: { xs: 'minmax(0, 1fr)', sm: '180px minmax(0, 1fr)' }, gap: 3, '& input': MONO }}>
          <Campo etiqueta="Cuántos generar" id="base-cuantos" value={cuantos} autoComplete="off" disabled={enviando} slotProps={{ htmlInput: { inputMode: 'numeric' } }} onChange={alEscribir(setCuantos, 5)}
            error={!!erroresVisibles.cuantos} helperText={erroresVisibles.cuantos ?? 'De 0 a 10,000'} />
          <Campo etiqueta="Desde qué número (8 dígitos)" id="base-desde" value={desde} autoComplete="off" disabled={enviando} slotProps={{ htmlInput: { inputMode: 'numeric' } }} onChange={alEscribir(setEscrito, 8)}
            error={!!erroresVisibles.desde} helperText={erroresVisibles.desde ?? ayudaDesde} />
        </Box>
        {cambio && <Typography role="alert" color="error" sx={{ fontWeight: 700 }}>El inventario cambió. Revisa de nuevo.</Typography>}
        {rechazo ? (
          <Box>
            <Typography role="alert" color="error">{mensajeDe(rechazo)}</Typography>
            {codigo !== 'BASE_DEMASIADO_GRANDE' && <Button variant="outlined" onClick={() => void vista.refetch()} sx={{ mt: 2, minHeight: { xs: 44, md: 36 } }}>Reintentar</Button>}
          </Box>
        ) : (
          <Box component="dl" aria-label="Qué va a pasar" aria-busy={revisando} sx={{ m: 0 }}>
            <Renglon etiqueta="Ya registrados" valor={cifra(visto?.registrados)}>{visto && (visto.registrados > 0 ? 'No cambian.' : 'Todavía no hay TAGs.')}</Renglon>
            <Renglon etiqueta="Faltan entre ellos" valor={cifra(visto?.rellenados)}>{visto && faltanEntreEllos(visto)}</Renglon>
            <Renglon etiqueta="Se generan" valor={cifra(generados?.n ?? visto?.nuevos)}>
              {generados ? generados.texto && <ConNumeros>{generados.texto}</ConNumeros> : !revisando && faltaNumero && 'Falta escribir desde qué número.'}
            </Renglon>
            <Renglon etiqueta="Quedan Libres" valor={cifra(visto?.nuevos)} fuerte>
              {revisando ? 'Revisando…' : v && [libres > 0 ? 'Se podrán vender.' : 'No hay números nuevos.', enOtraPrivada(v.enOtraPrivada)].filter(Boolean).join(' ')}
            </Renglon>
          </Box>
        )}
        <Box role="status" sx={OCULTO}>{libres > 0 ? `Quedan Libres: ${miles(libres)}` : ''}</Box>
        {libres > 0 && <Recuadro titulo="Los perdidos o dañados también quedarían Libres.">Si sabes cuáles son, bloquéalos en Inventario.</Recuadro>}
        {!!crear.error && <ErrorDeAccion error={crear.error} titulo="No se creó el inventario base." detalle={mensajeDe(crear.error)} noSeRepite="No se creará dos veces." />}
      </DialogContent>
      <DialogActions sx={PIE_DE_DIALOGO}>
        <Button variant="outlined" onClick={cerrar} disabled={enviando}>Volver</Button>
        <BotonDirecto enviando={enviando} textoEnviando="Creando…" enDuda={esSinConexion(crear.error)} disabled={revisando || (!incompleto && libres === 0)} onClick={alPulsar}>
          {libres > 0 ? `Crear ${nTags(libres)}` : 'Crear inventario base'}
        </BotonDirecto>
      </DialogActions>
    </Dialog>
  )
}

function Renglon({ etiqueta, valor, fuerte, children }: { etiqueta: string; valor: string; fuerte?: boolean; children: ReactNode }) {
  return (
    <Box sx={{ display: 'grid', gridTemplateColumns: 'minmax(0, 1fr) auto', columnGap: 3, py: 2, borderTop: fuerte ? 2 : 1, borderColor: fuerte ? 'text.primary' : 'hairline' }}>
      {/* El renglón de abajo guarda su alto: las cifras no brincan mientras se revisa. */}
      <Box component="dt" sx={{ fontWeight: fuerte ? 700 : 600 }}>{etiqueta}<Box sx={{ fontWeight: 400, color: 'text.secondary', minHeight: '1.5em' }}>{children}</Box></Box>
      <Box component="dd" sx={{ m: 0, ...MONO, fontWeight: 700, fontSize: fuerte ? 20 : 16, textAlign: 'right' }}>{valor}</Box>
    </Box>
  )
}
