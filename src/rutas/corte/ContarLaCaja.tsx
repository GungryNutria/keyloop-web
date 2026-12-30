import Box from '@mui/material/Box'
import Button from '@mui/material/Button'
import Typography from '@mui/material/Typography'
import useMediaQuery from '@mui/material/useMediaQuery'
import { useEffect, useEffectEvent, useRef, useState } from 'react'
import { Navigate, useNavigate, useSearchParams } from 'react-router-dom'
import { ErrorDeApi } from '../../api/errores'
import { useAviso } from '../../componentes/Avisos'
import { BarraDeAccion } from '../../componentes/BarraDeAccion'
import { Campo } from '../../componentes/Campo'
import { CampoMonto } from '../../componentes/CampoMonto'
import { Cargando, ErrorConReintento } from '../../componentes/Estados'
import { Panel } from '../../componentes/Panel'
import { Ruta } from '../../componentes/Ruta'
import { Tecla } from '../../componentes/Tecla'
import { borrarConteo, claveDeConteo, guardarConteo, leerConteo } from '../../lib/conteoEnCurso'
import { esSinConexion } from '../../lib/accionDirecta'
import { formatoFecha, formatoFechaConDia, formatoHora, formatoMoneda } from '../../lib/formato'
import { useAnchoMinimo } from '../../lib/medidas'
import type { SesionVista } from '../../sesion/sesion'
import {
  cambioDelEsperado, cifrasVistas, cuentaDe, cuerpoDelCierre, errorAlCerrar, ESPERADO_CAMBIO, esAtrasado, esMiCierre, esperadoDe, ID_CAMPO, LARGO_OBSERVACIONES, pideObservaciones, retiroDeMas, REVISA_TU_CONTEO, rutaDeContar, rutaDelCorte, sinContar,
  textoSinContar, validarConteo, type CampoCierre, type CierreDia, type CifrasVistas, type Conteo, type ConteoGuardado, type ErroresCierre, type TrasContar,
} from './cierre'
import { pesosORaya } from './correccion'
import { AvisoDeEfectivoPosterior } from './AvisoDeEfectivoPosterior'
import { ConContador } from './ConContador'
import { ConfirmarCierre } from './ConfirmarCierre'
import { sinCorteParaElCajero, useCerrarDia, yaEsOtroDia } from './datos'
import { BILLETES, calcularCaptura, MONEDAS, piezasEscritas, SIN_CONTAR, TODAS } from './denominaciones'
import { AVISO, MONO, TEXTO_EN_CIFRA } from './Etiquetas'
import { GrupoDePiezas } from './GrupoDePiezas'
import { Diferencia, Renglon } from './Renglon'
import { RetiroParaCorte } from './RetiroParaCorte'
import { TecladoParaContar } from './TecladoParaContar'
import { useCorteDe } from './useCorteDe'

const VACIO: Conteo = { inicial: null, piezas: SIN_CONTAR, retiro: null, observaciones: '' }
const ID_CAMBIO = 'cifras-nuevas'
const CAMPO_DE_44 = { '& .MuiOutlinedInput-root': { minHeight: 44 } } as const

