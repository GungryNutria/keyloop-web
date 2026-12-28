import Box from '@mui/material/Box'
import Button from '@mui/material/Button'
import Typography from '@mui/material/Typography'
import { useMutation, useQueryClient } from '@tanstack/react-query'
import { useState } from 'react'
import { api } from '../../api/cliente'
import { useAviso } from '../../componentes/Avisos'
import { Campo } from '../../componentes/Campo'
import { Cargando, ErrorConReintento } from '../../componentes/Estados'
import { Panel } from '../../componentes/Panel'
import { exigir, useSesion } from '../../sesion/sesion'
import { FALTA, IconoDeEstado, TOCA } from '../documentos/piezas'
import { nombresDe, pronombre, type DatoPrivada } from '../firmas/textos'
import { mensajeDe, useConfiguracion } from './datos'

type Datos = Record<DatoPrivada, string>
const CAMPOS: { campo: DatoPrivada; etiqueta: string; ejemplo: string; ancho?: true }[] = [
  { campo: 'fraccionamientoNombre', etiqueta: 'Nombre del fraccionamiento', ejemplo: 'Fraccionamiento …', ancho: true },
  { campo: 'casetaResidentes', etiqueta: 'Caseta de residentes', ejemplo: 'Caseta …' },
  { campo: 'casetaVisitas', etiqueta: 'Caseta de visitas', ejemplo: 'Caseta …' },
  { campo: 'asociacionColonos', etiqueta: 'Asociación de colonos', ejemplo: 'Asociación …', ancho: true },
]
/** La misma regla de la API (`DATO_PRIVADA`): así un dato no cambia el formato del documento donde se pone. */
const VALIDO = /^\p{L}[\p{L}\p{N} .,;:'’°ºª()/&"“”-]{0,119}$/u
/** Como lo guarda la API: con los acentos unidos a su letra (una Mac los puede pegar sueltos). */
const limpio = (v: string) => v.trim().normalize('NFC')
const NO_VALIDO = 'Empieza con una letra y usa solo letras del español, números y signos comunes, hasta 120.'
const SIN: Record<string, string> = { lo: 'él', la: 'ella', los: 'ellos', las: 'ellas' }

function Formulario({ guardados, privada }: { guardados: Datos; privada: string }) {
  const clientes = useQueryClient()
  const avisar = useAviso()
  const [d, setD] = useState(guardados)
  const cambios = Object.fromEntries(CAMPOS.filter(({ campo }) => limpio(d[campo]) !== guardados[campo]).map(({ campo }) => [campo, limpio(d[campo])])) as Partial<Datos>
  const cambia = Object.keys(cambios).length > 0
  const malo = (v: string) => limpio(v) !== '' && !VALIDO.test(limpio(v))
  const faltan = CAMPOS.map((c) => c.campo).filter((c) => !guardados[c])
  const guardar = useMutation({
    mutationFn: () => exigir(api.PATCH('/api/v1/configuracion', { body: cambios })),
    onSuccess: (nueva) => { clientes.setQueryData(['configuracion'], nueva); avisar('Datos guardados.') },
  })
  return (
    <Panel titulo={`Datos para los reglamentos · ${privada}`}>
      <Typography sx={{ color: 'text.secondary', mt: -2, mb: 3 }}>Los reglamentos y el PDF firmado los toman de aquí. Escríbelos completos, como deben leerse.</Typography>
      <Box component="form" noValidate onSubmit={(e) => { e.preventDefault(); if (cambia && !guardar.isPending && !CAMPOS.some((c) => malo(d[c.campo]))) guardar.mutate() }} sx={{ display: 'grid', gridTemplateColumns: 'repeat(2, minmax(0, 1fr))', gap: 3 }}>
        {CAMPOS.map(({ campo, etiqueta, ejemplo, ancho }) => (
          <Box key={campo} sx={ancho ? { gridColumn: '1 / -1' } : {}}>
            <Campo etiqueta={etiqueta} placeholder={ejemplo} value={d[campo]} error={malo(d[campo])} helperText={malo(d[campo]) ? NO_VALIDO : undefined} onChange={(e) => { guardar.reset(); setD({ ...d, [campo]: e.target.value }) }} />
          </Box>
        ))}
        <Box sx={{ gridColumn: '1 / -1', display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 3 }}>
          <Box sx={{ minWidth: 0 }}>
            {guardar.error ? <Typography role="alert" sx={{ color: 'error.main' }}>{mensajeDe(guardar.error)}</Typography>
              : faltan.length > 0 && <Box sx={{ ...FALTA, display: 'flex', alignItems: 'center', gap: 1 }}><IconoDeEstado listo={false} /><span>{`${faltan.length > 1 ? 'Faltan' : 'Falta'} ${nombresDe(faltan)}. Sin ${SIN[pronombre(faltan)]} no se firma el reglamento de residentes.`}</span></Box>}
            {cambia && <Box sx={{ color: 'text.secondary' }}>Vale para lo que se firme desde ahora.</Box>}
          </Box>
          <Button type="submit" variant="contained" loading={guardar.isPending} disabled={!cambia || CAMPOS.some((c) => malo(d[c.campo]))} sx={TOCA}>Guardar</Button>
        </Box>
      </Box>
    </Panel>
  )
}

/** Spec 045 (frame 28): los cuatro datos de la privada activa que llevan los reglamentos. */
export function DatosReglamentos() {
  const config = useConfiguracion()
  const privada = useSesion().data?.privadaActiva
  const c = config.data
  if (!c) return config.isError ? <ErrorConReintento error={config.error} onReintentar={() => void config.refetch()} /> : <Cargando />
  // Una API anterior no los tiene.
  if (c.fraccionamientoNombre === undefined || !privada) return null
  const guardados = Object.fromEntries(CAMPOS.map(({ campo }) => [campo, c[campo] ?? ''])) as Datos
  return <Formulario key={JSON.stringify([privada.id, guardados])} guardados={guardados} privada={privada.nombre} />
}
