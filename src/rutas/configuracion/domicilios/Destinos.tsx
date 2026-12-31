import Box from '@mui/material/Box'
import Button from '@mui/material/Button'
import Typography from '@mui/material/Typography'
import { useEffect, useId, useRef, useState } from 'react'
import { CampoDeNivel, type Opcion } from '../../domicilio/CampoDeNivel'
import { useEdificios, type Calle, type Colonia } from '../../domicilio/datos'
import { Cuerpo, Volver, type DelPaso } from './Cuerpo'
import type { Fila } from './datos'
import { domicilios, quienOcupa, residentes, type Ocupacion } from './textos'

export interface Elegidos {
  calleId?: string
  edificioId?: string
  /** De cada calle, la colonia a la que pasa. */
  deCalle: Record<string, string>
}

const FALTA = 'Falta elegir a dónde pasan.'
const opcion = (x: { id: string; nombre: string }, derecha?: string | null): Opcion => ({ id: x.id, nombre: x.nombre, ...(derecha ? { derecha } : {}) })
const QUIETO = { cargando: false, fallo: false, onReintentar: () => undefined, bloqueado: null }

/** A dónde pasa lo de adentro (frames 7a, 7b y 7c). No guarda nada. */
export function Destinos({ origen, ocupacion, colonias, calles, elegidos, onElegir, nuevas, onVer, ...paso }: DelPaso & {
  origen: Fila
  ocupacion?: Ocupacion
  colonias: readonly Colonia[]
  calles: readonly Calle[]
  elegidos: Elegidos
  onElegir: (e: Elegidos) => void
  /** Al revisar salieron calles que no estaban. */
  nuevas: boolean
  onVer: () => void
}) {
  const id = useId()
  const [falta, setFalta] = useState(nuevas)
  const caja = useRef<HTMLDivElement>(null)
  const esEdificio = origen.nivel === 'edificio'
  const deLaColonia = origen.nivel === 'colonia' ? calles.filter((c) => c.coloniaId === origen.id) : []
  const otrasColonias = colonias.filter((c) => c.id !== origen.id)
  const calle = calles.find((c) => c.id === elegidos.calleId && (esEdificio || c.id !== origen.id))
  const qEdificios = useEdificios(esEdificio ? calle?.id : undefined)
  const edificios = (qEdificios.data?.edificios ?? []).filter((e) => e.id !== origen.id)
  const edificio = edificios.find((e) => e.id === elegidos.edificioId)

  const pendientes = origen.nivel === 'colonia' ? deLaColonia.filter((c) => !otrasColonias.some((o) => o.id === elegidos.deCalle[c.id])).map((c) => `${id}-${c.id}`)
    : esEdificio ? (!calle ? [`${id}-calle`] : !edificio ? [`${id}-${qEdificios.data && !edificios.length ? 'calle' : 'edificio'}`] : []) : calle ? [] : [`${id}-calle`]
  const sinDonde = origen.nivel === 'colonia' ? otrasColonias.length === 0 : !esEdificio && calles.length < 2
  const enfocar = (x: string | undefined) => setTimeout(() => (x ? document.getElementById(x)?.focus() : undefined), 0)
  const ver = () => {
    setFalta(pendientes.length > 0)
    if (pendientes.length) enfocar(pendientes[0])
    else onVer()
  }
  useEffect(() => { if (nuevas) caja.current?.scrollIntoView({ block: 'nearest' }) }, [nuevas])

  const total = origen.domicilios
  const conGente = ocupacion && ocupacion.residentes > 0
  const que = `Se ${total === 1 ? 'mueve su' : 'mueven sus'} ${domicilios(total)}, también los vacíos.`
  const error = (x: string) => (falta && pendientes.includes(x) ? (pendientes[0] === x ? FALTA : ' ') : undefined)
  const todas = deLaColonia.length > 1 && deLaColonia.every((c) => elegidos.deCalle[c.id] && elegidos.deCalle[c.id] === elegidos.deCalle[deLaColonia[0]!.id]) ? otrasColonias.find((o) => o.id === elegidos.deCalle[deLaColonia[0]!.id]) : undefined

  return (
    <Cuerpo {...paso} titulo={!ocupacion ? `A dónde pasan los domicilios de ${origen.nombre}` : conGente ? `Aquí ${ocupacion.residentes === 1 ? 'vive' : 'viven'} ${residentes(ocupacion.residentes)}` : `No se puede dar de baja así: hay ${quienOcupa(ocupacion)}`}
      intro={<>{origen.nivel === 'colonia' ? 'Elige a qué colonia pasa cada calle.' : 'Elige a dónde pasan.'} {que}{!ocupacion && ` Después, ${origen.nombre} se da de baja.`}</>}
      pie={<><Volver onClick={paso.onVolver} /><Button variant="contained" loading={paso.ocupado} disabled={paso.ocupado || sinDonde} onClick={ver}>Ver cómo queda</Button></>}>
      <Box ref={caja} sx={{ display: 'grid', gridTemplateColumns: 'minmax(0, 1fr)', gap: 3 }}>
        {nuevas && <Box role="alert" sx={{ fontWeight: 600 }}>Se agregaron calles mientras revisabas. {FALTA}</Box>}
        {sinDonde ? (
          <Typography role="alert">{origen.nivel === 'colonia' ? 'No hay otra colonia a donde pasarlas. Agrega una y vuelve aquí.' : 'No hay otra calle a donde pasarlos. Agrega una y vuelve aquí.'}</Typography>
        ) : origen.nivel === 'colonia' ? <>
          {deLaColonia.length > 1 && (
            <CampoDeNivel nivel="colonia" etiqueta="Usar la misma para todas" id={`${id}-todas`} {...QUIETO} opciones={otrasColonias.map((c) => opcion(c))} valor={todas ? opcion(todas) : null}
              onElegir={(x) => { setFalta(false); onElegir({ ...elegidos, deCalle: Object.fromEntries(deLaColonia.map((c) => [c.id, x])) }) }} />
          )}
          <Box>
            {deLaColonia.map((c) => {
              const elegida = otrasColonias.find((o) => o.id === elegidos.deCalle[c.id])
              const cuantos = `${domicilios(c.unidades)} · ${residentes(c.residentes ?? 0)}`
              return (
                <Box key={c.id} role="group" aria-label={c.nombre} sx={{ borderTop: 1, borderColor: 'hairline', py: 2, display: 'grid', gridTemplateColumns: { xs: 'minmax(0, 1fr)', sm: 'repeat(2, minmax(0, 1fr))' }, columnGap: 4, rowGap: 1, alignItems: 'center' }}>
                  <Box sx={{ minWidth: 0, display: { xs: 'none', sm: 'block' } }}><Box sx={{ fontWeight: 700, overflowWrap: 'anywhere' }}>{c.nombre}</Box><Box sx={{ color: 'text.secondary' }}>{cuantos}</Box></Box>
                  <CampoDeNivel nivel="colonia" etiqueta={`${c.nombre} pasa a`} id={`${id}-${c.id}`} {...QUIETO} opciones={otrasColonias.map((o) => opcion(o))} valor={elegida ? opcion(elegida) : null} error={error(`${id}-${c.id}`)}
                    onElegir={(x) => onElegir({ ...elegidos, deCalle: { ...elegidos.deCalle, [c.id]: x } })} />
                  <Box sx={{ display: { xs: 'block', sm: 'none' }, color: 'text.secondary' }}>{cuantos}</Box>
                </Box>
              )
            })}
          </Box>
        </> : esEdificio ? (
          <Box sx={{ display: 'grid', gridTemplateColumns: { xs: 'minmax(0, 1fr)', sm: 'repeat(2, minmax(0, 1fr))' }, gap: 3, alignItems: 'start' }}>
            <CampoDeNivel nivel="calle" id={`${id}-calle`} {...QUIETO} opciones={calles.map((c) => opcion(c, c.colonia))} valor={calle ? opcion(calle) : null} ayuda={calle?.colonia ?? undefined} error={error(`${id}-calle`)}
              onElegir={(x) => { onElegir({ ...elegidos, calleId: x, edificioId: undefined }); enfocar(`${id}-edificio`) }} />
            <CampoDeNivel key={calle?.id} nivel="edificio" etiqueta="Edificio al que pasan" id={`${id}-edificio`} opciones={edificios.map((e) => opcion(e, domicilios(e.unidades)))} valor={edificio ? opcion(edificio) : null} error={error(`${id}-edificio`)}
              cargando={qEdificios.isFetching && !qEdificios.data} fallo={qEdificios.isError && !qEdificios.data && !qEdificios.isFetching} onReintentar={() => void qEdificios.refetch()}
              bloqueado={!calle ? 'Primero la calle' : qEdificios.data && !edificios.length ? 'Esta calle no tiene otros edificios' : null} onElegir={(x) => onElegir({ ...elegidos, edificioId: x })} />
          </Box>
        ) : (
          <CampoDeNivel nivel="calle" etiqueta="Calle a la que pasan" id={`${id}-calle`} {...QUIETO} opciones={calles.filter((c) => c.id !== origen.id).map((c) => opcion(c, c.colonia))} valor={calle ? opcion(calle) : null} ayuda={calle?.colonia ?? undefined} error={error(`${id}-calle`)}
            onElegir={(x) => onElegir({ ...elegidos, calleId: x })} />
        )}
        <Typography variant="body2" sx={{ color: 'text.secondary' }}>Todavía no se guarda nada.</Typography>
      </Box>
    </Cuerpo>
  )
}
