import Box from '@mui/material/Box'
import Button from '@mui/material/Button'
import MenuItem from '@mui/material/MenuItem'
import ToggleButton from '@mui/material/ToggleButton'
import ToggleButtonGroup from '@mui/material/ToggleButtonGroup'
import Typography from '@mui/material/Typography'
import { useQueryClient } from '@tanstack/react-query'
import { useCallback, useEffect, useLayoutEffect, useRef, useState, type FormEvent } from 'react'
import { useLocation, useNavigate, useParams } from 'react-router-dom'
import { useAlTerminar } from '../../componentes/Avisos'
import { BarraDeAccion } from '../../componentes/BarraDeAccion'
import { Campo } from '../../componentes/Campo'
import { CampoNota } from '../../componentes/CampoNota'
import { CampoPlacas } from '../../componentes/CampoPlacas'
import { CampoTelefono, ETIQUETA_TELEFONO } from '../../componentes/CampoTelefono'
import { useDeclararSinGuardar } from '../../componentes/DatosSinGuardar'
import { Ruta } from '../../componentes/Ruta'
import { Cargando, ErrorConReintento, SinPermiso } from '../../componentes/Estados'
import { VacioDeDato } from '../../componentes/FaltaDato'
import { Panel } from '../../componentes/Panel'
import { Tecla } from '../../componentes/Tecla'
import { textoDeRelacion } from '../../lib/accesoPadres'
import { useBajoMd, useBajoSm } from '../../lib/medidas'
import { errorCelular, limpiarCelular, MSG_CELULAR, MSG_CORREO, normalizarCorreo } from '../../lib/validar'
import { useSesion } from '../../sesion/sesion'
import { conDatosFiscales, llevaFactura, useFacturacion, type DatosFiscales } from '../facturacion/datos'
import { AvisoDeError, FALTA, TOCA } from '../documentos/piezas'
import { esAlmacenCaido, type Clase } from '../documentos/textos'
import { faltanDocumentos } from '../documentos/datos'
import { FIRMA, type ClaseFirma } from '../firmas/textos'
import { AlSalirSuelta, DelPreRegistro, PerdioElPreRegistro, useSalida } from '../preRegistro/Avisos'
import { guardar as guardarPreRegistro, useConPreRegistro } from '../preRegistro/datos'
import { PreRegistro, QuienLlena, SinMostrar, type Modo } from '../preRegistro/PreRegistro'
import { MAX_VEHICULOS, perdidaDe, porQueNo, qrDe, seLlenaEnCelular, soloDeLaCaja, TOPE_VEHICULOS, type EstadoDelQr } from '../preRegistro/textos'
import { DialogoFacturacion } from '../facturacion/DialogoFacturacion'
import { FacturacionDelAlta } from '../facturacion/FacturacionDelAlta'
import { SinSaberFacturacion } from '../facturacion/SinSaberFacturacion'
import { camposDeEscolar, NIVELES, TENENCIAS, type CampoEscolar } from '../titular/campos'
import { cobraComo } from '../titular/cambioDeTipo'
import { AvisoEnUso, MSG_EN_USO, TELEFONO_EN_USO, useCelularEnUso, VerFichaDe } from '../titular/celularEnUso'
import { TIPO_TITULAR, useFicha, type Ficha } from '../titular/datos'
import { mensajeDe, useConfiguracion, useTarifa } from '../configuracion/datos'
import { ayudaDeNumero, hayQueNoSirve, REPETIDO, TAG_QUE_NO_SIRVE, useDisponibilidad, useRevisarNumero } from '../titular/disponibilidad'
import { CampoNumeroDeTag } from '../titular/CampoNumeroDeTag'
import { faltaVehiculoNuevo, MSG_VEHICULO_NUEVO, NUMERO_DE_TAG, tagsConVehiculos, VEHICULO_NUEVO, type AltaPayload, type BorradorAlta, type CrearTitular, type TagConVehiculo } from './datos'
import { CampoRelacion } from './CampoRelacion'
import { useGuardarAlta, type CuerpoAlta } from './guardarAlta'
import { borrarDelHistorial, leerDelHistorial } from '../../lib/altaEnCurso'
import { useAltaEnCurso, useClaveDeAlta, type RegresoAlAlta } from './altaEnCurso'
import { usePorCobrar, type PorCobrar } from '../titular/porCobrar'
import { deQuienEs, leerDuda } from '../titular/duda'
import { anclaAjena, useAlmacenDelAlta, useDocumentosDelAlta, yaGuardadaEn } from './documentosDelAlta'
import { PasoDocumentos } from './PasoDocumentos'
import { FirmasCaidas, PasoFirmas } from './PasoFirmas'
import { firmaEnElAlta, HORAS_ALTA, HORAS_PRE_REGISTRO, motivoDeBloqueo, motivoSinFirmas, pasoQueFalta, rechazoSinTag, vanALaFicha, VER_AL_TITULAR, YA_SE_GUARDO } from './reglasDocumentos'
import { ID_RELACION, MSG_RELACION } from './relacion'
import { CrearUnidad, SelectorUnidad, type UnidadElegida } from './Unidad'
import { CamposVehiculoNuevo, MAX_MARCA_MODELO, SelectorVehiculo } from './VehiculoDelTag'
import { crearCandado } from '../../lib/candado'

type Tipo = Ficha['tipo']
const SIN_COBRO: Tipo[] = ['visita_programada', 'personal_especial']
const VEHICULO_VACIO = { marcaModelo: '', placas: '' }
// Spec 040 (A7 y A8): los campos de un escolar según su relación, con el error de cada uno.
const FALTA_ESCOLAR: Record<CampoEscolar, string> = { alumno: 'Falta el nombre del alumno.', nivel: 'Elige el nivel.', escuela: 'Falta la escuela.' }
// Spec 050: «Documentos» va para todos los tipos y «Firmas» para los que firman; sin almacén en la privada (D1), ninguno.
const PASOS = ['Titular', 'Vehículos', 'TAGs', 'Documentos', 'Firmas', 'Resumen'] as const
type Paso = (typeof PASOS)[number]
const SIN_FIRMAS: readonly Paso[] = PASOS.filter((p) => p !== 'Firmas')
const SIN_DOCUMENTOS: readonly Paso[] = SIN_FIRMAS.filter((p) => p !== 'Documentos')
const CLASES_FIRMA = Object.keys(FIRMA) as ClaseFirma[]

interface Errores { [campo: string]: string }
/** Lleva el foco al teléfono; quién lo tiene lo dice `useCelularEnUso`. */
const CELULAR_EN_USO: Errores = { 'alta-celular': MSG_EN_USO }
const enfocarPrimero = (e: Errores) => {
  const primero = Object.keys(e)[0]
  if (primero) setTimeout(() => document.getElementById(primero)?.focus(), 0)
}

// FX-9 y capturas B1 a B3: alta guiada en 4 pasos, hasta 6 con Documentos y Firmas (spec 050). Con TAGs, el último paso es el cobro (REQ-54) o la entrega (spec 042).
// Retomar un pre-registro (spec 051) llega a esta misma ruta, a veces desde ella: `retomada` empieza de nuevo con lo que trae.
export function Alta() {
  const { state } = useLocation() as { state: RegresoAlAlta | null }
  return <FormularioDelAlta key={state?.retomada ? state.restaurar : ''} />
}

