import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react'
import { useLocation, useNavigate, type NavigateOptions } from 'react-router-dom'
import { ErrorDeApi } from '../api/errores'
import { Espera, Esperando, Final, Marco, Problema } from '../firma-publica/piezas'
import { crearCandado } from '../lib/candado'
import { abrir, RegistroNoVigente, type ClaseFirma, type Paso, type Vista } from './api'
import { borrarEnlace, guardarEnlace, type Enlace } from './enlace'
import { crearPermisoDeFirma } from './firma'
import { FirmarDocumento } from './FirmarDocumento'
import { LeerAviso } from './Leer'
import { Listo } from './Listo'
import { LIGA_AVISO, PasoDatos } from './PasoDatos'
import { PasoDocumentos } from './PasoDocumentos'
import { PasoFirmas } from './PasoFirmas'
import { PasoVehiculos } from './PasoVehiculos'
import type { Lugar, Registro } from './registro'
import { datosDe, entradasHasta, firmasDe, pasosDe, pasoVisible, segundosDeEspera, textoDeEspera, vehiculosDe, vehiculosPorGuardar, type Datos, type VehiculoEscrito } from './textos'

const RUTA = '/registro'
type Estado = { en: 'abriendo' } | { en: 'sin enlace' } | { en: 'no vigente' } | { en: 'no abrio'; error: unknown } | { en: 'abierto' }
const igual = (a: unknown, b: unknown) => JSON.stringify(a) === JSON.stringify(b)

/** Con otro enlace en la misma pestaña, esta página se quita y llega la de otra persona: una respuesta tardía ya no guarda, no borra ni navega. */
function useViva() {
  const montada = useRef(true)
  useLayoutEffect(() => { montada.current = true; return () => { montada.current = false } }, [])
  const mover = useNavigate()
  const viva = useCallback(() => montada.current, [])
  const navegar = useCallback(async (a: string | -1, o?: NavigateOptions) => { if (montada.current) await (a === -1 ? mover(-1) : mover(a, o)) }, [mover])
  return { viva, navegar }
}

