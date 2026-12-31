import Box from '@mui/material/Box'
import Dialog from '@mui/material/Dialog'
import { useMutation } from '@tanstack/react-query'
import { useEffect, useEffectEvent, useId, useRef, useState } from 'react'
import { Cargando } from '../../../componentes/Estados'
import { TituloDeDialogo, useDialogoCompleto } from '../../../componentes/TituloDeDialogo'
import { useAccionDirecta } from '../../../lib/accionDirecta'
import { crearCandado } from '../../../lib/candado'
import { useCalles, useColonias } from '../../domicilio/datos'
import { codigoDe, mover, sigueAhi, useRefrescar, verComoQueda, vistaNuevaDe, type Fila, type Pareja } from './datos'
import { Cuerpo, Volver } from './Cuerpo'
import { Destinos, type Elegidos } from './Destinos'
import type { Destino } from './Editar'
import { MismaCalle, MismosEdificios } from './MismoNombre'
import { Repetidos } from './Repetidos'
import { yaSeMovio, type Ocupacion, type Vista } from './textos'
import { ComoQueda } from './ComoQueda'

const CAMBIO = 'Algo cambió mientras revisabas. Revisa otra vez.'
const PIDEN_OTRA_VISTA = ['DOMICILIOS_CAMBIARON', 'MISMO_NOMBRE_SIN_CONFIRMAR', 'DOMICILIOS_REPETIDOS', 'DOMICILIOS_SIN_DESTINO']
/** Nada se guardó y hay que volver a revisar: se dice con `CAMBIO`, no como un error. */
const pideOtraVista = (e: unknown) => PIDEN_OTRA_VISTA.includes(codigoDe(e) ?? '')

/**
 * Mover y juntar (spec 058, sección 7 del diseño): un solo diálogo con los pasos que hagan falta. El paso sale de la última vista previa: calles del mismo
 * nombre, edificios del mismo nombre, repetidos y, sin nada pendiente, cómo queda. Cada respuesta la vuelve a pedir: los edificios de una calle se
 * preguntan después de confirmar la calle. Con `fijo` se viene de Editar, ya con destino, y el origen no se da de baja.
 */