/** `/corte/contar?dia=` (spec 053): se cuentan los billetes y las monedas, se anota el retiro si lo hay y se cierra el día. */
export function ContarLaCaja({ sesion }: { sesion: SesionVista }) {
  const { config, dia, cierre, cajero } = useCorteDe(sesion)
  const [params] = useSearchParams()
  const navegar = useNavigate()
  const avisar = useAviso()
  // Pasó la medianoche con la pantalla abierta: este conteo ya no lo puede cerrar el cajero. Se dice, en vez de vaciar las casillas sin más.
  // Se entera por el corte (403) o por la configuración, la que conteste primero.
  const alAbrir = useRef('')
  const enCurso = useRef<EnCurso>({ empezo: false, enDuda: false })
  const vencido = cajero && yaEsOtroDia(cierre.error)
  const alCambiarElDia = useEffectEvent(() => {
    if (!cajero || !dia) return
    alAbrir.current ||= dia
    if (!vencido && dia === alAbrir.current) return
    const { empezo, enDuda } = enCurso.current
    const trasContar: TrasContar | null = empezo || enDuda ? { usuarioId: sesion.usuario.id, privadaId: sesion.privadaActiva?.id, dia: alAbrir.current, paso: 'cambioElDia', enDuda } : null
    if (!trasContar) avisar('Cambió el día: solo puedes cerrar el de hoy.')
    void navegar('/corte', { replace: true, state: { trasContar } })
  })
  useEffect(() => { alCambiarElDia() }, [dia, vencido])
  if (config.isError && !config.data) return <ErrorConReintento error={config.error} onReintentar={() => void config.refetch()} />
  const d = cierre.data
  // Con datos se sigue contando aunque una relectura falle: desmontar la captura la cortaría a la mitad.
  if (!config.data || !d) {
    if (cajero && sinCorteParaElCajero(cierre.error)) return <Navigate to="/corte" replace />
    return cierre.isError ? <ErrorConReintento error={cierre.error} onReintentar={() => void cierre.refetch()} /> : <Cargando />
  }
  // Con el día en la URL, a la medianoche quien supervisa sigue en el que estaba contando.
  if (!cajero && !params.get('dia')) return <Navigate to={rutaDeContar(dia)} replace />
  if (d.estado === 'fueraDeOrden' || d.ajustePendiente || (d.requiereSaldoInicial && sesion.usuario.rol !== 'administrador')) return <Navigate to={rutaDelCorte(dia)} replace />
  return <Captura key={d.fecha} d={d} sesion={sesion} zona={config.data.zonaHoraria} refrescar={async () => (await cierre.refetch()).data} onEnCurso={(e) => { Object.assign(enCurso.current, e) }} />
}

/** Lo que hay que saber del conteo cuando ya no está su pantalla. */
interface EnCurso {
  empezo: boolean
  /** Se mandó el cierre y no se sabe si se guardó. */
  enDuda: boolean
}

function mensajeDelRechazo(e: unknown): string {
  const r = errorAlCerrar(e)
  return r.tipo === 'campos' ? '' : r.mensaje
}

