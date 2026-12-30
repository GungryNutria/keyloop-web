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
import { RegistroNoVigente, type ClaseFirma, type Texto, type Vista } from './api'
import type { PermisoDeFirma } from './firma'
import { SinTexto } from './Leer'
import type { Registro } from './registro'
import { loQueLleva, textoDeEspera } from './textos'

const CAMBIO = 'El documento o tus datos cambiaron. Léelo y fírmalo otra vez.'
const PASO_TIEMPO = 'Pasó mucho tiempo y tu firma no se guardó. Toca «Aceptar y firmar» otra vez.'
const NO_SE_SABE = 'No sabemos si se guardó tu firma. Reintenta: no se guarda dos veces.'
const SIN_GUARDAR = 'No se guardó tu firma. Reintenta: no se guarda dos veces.'
/** `/registro/firma` dice que el registro ya no está como en la pantalla. */
const POR_RELEER = new Set(['NADA_POR_FIRMAR', 'REGISTRO_INCOMPLETO', 'REGISTRO_TERMINADO'])
const hayQueReleer = (e: unknown) => e instanceof ErrorDeApi && POR_RELEER.has(e.error.codigo)
const pendienteEn = (v: Vista, clase: ClaseFirma) => v.estado !== 'terminado' && v.firmasPendientes.some((p) => p.clase === clase)

