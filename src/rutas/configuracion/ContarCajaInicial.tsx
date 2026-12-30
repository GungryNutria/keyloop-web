import Box from '@mui/material/Box'
import Button from '@mui/material/Button'
import Typography from '@mui/material/Typography'
import useMediaQuery from '@mui/material/useMediaQuery'
import { useEffect, useRef, useState } from 'react'
import { api } from '../../api/cliente'
import { ErrorDeApi } from '../../api/errores'
import type { Cabeceras } from '../../api/sondeo'
import { BarraDeAccion } from '../../componentes/BarraDeAccion'
import { Panel } from '../../componentes/Panel'
import { Tecla } from '../../componentes/Tecla'
import { useAccionDirecta } from '../../lib/accionDirecta'
import { borrarConteo, guardarConteo } from '../../lib/conteoEnCurso'
import { formatoMoneda } from '../../lib/formato'
import { useAnchoMinimo } from '../../lib/medidas'
import { exigir } from '../../sesion/sesion'
import { idContado, sinContar } from '../corte/cierre'
import { mismasPiezas, piezasDe, piezasEscritas, SIN_CONTAR, sumaDe, TODAS, type Captura } from '../corte/denominaciones'
import { AVISO, MONO } from '../corte/Etiquetas'
import { PiezasPorContar } from '../corte/PiezasPorContar'
import { TecladoParaContar } from '../corte/TecladoParaContar'
import { avisoDeCambio, cuerpoDeCaja, esMiConteo, loVisto, type CajaInicial, type ConteoDeCaja, type CuerpoCajaInicial, type VistoAlContar } from './cajaInicial'
import { RevisarCaja } from './RevisarCaja'

const ID_AVISO = 'caja-aviso'