function Captura({ d, sesion, zona, refrescar, onEnCurso }: {
  d: CierreDia
  sesion: SesionVista
  zona: string
  refrescar: () => Promise<CierreDia | undefined>
  onEnCurso: (e: Partial<EnCurso>) => void
}) {
  const navegar = useNavigate()
  const avisar = useAviso()
  const privadaId = sesion.privadaActiva?.id
  const cajero = sesion.usuario.rol === 'cajero'
  const clave = claveDeConteo(sesion.usuario.id, privadaId ?? '', d.fecha)
  const [guardado] = useState(() => leerConteo<ConteoGuardado>(clave, d.hoy))
  const [hoyAlAbrir] = useState(d.hoy)
  const [conteo, setConteo] = useState<Conteo>(guardado ?? VACIO)
  // Lo que decía el corte con la primera pieza. No se renueva al regresar: mientras el esperado sea otro, se sigue avisando.
  const [visto, setVisto] = useState<CifrasVistas | null>(guardado?.visto ?? null)
  const [errores, setErrores] = useState<ErroresCierre>({})
  // D-11: con la confirmación abierta, lo que se ve y lo que se manda sale del día como estaba al pulsar «Revisar cierre»; un refresco lo
  // cambiaría sin aviso y el 409 `CIFRAS_CAMBIARON` nunca saltaría.
  const [revisando, setRevisando] = useState<CierreDia | null>(null)
  const [cambio, setCambio] = useState<string | null>(null)
  // En un efecto y no en un setTimeout: al desmontarse, el diálogo regresa el foco a su botón, y esto tiene que ir después.
  const [foco, setFoco] = useState<{ id: string } | null>(null)
  useEffect(() => { if (foco) document.getElementById(foco.id)?.focus() }, [foco])
  const terminado = useRef(false)
  const dosColumnas = useAnchoMinimo(744)
  const conTeclado = useMediaQuery('(pointer: coarse)', { noSsr: true }) && dosColumnas

  const { piezas, retiro, observaciones, inicial } = conteo
  const falta = sinContar(piezas)
  const listo = falta.length === 0
  const empezo = falta.length < TODAS.length
  const cuenta = cuentaDe(conteo)
  const alEmpezar = useEffectEvent(() => onEnCurso({ empezo }))
  useEffect(() => { alEmpezar() }, [empezo])
  const esperado = esperadoDe(d, inicial)
  const deMas = retiroDeMas(conteo).length > 0
  const hayDiferencia = listo && esperado !== null && cuenta.contado !== esperado
  const obligatorias = hayDiferencia && pideObservaciones(cuenta.contado, esperado)

  /** El día ya está cerrado. Si no fue con este conteo, se dice; nunca se cierra otra vez. */
  const terminar = (hecho: CierreDia) => {
    if (terminado.current || !hecho.cierre) return
    terminado.current = true
    borrarConteo(clave)
    const mio = esMiCierre(hecho.cierre, sesion.usuario.id, conteo)
    if (mio) avisar(`Día ${formatoFecha(hecho.fecha)} cerrado. Saldo a continuar: ${pesosORaya(hecho.cierre.saldoAContinuarCentavos)}.`)
    const quien = { usuarioId: sesion.usuario.id, privadaId, dia: hecho.fecha }
    const trasContar: TrasContar | null = mio ? { ...quien, paso: 'cerrado' }
      : empezo ? { ...quien, paso: 'otroConteo', contado: piezasEscritas(piezas), retiro: piezasEscritas(retiro?.piezas ?? SIN_CONTAR) } : null
    void navegar(rutaDelCorte(hecho.fecha), { replace: true, state: { trasContar } })
  }

  const marcar = (e: ErroresCierre, id?: string | null) => {
    setErrores(e)
    if (id) setFoco({ id })
  }

  /** Entró un movimiento entre la vista y el clic: regresa a la captura, con todo lo escrito, y dice cuánto cambió. */
  const cifrasNuevas = async (err: unknown, mensaje: string) => {
    const antes = revisando && esperadoDe(revisando, inicial)
    setRevisando(null)
    const nuevo = await refrescar()
    const dicho = err instanceof ErrorDeApi ? err.error.detalles?.esperadoCentavos : undefined
    const ahora = typeof dicho === 'number' ? dicho : nuevo ? esperadoDe(nuevo, inicial) : null
    // Al cajero, cifras solo si se sabe que no salen de un ajuste ni de una corrección.
    const movido = revisando && nuevo ? cambioDelEsperado(cifrasVistas(revisando), nuevo, cajero) : null
    if (cajero && !movido?.cifras) setCambio(movido ? `${ESPERADO_CAMBIO} ${REVISA_TU_CONTEO}` : mensaje)
    else setCambio(antes !== null && ahora !== null ? `${mensaje} El esperado pasó de ${formatoMoneda(antes)} a ${formatoMoneda(ahora)}.` : mensaje)
    setFoco({ id: ID_CAMBIO })
  }

  const cerrar = useCerrarDia({
    dia: d.fecha, privadaId, alTerminar: terminar,
    alFallar: (err) => {
      // El rechazo por cambio de día no dice si el envío anterior se guardó; cualquier otro, que no.
      if (!yaEsOtroDia(err)) onEnCurso({ enDuda: esSinConexion(err) })
      const r = errorAlCerrar(err)
      if (r.tipo === 'cifras') void cifrasNuevas(err, r.mensaje)
      else if (r.tipo === 'campos') {
        setRevisando(null)
        const campo = (['saldoInicial', 'recibe', 'observaciones'] as const).find((c) => r.errores[c])
        marcar(r.errores, campo && ID_CAMPO[campo])
      } else if (r.tipo === 'refrescar') void refrescar()
    },
  })

  useEffect(() => {
    // Uno retomado y sin tocar se guarda otra vez si cambió el día: con el hoy de antes ya no vale.
    if (terminado.current || (conteo === guardado && d.hoy === hoyAlAbrir) || d.estado !== 'abierto') return
    if (conteo.inicial === null && !conteo.retiro && !conteo.observaciones && sinContar(conteo.piezas).length === TODAS.length) borrarConteo(clave)
    else guardarConteo<ConteoGuardado>(clave, d.hoy, { ...conteo, visto, hora: formatoHora(new Date(), zona) })
  }, [clave, conteo, visto, guardado, hoyAlAbrir, d.estado, d.hoy, zona])

  // Lo cerró alguien más mientras se contaba (o se abrió esta pantalla con el día ya cerrado).
  const alEncontrarCerrado = useEffectEvent(() => terminar(d))
  useEffect(() => { if (d.estado === 'cerrado') alEncontrarCerrado() }, [d.estado])

  const cambiar = (nuevo: Partial<Conteo>, ...campos: CampoCierre[]) => {
    setConteo((c) => ({ ...c, ...nuevo }))
    if (!empezo) setVisto(cifrasVistas(d))
    if (campos.some((c) => errores[c])) setErrores((e) => ({ ...e, ...Object.fromEntries(campos.map((c) => [c, undefined])) }))
  }

  const revisar = () => {
    const v = validarConteo(conteo, { requiereSaldoInicial: d.requiereSaldoInicial, esperado })
    marcar(v.errores, v.foco)
    if (v.foco) return
    setCambio(null)
    setRevisando(d)
  }

  const esperadoRevisado = revisando ? esperadoDe(revisando, inicial) : null
  const confirmar = () => {
    if (!revisando || esperadoRevisado === null) return
    cerrar.enviar(cuerpoDelCierre(conteo, { fecha: revisando.fecha, requiereSaldoInicial: revisando.requiereSaldoInicial, esperado: esperadoRevisado }))
  }

  if (d.estado === 'cerrado') return null

  const etiquetaDeObservaciones = obligatorias ? 'Observaciones (obligatorias: hay diferencia)'
    : hayDiferencia ? 'Observaciones (opcionales: la diferencia es de menos de 50 centavos)' : 'Observaciones (obligatorias si hay diferencia)'
  const movido = cambio ? null : cambioDelEsperado(visto, d, cajero)
  const renglones = (
    <Box component="dl" sx={{ m: 0 }}>
      <Renglon etiqueta="Esperado en caja">{esperado === null ? '—' : formatoMoneda(esperado)}</Renglon>
      <Renglon etiqueta="Contado">{empezo ? formatoMoneda(cuenta.contado) : '—'}</Renglon>
      {/* A medias diría «Faltan $8,000.00», que no significa nada. */}
      <Renglon etiqueta="Diferencia" vivo>
        {listo ? <Diferencia contado={cuenta.contado} esperado={esperado} /> : <Box component="span" sx={TEXTO_EN_CIFRA}>{empezo ? `${falta.length} sin contar` : '—'}</Box>}
      </Renglon>
      {retiro && <Renglon op="−" etiqueta="Retiro para corte">{formatoMoneda(cuenta.retiro)}</Renglon>}
      <Renglon etiqueta="Saldo a continuar" sub={esAtrasado(d) ? 'Para el día siguiente' : 'Para mañana'} fuerte>{listo && !deMas ? formatoMoneda(cuenta.saldo) : '—'}</Renglon>
    </Box>
  )
  const boton = <Button variant="contained" onClick={revisar} sx={{ minHeight: 44, width: 1 }}>Revisar cierre</Button>

  return (
    <>
      <Ruta tramos={[{ etiqueta: 'Corte de caja', a: rutaDelCorte(d.fecha) }, { etiqueta: 'Contar y cerrar' }]} />
      <Typography variant="h1" component="h1" sx={{ mb: 3 }}>Contar la caja · {formatoFechaConDia(d.fecha)}</Typography>
      {cambio && (
        <Box id={ID_CAMBIO} role="alert" tabIndex={-1} sx={{ ...AVISO, borderColor: 'error.main', mb: 3, outline: 'none' }}>
          <Typography sx={{ fontWeight: 700 }}>{cambio}</Typography>
        </Box>
      )}
      {movido && (
        <Box role="status" sx={{ ...AVISO, mb: 3 }}>
          <Typography sx={{ fontWeight: 700 }}>{ESPERADO_CAMBIO}</Typography>
          <Typography>
            {movido.cifras
              ? `Pasó de ${formatoMoneda(movido.cifras.antes)} a ${formatoMoneda(movido.cifras.ahora)}${movido.gasto !== null ? ` por el gasto ${movido.gasto}` : ''}. Tus casillas siguen como las dejaste. Si ese dinero ya estaba contado, corrige esas piezas.`
              : REVISA_TU_CONTEO}
          </Typography>
        </Box>
      )}
      <AvisoDeEfectivoPosterior d={d} />
      <Box sx={{ display: 'grid', gridTemplateColumns: dosColumnas ? 'minmax(0, 1fr) 300px' : 'minmax(0, 1fr)', gap: 4, alignItems: 'start' }}>
        <Box sx={{ display: 'grid', gridTemplateColumns: 'minmax(0, 1fr)', gap: 4 }}>
          {d.requiereSaldoInicial && (
            <Panel aria-label="Saldo inicial">
              <CampoMonto
                id={ID_CAMPO.saldoInicial} etiqueta="Saldo inicial (solo en el primer cierre)" placeholder="$0.00" valor={inicial} autoFocus sx={CAMPO_DE_44}
                onCambio={(v) => cambiar({ inicial: v }, 'saldoInicial')} error={!!errores.saldoInicial}
                helperText={errores.saldoInicial ?? 'En pesos, sin contar piezas: el efectivo que había en la caja al empezar este día.'}
              />
            </Panel>
          )}
          <Panel aria-label="Billetes y monedas">
            <Typography variant="body2" sx={{ color: 'text.secondary', mb: 2 }}>Escribe cuántas piezas hay de cada una. Cuenta todo antes de sacar un retiro.</Typography>
            <Box sx={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(min(100%, 250px), 1fr))', columnGap: 6, rowGap: 4 }}>
              {([['Billetes', BILLETES], ['Monedas', MONEDAS]] as const).map(([titulo, lista]) => (
                <GrupoDePiezas
                  key={titulo} titulo={titulo} lista={lista} piezas={piezas} idFaltan={errores.contado ? 'faltan' : undefined} conTeclado={conTeclado}
                  enfocar={titulo === 'Billetes' && !d.requiereSaldoInicial}
                  onCambio={(x, v) => cambiar({ piezas: { ...piezas, [x]: v } }, 'observaciones')}
                />
              ))}
            </Box>
            {!listo && (empezo || errores.contado) && (
              <Box sx={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 2, flexWrap: 'wrap', mt: 3, pt: 2, borderTop: 1, borderColor: 'hairline' }}>
                <Typography id="faltan" role={errores.contado ? 'alert' : undefined} sx={{ flex: '1 1 200px', ...(errores.contado ? { color: 'error.main' } : {}) }}>{textoSinContar(falta)}</Typography>
                {empezo && <Button variant="outlined" onClick={() => cambiar({ piezas: calcularCaptura((x) => piezas[x] || '0') }, 'contado')} sx={{ minHeight: 44 }}>Poner 0 en las vacías</Button>}
              </Box>
            )}
          </Panel>
          <RetiroParaCorte contado={piezas} retiro={retiro} onCambio={(r) => cambiar({ retiro: r }, 'retiro', 'recibe')} errores={errores} listo={listo} conTeclado={conTeclado} />
          <Panel aria-label="Observaciones">
            <Campo
              id={ID_CAMPO.observaciones} etiqueta={etiquetaDeObservaciones} multiline minRows={2} placeholder="Qué pasó con la diferencia" value={observaciones}
              onChange={(e) => cambiar({ observaciones: e.target.value.slice(0, LARGO_OBSERVACIONES) }, 'observaciones')}
              slotProps={{ htmlInput: { maxLength: LARGO_OBSERVACIONES } }} error={!!errores.observaciones}
              helperText={<ConContador largo={observaciones.length} maximo={LARGO_OBSERVACIONES}>{errores.observaciones}</ConContador>}
            />
          </Panel>
          {!dosColumnas && <Panel aria-label="Cuenta del corte">{renglones}</Panel>}
        </Box>
        {dosColumnas && (
          <Box sx={{ position: 'sticky', top: 0 }}>
            <Panel aria-label="Cuenta del corte">
              {renglones}
              {conTeclado && <Box sx={{ mt: 3 }}><TecladoParaContar /></Box>}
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
                <Box sx={{ ...MONO, fontWeight: 700, fontSize: 18 }}>{empezo ? formatoMoneda(cuenta.contado) : '—'}</Box>
              </Box>
              {boton}
            </Box>
          </BarraDeAccion>
        </>
      )}
      {revisando && esperadoRevisado !== null && (
        <ConfirmarCierre
          d={revisando} esperado={esperadoRevisado} conteo={conteo} enviando={cerrar.enviando} enDuda={cerrar.enDuda}
          error={cerrar.error ? { causa: cerrar.error, mensaje: mensajeDelRechazo(cerrar.error) } : null}
          onVolver={() => { cerrar.olvidarRechazo(); setRevisando(null) }} onConfirmar={confirmar}
        />
      )}
    </>
  )
}