function FormularioDelAlta() {
  const navegar = useNavigate()
  const clientes = useQueryClient()
  const sesion = useSesion().data
  const bajoMd = useBajoMd()
  const bajoSm = useBajoSm()
  const rol = sesion?.usuario.rol
  // Al volver del cobro (ruta, «Atrás», flecha del navegador o recarga), el alta regresa con lo capturado, en el Resumen.
  const { restaurado, recordar, corregir, descartar, actualizar } = useAltaEnCurso()
  const porCobrar = usePorCobrar()
  const [ref] = useState(() => restaurado?.ref ?? crypto.randomUUID())
  // Spec 051: un pre-registro retomado. Su id es la ancla y nunca se estrena otra; salir lo suelta, y lo pregunta `AlSalirSuelta`.
  const pre = restaurado?.preRegistro ?? null
  const { libre, liberar } = useSalida()
  const cancelar = () => { if (!pre) descartar(ref); navegar('/') }
  const conPreRegistro = useConPreRegistro()
  const { state: estadoDeLaRuta } = useLocation() as { state: unknown }
  const [modoElegido, setModo] = useState<Modo>(() => (qrDe(estadoDeLaRuta) ? 'residente' : 'caja'))
  // La flecha del navegador regresa a un pre-registro que ya se dejó o que ya se dio de alta: aquí no queda nada suyo, así que se dice cómo va.
  const yaNoEsta = !restaurado && typeof (estadoDeLaRuta as RegresoAlAlta | null)?.retomada === 'string' ? (estadoDeLaRuta as RegresoAlAlta).retomada! : null
  useEffect(() => { if (yaNoEsta) navegar('/alta', { replace: true, state: { qr: yaNoEsta } satisfies EstadoDelQr }) }, [yaNoEsta, navegar])
  // Si resulta que no se ofrece, se llena en la caja.
  const modo: Modo = conPreRegistro.hay === false ? 'caja' : modoElegido
  // «Volver a Documentos» o «Volver a Firmas» del cobro (422) regresa a ese paso; «Atrás», al Resumen; lo que se estaba corrigiendo, a su paso.
  const [paso, setPaso] = useState<Paso>(restaurado ? (restaurado.aTitular ? 'Titular' : restaurado.aDocumentos ? 'Documentos' : restaurado.aFirmas ? 'Firmas' : (restaurado.paso as Paso | undefined) ?? 'Resumen') : 'Titular')
  const [tipo, setTipo] = useState<Tipo>((restaurado?.tipo as Tipo | undefined) ?? 'residente')
  const [d, setD] = useState({ nombre: '', celular: '', correo: '', tenencia: '', razonSocial: '', puesto: '', escuela: '', alumno: '', nivel: '', dependenciaMotivo: '', nota: '', ...restaurado?.d })
  const [unidad, setUnidad] = useState<UnidadElegida | null>(restaurado?.unidad ?? null)
  const [vehiculos, setVehiculos] = useState<{ marcaModelo: string; placas: string }[]>(restaurado?.vehiculos ?? [])
  const [tags, setTags] = useState<{ numero: string; vehiculo: string }[]>(restaurado?.tags ?? [])
  // El que la API acaba de rechazar, en el cobro o al guardar.
  const [celularDicho, setCelularDicho] = useState(restaurado?.aTitular ? restaurado.d.celular : undefined)
  const [errores, setErrores] = useState<Errores>(restaurado?.aTitular ? CELULAR_EN_USO : {})
  // Spec 044: `null` mientras la API no tenga facturación; entonces no se ofrece.
  const { catalogo, fallo: falloFacturacion, reintentar: saberFacturacion } = useFacturacion(llevaFactura(tipo))
  const [fiscales, setFiscales] = useState<DatosFiscales | null>(restaurado?.fiscales ?? null)
  const [capturandoFiscales, setCapturandoFiscales] = useState(false)
  const alBotonFiscal = () => setTimeout(() => document.getElementById('alta-facturacion')?.focus(), 0)
  // A quien no firma no se le puede pre-registrar: pasa a residente. Lo demás se queda como estaba, por si se regresa a «Por caja».
  const elegirModo = (m: Modo) => { if (m === 'residente' && !seLlenaEnCelular(tipo)) elegirTipo('residente'); setErrores({}); setModo(m) }
  const elegirTipo = (t: Tipo) => { setTipo(t); setFirmasVencidas([]); if (!llevaFactura(t)) setFiscales(null) }

  // Spec 050: la ancla de lo subido. Solo se guarda su id: los documentos se vuelven a leer de la API.
  const [altaId, setAltaId] = useState(() => restaurado?.altaId ?? crypto.randomUUID())
  // De la ancla que venció: se piden otra vez, marcados «Venció».
  const [vencidos, setVencidos] = useState<readonly Clase[]>([])
  // Lo mismo con lo firmado. La API no dice qué se había firmado: es lo último que se leyó de la ancla en esta pantalla.
  const [firmadas, setFirmadas] = useState<readonly ClaseFirma[]>([])
  const [firmasVencidas, setFirmasVencidas] = useState<readonly ClaseFirma[]>([])
  const [subiendo, setSubiendo] = useState(false)
  const [sinAlmacen, setSinAlmacen] = useState(false)
  const [apagados, setApagados] = useState(false)
  // Una API sin las firmas del alta (o sin textos que firmar) no pide ninguna: el alta sigue como antes, sin el paso.
  const [sinFirmas, setSinFirmas] = useState(false)
  const [reiniciadaDesde, setReiniciadaDesde] = useState<string | null>(null)
  // Un 404 al preparar la ancla (unidad o ancla de otra privada) estrena otra una sola vez; si se repite, queda el error con Reintentar.
  const [estrenadaPorAjena, setEstrenadaPorAjena] = useState(false)

  useDeclararSinGuardar(d.nombre.trim() ? `El alta en curso se descarta: ${d.nombre.trim()}.` : null)
  useEffect(() => enfocarPrimero(errores), [errores])
  const puedeEspecial = rol !== 'cajero'
  const tipos: Tipo[] = ['residente', 'proveedor', 'escolar', 'visita_programada', ...(puedeEspecial ? (['personal_especial'] as Tipo[]) : [])]
  const poner = (k: keyof typeof d) => (e: { target: { value: string } }) => setD({ ...d, [k]: e.target.value })

  // Lo escrito para la otra relación se conserva por si regresa, pero ni se ve ni se manda.
  const escolares = tipo === 'escolar' ? camposDeEscolar(d.puesto) : []

  // Sin almacén el paso no se cuenta; mientras no se sabe, sí: es preferible un paso que luego se quita a cobrar sin pedirlos.
  const firma = !apagados && !sinFirmas && firmaEnElAlta(tipo)
  const pasos = apagados ? SIN_DOCUMENTOS : firma ? PASOS : SIN_FIRMAS
  const actual: Paso = pasos.includes(paso) ? paso : 'Resumen'
  const numero = pasos.indexOf(actual) + 1
  // Cambia cada vez que se llega a un paso. Después de un `await`, si ya es otra, la respuesta llegó tarde y no se avanza.
  const visita = useRef(0)
  useLayoutEffect(() => { visita.current += 1 }, [actual])
  const residente = tipo === 'residente'
  // Lo que llenó la persona en su celular se revisa aquí, desde que se retoma: a ella no se le dice.
  const { enUso, porSaber: celularPorSaber, revisar: revisarCelular, rechazo: rechazoDelCelular } = useCelularEnUso(d.celular, { dicho: celularDicho, activo: modo === 'caja' && (!!pre || actual === 'Titular') })
  // Salen impresos junto a la firma: el alta debe mandar los mismos que la ancla, en todos los tipos, o la API pide firmar otra vez (R-8).
  const nombre = d.nombre.trim()
  const unidadId = residente ? unidad?.id ?? null : null
  const documentos = useDocumentosDelAlta(altaId, {
    tipo, tenencia: residente && (d.tenencia === 'propietario' || d.tenencia === 'inquilino') ? d.tenencia : null,
    nombre: nombre || null, unidadId,
  }, modo === 'caja' && (!!pre || actual === 'Documentos' || actual === 'Firmas' || actual === 'Resumen'), !!pre)
  const lista = documentos.q.data
  // Lo último que se supo del almacén se recuerda: al cambiar un dato, la lista nueva tarda y el paso no debe aparecer y desaparecer.
  // Antes de la lista, lo dice la consulta del paso 1.
  const almacen = useAlmacenDelAlta(altaId, !pre)
  // Un pre-registro no se puede terminar sin almacén: sus pasos se quedan, y dicen por qué.
  const preSinAlmacen = !!pre && !!lista && !lista.habilitado
  const apagadosAhora = pre ? false : lista ? !lista.habilitado : almacen === false ? true : apagados
  if (apagados !== apagadosAhora) setApagados(apagadosAhora)
  const sinFirmasAhora = lista?.habilitado && firmaEnElAlta(tipo) ? lista.firmas.length + lista.firmasPendientes.length === 0 : sinFirmas
  if (sinFirmas !== sinFirmasAhora) setSinFirmas(sinFirmasAhora)
  const firmadasAhora = lista && !lista.vencida ? CLASES_FIRMA.filter((c) => lista.firmas.some((f) => f.clase === c && f.alCorriente)) : firmadas
  if (firmadas.join() !== firmadasAhora.join()) setFirmadas(firmadasAhora)
  // La ancla venció (24 horas): se empieza otra y el paso se vuelve a pedir. Si ya es de un alta guardada no: daría un segundo titular.
  const guardadaEn = yaGuardadaEn(documentos.q.error)
  if (lista?.vencida && !pre && reiniciadaDesde !== altaId) {
    setReiniciadaDesde(altaId)
    setAltaId(crypto.randomUUID())
    setVencidos(lista.vencidos)
    setFirmasVencidas(firmadas)
    setSinAlmacen(false)
    // A quien no se le venció ningún documento se le deja en «Firmas».
    if (paso === 'Resumen' || paso === 'Firmas') setPaso(firma && !residente && lista.vencidos.length === 0 ? 'Firmas' : 'Documentos')
  }
  if (anclaAjena(documentos.q.error) && !pre && !estrenadaPorAjena) {
    setEstrenadaPorAjena(true)
    setAltaId(crypto.randomUUID())
  }
  // Lo guardado para volver del cobro sigue a la ancla nueva: al recargar no se pierde lo que se suba en ella.
  useEffect(() => { if (restaurado) actualizar({ altaId }) }, [restaurado, actualizar, altaId])
  const horas = pre ? HORAS_PRE_REGISTRO : HORAS_ALTA
  const vencio = !!pre && !!lista?.vencida
  const habilitados = !!lista?.habilitado
  // Sin almacén (503 al subir) o sin poder leer lo subido.
  const caido = sinAlmacen || preSinAlmacen || (documentos.q.isError && guardadaEn === null)
  const bloqueo = actual === 'Documentos'
    ? motivoDeBloqueo({ subiendo, caido, residente: residente || preSinAlmacen, faltan: lista?.faltan ?? [] })
    : actual === 'Firmas' ? motivoSinFirmas(caido, lista?.firmasPendientes ?? []) : null
  const esperando = (actual === 'Documentos' || actual === 'Firmas') && !lista && !documentos.q.isError
  // A quien firma y al residente, siempre (así la API lo exige aunque su bandera siga apagada); a los demás, solo si subieron algo.
  const conDocumentos = !!pre || (!apagados && (residente || firma || (habilitados && vanALaFicha(lista!, false).length > 0)))
  const alSinAlmacen = useCallback(() => setSinAlmacen(true), [])
  const tenencia = residente ? TENENCIAS.find(([v]) => v === d.tenencia)?.[1].toLowerCase() ?? '' : ''
  const zona = useConfiguracion().data?.zonaHoraria
  // Sin ancla todavía (falló el PUT) se vuelve a crear; con ella, se lee.
  const reintentarDocumentos = () => { setSinAlmacen(false); if (lista) documentos.releer(); else void documentos.q.refetch() }

  const titular = (): CrearTitular => conDatosFiscales({
    tipo,
    nombre,
    ...(d.celular.trim() ? { celular: limpiarCelular(d.celular) } : {}),
    ...(d.correo.trim() ? { correo: normalizarCorreo(d.correo) ?? d.correo.trim() } : {}),
    ...(tipo === 'residente' ? { ...(d.tenencia ? { tenencia: d.tenencia } : {}) } : {}),
    ...(unidadId ? { unidadId } : {}),
    ...(tipo === 'proveedor' && d.razonSocial.trim() ? { razonSocial: d.razonSocial.trim() } : {}),
    ...(tipo === 'escolar' ? { ...(d.puesto ? { puesto: d.puesto } : {}), ...Object.fromEntries(escolares.filter((c) => d[c].trim()).map((c) => [c, d[c].trim()])) } : {}),
    ...(SIN_COBRO.includes(tipo) && d.dependenciaMotivo.trim() ? { dependenciaMotivo: d.dependenciaMotivo.trim() } : {}),
    // Vacía o solo espacios es «sin nota»: no viaja.
    ...(d.nota.trim() ? { nota: d.nota.trim() } : {}),
    ...(conDocumentos ? { documentosAlta: altaId } : {}),
  }, fiscales)
  const vehiculosLlenos = vehiculos.filter((v) => v.marcaModelo.trim() || v.placas.trim())
  const tagsLlenos = tags.filter((t) => t.numero.trim())
  const alta = (): AltaPayload => ({
    nombre,
    titular: titular(),
    vehiculos: vehiculosLlenos.map((v) => ({ ...(v.marcaModelo.trim() ? { marcaModelo: v.marcaModelo.trim() } : {}), ...(v.placas.trim() ? { placas: v.placas.trim() } : {}) })),
    tags: tagsLlenos.map((t) => ({ numero: t.numero.trim(), ...(t.vehiculo !== '' ? { vehiculoIndice: Number(t.vehiculo) } : {}) })),
  })
  // Al elegir o crear la unidad, el foco pasa a Siguiente: Enter avanza y no vuelve a crear la unidad.
  const elegirUnidad = (u: UnidadElegida | null) => {
    setUnidad(u)
    if (u) setTimeout(() => document.getElementById('alta-siguiente')?.focus(), 0)
  }
  const lleno = !!pre && vehiculos.length >= MAX_VEHICULOS
  const agregarVehiculo = () => {
    setErrores({})
    setVehiculos([...vehiculos, VEHICULO_VACIO])
    setTimeout(() => document.getElementById(`alta-veh-${vehiculos.length}`)?.focus(), 0)
  }
  const quitarVehiculo = (i: number) => {
    setErrores({})
    setVehiculos(vehiculos.filter((_, k) => k !== i))
    // Un TAG ligado al vehículo quitado queda sin vehículo; los índices de los demás se recorren.
    setTags(tags.map((t) => (t.vehiculo === '' ? t : Number(t.vehiculo) === i ? { ...t, vehiculo: '' } : Number(t.vehiculo) > i ? { ...t, vehiculo: String(Number(t.vehiculo) - 1) } : t)))
    setTimeout(() => document.getElementById('alta-agregar-vehiculo')?.focus(), 0)
  }
  const agregarTag = () => {
    setErrores({})
    setTags([...tags, { numero: '', vehiculo: '' }])
    setTimeout(() => document.getElementById(`alta-tag-${tags.length}`)?.focus(), 0)
  }
  const quitarTag = (i: number) => {
    setErrores({})
    setTags(tags.filter((_, k) => k !== i))
    setTimeout(() => document.getElementById('alta-agregar-tag')?.focus(), 0)
  }
  // Spec 042: con TAG siempre sigue un ticket, el de su cobro o el de su entrega; aquí solo se guarda sin TAG.
  const conTicket = tagsLlenos.length > 0
  // Sin la tarifa no se sabe si un especial paga mensualidad: lo dice la pantalla que sigue.
  const tarifa = useTarifa(tipo === 'personal_especial')
  const entrega = !cobraComo(tipo, tarifa.data?.mensualPersonalEspecial ?? null)

  const cuerpo = (): CuerpoAlta => {
    const a = alta()
    return { ...a.titular!, ...(a.vehiculos?.length ? { vehiculos: a.vehiculos } : {}) }
  }
  // Sin TAG la ficha lo avisa y deja el foco en Agregar TAG (FX-9, AC-UX-78).
  const claveAlta = useClaveDeAlta()
  const alTerminar = useAlTerminar()
  const { guardar, guardando, rechazo, faltan, olvidarRechazo, aviso, guardadaEn: guardadaAlGuardar, error: errorDelAlta } = useGuardarAlta((f) => {
    liberar()
    descartar(ref)
    // Spec 045: sin ticket, los documentos siguen al guardar. Mientras se averigua, el candado del alta sigue tomado.
    void faltanDocumentos(clientes, f.id).then((si) => alTerminar(
      () => navegar(si ? `/titular/${f.id}/documentos` : `/titular/${f.id}`, { replace: true, state: si ? { alta: 'sinTag' } : { sinTag: true } }),
      `El alta de ${f.nombre} se guardó`, { a: `/titular/${f.id}`, texto: 'Abrir' },
    ))
  }, pre?.id, (e) => {
    if (!rechazoDelCelular(e)) return
    setCelularDicho(d.celular)
    setPaso('Titular')
    setErrores(CELULAR_EN_USO)
  })
  const enDuda = aviso(cuerpo())
  const avisoDeDuda = actual === 'Resumen' ? enDuda : null
  // Se regresó aquí desde un cobro del que no se supo si se guardó: el pre-registro no se suelta, pudo quedar dado de alta.
  const cobroEnDuda = !!pre && leerDuda(claveAlta, deQuienEs(undefined, ref)) !== null
  // Ya es de un alta guardada: lo dijo la ancla o el Guardar.
  const yaGuardada = guardadaEn ?? guardadaAlGuardar
  // Spec 051: lo corregido se guarda al pasar de paso, siempre que haya cambiado: la API compara las firmas con el nombre y la unidad que ella tiene.
  const [guardado, setGuardado] = useState<string | null>(null)
  const [guardandoPre, setGuardandoPre] = useState(false)
  const [errorPre, setErrorPre] = useState<unknown>(null)
  const [candadoPre] = useState(crearCandado)
  const guardarPre = async (): Promise<boolean> => {
    if (!pre) return true
    // Lo mismo que irá en el alta, sin lo que es solo de la caja: la nota y la factura no salen de aquí.
    const t = titular()
    const body = { nombre: t.nombre, celular: t.celular ?? '', correo: t.correo, unidadId: t.unidadId, tenencia: t.tenencia, razonSocial: t.razonSocial, puesto: t.puesto, alumno: t.alumno, nivel: t.nivel, escuela: t.escuela, vehiculos: alta().vehiculos ?? [] }
    const texto = JSON.stringify(body)
    if (texto === guardado) return true
    if (!candadoPre.tomar()) return false
    setErrorPre(null)
    setGuardandoPre(true)
    try {
      documentos.poner(await guardarPreRegistro(pre.id, body))
      setGuardado(texto)
      return true
    } catch (e) {
      setErrorPre(e)
      // Pudo vencer o tomarlo otra caja: lo dice la lista.
      documentos.releer()
      return false
    } finally { setGuardandoPre(false); candadoPre.soltar() }
  }
  // En cualquier paso: lo que falle por esto (guardar, subir, firmar, abrir, registrar) vuelve a leer la lista, y ella lo dice.
  const perdida = pre && (perdidaDe(documentos.q.error) ?? perdidaDe(errorPre) ?? perdidaDe(errorDelAlta))
  const detenido = vencio || !!perdida || guardandoPre
  // Con algo corregido después de ir al cobro, ese cobro ya no vale: sin esto, la flecha del navegador lo abriría con lo de antes. Un pre-registro se guarda
  // así desde que se retoma: recargar no pierde los TAGs, la nota ni la factura. Si se perdió, solo queda lo de la caja.
  const capturado = JSON.stringify({ tipo, d, unidad, vehiculos, tags, fiscales, altaId, ref, ...(pre ? { preRegistro: pre } : {}) } satisfies BorradorAlta)
  const [alAbrir] = useState(capturado)
  const corregida = useRef(!!restaurado?.paso)
  const sePerdio = !!perdida
  useEffect(() => {
    if (!restaurado || (capturado === alAbrir && !corregida.current && !sePerdio)) return
    corregida.current = true
    const borrador = JSON.parse(capturado) as BorradorAlta
    corregir(sePerdio ? soloDeLaCaja(borrador) : { ...borrador, paso }, ref)
  }, [restaurado, capturado, alAbrir, paso, corregir, ref, sePerdio])
  // Se revisan al completar los 8 dígitos y al volver a la pestaña; fuera de su paso no hace falta.
  const disponibilidad = useDisponibilidad(actual === 'TAGs' ? tags.map((t) => t.numero) : [])
  const noSirve = hayQueNoSirve(disponibilidad)
  const revisar = useRevisarNumero()

  // Spec 050: al salir de «Documentos» y de «Firmas» se comprueba en la API lo que hay de verdad, con los datos de ahora. Vencida, se empieza otra ancla (arriba).
  async function seguirDeLaAncla() {
    const sigue = pasos[numero] ?? 'Resumen'
    if (bloqueo || esperando) return
    const donde = visita.current
    let l
    try {
      l = await documentos.comprobar()
    } catch (e) {
      if (visita.current !== donde) return
      if (yaGuardadaEn(e) !== null) return
      // A quien no es residente los documentos no lo detienen: sin poder leer (red, 5xx) sigue, como dice el aviso. Las firmas sí.
      if (actual === 'Documentos' && !residente) { setPaso(sigue); return }
      if (esAlmacenCaido(e)) setSinAlmacen(true)
      return
    }
    if (l.vencida || visita.current !== donde || (pre && !l.habilitado)) return
    if (residente && l.habilitado && l.faltan.length > 0) { setPaso('Documentos'); return }
    if (actual === 'Firmas' && l.habilitado && l.firmasPendientes.length > 0) return
    setPaso(sigue)
  }

  async function siguiente(e?: FormEvent) {
    e?.preventDefault()
    if (detenido || (pre && yaGuardada !== null)) return
    // Enter no sube, no firma ni avanza en Documentos y en Firmas: ahí Siguiente se toca.
    if (actual === 'Documentos' || actual === 'Firmas') return
    const donde = visita.current
    const nuevos: Errores = {}
    // Lo que llenó la persona también se revisa antes de guardarlo: si algo no sirve, se corrige en Titular.
    if (actual === 'Titular' || pre) {
      if (!d.nombre.trim()) nuevos['alta-nombre'] = 'Falta el nombre.'
      // Spec 040 (A4): obligatorio en todos los tipos.
      const malTelefono = d.celular.trim() ? errorCelular(d.celular) : MSG_CELULAR
      if (malTelefono) nuevos['alta-celular'] = malTelefono
      // Spec 028: obligatorio y sin opción marcada; va antes del correo, como en la pantalla.
      if (tipo === 'escolar' && !d.puesto) nuevos[ID_RELACION] = MSG_RELACION
      for (const c of escolares) if (!d[c].trim()) nuevos[`alta-${c}`] = FALTA_ESCOLAR[c]
      if (d.correo.trim() && !normalizarCorreo(d.correo)) nuevos['alta-correo'] = MSG_CORREO
      // Solo en el alta: en la API y la importación sigue opcional.
      if (tipo === 'residente' && !d.tenencia) nuevos['alta-tenencia'] = 'Elige el tipo de residente.'
      if (tipo === 'personal_especial' && !d.dependenciaMotivo.trim()) nuevos['alta-dependencia'] = 'Falta la dependencia o el motivo.'
      if (tipo === 'residente' && !unidad) nuevos['alta-unidad'] = 'Elige la unidad o crea una.'
      if (Object.keys(nuevos).length === 0) {
        // Casi siempre ya se sabe; solo espera a la consulta que va en camino.
        const ocupado = enUso ?? (celularPorSaber ? await revisarCelular() : null)
        if (visita.current !== donde) return
        if (ocupado) nuevos['alta-celular'] = MSG_EN_USO
      }
      if (actual !== 'Titular' && Object.keys(nuevos).length > 0) { setPaso('Titular'); setErrores(nuevos); return }
    }
    if (actual === 'Vehículos') {
      // P-OPC-5: un vehículo necesita marca o placas; si lo agregaron vacío, se quita o se llena.
      for (const [i, v] of vehiculos.entries()) {
        if (!v.marcaModelo.trim() && !v.placas.trim()) nuevos[`alta-veh-${i}`] = 'Escriba la marca o las placas, o quite este vehículo.'
      }
    }
    if (actual === 'TAGs') {
      const vistos = new Set<string>()
      for (const [i, t] of tags.entries()) {
        const n = t.numero.trim()
        if (!n) { nuevos[`alta-tag-${i}`] = 'Escribe el número del TAG o quita este renglón.'; continue }
        if (!NUMERO_DE_TAG.test(n)) nuevos[`alta-tag-${i}`] = `Faltan dígitos: un TAG tiene 8 y escribiste ${n.length}.`
        else if (vistos.has(n)) nuevos[`alta-tag-${i}`] = REPETIDO
        vistos.add(n)
      }
      if (Object.keys(nuevos).length === 0) {
        // El TAG que la caja no puede vender se avisa aquí (AC-UX-11 y spec 041), y no hasta el cobro.
        for (const [i, t] of tags.entries()) {
          const n = t.numero.trim()
          if (!n) continue
          const x = await revisar(n)
          if (visita.current !== donde) return
          if (x && !x.disponible) nuevos[`alta-tag-${i}`] = x.mensaje ?? 'Este TAG no se puede vender.'
        }
      }
    }
    setErrores(nuevos)
    if (Object.keys(nuevos).length === 0 && (await guardarPre()) && visita.current === donde) setPaso(pasos[numero] ?? 'Resumen')
  }

  // Resumen (FX-9 paso 6): los datos vacíos que la ficha marcará como "Falta dato" ya se ven así, sin Completar.
  const fila = (etiqueta: string, valor: string, vacio: { marcar: boolean; texto: string }) => (
    <Box key={etiqueta} sx={{ display: 'flex', gap: 1.5, alignItems: 'center' }}>
      <Typography component="dt" sx={{ color: 'text.secondary' }}>{etiqueta}</Typography>
      <Box component="dd" sx={{ m: 0 }}>{valor || <VacioDeDato marcar={vacio.marcar} texto={vacio.texto} />}</Box>
    </Box>
  )
  const van = habilitados ? vanALaFicha(lista!, residente) : []
  const resumen = () => (
    <Box component="dl" sx={{ display: 'grid', gap: 1, m: 0 }}>
      {fila(ETIQUETA_TELEFONO, d.celular.trim(), { marcar: true, texto: '' })}
      {fila('Correo', d.correo.trim(), { marcar: false, texto: 'Sin correo' })}
      {tipo === 'residente' && fila('Residente', TENENCIAS.find(([v]) => v === d.tenencia)?.[1] ?? '', { marcar: true, texto: '' })}
      {tipo === 'proveedor' && fila('Razón social', d.razonSocial.trim(), { marcar: true, texto: '' })}
      {tipo === 'escolar' && fila('Relación con la escuela', textoDeRelacion(d.puesto) ?? '', { marcar: true, texto: '' })}
      {SIN_COBRO.includes(tipo) && (tipo === 'personal_especial' || d.dependenciaMotivo.trim()) && fila('Dependencia o motivo', d.dependenciaMotivo.trim(), { marcar: true, texto: '' })}
      {escolares.includes('escuela') && fila('Escuela', d.escuela.trim(), { marcar: true, texto: '' })}
      {escolares.includes('alumno') && fila('Alumno', d.alumno.trim(), { marcar: true, texto: '' })}
      {escolares.includes('nivel') && fila('Nivel', NIVELES.find(([v]) => v === d.nivel)?.[1] ?? '', { marcar: true, texto: '' })}
      {fiscales && fila('Datos de facturación', fiscales.rfc, { marcar: true, texto: '' })}
      {d.nota.trim() && (
        <Box sx={{ display: 'flex', gap: 1.5 }}>
          <Typography component="dt" sx={{ color: 'text.secondary' }}>Nota</Typography>
          <Box component="dd" sx={{ m: 0, whiteSpace: 'pre-wrap', overflowWrap: 'anywhere' }}>{d.nota.trim()}</Box>
        </Box>
      )}
      {vehiculosLlenos.map((v, i) => (
        <Box key={i} sx={{ display: 'flex', gap: 1.5, alignItems: 'center', flexWrap: 'wrap' }}>
          <Typography component="dt" sx={{ color: 'text.secondary' }}>Vehículo {i + 1}</Typography>
          <Box component="dd" sx={{ m: 0, display: 'flex', gap: 1.5, alignItems: 'center', flexWrap: 'wrap' }}>
            {v.marcaModelo.trim() ? v.marcaModelo.trim() : <>Marca: <VacioDeDato marcar texto="" /></>}
            <span aria-hidden="true">·</span>
            {v.placas.trim() ? v.placas.trim() : <>Placas: <VacioDeDato marcar texto="" /></>}
          </Box>
        </Box>
      ))}
      {van.length > 0 && (
        <Box sx={{ display: 'flex', gap: 1.5, flexWrap: 'wrap' }}>
          <Typography component="dt" sx={{ color: 'text.secondary' }}>Documentos</Typography>
          <Box component="dd" sx={{ m: 0, overflowWrap: 'anywhere' }}>{van.join(' · ')}</Box>
        </Box>
      )}
      {firma && habilitados && firmadas.length > 0 && (
        <Box sx={{ display: 'flex', gap: 1.5, flexWrap: 'wrap' }}>
          <Typography component="dt" sx={{ color: 'text.secondary' }}>Firmas</Typography>
          <Box component="dd" sx={{ m: 0 }}>{firmadas.map((c) => FIRMA[c].corto).join(' · ')}</Box>
        </Box>
      )}
      <Box sx={{ display: 'flex', gap: 1.5 }}>
        <Typography component="dt" sx={{ color: 'text.secondary' }}>TAGs</Typography>
        <Box component="dd" sx={{ m: 0 }}>{tagsLlenos.length ? tagsLlenos.map((t) => t.numero).join(', ') : 'Sin TAG'}</Box>
      </Box>
    </Box>
  )

  if (!sesion || (rol !== 'cajero' && rol !== 'supervisor' && rol !== 'administrador')) return <SinPermiso pantalla="Dar de alta" rol={rol ?? 'cajero'} />
  // Un residente con almacén nunca llega al cobro sin sus documentos: un borrador de antes (sin `altaId`) o «Atrás» tras el 422 lo regresan al paso 4.
  const faltanAlResidente = residente && !apagados && !(lista?.habilitado && lista.faltan.length === 0)
  // Sin saber lo que falta firmar, tampoco: «Firmas» dice por qué.
  const faltaFirmar = firma && !(lista?.habilitado && lista.firmasPendientes.length === 0)
  const antesALoQueFalta = () => { if (!faltanAlResidente && !faltaFirmar) return false; setPaso(faltanAlResidente ? 'Documentos' : 'Firmas'); return true }
  const aCobro = () => {
    if (antesALoQueFalta()) return
    const borrador: BorradorAlta = { tipo, d, unidad, vehiculos, tags, fiscales, altaId, ref, ...(pre ? { preRegistro: pre } : {}) }
    recordar(borrador)
    navegar('/alta/cobrar', { state: { ref: porCobrar({ alta: { ...alta(), borrador } }, ref) } })
  }
  const salirSinSoltar = () => { liberar(); descartar(ref); navegar('/') }
  // En un escolar el correo va al final (frame 16): la relación queda junto a los datos de la escuela.
  const correo = (
    <Campo etiqueta="Correo (opcional)" id="alta-correo" value={d.correo} onChange={poner('correo')} placeholder="nombre@correo.example" error={!!errores['alta-correo']} helperText={errores['alta-correo']} />
  )
  // En móvil y tableta, Atrás y Siguiente van en la barra fija de abajo (UX-D7); `form` liga Siguiente a su formulario.
  const botones = (
    <>
    {noSirve && <Typography id="tag-no-sirve" sx={{ color: 'text.secondary', mb: bajoMd ? 2 : 0, textAlign: { md: 'right' } }}>{TAG_QUE_NO_SIRVE}</Typography>}
    {bloqueo && <Typography id="docs-bloqueo" role="status" sx={{ ...FALTA, mb: bajoMd ? 2 : 0, textAlign: { md: 'right' } }}>{bloqueo}</Typography>}
    <Box sx={bajoMd ? { display: 'flex', flexDirection: 'row-reverse', gap: 3 } : { display: 'flex', flexDirection: 'row-reverse', gap: 3, justifyContent: 'flex-start' }}>
      {actual !== 'Resumen' ? (
        <Button id="alta-siguiente" disabled={noSirve || !!bloqueo || esperando || detenido || (pre && yaGuardada !== null) || ((actual === 'Documentos' || actual === 'Firmas') && yaGuardada !== null)} aria-describedby={noSirve ? 'tag-no-sirve' : bloqueo ? 'docs-bloqueo' : undefined}
          {...(actual === 'Documentos' || actual === 'Firmas' ? { type: 'button' as const, onClick: () => void seguirDeLaAncla() } : { type: 'submit' as const, form: 'alta-form' })} variant="contained" sx={{ gap: 2, ...(bajoMd ? { flex: 1, minHeight: 48 } : {}) }}>Siguiente <Tecla sx={{ bgcolor: 'transparent', color: 'inherit', borderColor: 'currentColor' }}>Enter</Tecla></Button>
      ) : conTicket ? (
        <Button variant="contained" disabled={(documentos.q.isPending && !apagados) || yaGuardada !== null || detenido} onClick={aCobro} sx={{ gap: 2, ...(bajoMd ? { flex: 1, minHeight: 48 } : {}) }}>{entrega ? 'Ir a la entrega' : 'Cobrar el alta'} <Tecla sx={{ bgcolor: 'transparent', color: 'inherit', borderColor: 'currentColor' }}>Enter</Tecla></Button>
      ) : (
        <Button variant="contained" disabled={guardando || (documentos.q.isPending && !apagados) || yaGuardada !== null || detenido} onClick={() => { if (!antesALoQueFalta()) guardar(cuerpo()) }} sx={{ gap: 2, ...(bajoMd ? { flex: 1, minHeight: 48 } : {}) }}>Guardar <Tecla sx={{ bgcolor: 'transparent', color: 'inherit', borderColor: 'currentColor' }}>Enter</Tecla></Button>
      )}
      <Button variant="outlined" disabled={guardandoPre} onClick={() => (numero === 1 ? cancelar() : setPaso(pasos[numero - 2]!))} sx={{ gap: 2, ...(bajoMd ? { flex: 1, minHeight: 48 } : {}) }}>{numero === 1 ? 'Cancelar' : bajoMd ? 'Atrás' : 'Volver'} <Tecla>Esc</Tecla></Button>
    </Box>
    </>
  )

  if (yaNoEsta) return <Cargando />
  // Al recargar con un QR todavía no se sabe si se ofrece: un alta vacía aquí no pasaría de Documentos.
  if (modo === 'residente' && !conPreRegistro.hay) {
    return (
      <Box sx={{ maxWidth: 1000 }}>
        <Box sx={{ mb: 3 }}>
          <Ruta tramos={[{ etiqueta: 'Caja', a: '/' }, { etiqueta: 'Alta de titular' }]} />
          <Typography variant="h1" component="h1">Alta de titular</Typography>
        </Box>
        {conPreRegistro.error ? <SinMostrar onReintentar={conPreRegistro.reintentar} /> : <Cargando />}
      </Box>
    )
  }
  if (modo === 'residente') return <PreRegistro tipo={seLlenaEnCelular(tipo) ? tipo : 'residente'} unidad={unidad} onTipo={elegirTipo} onUnidad={elegirUnidad} onModo={setModo} />
  const pantalla = (
    <>
    <Box sx={{ maxWidth: 1000 }}>
      <Box sx={{ mb: 3 }}>
        <Ruta tramos={[{ etiqueta: 'Caja', a: '/' }, { etiqueta: 'Alta de titular' }]} />
        <Typography variant="h1" component="h1">Alta de titular</Typography>
        <Typography role="status" variant="subtitle2">Paso {numero} de {pasos.length} · {actual}</Typography>
      </Box>
      {!bajoMd && <Box role="list" aria-label="Pasos del alta" sx={{ display: 'flex', gap: 2, mb: 3 }}>
        {pasos.map((p, i) => (
          <Box key={p} role="listitem" aria-current={numero === i + 1 ? 'step' : undefined}
            sx={{ px: 3, py: 1.5, borderRadius: 1.5, border: 1, borderColor: numero === i + 1 ? 'primary.main' : 'hairline', bgcolor: numero === i + 1 ? 'primary.main' : 'background.paper', color: numero === i + 1 ? 'primary.contrastText' : 'text.primary', fontWeight: 600 }}>
            {i + 1} {p}
          </Box>
        ))}
      </Box>}
      {pre && actual !== 'Resumen' && <DelPreRegistro unidad={residente ? unidad?.clave ?? null : null} />}

      <Box sx={{ display: 'grid', gridTemplateColumns: actual === 'Titular' && tipo === 'residente' ? { xs: 'minmax(0, 1fr)', md: 'minmax(0, 1.5fr) minmax(0, 1fr)' } : 'minmax(0, 1fr)', gap: 4, alignItems: 'start' }}
        onKeyDown={(e) => { if (e.key === 'Escape' && !(e.target as HTMLElement).closest('[role=listbox]')) cancelar() }}>
        <Panel>
          <Box component="form" id="alta-form" noValidate onSubmit={(e) => void siguiente(e)} sx={{ display: 'grid', gap: 3 }}>
            {actual !== 'Titular' && <Typography variant="h2" component="h2" sx={{ fontSize: 17, fontWeight: 700, overflowWrap: 'anywhere' }}>{actual === 'Vehículos' ? `Vehículos de ${d.nombre}` : actual === 'TAGs' ? `TAGs de ${d.nombre}` : actual === 'Documentos' ? `Documentos de ${d.nombre}` : actual === 'Firmas' ? `Firmas de ${d.nombre}` : 'Resumen antes de guardar'}</Typography>}

            {actual === 'Titular' && (
              <>
                {conPreRegistro.hay && !pre && <QuienLlena modo="caja" onModo={elegirModo} />}
                {/* El tipo de un pre-registro no se cambia: la API no lo acepta, y de él dependen los documentos y las firmas. */}
                {pre ? <Box><Typography variant="subtitle2">Tipo de titular</Typography><div>{TIPO_TITULAR[tipo]}</div><Typography variant="body2" sx={{ color: 'text.secondary' }}>No se puede cambiar. Si está mal, hay que empezar otro.</Typography></Box> : <Box>
                  <Typography variant="subtitle2" id="alta-tipo" sx={{ mb: 1 }}>Tipo de titular</Typography>
                  <ToggleButtonGroup exclusive size="small" color="primary" value={tipo} aria-labelledby="alta-tipo" orientation={bajoSm ? 'vertical' : 'horizontal'} fullWidth={bajoSm} onChange={(_, v: Tipo | null) => v && elegirTipo(v)}>
                    {tipos.map((t) => <ToggleButton key={t} value={t} sx={{ textTransform: 'none', height: { xs: 44, md: 36 }, px: 3 }}>{TIPO_TITULAR[t]}</ToggleButton>)}
                  </ToggleButtonGroup>
                </Box>}
                <Box sx={{ display: 'grid', gridTemplateColumns: { xs: '1fr', md: '1fr 1fr' }, gap: 3 }}>
                  <Campo etiqueta="Nombre" id="alta-nombre" autoFocus value={d.nombre} onChange={poner('nombre')} error={!!errores['alta-nombre']} helperText={errores['alta-nombre']} />
                  <CampoTelefono id="alta-celular" valor={d.celular} onCambio={(celular) => setD({ ...d, celular })} error={enUso ? <AvisoEnUso de={enUso} /> : errores['alta-celular'] === MSG_EN_USO ? undefined : errores['alta-celular']} />
                  {tipo !== 'escolar' && correo}
                  {tipo === 'residente' && (
                    <Campo etiqueta="Tipo de residente" id="alta-tenencia" select value={d.tenencia} onChange={poner('tenencia')} error={!!errores['alta-tenencia']} helperText={errores['alta-tenencia']}
                      slotProps={{ select: { displayEmpty: true, renderValue: (v) => TENENCIAS.find(([n]) => n === v)?.[1] ?? <Box component="span" sx={{ color: 'text.secondary' }}>Elige…</Box> } }}>
                      {TENENCIAS.map(([v, t]) => <MenuItem key={v} value={v}>{t}</MenuItem>)}
                    </Campo>
                  )}
                  {tipo === 'proveedor' && <Campo etiqueta="Razón social (opcional)" value={d.razonSocial} onChange={poner('razonSocial')} />}
                  {tipo === 'escolar' && <CampoRelacion valor={d.puesto} error={d.puesto ? undefined : errores[ID_RELACION]} onElegir={(puesto) => setD({ ...d, puesto })} />}
                  {escolares.includes('escuela') && <Campo etiqueta="Escuela" id="alta-escuela" value={d.escuela} onChange={poner('escuela')} error={!!errores['alta-escuela']} helperText={errores['alta-escuela']} />}
                  {escolares.includes('alumno') && <Campo etiqueta="Alumno" id="alta-alumno" value={d.alumno} onChange={poner('alumno')} error={!!errores['alta-alumno']} helperText={errores['alta-alumno']} />}
                  {escolares.includes('nivel') && (
                    <Campo etiqueta="Nivel" id="alta-nivel" select value={d.nivel} onChange={poner('nivel')} error={!!errores['alta-nivel']} helperText={errores['alta-nivel']}
                      slotProps={{ select: { displayEmpty: true, renderValue: (v) => NIVELES.find(([n]) => n === v)?.[1] ?? <Box component="span" sx={{ color: 'text.secondary' }}>Elige…</Box> } }}>
                      {NIVELES.map(([v, t]) => <MenuItem key={v} value={v}>{t}</MenuItem>)}
                    </Campo>
                  )}
                  {tipo === 'escolar' && correo}
                  {SIN_COBRO.includes(tipo) && (
                    <Box sx={{ gridColumn: '1 / -1' }}>
                      <Campo etiqueta={tipo === 'personal_especial' ? 'Dependencia o motivo' : 'Dependencia o motivo (opcional)'} id="alta-dependencia" value={d.dependenciaMotivo} onChange={poner('dependenciaMotivo')}
                        error={!!errores['alta-dependencia']} helperText={errores['alta-dependencia'] ?? 'Sin cobro: sus TAGs entran solos a la siguiente carga al panel.'} />
                    </Box>
                  )}
                </Box>
                {tipo === 'residente' && <SelectorUnidad elegida={unidad} onElegir={elegirUnidad} error={errores['alta-unidad']} />}
                {falloFacturacion && <SinSaberFacturacion titulo="No se pudo abrir la facturación" texto="Los datos también se pueden agregar después, en su ficha." onReintentar={saberFacturacion} />}
                {catalogo && <FacturacionDelAlta datos={fiscales} onAbrir={() => setCapturandoFiscales(true)} onQuitar={() => { setFiscales(null); alBotonFiscal() }} />}
                <CampoNota etiqueta="Nota (opcional)" id="alta-nota" ayuda="La ve la caja al cobrar." valor={d.nota} onCambio={(nota) => setD({ ...d, nota })} />
              </>
            )}

            {actual === 'Vehículos' && (
              <>
                <Typography sx={{ color: 'text.secondary' }}>Opcional: marca o placas de cada vehículo. Se pueden ligar a un TAG en el siguiente paso.</Typography>
                {vehiculos.map((v, i) => (
                  <Box key={i} sx={{ display: 'grid', gridTemplateColumns: { xs: '1fr', md: '1fr 1fr auto' }, gap: 3, alignItems: 'start' }}>
                    <Campo etiqueta={`Marca y modelo del vehículo ${i + 1} (opcional)`} id={`alta-veh-${i}`} value={v.marcaModelo} onChange={(e) => setVehiculos(vehiculos.map((x, k) => (k === i ? { ...x, marcaModelo: e.target.value } : x)))}
                      error={!!errores[`alta-veh-${i}`]} helperText={errores[`alta-veh-${i}`]} slotProps={{ htmlInput: { maxLength: MAX_MARCA_MODELO } }} />
                    <CampoPlacas etiqueta={`Placas del vehículo ${i + 1} (opcional)`} valor={v.placas} onCambio={(placas) => setVehiculos(vehiculos.map((x, k) => (k === i ? { ...x, placas } : x)))} invalido={!!errores[`alta-veh-${i}`]} />
                    <Button variant="text" onClick={() => quitarVehiculo(i)} aria-label={`Quitar vehículo ${i + 1}`} sx={{ mt: { xs: 0, md: 6 }, justifySelf: 'start' }}>Quitar</Button>
                  </Box>
                ))}
                <Box><Button id="alta-agregar-vehiculo" autoFocus variant="outlined" disabled={lleno} aria-describedby={lleno ? 'alta-tope-vehiculos' : undefined} onClick={agregarVehiculo}>Agregar vehículo</Button></Box>
                {lleno && <Typography id="alta-tope-vehiculos" sx={{ color: 'text.secondary' }}>{TOPE_VEHICULOS}</Typography>}
              </>
            )}

            {actual === 'TAGs' && (
              <>
                <Typography sx={{ color: 'text.secondary' }}>Opcional: uno o varios números de 8 dígitos y, si quieres, el vehículo de cada uno. Sin TAG el titular se guarda sin cobro.</Typography>
                {tags.map((t, i) => (
                  <Box key={i} sx={{ display: 'grid', gridTemplateColumns: { xs: '1fr', md: '1fr 1fr auto' }, gap: 3, alignItems: 'start' }}>
                    <CampoNumeroDeTag etiqueta={`Número de TAG ${i + 1} (8 dígitos)`} id={`alta-tag-${i}`} valor={t.numero} excluir={tags.filter((_, k) => k !== i).map((x) => x.numero)}
                      onNumero={(numero) => setTags(tags.map((x, k) => (k === i ? { ...x, numero } : x)))}
                      {...ayudaDeNumero(disponibilidad.get(t.numero), errores[`alta-tag-${i}`])} />
                    <Campo etiqueta="Vehículo (opcional)" select value={t.vehiculo} slotProps={{ select: { displayEmpty: true } }} onChange={(e) => setTags(tags.map((x, k) => (k === i ? { ...x, vehiculo: e.target.value } : x)))}>
                      <MenuItem value="">Sin vehículo</MenuItem>
                      {vehiculos.map((v, k) => <MenuItem key={k} value={String(k)}>{[v.marcaModelo, v.placas].filter(Boolean).join(' · ')}</MenuItem>)}
                    </Campo>
                    <Button variant="text" onClick={() => quitarTag(i)} aria-label={`Quitar TAG ${i + 1}`} sx={{ mt: { xs: 0, md: 6 }, justifySelf: 'start' }}>Quitar</Button>
                  </Box>
                ))}
                <Box><Button id="alta-agregar-tag" autoFocus variant="outlined" onClick={agregarTag}>Agregar TAG</Button></Box>
                <Typography variant="body2" sx={{ color: 'text.secondary' }}>Con errores, Enter no avanza: el foco va al primer campo con error y lo ya capturado se conserva.</Typography>
              </>
            )}

            {/* Con un envío en duda no: si se guardó, el teléfono ya es de este mismo titular. */}
            {pre && enUso && actual !== 'Titular' && !vencio && !perdida && yaGuardada === null && !guardando && enDuda === null && !cobroEnDuda && (
              <AvisoDeError titulo={TELEFONO_EN_USO} accion={<Button variant="outlined" onClick={() => { setPaso('Titular'); setErrores(CELULAR_EN_USO) }} sx={TOCA}>Volver a Titular</Button>}><VerFichaDe de={enUso} /></AvisoDeError>
            )}
            {vencio && (
              <AvisoDeError titulo="Este pre-registro ya venció." accion={<Button variant="outlined" onClick={salirSinSoltar} sx={TOCA}>Volver a Caja</Button>}>Pasaron 48 horas o se canceló. Hay que empezar otro.</AvisoDeError>
            )}
            {errorPre !== null && !perdida && !vencio && <AvisoDeError titulo="No se guardó.">{mensajeDe(errorPre) ?? porQueNo(errorPre)}</AvisoDeError>}
            {yaGuardada !== null && (pre || actual === 'Documentos' || actual === 'Firmas' || actual === 'Resumen') && (
              <AvisoDeError titulo={YA_SE_GUARDO} accion={yaGuardada ? <Button variant="outlined" onClick={() => { liberar(); descartar(ref); navegar(`/titular/${yaGuardada}`, { replace: true }) }} sx={TOCA}>{VER_AL_TITULAR}</Button> : undefined}>{null}</AvisoDeError>
            )}
            {actual === 'Documentos' && yaGuardada === null && !vencio && (lista?.habilitado ? (
              <PasoDocumentos altaId={altaId} residente={residente} tenencia={tenencia} d={lista} vencidos={vencidos} preRegistro={pre ? { nombre } : undefined}
                caido={caido} zona={zona} onLista={documentos.poner} onReleer={documentos.releer} onReintentar={reintentarDocumentos} onCaido={alSinAlmacen} onOcupado={setSubiendo} />
            ) : documentos.q.isError || preSinAlmacen ? (
              <AvisoDeError titulo="Los documentos no se pueden guardar ahora." accion={<Button variant="outlined" onClick={reintentarDocumentos} sx={TOCA}>Reintentar</Button>}>
                {preSinAlmacen ? 'Sin ellos no se puede terminar este pre-registro. Lo que ya se subió y se firmó no se pierde. Intenta en unos minutos; si sigue igual, avisa a un administrador.'
                  : residente ? 'Sin ellos no se puede dar de alta a un residente. Intenta en unos minutos; si sigue igual, avisa a un administrador.' : 'Puedes seguir sin ellos y subirlos después desde su ficha.'}
              </AvisoDeError>
            ) : <Cargando />)}
            {actual === 'Firmas' && yaGuardada === null && !vencio && (lista?.habilitado ? (
              <PasoFirmas key={altaId} altaId={altaId} tipo={tipo} quien={[TIPO_TITULAR[tipo], tenencia].filter(Boolean).join(', ')} nombre={nombre} atendio={sesion.usuario.nombre} rol={rol} d={lista} vencidas={firmasVencidas} horas={horas}
                caido={caido} zona={zona} onLista={documentos.poner} onReleer={documentos.releer} onReintentar={reintentarDocumentos} onCaido={alSinAlmacen} onGuardado={() => setSinAlmacen(false)} onCorregir={() => setPaso('Titular')} />
            ) : documentos.q.isError || preSinAlmacen ? <FirmasCaidas onReintentar={reintentarDocumentos} /> : <Cargando />)}

            {actual === 'Resumen' && (
              <>
                <Typography>{nombre} · {TIPO_TITULAR[tipo]}{unidadId && unidad ? ` · ${unidad.clave}` : ''}</Typography>
                {resumen()}
                <Typography sx={{ color: 'text.secondary' }}>
                  {tagsLlenos.length === 0
                    ? 'Sin TAG: se guarda sin cobro. Después se le agrega uno desde su ficha.'
                    : !entrega
                      ? 'Los TAGs que se cobran se dan de alta junto con su primer cobro: si el ticket no se confirma, no queda nada guardado. El TAG nuevo se propone en el cobro y lo puedes quitar.'
                      : `${TIPO_TITULAR[tipo]}, sin cobro. Al registrar la entrega se guarda todo y sale un ticket en $0.00.`}
                </Typography>
                {faltan ? (
                  <AvisoDeError titulo="No se guardó el alta." accion={<Button variant="outlined" onClick={() => { olvidarRechazo(); documentos.releer(); setPaso(pasoQueFalta(faltan)) }} sx={TOCA}>Volver a {pasoQueFalta(faltan)}</Button>}>{rechazoSinTag(faltan, horas)}</AvisoDeError>
                ) : rechazo && yaGuardada === null && !perdida && <Typography role="alert" color="error">{rechazo}</Typography>}
                {avisoDeDuda && <Typography role="alert" color="error">{avisoDeDuda}</Typography>}
              </>
            )}

            {!bajoMd && botones}
          </Box>
        </Panel>
        {actual === 'Titular' && tipo === 'residente' && <CrearUnidad onCreada={elegirUnidad} />}
      </Box>
    </Box>
    {bajoMd && <BarraDeAccion aria-label="Atrás y Siguiente">{botones}</BarraDeAccion>}
    {perdida && <PerdioElPreRegistro perdida={perdida} onSalir={() => { liberar(); navegar('/') }} />}
    {/* Fuera del formulario y de su Esc: en React, lo que pasa en un diálogo sube a quien lo pinta. */}
    {capturandoFiscales && catalogo && (
      <DialogoFacturacion catalogo={catalogo} inicial={fiscales} onCerrar={() => setCapturandoFiscales(false)}
        onGuardar={(datos) => { setFiscales(datos); setCapturandoFiscales(false); alBotonFiscal() }} />
    )}
    </>
  )
  // Sin saber si se guardó no se pregunta ni se suelta: pudo quedar dada de alta.
  return pre ? (
    <AlSalirSuelta id={pre.id} venceEn={pre.venceEn} zona={zona} referencia={ref} libre={libre} perdido={!!perdida}
      callada={guardando || enDuda !== null || cobroEnDuda || vencio || yaGuardada !== null} onSalir={() => descartar(ref)}>{pantalla}</AlSalirSuelta>
  ) : pantalla
}

