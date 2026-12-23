import Box from '@mui/material/Box'
import Button from '@mui/material/Button'
import Typography from '@mui/material/Typography'
import { useMutation, useQueryClient } from '@tanstack/react-query'
import { useState } from 'react'
import { api } from '../../api/cliente'
import { Campo } from '../../componentes/Campo'
import { Cargando, ErrorConReintento } from '../../componentes/Estados'
import { Panel } from '../../componentes/Panel'
import { formatoFecha } from '../../lib/formato'
import { useAviso } from '../../componentes/Avisos'
import { exigir } from '../../sesion/sesion'
import { AccesoDePadres } from './AccesoDePadres'
import { CicloEscolar } from './CicloEscolar'
import { mensajeDe, useConfiguracion } from './datos'

// Captura B18.
function TopeEscolar({ meses }: { meses: number }) {
  const clientes = useQueryClient()
  const [texto, setTexto] = useState(String(meses))
  const avisar = useAviso()
  const n = Number(texto)
  const valido = texto.trim() !== '' && Number.isInteger(n) && n > 0
  const guardar = useMutation({
    mutationFn: () => exigir(api.PATCH('/api/v1/configuracion', { body: { topeVigenciaEscolarMeses: n } })),
    onSuccess: () => { void clientes.invalidateQueries({ queryKey: ['configuracion'] }); avisar('Tope guardado.') },
  })
  return (
    <Panel titulo="Tope de vigencia escolar">
      <Box component="form" noValidate onSubmit={(e) => { e.preventDefault(); if (valido) guardar.mutate() }} sx={{ display: 'flex', gap: 3, alignItems: 'flex-start' }}>
        <Box sx={{ width: { xs: '100%', md: 220 } }}>
          <Campo
            etiqueta="Meses (por omisión 12)"
            type="number"
            value={texto}
            onChange={(e) => { setTexto(e.target.value) }}
            error={!valido}
            helperText={valido ? undefined : 'Escribe un número entero mayor que 0.'}
            slotProps={{ htmlInput: { style: { textAlign: 'right' } } }}
          />
        </Box>
        <Button type="submit" variant="contained" disabled={!valido || guardar.isPending} sx={{ mt: 6 }}>
          Guardar
        </Button>
      </Box>
      <Typography sx={{ mt: 3 }}>
        Ejemplo: con {valido ? n : 12} meses, un cobro el 5 dic 2026 permite “Vigente hasta” como máximo el 5{' '}
        {formatoFecha(`2026-12-05`).split(' ')[1]} {2026 + Math.floor(((valido ? n : 12) + 11) / 12)}. Cambiarlo no afecta los tickets ya emitidos ni las otras privadas.
      </Typography>
      {mensajeDe(guardar.error) && <Typography role="alert" color="error">{mensajeDe(guardar.error)}</Typography>}
    </Panel>
  )
}

/** Spec 028 (frames 01 a 04 y 18 a 20): el ciclo y el tope a la izquierda, el acceso de padres a la derecha; una columna debajo de `lg`. */
export function Ciclos() {
  const config = useConfiguracion()
  if (config.isPending) return <Cargando />
  if (config.isError) return <ErrorConReintento error={config.error} onReintentar={() => void config.refetch()} />
  return (
    <Box sx={{ display: 'grid', gridTemplateColumns: { xs: 'minmax(0, 1fr)', lg: 'repeat(2, minmax(0, 1fr))' }, gap: 4, alignItems: 'start' }}>
      <Box sx={{ display: 'grid', gap: 4 }}>
        <CicloEscolar hoy={config.data.hoy} />
        <TopeEscolar key={config.data.topeVigenciaEscolarMeses} meses={config.data.topeVigenciaEscolarMeses} />
      </Box>
      <AccesoDePadres zona={config.data.zonaHoraria} />
    </Box>
  )
}
