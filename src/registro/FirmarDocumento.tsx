import Box from '@mui/material/Box'
import { useCallback, useEffect, useRef, useState } from 'react'
import { useBlocker } from 'react-router-dom'
import { ErrorDeApi } from '../api/errores'
import { firmar, leerTexto } from '../firma-publica/api'
import { fallaDe } from '../firma-publica/fallas'
import { EnLaBarra, Esperando, Marco } from '../firma-publica/piezas'
import { crearCandado } from '../lib/candado'
import { Dato } from '../rutas/documentos/piezas'
import { PantallaDeFirma, PantallaDeLectura } from '../rutas/firmas/pantallas'
import { SIN_DIBUJO, type Dibujo } from '../rutas/firmas/Recuadro'
import { FIRMA, MUY_CORTA } from '../rutas/firmas/textos'
import { esMuyCorta, paraEnviar } from '../rutas/firmas/trazo'
import { RegistroNoVigente, type ClaseFirma, type Texto } from './api'
import type { PermisoDeFirma } from './firma'
import { SinTexto } from './Leer'
import type { Registro } from './registro'
import { loQueLleva, textoDeEspera } from './textos'

const CAMBIO = 'Algo cambió mientras leías. Léelo y fírmalo otra vez.'
/** `/registro/firma` dice que el registro ya no está como en la pantalla. */
const POR_RELEER = new Set(['NADA_POR_FIRMAR', 'REGISTRO_INCOMPLETO', 'REGISTRO_TERMINADO'])
const hayQueReleer = (e: unknown) => e instanceof ErrorDeApi && POR_RELEER.has(e.error.codigo)