/** Frames 20 a 43: la persona llena su alta en su celular, con el enlace del QR. Cada paso se guarda en la API; aquí solo queda lo que se está escribiendo. */
export function PaginaDeRegistro({ enlace }: { enlace: Enlace }) {
  const token = enlace.en === 'bueno' ? enlace.token : ''
  const [estado, setEstado] = useState<Estado>({ en: enlace.en === 'bueno' ? 'abriendo' : enlace.en === 'ninguno' ? 'sin enlace' : 'no vigente' })
  const [vista, setVista] = useState<Vista | null>(null)
  // Lo escrito sin guardar; `null`, lo mismo que tiene la API.
  const [datos, setDatos] = useState<Datos | null>(null)
  const [vehiculos, setVehiculos] = useState<VehiculoEscrito[] | null>(null)
  const { viva, navegar } = useViva()
  const sitio = useLocation()
  const lugar = (sitio.state ?? {}) as Lugar
  const inicial = useRef(lugar)
  const aqui = useRef(sitio.key)
  useEffect(() => { aqui.current = sitio.key }, [sitio.key])
  /** A dónde va el foco al volver de leer o de firmar. */
  const [foco, setFoco] = useState<string | null>(null)
  const candado = useRef(crearCandado())
  const permiso = useMemo(() => crearPermisoDeFirma(token), [token])

  const poner = useCallback((v: Vista) => { if (!viva()) return; guardarEnlace(token, v.venceEn); setVista(v) }, [token, viva])
  const morir = useCallback(() => { if (!viva()) return; borrarEnlace(); setVista(null); setEstado({ en: 'no vigente' }) }, [viva])
  const enCurso = useRef<Promise<Vista> | null>(null)
  const releer = useCallback(() => {
    enCurso.current ??= abrir(token).then((v) => { poner(v); return v }, (e: unknown) => { if (e instanceof RegistroNoVigente) morir(); throw e }).finally(() => { enCurso.current = null })
    return enCurso.current
  }, [token, poner, morir])

  const entrar = useCallback(() => releer().then(
    // Siempre al primer paso incompleto, también al recargar.
    async (v) => { for (const [state, replace] of entradasHasta(v, inicial.current)) await navegar(RUTA, { replace, state }); setEstado({ en: 'abierto' }) },
    // Un 400 es un enlace mal escrito: para la persona es lo mismo que uno que no sirve.
    (e: unknown) => { if (!(e instanceof RegistroNoVigente)) setEstado(e instanceof ErrorDeApi && e.estado === 400 ? { en: 'no vigente' } : { en: 'no abrio', error: e }) },
  ), [releer, navegar])
  const primera = useRef(true)
  useEffect(() => { if (token && primera.current) { primera.current = false; void entrar() } }, [token, entrar])

  const falla = useCallback(async (e: unknown, luego: string): Promise<string | null> => {
    if (e instanceof RegistroNoVigente) { morir(); return null }
    const otraVez = luego ? ` y toca ${luego} otra vez.` : ' y vuelve a intentar.'
    const sinRed = `Revisa tu internet${otraVez}`
    if (!(e instanceof ErrorDeApi)) return sinRed
    if (e.estado === 429) return textoDeEspera(e)
    // Terminado, incompleto o sin respuesta al terminar: lo que diga la API de cómo está.
    if (['REGISTRO_TERMINADO', 'REGISTRO_INCOMPLETO'].includes(e.error.codigo) || (luego === 'Terminar' && (e.estado === 0 || e.estado >= 500))) {
      try {
        const v = await releer()
        if (v.estado === 'terminado') return null
        return e.error.codigo === 'REGISTRO_INCOMPLETO' ? 'Todavía falta algo. Revisa este paso.' : sinRed
      } catch (y) { return y instanceof RegistroNoVigente ? null : sinRed }
    }
    return e.estado === 0 || e.estado >= 500 ? sinRed : `Algo salió mal. Revisa lo que escribiste${otraVez}`
  }, [morir, releer])

  const sinDatos = !vista || !datos || igual(datos, datosDe(vista))
  const sinVehiculos = !vista || !vehiculos || igual(vehiculosPorGuardar(vehiculos), vehiculosPorGuardar(vehiculosDe(vista)))
  const sinGuardar = vista?.estado === 'llenando' && !(sinDatos && sinVehiculos)
  useEffect(() => {
    if (!sinGuardar) return
    const alSalir = (e: BeforeUnloadEvent) => e.preventDefault()
    window.addEventListener('beforeunload', alSalir)
    return () => window.removeEventListener('beforeunload', alSalir)
  }, [sinGuardar])

  if (!vista || estado.en !== 'abierto') {
    return (
      <Marco titulo="Registro">
        {estado.en === 'no vigente' ? <Final icono="falta" titulo="Este enlace ya venció o ya se usó">Pide otro en la caja.</Final>
          : estado.en === 'sin enlace' ? <Final icono="falta" titulo="Abre otra vez tu enlace">Escanea el QR de la caja o abre el enlace que guardaste. Lo que ya llenaste no se pierde.</Final>
            : estado.en === 'no abrio' ? <NoAbrio error={estado.error} onReintentar={() => { setEstado({ en: 'abriendo' }); void entrar() }} />
              : <Esperando />}
      </Marco>
    )
  }
  if (vista.estado === 'terminado') return <Listo vista={vista} />

  const registro: Registro = { token, vista, poner, releer, falla }
  const paso = pasoVisible(vista, lugar.paso)
  const pasos = pasosDe(vista.tipo)
  const ir = (a: Paso) => { setFoco(null); void navegar(RUTA, { state: { paso: a, desde: paso } satisfies Lugar }) }
  const seguir = () => ir(pasos[pasos.indexOf(paso) + 1]!)
  const atras = () => {
    const a = pasos[pasos.indexOf(paso) - 1]!
    setFoco(null)
    // La misma entrada del historial que «Atrás» del celular, si se llegó de ahí.
    if (lugar.desde === a && lugar.paso === paso) void navegar(-1)
    else void navegar(RUTA, { replace: true, state: { paso: a } satisfies Lugar })
  }
  const encima = (ver: Lugar['ver']) => { void navegar(RUTA, { state: { paso, desde: lugar.desde, ver } satisfies Lugar }) }
  const cerrar = () => { void navegar(-1) }
  /** Guardar una vez a la vez; al terminar, sigue solo si la persona no se movió de paso mientras tanto. */
  const enviarY = (luego: () => void) => async (guardar: () => Promise<Vista>, onFallo: (e: unknown) => Promise<void>) => {
    if (!candado.current.tomar()) return
    const donde = aqui.current
    try {
      poner(await guardar())
      if (viva() && aqui.current === donde) luego()
    } catch (e) {
      await onFallo(e)
    } finally {
      candado.current.soltar()
    }
  }

  if (paso === 'datos') {
    if (lugar.ver === 'aviso') return <LeerAviso registro={registro} onCerrar={cerrar} />
    const escritos = datos ?? datosDe(vista)
    return <PasoDatos registro={registro} d={escritos} onCambio={setDatos} sinGuardar={!sinDatos} foco={foco} onAviso={() => { setFoco(LIGA_AVISO); encima('aviso') }}
      enviar={enviarY(() => { setDatos((x) => (x === escritos ? null : x)); seguir() })} />
  }
  if (paso === 'vehiculos') {
    const escritos = vehiculos ?? vehiculosDe(vista)
    return <PasoVehiculos registro={registro} vs={escritos} onCambio={setVehiculos} sinGuardar={!sinVehiculos} onAtras={atras} enviar={enviarY(() => { setVehiculos((x) => (x === escritos ? null : x)); seguir() })} />
  }
  if (paso === 'documentos') return <PasoDocumentos registro={registro} onSeguir={seguir} onAtras={atras} />

  const pendientes = firmasDe(vista).filter((f) => f.motivo)
  const porFirmar = pendientes.find((f) => f.clase === lugar.ver)?.clase
  if (porFirmar) {
    return <FirmarDocumento key={porFirmar} registro={registro} clase={porFirmar} permiso={permiso} onCerrar={cerrar} onFirmado={cerrar} />
  }
  // De regreso de firmar, el foco va al que sigue.
  const siguiente = foco && pendientes[0] && !pendientes.some((f) => foco === `firma-${f.clase}`) ? `firma-${pendientes[0].clase}` : foco
  return <PasoFirmas registro={registro} foco={siguiente} onAtras={atras} onFirmar={(c: ClaseFirma) => { setFoco(`firma-${c}`); encima(c) }} enviar={enviarY(() => undefined)} />
}

const NoAbrio = ({ error, onReintentar }: { error: unknown; onReintentar: () => void }) => (error instanceof ErrorDeApi && error.estado === 429
  ? <Espera segundos={segundosDeEspera(error)} texto={textoDeEspera(error)} onReintentar={onReintentar} />
  : <Problema titulo="No hay conexión." onReintentar={onReintentar}>Revisa tu internet y reintenta.</Problema>)
