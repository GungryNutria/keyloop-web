import Box from '@mui/material/Box'
import Button from '@mui/material/Button'
import Typography from '@mui/material/Typography'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { useState } from 'react'
import { api } from '../../api/cliente'
import { Campo } from '../../componentes/Campo'
import { Cargando, ErrorConReintento } from '../../componentes/Estados'
import { Panel } from '../../componentes/Panel'
import { exigir } from '../../sesion/sesion'
import { mensajeDe } from './datos'

// Catálogo de calles: la unidad (UNO-B-204) se arma con la clave corta de la calle. No está en el lote B
// de diseño; es una lista con alta, con los mismos componentes que el resto de la configuración.
export function Calles() {
  const lista = useQuery({ queryKey: ['calles'], queryFn: () => exigir(api.GET('/api/v1/calles')) })
  const clientes = useQueryClient()
  const [nombre, setNombre] = useState('')
  const [clave, setClave] = useState('')
  const crear = useMutation({
    mutationFn: () => exigir(api.POST('/api/v1/calles', { body: { nombre: nombre.trim(), claveCorta: clave.trim().toUpperCase() } })),
    onSuccess: () => { void clientes.invalidateQueries({ queryKey: ['calles'] }); setNombre(''); setClave('') },
  })
  if (lista.isPending) return <Cargando />
  if (lista.isError) return <ErrorConReintento error={lista.error} onReintentar={() => void lista.refetch()} />
  return (
    <Box sx={{ display: 'grid', gridTemplateColumns: { xs: '1fr', md: 'minmax(0, 1.2fr) minmax(0, 1fr)' }, gap: 4, alignItems: 'start' }}>
      <Panel titulo="Calles">
        {lista.data.length === 0 && <Typography color="text.secondary">Todavía no hay calles. Agrega la primera para poder crear unidades.</Typography>}
        <Box component="ul" sx={{ m: 0, p: 0, listStyle: 'none' }}>
          {lista.data.map((c) => <li key={c.id}><Typography>{c.nombre} · clave {c.claveCorta}</Typography></li>)}
        </Box>
      </Panel>
      <Panel titulo="Nueva calle">
        <Box component="form" noValidate onSubmit={(e) => { e.preventDefault(); if (nombre.trim() && clave.trim()) crear.mutate() }} sx={{ display: 'grid', gap: 3 }}>
          <Campo etiqueta="Nombre" value={nombre} onChange={(e) => setNombre(e.target.value)} />
          <Campo etiqueta="Clave corta (para la clave de la unidad)" value={clave} onChange={(e) => setClave(e.target.value)} />
          {mensajeDe(crear.error) && <Typography role="alert" color="error">{mensajeDe(crear.error)}</Typography>}
          <Button type="submit" variant="contained" disabled={!nombre.trim() || !clave.trim() || crear.isPending}>Agregar calle</Button>
        </Box>
      </Panel>
    </Box>
  )
}