/** Frames 33 y 34: las mismas pantallas de `/firma`. Al firmar, `onFirmado`: el registro ya trae la firma. */
export function FirmarDocumento({ registro, clase, permiso, onCerrar, onFirmado }: { registro: Registro; clase: ClaseFirma; permiso: PermisoDeFirma; onCerrar: () => void; onFirmado: () => void }) {
  const { vista, releer, falla } = registro
  const [texto, setTexto] = useState<Texto | null>(null)
  const [sinTexto, setSinTexto] = useState<unknown>(null)
  const [fase, setFase] = useState<'leer' | 'firmar'>('leer')
  const [leido, setLeido] = useState(false)
  const alFinal = useCallback(() => setLeido(true), [])
  const [aviso, setAviso] = useState<string | null>(null)
  const [dibujo, setDibujo] = useState<Dibujo>(SIN_DIBUJO)
  const [guardando, setGuardando] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const candado = useRef(crearCandado())
  const saliendo = useRef(false)
  const lleva = loQueLleva(vista.unidad)

  const pedirTexto = useCallback(() => permiso((enlace) => leerTexto(enlace, clase)).then(setTexto, async (e: unknown) => {
    if (e instanceof RegistroNoVigente) { await falla(e, ''); return }
    // Si ya no hay nada que firmar, el paso se vuelve a pintar con lo de ahora.
    if (hayQueReleer(e)) { try { await releer(); onCerrar(); return } catch { /* se dice abajo */ } }
    setSinTexto(e)
  }), [permiso, clase, falla, releer, onCerrar])
  const primera = useRef(true)
  useEffect(() => { if (primera.current) { primera.current = false; void pedirTexto() } }, [pedirTexto])

  // «Atrás» del celular con el recuadro abierto regresa al texto, sin perder el dibujo; mientras se guarda, no hace nada.
  const bloqueo = useBlocker(() => {
    if (fase !== 'firmar' || saliendo.current) return false
    if (!guardando) setFase('leer')
    return true
  })
  useEffect(() => { if (bloqueo.state === 'blocked') bloqueo.reset() }, [bloqueo])
  const hayFirma = dibujo.lineas.length > 0
  useEffect(() => {
    if (!hayFirma) return
    const alSalir = (e: BeforeUnloadEvent) => e.preventDefault()
    window.addEventListener('beforeunload', alSalir)
    return () => window.removeEventListener('beforeunload', alSalir)
  }, [hayFirma])

  /** ¿Sigue pendiente? Con la firma hecha, sale. Rechaza si no se pudo preguntar. */
  const seguiaPendiente = async (): Promise<boolean> => {
    const v = await releer()
    if (v.estado !== 'terminado' && v.firmasPendientes.some((p) => p.clase === clase)) return true
    saliendo.current = true
    onFirmado()
    return false
  }
  const otraVez = () => { setTexto(null); setSinTexto(null); setLeido(false); setDibujo(SIN_DIBUJO); setFase('leer'); setAviso(CAMBIO); void pedirTexto() }
  const alFallar = async (e: unknown) => {
    if (e instanceof RegistroNoVigente) { await falla(e, ''); return }
    const f = fallaDe(e)
    if (f.tipo === 'sin leer') { setLeido(false); setAviso('Falta texto por leer. Baja hasta el final para poder firmar.'); setFase('leer'); return }
    if (f.tipo === 'espera') { setError(`Demasiados intentos. ${textoDeEspera(e)}`); return }
    const cambio = f.tipo === 'cambio' || hayQueReleer(e)
    if (!cambio && f.tipo === 'otra') { setError(e instanceof ErrorDeApi && ['TRAZO_INVALIDO', 'ALMACEN_NO_DISPONIBLE'].includes(e.error.codigo) ? f.texto : 'No se guardó tu firma. Reintenta o pide ayuda en la caja.'); return }
    // Se perdió la respuesta, o ya no es lo mismo: se pregunta antes de decir algo.
    try {
      if (!(await seguiaPendiente())) return
      if (cambio) otraVez()
      else setError('No se guardó tu firma. Reintenta: no se guarda dos veces.')
    } catch (y) {
      if (await falla(y, '')) setError('No sabemos si se guardó tu firma. Reintenta: no se guarda dos veces.')
    }
  }
  const guardar = async () => {
    if (!texto || !dibujo.hoja || !hayFirma || !candado.current.tomar()) return
    setError(null)
    if (esMuyCorta(dibujo.lineas, dibujo.hoja)) { setError(MUY_CORTA); candado.current.soltar(); return }
    setGuardando(true)
    const cuerpo = { clase, version: texto.version, huella: texto.huella, leidoCompleto: leido, trazo: paraEnviar(dibujo.lineas, dibujo.hoja) }
    try {
      await permiso((enlace) => firmar(enlace, cuerpo))
      // Guardada; falta leer cómo quedó el registro. Si eso falla, no se dice que no se guardó.
      try { if (await seguiaPendiente()) otraVez() } catch (y) { if (await falla(y, '')) setError('Tu firma se guardó, pero se fue el internet. Toca «Aceptar y firmar» otra vez para seguir.') }
    } catch (e) {
      await alFallar(e)
    } finally {
      setGuardando(false)
      candado.current.soltar()
    }
  }

  const { corto, del } = FIRMA[clase]
  if (!texto) return <Marco titulo={corto} accion={<EnLaBarra onClick={onCerrar}>Cerrar</EnLaBarra>}>{sinTexto ? <SinTexto error={sinTexto} onReintentar={() => { setSinTexto(null); void pedirTexto() }} /> : <Esperando />}</Marco>
  return fase === 'leer' ? (
    <Marco titulo={corto} accion={<EnLaBarra onClick={onCerrar}>Cerrar</EnLaBarra>}>
      <PantallaDeLectura texto={texto} aviso={aviso} leido={leido} onFinal={alFinal} onFirmar={() => { setError(null); setAviso(null); setFase('firmar') }} nota={lleva} />
    </Marco>
  ) : (
    <Marco titulo={`Firma ${del}`} accion={<EnLaBarra apagado={guardando} onClick={() => setFase('leer')}>Volver a leer</EnLaBarra>}>
      <PantallaDeFirma clase={clase} dibujo={dibujo} onDibujo={setDibujo} error={error} onSinError={() => setError(null)} guardando={guardando} onGuardar={() => void guardar()}
        datos={<><Dato k="Nombre completo">{vista.datos.nombre}</Dato><Box sx={{ color: 'text.secondary' }}>{lleva}</Box></>} />
    </Marco>
  )
}
