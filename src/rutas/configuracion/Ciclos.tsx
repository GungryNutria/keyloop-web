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
import { mensajeDe, useCiclos, useConfiguracion } from './datos'

// Captura B18. Los ciclos solo precargan "Vigente hasta" del cobro escolar; no son obligatorios.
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

export function Ciclos() {
  const ciclos = useCiclos()
  const config = useConfiguracion()
  const clientes = useQueryClient()
  const [nombre, setNombre] = useState('')
  const [inicio, setInicio] = useState('')
  const [fin, setFin] = useState('')

  const crear = useMutation({
    mutationFn: () => exigir(api.POST('/api/v1/ciclos', { body: { nombre: nombre.trim(), inicio, fin } })),
    onSuccess: () => { void clientes.invalidateQueries({ queryKey: ['ciclos'] }); setNombre(''); setInicio(''); setFin('') },
  })

  if (ciclos.isPending || config.isPending) return <Cargando />
  if (ciclos.isError) return <ErrorConReintento error={ciclos.error} onReintentar={() => void ciclos.refetch()} />
  if (config.isError) return <ErrorConReintento error={config.error} onReintentar={() => void config.refetch()} />

  const error = mensajeDe(crear.error)
  const completo = nombre.trim() !== '' && inicio !== '' && fin !== '' && fin >= inicio
  return (
    <Box sx={{ display: 'grid', gap: 4, maxWidth: 720 }}>
      <Panel titulo="Ciclos escolares">
        {ciclos.data.length === 0 && <Typography color="text.secondary">Todavía no hay ciclos.</Typography>}
        <Box component="ul" sx={{ m: 0, mb: 3, p: 0, listStyle: 'none' }}>
          {ciclos.data.map((c) => (
            <li key={c.id}>
              <Typography>
                {c.nombre} · {formatoFecha(c.inicio)} a {formatoFecha(c.fin)}
              </Typography>
            </li>
          ))}
        </Box>
        <Box component="form" noValidate onSubmit={(e) => { e.preventDefault(); if (completo) crear.mutate() }}>
          <Typography variant="subtitle2" sx={{ mb: 1 }}>Nuevo ciclo</Typography>
          <Box sx={{ display: 'flex', gap: 3 }}>
            <Campo etiqueta="Nombre" value={nombre} onChange={(e) => setNombre(e.target.value)} error={!!error} />
            <Campo etiqueta="Inicio" type="date" value={inicio} onChange={(e) => setInicio(e.target.value)} error={!!error} slotProps={{ inputLabel: { shrink: true } }} />
            <Campo etiqueta="Fin" type="date" value={fin} onChange={(e) => setFin(e.target.value)} error={!!error || (fin !== '' && fin < inicio)} slotProps={{ inputLabel: { shrink: true } }} />
          </Box>
          {fin !== '' && fin < inicio && <Typography role="alert" color="error" sx={{ mt: 1 }}>El fin no puede ser antes del inicio.</Typography>}
          {error && <Typography role="alert" color="error" sx={{ mt: 1 }}>{error}</Typography>}
          <Button type="submit" variant="contained" sx={{ mt: 3 }} disabled={!completo || crear.isPending}>
            Agregar ciclo
          </Button>
        </Box>
        <Typography sx={{ mt: 3, fontWeight: 700 }}>Los ciclos solo precargan “Vigente hasta”; no son obligatorios.</Typography>
      </Panel>
      <TopeEscolar key={config.data.topeVigenciaEscolarMeses} meses={config.data.topeVigenciaEscolarMeses} />
    </Box>
  )
}
