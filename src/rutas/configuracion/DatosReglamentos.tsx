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
import { mensajeDe, useConfiguracion } from './datos'

/** La misma regla de la API (`DATO_PRIVADA`): así un dato no cambia el formato del documento donde se pone. */
const VALIDO = /^\p{L}[\p{L}\p{N} .,;:'’°ºª()/&"“”-]{0,119}$/u
/** Como lo guarda la API: con los acentos unidos a su letra (una Mac los puede pegar sueltos). */
const limpio = (v: string) => v.trim().normalize('NFC')
const NO_VALIDO = 'Empieza con una letra y usa solo letras del español, números y signos comunes, hasta 120.'

function Formulario({ guardado, privada }: { guardado: string; privada: string }) {
  const clientes = useQueryClient()
  const avisar = useAviso()
  const [nombre, setNombre] = useState(guardado)
  const nuevo = limpio(nombre)
  const cambia = nuevo !== guardado
  const malo = nuevo !== '' && !VALIDO.test(nuevo)
  const guardar = useMutation({
    mutationFn: () => exigir(api.PATCH('/api/v1/configuracion', { body: { fraccionamientoNombre: nuevo } })),
    onSuccess: (nueva) => { clientes.setQueryData(['configuracion'], nueva); avisar('Datos guardados.') },
  })
  return (
    <Panel titulo={`Datos para los reglamentos · ${privada}`}>
      <Typography sx={{ color: 'text.secondary', mt: -2, mb: 3 }}>Los reglamentos y el PDF firmado lo toman de aquí. Escríbelo completo, como debe leerse.</Typography>
      <Box component="form" noValidate onSubmit={(e) => { e.preventDefault(); if (cambia && !guardar.isPending && !malo) guardar.mutate() }} sx={{ display: 'grid', gridTemplateColumns: 'minmax(0, 1fr)', gap: 3 }}>
        <Campo etiqueta="Nombre del fraccionamiento" placeholder="Fraccionamiento …" value={nombre} error={malo} helperText={malo ? NO_VALIDO : undefined} onChange={(e) => { guardar.reset(); setNombre(e.target.value) }} />
        <Box sx={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 3 }}>
          <Box sx={{ minWidth: 0 }}>
            {guardar.error ? <Typography role="alert" sx={{ color: 'error.main' }}>{mensajeDe(guardar.error)}</Typography>
              : !guardado && <Box sx={{ ...FALTA, display: 'flex', alignItems: 'center', gap: 1 }}><IconoDeEstado listo={false} /><span>Falta el nombre del fraccionamiento. Sin él no se firma el reglamento de residentes.</span></Box>}
            {cambia && <Box sx={{ color: 'text.secondary' }}>Vale para lo que se firme desde ahora.</Box>}
          </Box>
          <Button type="submit" variant="contained" loading={guardar.isPending} disabled={!cambia || malo} sx={TOCA}>Guardar</Button>
        </Box>
      </Box>
    </Panel>
  )
}

/** Spec 045 (frame 28) y 048: el nombre del fraccionamiento de la privada activa, que llevan los reglamentos. */
export function DatosReglamentos() {
  const config = useConfiguracion()
  const privada = useSesion().data?.privadaActiva
  const c = config.data
  if (!c) return config.isError ? <ErrorConReintento error={config.error} onReintentar={() => void config.refetch()} /> : <Cargando />
  // Una API anterior no lo tiene.
  if (c.fraccionamientoNombre === undefined || !privada) return null
  const guardado = c.fraccionamientoNombre ?? ''
  return <Formulario key={JSON.stringify([privada.id, guardado])} guardado={guardado} privada={privada.nombre} />
}