/** Frames 01, 02a y 02f: las casillas, el total y «Revisar». */
export function ContarCajaInicial({ caja, privada, usuarioId, hoy, clave, guardado, enfocar, leer, onGuardada, onEnUso, onCancelar }: {
  caja: CajaInicial
  privada: string
  usuarioId: string
  hoy: string
  /** Dónde se guarda el conteo a medias. */
  clave: string
  guardado: ConteoDeCaja | null
  /** «Volver a contar»: el foco empieza en la primera casilla. */
  enfocar: boolean
  /** Lo que dice la API ahora; rechaza si no se pudo leer. */
  leer: (headers?: Cabeceras) => Promise<CajaInicial>
  onGuardada: (c: CajaInicial) => void
  /** Alguien hizo el primer corte mientras se contaba. */
  onEnUso: () => void
  /** Solo si ya estaba configurada. */
  onCancelar: (() => void) | null
}) {
  const [piezas, setPiezas] = useState<Captura>(guardado?.piezas ?? SIN_CONTAR)
  // Desde la primera casilla: un cobro que entra mientras se cuenta puede estar o no en lo contado, y solo la persona lo sabe.
  const [visto, setVisto] = useState<VistoAlContar | null>(guardado?.visto ?? null)
  const [marcar, setMarcar] = useState(false)
  const [aviso, setAviso] = useState<{ titulo: string; detalle: string } | null>(null)
  const [revisando, setRevisando] = useState<VistoAlContar | null>(null)
  // En un efecto: al desmontarse, el diálogo regresa el foco a su botón, y esto tiene que ir después.
  const [foco, setFoco] = useState<{ id: string } | null>(null)
  useEffect(() => { if (foco) document.getElementById(foco.id)?.focus() }, [foco])
  const enviado = useRef<CuerpoCajaInicial | null>(null)
  const terminado = useRef(false)
  // Lo que hay en este momento: la relectura puede contestar después de que cambió una casilla.
  const enCasillas = useRef(piezas)
  const dosColumnas = useAnchoMinimo(744)
  const conTeclado = useMediaQuery('(pointer: coarse)', { noSsr: true }) && dosColumnas

  const falta = sinContar(piezas)
  const empezo = falta.length < TODAS.length
  const contadas = piezasEscritas(piezas)
  const total = empezo ? formatoMoneda(sumaDe(contadas)) : '—'

  useEffect(() => {
    if (terminado.current) return
    if (empezo && visto) guardarConteo<ConteoDeCaja>(clave, hoy, { piezas, visto })
    else borrarConteo(clave)
  }, [clave, hoy, piezas, visto, empezo])

  const cambiar = (p: Captura) => {
    setPiezas(p)
    enCasillas.current = p
    if (empezo) return
    // Lo que está en pantalla puede ser de hace horas: se compara con lo de este momento.
    const antes = loVisto(caja)
    setVisto(antes)
    void leer().then((c) => setVisto((v) => (v === antes ? loVisto(c) : v)), () => undefined)
  }

  const avisarCambio = (desde: VistoAlContar, c: CajaInicial, { mensaje, enfocar: llevar = true }: { mensaje?: string; enfocar?: boolean } = {}): boolean => {
    const cambio = avisoDeCambio(desde, c, usuarioId, hoy) ?? (mensaje ? { titulo: 'No se guardó la caja.', detalle: `${mensaje} Lo que contaste sigue aquí.` } : null)
    if (!cambio) return false
    setVisto(loVisto(c))
    setAviso(cambio)
    if (llevar) setFoco({ id: ID_AVISO })
    return true
  }

  const guardar = useAccionDirecta({
    enviar: (cuerpo: CuerpoCajaInicial) => { enviado.current = cuerpo; return exigir(api.PUT('/api/v1/configuracion/caja-inicial', { body: cuerpo })) },
    releer: async (headers) => {
      const c = await leer(headers)
      return enviado.current && esMiConteo(c, enviado.current, usuarioId) ? c : null
    },
    yaHecha: [],
    alTerminar: (c) => {
      if (terminado.current) return
      // Se guardó un envío que había quedado en duda y mientras tanto corrigió el conteo: lo corregido no se tira. Si estaba escribiendo, el
      // foco se queda en su casilla.
      const v = enviado.current
      if (v && (sinContar(enCasillas.current).length > 0 || !mismasPiezas(piezasDe(c.desglose), piezasEscritas(enCasillas.current)))) {
        const [revisaba, desde] = [revisando !== null, { version: v.versionVista, fecha: v.fechaVista, netoCentavos: v.netoVistoCentavos }]
        setRevisando(null)
        avisarCambio(desde, c, { enfocar: revisaba })
        return
      }
      terminado.current = true
      borrarConteo(clave)
      onGuardada(c)
    },
    alFallar: (e) => {
      const codigo = e instanceof ErrorDeApi ? e.error.codigo : ''
      if (codigo === 'CAJA_EN_USO') { terminado.current = true; borrarConteo(clave); onEnUso() }
      if (codigo !== 'CIFRAS_CAMBIARON' || !revisando) return
      const desde = revisando
      const { message } = e as ErrorDeApi
      setRevisando(null)
      void leer().then((c) => { avisarCambio(desde, c, { mensaje: message }) }, () => { setAviso({ titulo: 'No se guardó la caja.', detalle: `${message} Lo que contaste sigue aquí.` }); setFoco({ id: ID_AVISO }) })
    },
  })

  const revisar = () => {
    if (falta[0]) { setMarcar(true); setFoco({ id: idContado(falta[0]) }); return }
    const desde = visto ?? loVisto(caja)
    if (avisarCambio(desde, caja)) return
    setAviso(null)
    guardar.olvidarRechazo()
    setRevisando(desde)
  }

  const boton = <Button variant="contained" onClick={revisar} sx={{ minHeight: 44, width: 1 }}>Revisar</Button>
  const cancelar = onCancelar && <Button variant="outlined" onClick={() => { terminado.current = true; borrarConteo(clave); onCancelar() }} sx={{ minHeight: 44, width: 1 }}>Cancelar</Button>
  return (
    <Box sx={{ maxWidth: 1000 }}>
      {aviso ? (
        <Box id={ID_AVISO} role="alert" tabIndex={-1} sx={{ ...AVISO, borderColor: 'error.main', mb: 4, outline: 'none' }}>
          <Typography sx={{ fontWeight: 700 }}>{aviso.titulo}</Typography>
          <Typography>{aviso.detalle}</Typography>
        </Box>
      ) : caja.estado === 'sinConfigurar' && (
        <Box role="note" sx={{ ...AVISO, mb: 4 }}>
          <Typography sx={{ fontWeight: 700 }}>Falta contar con cuánto dinero empieza la caja.</Typography>
          <Typography>Hasta que se guarde, nadie puede hacer el corte de {privada} ni sacar efectivo para gastos o devoluciones.</Typography>
        </Box>
      )}
      <Box sx={{ display: 'grid', gridTemplateColumns: dosColumnas ? 'minmax(0, 1fr) 300px' : 'minmax(0, 1fr)', gap: 4, alignItems: 'start' }}>
        <Panel titulo="Cuenta el dinero que hay ahora en la caja">
          <Typography sx={{ mb: 2 }}>Escribe cuántos billetes y monedas hay de cada uno.</Typography>
          <PiezasPorContar piezas={piezas} onCambio={cambiar} onCeros={cambiar} error={marcar} conTeclado={conTeclado} enfocar={enfocar} />
          {!dosColumnas && cancelar && <Box sx={{ mt: 4 }}>{cancelar}</Box>}
        </Panel>
        {dosColumnas && (
          <Box sx={{ position: 'sticky', top: 0 }}>
            <Panel aria-label="Total contado">
              <Typography variant="body2" sx={{ color: 'text.secondary' }}>Total contado</Typography>
              <Typography aria-live="polite" sx={{ ...MONO, fontWeight: 700, fontSize: 26 }}>{total}</Typography>
              {conTeclado && <Box sx={{ mt: 3 }}><TecladoParaContar /></Box>}
              <Box sx={{ display: 'grid', gap: 2, mt: 3 }}>{boton}{cancelar}</Box>
              {!conTeclado && <Typography variant="body2" sx={{ mt: 3, color: 'text.secondary' }}><Tecla>Enter</Tecla> pasa a la siguiente casilla.</Typography>}
            </Panel>
          </Box>
        )}
      </Box>
      {!dosColumnas && (
        <>
          <Box sx={{ height: 16, flexShrink: 0 }} />
          <BarraDeAccion aria-label="Total contado y revisar">
            <Box sx={{ display: 'grid', gridTemplateColumns: 'minmax(0, 1fr) 140px', gap: 3, alignItems: 'center' }}>
              <Box>
                <Box sx={{ fontSize: 13, color: 'text.secondary' }}>Total contado</Box>
                <Box sx={{ ...MONO, fontWeight: 700, fontSize: 18 }}>{total}</Box>
              </Box>
              {boton}
            </Box>
          </BarraDeAccion>
        </>
      )}
      {revisando && (
        <RevisarCaja
          piezas={contadas} visto={revisando} hoy={hoy} enviando={guardar.enviando} enDuda={guardar.enDuda} error={guardar.error}
          onVolver={() => { guardar.olvidarRechazo(); setRevisando(null) }} onGuardar={() => guardar.enviar(cuerpoDeCaja(contadas, revisando))}
        />
      )}
    </Box>
  )
}