const TAG_VACIO: TagConVehiculo = { numero: '', vehiculo: '', marcaModelo: '', placas: '' }

// "Agregar TAG" desde la ficha (SPEC 004, mockups 09 a 11): los números nuevos y sus vehículos nuevos van al cobro,
// que los da de alta en el ticket; si el cobro no se confirma, no se crea nada.
export function AgregarTag() {
  const { id = '' } = useParams()
  const navegar = useNavigate()
  const ficha = useFicha(id)
  const tarifa = useTarifa(ficha.data?.tipo === 'personal_especial')
  const porCobrar = usePorCobrar()
  // Cada entrada del historial lleva su referencia, también al recargar: así se sabe a qué cobro corresponde lo que se escriba.
  const restaurar = (useLocation().state as RegresoAlAlta | null)?.restaurar
  const clave = useClaveDeAlta()
  const [ref] = useState(() => restaurar ?? crypto.randomUUID())
  useEffect(() => { if (restaurar !== ref) navegar(`/titular/${id}/agregar-tag`, { replace: true, state: { restaurar: ref } satisfies RegresoAlAlta }) }, [restaurar, ref, navegar, id])
  const [tags, ponerTags] = useState<TagConVehiculo[]>(() => leerDelHistorial<PorCobrar>(clave, ref)?.tagsCorregidos ?? [TAG_VACIO])
  // Lo que se escribe al regresar del cobro lo deja sin nada que cobrar, como en el alta.
  const setTags = (nuevos: TagConVehiculo[]) => { ponerTags(nuevos); if (leerDelHistorial(clave, ref)) porCobrar({ tagsCorregidos: nuevos }, ref) }
  const cancelar = () => { borrarDelHistorial(clave, ref); navegar(`/titular/${id}`) }
  const [errores, setErrores] = useState<Errores>({})
  useEffect(() => enfocarPrimero(errores), [errores])
  const disponibilidad = useDisponibilidad(tags.map((t) => t.numero))
  const noSirve = hayQueNoSirve(disponibilidad)
  const revisar = useRevisarNumero()
  if (ficha.isPending) return <Cargando />
  if (ficha.isError) return <ErrorConReintento error={ficha.error} onReintentar={() => void ficha.refetch()} />
  const vehiculosDelTitular = ficha.data.vehiculos
  const entrega = !cobraComo(ficha.data.tipo, tarifa.data?.mensualPersonalEspecial ?? null)
  const cambiar = (i: number, cambio: Partial<TagConVehiculo>) => setTags(tags.map((x, k) => (k === i ? { ...x, ...cambio } : x)))

  async function seguir(e: FormEvent) {
    e.preventDefault()
    const nuevos: Errores = {}
    const llenos = tags.map((t, i) => ({ ...t, i, numero: t.numero.trim() })).filter((t) => t.numero)
    if (llenos.length === 0) nuevos['agregar-tag-0'] = 'Escribe al menos un número de TAG.'
    for (const t of llenos) {
      if (!NUMERO_DE_TAG.test(t.numero)) nuevos[`agregar-tag-${t.i}`] = `Faltan dígitos: un TAG tiene 8 y escribiste ${t.numero.length}.`
      else {
        const x = await revisar(t.numero)
        if (x && !x.disponible) nuevos[`agregar-tag-${t.i}`] = x.mensaje ?? 'Este TAG no se puede vender.'
      }
      if (faltaVehiculoNuevo(t)) nuevos[`agregar-veh-${t.i}`] = MSG_VEHICULO_NUEVO
    }
    setErrores(nuevos)
    if (Object.keys(nuevos).length > 0) return
    // El vehículo nuevo viaja en el borrador del ticket (`alta.vehiculos` + `vehiculoIndice`): se crea con el cobro.
    const { vehiculos, tags: tagsDelAlta } = tagsConVehiculos(llenos)
    const alta: AltaPayload = { nombre: ficha.data!.nombre, titularId: id, ...(vehiculos.length ? { vehiculos } : {}), tags: tagsDelAlta }
    navegar(`/titular/${id}/cobrar`, { state: { ref: porCobrar({ alta }, ref) } })
  }

  return (
    <Box sx={{ maxWidth: 640 }}>
      <Panel>
        <Box component="form" noValidate onSubmit={(e) => void seguir(e)} onKeyDown={(e) => { if (e.key === 'Escape' && !(e.target as HTMLElement).closest('[role=listbox]')) cancelar() }} sx={{ display: 'grid', gap: 3 }}>
          <Box>
            <Ruta tramos={[{ etiqueta: 'Caja', a: '/' }, { etiqueta: ficha.data.nombre, a: `/titular/${id}` }, { etiqueta: 'Agregar TAG' }]} />
            <Typography variant="h1" component="h1">Agregar TAG a {ficha.data.nombre}</Typography>
          </Box>
          <Typography sx={{ color: 'text.secondary' }}>Los TAGs nuevos y sus vehículos nuevos se dan de alta junto con {entrega ? 'su entrega; si no se registra' : 'su cobro; si no se confirma'}, no se guarda nada.</Typography>
          {tags.map((t, i) => (
            <Box key={i} role="group" aria-labelledby={`agregar-grupo-${i}`} sx={{ display: 'grid', gap: 3, borderTop: 1, borderColor: 'hairline', pt: 3 }}>
              <Typography id={`agregar-grupo-${i}`} component="h3" sx={{ m: 0, fontSize: 13, fontWeight: 700 }}>TAG {i + 1}</Typography>
              <Box sx={{ display: 'grid', gridTemplateColumns: { xs: 'minmax(0, 1fr)', sm: 'repeat(2, minmax(0, 1fr))' }, gap: 3, alignItems: 'start' }}>
                <CampoNumeroDeTag etiqueta={`Número de TAG ${i + 1} (8 dígitos)`} id={`agregar-tag-${i}`} autoFocus={i === 0} valor={t.numero}
                  excluir={tags.filter((_, k) => k !== i).map((x) => x.numero)} onNumero={(numero) => cambiar(i, { numero })}
                  {...ayudaDeNumero(disponibilidad.get(t.numero), errores[`agregar-tag-${i}`])} />
                <SelectorVehiculo etiqueta={`Vehículo del TAG ${i + 1} (opcional)`} valor={t.vehiculo} vehiculos={vehiculosDelTitular} onCambio={(vehiculo) => cambiar(i, { vehiculo })} />
              </Box>
              {t.vehiculo === VEHICULO_NUEVO && (
                <CamposVehiculoNuevo id={`agregar-veh-${i}`} marcaModelo={t.marcaModelo} placas={t.placas} error={errores[`agregar-veh-${i}`]} onCambio={(c) => cambiar(i, c)} />
              )}
            </Box>
          ))}
          <Box><Button variant="text" onClick={() => setTags([...tags, TAG_VACIO])}>+ Agregar otro TAG</Button></Box>
          {noSirve && <Typography id="tag-no-sirve" sx={{ color: 'text.secondary', textAlign: 'right' }}>{TAG_QUE_NO_SIRVE}</Typography>}
          <Box sx={{ display: 'flex', gap: 3, justifyContent: 'flex-end' }}>
            <Button variant="outlined" onClick={cancelar} sx={{ gap: 2 }}>Cancelar <Tecla>Esc</Tecla></Button>
            <Button type="submit" variant="contained" disabled={noSirve} aria-describedby={noSirve ? 'tag-no-sirve' : undefined} sx={{ gap: 2 }}>{entrega ? 'Ir a la entrega' : 'Cobrar'} <Tecla sx={{ bgcolor: 'transparent', color: 'inherit', borderColor: 'currentColor' }}>Enter</Tecla></Button>
          </Box>
        </Box>
      </Panel>
    </Box>
  )
}