/** Frames 33 y 34: las mismas pantallas de `/firma`. Al firmar, `onFirmado`: el registro ya trae la firma. */
export function FirmarDocumento({ registro, clase, permiso, onCerrar, onFirmado }: { registro: Registro; clase: ClaseFirma; permiso: PermisoDeFirma; onCerrar: () => void; onFirmado: () => void }) {
  const { vista, releerDeNuevo, falla } = registro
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
  const abierto = useRef(true)
  /** El registro con que se leyó el texto que está en pantalla. De aquí salen el nombre y la unidad que se ven: `vista` puede cambiar después. */
  const [mostrado, setMostrado] = useState(vista)
  /** Falta comparar: un enlace nuevo ya pudo leer el texto, y firmar así guardaría algo que la persona no vio. */
  const porComparar = useRef(false)
  const lleva = loQueLleva(mostrado.unidad)

  // El orden importa: la API anota el nombre al leer el texto, así que el registro se pide después (`releerDeNuevo`: uno en curso traería lo de antes) y antes de mostrar nada. Si no contesta, no hay texto
  // que firmar: pudo cambiar en otra pestaña u otro celular.
  const pedirTexto = useCallback(() => permiso((enlace) => leerTexto(enlace, clase)).then(async (t) => {
    setMostrado(await releerDeNuevo())
    porComparar.current = false
    setTexto(t)
  }).catch(async (e: unknown) => {
    if (e instanceof RegistroNoVigente) { await falla(e, ''); return }
    // Si ya no hay nada que firmar, el paso se vuelve a pintar con lo de ahora.
    if (hayQueReleer(e)) { try { await releerDeNuevo(); if (abierto.current) onCerrar(); return } catch { /* se dice abajo */ } }
    // «No disponible» también es lo que contesta la API si ya se firmó en otro celular y falta otro documento: se ve en la lista, con el foco en el que sigue.
    if (fallaDe(e).tipo === 'cambio') { try { if (!pendienteEn(await releerDeNuevo(), clase)) { if (abierto.current) onCerrar(); return } } catch { /* se dice abajo */ } }
    setSinTexto(e)
  }), [permiso, clase, falla, releerDeNuevo, onCerrar])
  // Cerrado ya no regresa otra entrada del historial, aunque una respuesta llegue tarde.
  useEffect(() => { abierto.current = true; return () => { abierto.current = false } }, [])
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

  /** El registro de ahora, si esta firma sigue pendiente. Con la firma hecha, sale. Rechaza si no se pudo preguntar. */
  const seguiaPendiente = async (): Promise<Vista | null> => {
    const v = await releerDeNuevo()
    if (pendienteEn(v, clase)) return v
    saliendo.current = true
    onFirmado()
    return null
  }
  const otraVez = () => { setTexto(null); setSinTexto(null); setLeido(false); setDibujo(SIN_DIBUJO); setFase('leer'); setAviso(CAMBIO); void pedirTexto() }
  /**
   * El enlace de 30 minutos venció, o la API dice que algo cambió. Se lee con el enlace de ahora y se compara con lo que está en pantalla: si es lo mismo,
   * la lectura y el dibujo se quedan y la persona vuelve a tocar el botón; si no, lee y firma otra vez.
   */
  const comparar = async (antes: Texto) => {
    porComparar.current = true
    let ahora: Texto | null = null
    try { ahora = await permiso((enlace) => leerTexto(enlace, clase)) } catch (y) {
      const f = fallaDe(y)
      if (y instanceof RegistroNoVigente) { await falla(y, ''); return }
      if (f.tipo === 'espera') { setError(`Demasiados intentos. ${textoDeEspera(y)}`); return }
      // Ya firmado o nada por firmar: lo dice el registro, abajo.
      if (f.tipo !== 'cambio' && !hayQueReleer(y)) { setError(SIN_GUARDAR); return }
      if (f.tipo === 'cambio' && !f.yaFirmado) { if (!(await seguiaPendiente())) return; setTexto(null); setSinTexto(y); setLeido(false); setDibujo(SIN_DIBUJO); setAviso(CAMBIO); setFase('leer'); return }
    }
    const v = await seguiaPendiente()
    if (!v) return
    if (!ahora) { saliendo.current = true; onFirmado(); return }
    porComparar.current = false
    const { datos: { nombre }, unidad } = mostrado
    if (ahora.version === antes.version && ahora.huella === antes.huella && v.datos.nombre === nombre && v.unidad === unidad) { setError(PASO_TIEMPO); return }
    setMostrado(v)
    setTexto(ahora)
    setLeido(false)
    setDibujo(SIN_DIBUJO)
    setAviso(CAMBIO)
    setFase('leer')
  }
  const alFallar = async (e: unknown, antes: Texto) => {
    if (e instanceof RegistroNoVigente) { await falla(e, ''); return }
    const f = fallaDe(e)
    if (f.tipo === 'sin leer') { setLeido(false); setAviso('Falta texto por leer. Baja hasta el final para poder firmar.'); setFase('leer'); return }
    if (f.tipo === 'espera') { setError(`Demasiados intentos. ${textoDeEspera(e)}`); return }
    const cambio = f.tipo === 'cambio' || f.tipo === 'vencido' || hayQueReleer(e)
    if (!cambio && f.tipo === 'otra') { setError(e instanceof ErrorDeApi && ['TRAZO_INVALIDO', 'ALMACEN_NO_DISPONIBLE'].includes(e.error.codigo) ? f.texto : 'No se guardó tu firma. Reintenta o pide ayuda en la caja.'); return }
    // Se perdió la respuesta, o ya no es lo mismo: se pregunta antes de decir algo.
    try {
      if (cambio) await comparar(antes)
      else if (await seguiaPendiente()) setError(SIN_GUARDAR)
    } catch (y) {
      if (await falla(y, '')) setError(NO_SE_SABE)
    }
  }
  const guardar = async () => {
    if (!texto || !dibujo.hoja || !hayFirma || !candado.current.tomar()) return
    setError(null)
    if (esMuyCorta(dibujo.lineas, dibujo.hoja)) { setError(MUY_CORTA); candado.current.soltar(); return }
    setGuardando(true)
    if (porComparar.current) {
      try { await comparar(texto) } catch (y) { if (await falla(y, '')) setError(NO_SE_SABE) } finally { setGuardando(false); candado.current.soltar() }
      return
    }
    // `mostrado`: lo que la persona vio. Una lectura abandonada puede llegar tarde a la API y cambiar el nombre que anotó; con esto, contesta 409 y no guarda.
    const cuerpo = {
      clase, version: texto.version, huella: texto.huella, leidoCompleto: leido, trazo: paraEnviar(dibujo.lineas, dibujo.hoja),
      mostrado: { nombre: mostrado.datos.nombre ?? '', unidad: mostrado.unidad },
    }
    try {
      await permiso((enlace) => firmar(enlace, cuerpo), { sinRepetir: true })
      // Guardada; falta leer cómo quedó el registro. Si eso falla, no se dice que no se guardó.
      try { if (await seguiaPendiente()) otraVez() } catch (y) { if (await falla(y, '')) setError('Tu firma se guardó, pero se fue el internet. Toca «Aceptar y firmar» otra vez para seguir.') }
    } catch (e) {
      await alFallar(e, texto)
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
        datos={<><Dato k="Nombre completo">{mostrado.datos.nombre}</Dato><Box sx={{ color: 'text.secondary' }}>{lleva}</Box></>} />
    </Marco>
  )
}