export function Mover({ origen, fijo, ocupacion, onCerrar, onHecho }: {
  origen: Fila
  fijo?: Destino
  ocupacion?: Ocupacion
  onCerrar: () => void
  onHecho: (texto: string) => void
}) {
  const id = useId()
  const completo = useDialogoCompleto()
  const refrescar = useRefrescar()
  const qColonias = useColonias()
  const qCalles = useCalles(true)
  const colonias = qColonias.data ?? []
  const calles = qCalles.data ?? []
  const [elegidos, setElegidos] = useState<Elegidos>(() => ({ calleId: origen.calleId, deCalle: {} }))
  const [juntar, setJuntar] = useState<readonly Pareja[]>([])
  const [vista, setVista] = useState<Vista | null>(null)
  const [aviso, setAviso] = useState<string | null>(null)
  const [candado] = useState(crearCandado)
  // La respuesta de una vista previa que ya se dejó atrás («Volver») no regresa a ese paso.
  const vuelta = useRef(0)

  const movimientos = fijo ? [{ origen: { nivel: origen.nivel as 'calle' | 'edificio', id: origen.id }, destino: { nivel: fijo.nivel, id: fijo.id } }]
    : origen.nivel === 'colonia' ? calles.filter((c) => c.coloniaId === origen.id).flatMap((c) => (elegidos.deCalle[c.id] ? [{ origen: { nivel: 'calle' as const, id: c.id }, destino: { nivel: 'colonia' as const, id: elegidos.deCalle[c.id]! } }] : []))
      : origen.nivel === 'calle' ? [{ origen: { nivel: 'calle' as const, id: origen.id }, destino: { nivel: 'calle' as const, id: elegidos.calleId! } }]
        : [{ origen: { nivel: 'edificio' as const, id: origen.id }, destino: { nivel: 'edificio' as const, id: elegidos.edificioId! } }]
  const pedido = (parejas: readonly Pareja[]) => ({ movimientos, juntar: [...parejas], ...(fijo ? {} : { darDeBaja: { nivel: origen.nivel as 'colonia' | 'calle' | 'edificio', id: origen.id } }) })

  const previa = useMutation({
    networkMode: 'always',
    mutationFn: ({ parejas }: { parejas: readonly Pareja[]; aviso: string | null; vuelta: number }) => verComoQueda(pedido(parejas)),
    onSuccess: (v, x) => {
      if (x.vuelta !== vuelta.current) return
      setVista(v)
      setJuntar(x.parejas)
      setAviso(x.aviso)
      // Alguien agregó una calle mientras tanto: la lista se pone al día y se pide su destino.
      if (v.sinDestino.length && !v.coincidencias.length && !v.repetidos.length) { void refrescar(); setVista(null) }
    },
    onError: () => { void refrescar() },
    onSettled: (_v, _e, x) => { if (x.vuelta === vuelta.current) candado.soltar() },
  })
  const ver = (parejas: readonly Pareja[] = juntar, conAviso: string | null = null) => { if (candado.tomar()) previa.mutate({ parejas, aviso: conAviso, vuelta: vuelta.current }) }
  /** Lo que venga de una vista previa en camino ya no cuenta. */
  const descartar = () => { vuelta.current += 1; candado.soltar(); previa.reset() }
  const alAbrir = useEffectEvent(() => { if (fijo) ver([]) })
  useEffect(() => { alAbrir() }, [])

  // Contestar «No, son diferentes» pudo cambiarle el nombre.
  const nombre = vista?.movimientos.find((m) => m.origen.id === origen.id)?.origen.nombre ?? origen.nombre
  const aplicar = useAccionDirecta<string, string>({
    enviar: async (huella) => {
      const r = await mover({ ...pedido(juntar), huella })
      return yaSeMovio(r.domicilios, fijo ? null : nombre, fijo?.nombre ?? null)
    },
    // Sin respuesta: si ya no está donde estaba, se guardó.
    releer: async (cabeceras) => ((await sigueAhi(origen, cabeceras)) ? null : `Quedó guardado: ${nombre} ${fijo ? 'ya se movió' : 'ya se dio de baja'}.`),
    yaHecha: [],
    alTerminar: onHecho,
    alFallar: (e) => {
      void refrescar()
      const nueva = vistaNuevaDe(e)
      if (nueva) { setVista(nueva); setAviso(CAMBIO) } else if (pideOtraVista(e)) ver(juntar, CAMBIO)
    },
  })

  const ocupado = previa.isPending || aplicar.enviando
  // Al cerrar a medio camino puede haber algo ya guardado (un nombre nuevo, vacíos dados de baja) o en duda.
  const cerrar = () => { if (!aplicar.enviando) { void refrescar(); onCerrar() } }
  const volver = () => {
    if (aplicar.enviando) return
    if (fijo || !vista) { cerrar(); return }
    descartar()
    aplicar.olvidarRechazo()
    setVista(null)
    setJuntar([])
    setAviso(null)
  }

  const calle = vista?.coincidencias.find((c) => c.nivel === 'calle')
  const edificios = vista?.coincidencias.filter((c) => c.nivel === 'edificio') ?? []
  const comun = { ocupado, aviso, error: previa.error, onVolver: volver }
  const seguir = (mas: readonly Pareja[]) => ver([...juntar, ...mas])
  const quedaron = previa.data?.sinDestino ?? []
  const listas = qColonias.data !== undefined && !!qCalles.data

  return (
    <Dialog open onClose={cerrar} fullWidth fullScreen={completo} aria-labelledby={`${id}-titulo`} slotProps={{ paper: { sx: completo ? {} : { maxWidth: 680 } } }}>
      <TituloDeDialogo id={`${id}-titulo`} onCerrar={cerrar}>{fijo ? 'Mover' : 'Dar de baja'} {nombre}</TituloDeDialogo>
      {!vista ? (
        fijo ? (
          <Cuerpo {...comun} titulo="Cómo queda" pie={<Volver onClick={volver} />} onReintentar={() => ver([])}>{previa.isPending && <Box role="status">Revisando cómo queda…</Box>}</Cuerpo>
        ) : !listas ? (
          <Cuerpo {...comun} error={qColonias.error ?? qCalles.error} titulo="A dónde pasan" pie={<Volver onClick={volver} />} onReintentar={() => { void qColonias.refetch(); void qCalles.refetch() }}><Cargando filas={2} /></Cuerpo>
        ) : (
          <Destinos {...comun} origen={origen} ocupacion={ocupacion} colonias={colonias} calles={calles} elegidos={elegidos} onElegir={(e) => { setElegidos(e); descartar() }}
            nuevas={quedaron.length > 0} onVer={() => ver([])} />
        )
      ) : calle ? (
        <MismaCalle key={`${calle.origen.id} ${calle.destino.id}`} {...comun} coincidencia={calle} calles={calles} seDaDeBaja={!fijo && origen.nivel === 'colonia'} onSeguir={seguir} />
      ) : edificios.length ? (
        <MismosEdificios key={edificios.map((e) => e.origen.id).join()} {...comun} coincidencias={edificios} onSeguir={seguir} />
      ) : vista.repetidos.length ? (
        <Repetidos {...comun} vista={vista} onRevisar={(texto) => ver(juntar, texto ?? null)} />
      ) : (
        <ComoQueda {...comun} vista={vista} baja={fijo ? null : nombre} accion={{ enviando: aplicar.enviando, enDuda: aplicar.enDuda, error: pideOtraVista(aplicar.error) ? null : aplicar.error }} onMover={() => aplicar.enviar(vista.huella)} />
      )}
    </Dialog>
  )
}
