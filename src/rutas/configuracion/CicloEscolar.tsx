import Box from '@mui/material/Box'
import Button from '@mui/material/Button'
import Typography from '@mui/material/Typography'
import { useMutation, useQueryClient } from '@tanstack/react-query'
import { useId, useState } from 'react'
import { api } from '../../api/cliente'
import { useAviso } from '../../componentes/Avisos'
import { Campo } from '../../componentes/Campo'
import { Cargando, ErrorConReintento } from '../../componentes/Estados'
import { Panel } from '../../componentes/Panel'
import { RecuadroPendiente } from '../../componentes/RecuadroPendiente'
import { nombreDelCiclo } from '../../lib/accesoPadres'
import { formatoFecha } from '../../lib/formato'
import { exigir } from '../../sesion/sesion'
import { claveCicloActual, mensajeDe, useCicloActual, type Ciclo } from './datos'

const TITULO = 'Ciclo escolar'
const ERROR_FIN = 'El fin debe ser después del inicio.'
const FECHA = { width: 172, maxWidth: '100%' } as const

/** Spec 028 (S9 a S11, frames 01 y 18 a 20): un solo ciclo por privada con inicio y fin. El nombre sale de los años de lo guardado. */
export function CicloEscolar({ hoy }: { hoy: string }) {
  const actual = useCicloActual()
  if (actual.isPending) return <Panel titulo={TITULO}><Cargando filas={2} /></Panel>
  if (actual.isError) return <Panel titulo={TITULO}><ErrorConReintento error={actual.error} onReintentar={() => void actual.refetch()} /></Panel>
  const ciclo = actual.data.ciclo
  // La llave son las fechas, no el `id`: la API lo cambia en cada guardado.
  return <Formulario key={ciclo ? `${ciclo.inicio}|${ciclo.fin}` : 'vacio'} ciclo={ciclo} hoy={hoy} />
}

function Formulario({ ciclo, hoy }: { ciclo: Ciclo | null; hoy: string }) {
  const clientes = useQueryClient()
  const avisar = useAviso()
  const idError = useId()
  const [inicio, setInicio] = useState(ciclo?.inicio ?? '')
  const [fin, setFin] = useState(ciclo?.fin ?? '')
  // Al escribir una fecha el navegador pasa por años intermedios (0002): el error sale al dejar el campo.
  const [verError, setVerError] = useState(false)

  const completas = inicio !== '' && fin !== ''
  const invertidas = completas && fin <= inicio
  const cambio = inicio !== (ciclo?.inicio ?? '') || fin !== (ciclo?.fin ?? '')
  const listo = completas && !invertidas && cambio
  const guardar = useMutation({
    mutationFn: () => exigir(api.PUT('/api/v1/ciclos/actual', { body: { inicio, fin } })),
    onSuccess: (r) => {
      clientes.setQueryData(claveCicloActual, r)
      // La fecha que se propone al cobrar a un escolar sale del ciclo.
      void clientes.invalidateQueries({ queryKey: ['propuesta'] })
      avisar('Fechas del ciclo guardadas.')
    },
  })
  const error = verError && invertidas ? ERROR_FIN : mensajeDe(guardar.error)

  return (
    <Panel aria-label={TITULO}>
      <Typography variant="h2" component="h2" sx={{ fontSize: 15, fontWeight: 700, mb: 3 }}>
        {TITULO}
        <Box component="span" sx={{ ml: 2, fontSize: 14, fontWeight: 400, color: 'text.secondary' }}>{ciclo ? nombreDelCiclo(ciclo.inicio, ciclo.fin) : 'Sin capturar'}</Box>
      </Typography>
      {ciclo && hoy > ciclo.fin && (
        <Box sx={{ mb: 3 }}>
          <RecuadroPendiente titulo={`El ciclo terminó el ${formatoFecha(ciclo.fin)}`} detalle="Actualiza las fechas del nuevo ciclo." />
        </Box>
      )}
      <Box component="form" noValidate onSubmit={(e) => { e.preventDefault(); if (listo && !guardar.isPending) guardar.mutate() }}
        sx={{ display: 'flex', flexWrap: 'wrap', gap: 3, alignItems: 'flex-end' }}>
        <Box sx={FECHA}>
          <Campo etiqueta="Inicio" type="date" value={inicio} onChange={(e) => { setInicio(e.target.value); guardar.reset() }} onBlur={() => setVerError(true)} />
        </Box>
        <Box sx={FECHA}>
          <Campo etiqueta="Fin" type="date" value={fin} error={verError && invertidas} onChange={(e) => { setFin(e.target.value); guardar.reset() }} onBlur={() => setVerError(true)}
            slotProps={error ? { htmlInput: { 'aria-describedby': idError } } : undefined} />
        </Box>
        <Button type="submit" variant="contained" disabled={!listo || guardar.isPending} sx={{ minHeight: 40 }}>Guardar</Button>
      </Box>
      {error && <Typography id={idError} role="alert" color="error" variant="body2" sx={{ mt: 1.5 }}>{error}</Typography>}
      <Typography sx={{ mt: 3 }}>Estas fechas se proponen al cobrar a un escolar. Cambiarlas no modifica lo ya pagado.</Typography>
    </Panel>
  )
}
