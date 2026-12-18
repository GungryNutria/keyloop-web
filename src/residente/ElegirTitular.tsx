import ChevronRightIcon from '@mui/icons-material/ChevronRight'
import Box from '@mui/material/Box'
import Button from '@mui/material/Button'
import { useMutation, useQueryClient } from '@tanstack/react-query'
import { useNavigate } from 'react-router-dom'
import { ErrorDeApi } from '../api/errores'
import { acceso, claves, sesionCerrada, type Yo } from './api'
import { BarraResidente, RUTA_BASE } from './Shell'
import { Encabezado } from './piezas'

// Elegir titular (maqueta 11): el mismo celular está en varias fichas (ELEGIR_TITULAR). Sin navegación: aún no hay titular.
// sm y md: columna centrada de 560 px.
export function ElegirTitular({ yo }: { yo: Yo }) {
  const navegar = useNavigate()
  const clientes = useQueryClient()
  const elegir = useMutation({
    mutationFn: acceso.elegirTitular,
    onSuccess: (nuevo) => {
      clientes.removeQueries({ queryKey: claves.todo })
      clientes.setQueryData(claves.yo, nuevo)
      navegar(RUTA_BASE, { replace: true })
    },
  })
  const salir = useMutation({
    mutationFn: acceso.salir,
    onSettled: () => {
      sesionCerrada()
      clientes.removeQueries({ queryKey: claves.todo })
      clientes.setQueryData(claves.yo, null)
      navegar(`${RUTA_BASE}/entrar`, { replace: true })
    },
  })
  return (
    <Box sx={{ minHeight: '100dvh', display: 'flex', flexDirection: 'column' }}>
      <BarraResidente yo={null} navegacion={false} />
      <Box component="main" sx={{ p: { xs: 4, sm: 6 }, width: { xs: '100%', sm: 560 }, maxWidth: '100%', mx: 'auto', mt: { sm: 4 }, display: 'grid', gap: 3 }}>
        <Encabezado titulo="Elige qué ver" apoyo="Tu celular está registrado en varias fichas." />
        <Box component="ul" aria-label="Fichas" sx={{ listStyle: 'none', m: 0, p: 0, display: 'grid', gap: 2 }}>
          {yo.titulares.map((t) => (
            <Box component="li" key={t.id}>
              <Box
                component="button"
                type="button"
                disabled={elegir.isPending}
                onClick={() => elegir.mutate(t.id)}
                aria-current={t.id === yo.titularActivoId || undefined}
                sx={{
                  width: '100%', minHeight: 64, display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 2, py: 2, pl: 4, pr: 3,
                  bgcolor: 'background.paper', border: 1, borderColor: t.id === yo.titularActivoId ? 'primary.main' : 'hairline', borderRadius: 1.5,
                  font: 'inherit', color: 'text.primary', textAlign: 'left', cursor: 'pointer', '&:hover': { borderColor: 'primary.main' },
                }}
              >
                <span>
                  <Box component="strong" sx={{ display: 'block' }}>{t.nombre}</Box>
                  <Box component="span" sx={{ fontSize: 14, color: 'text.secondary' }}>{t.privada.nombre}{t.unidad ? ` · Unidad ${t.unidad}` : ''}</Box>
                </span>
                <ChevronRightIcon aria-hidden="true" sx={{ color: 'text.secondary' }} />
              </Box>
            </Box>
          ))}
        </Box>
        {elegir.isError && <Box role="alert" sx={{ color: 'error.main' }}>{elegir.error instanceof ErrorDeApi ? elegir.error.message : 'Algo salió mal. Reintenta.'}</Box>}
        <Button onClick={() => salir.mutate()} sx={{ justifySelf: 'start', px: 0, minHeight: 44 }}>Salir</Button>
      </Box>
    </Box>
  )
}
