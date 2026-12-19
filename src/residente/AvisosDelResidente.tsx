import Box from '@mui/material/Box'

import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { useId } from 'react'
import { ErrorDeApi } from '../api/errores'
import { useAviso } from '../componentes/Avisos'
import { Interruptor } from '../componentes/Interruptor'
import { claves, consultas } from './api'
import { ErrorDeBloque, Esqueleto, Hueso, Tarjeta, textoSutil } from './piezas'
import { textoDeAvisos } from './textos'

/**
 * Spec 021 (D-7, maquetas 13 y 14): la tarjeta «Avisos» del Perfil. Cambia al tocar, sin botón Guardar; al apagar sale un aviso breve.
 * La API valida igual que la caja (422 `SIN_CELULAR`).
 */
export function AvisosDelResidente() {
  const clientes = useQueryClient()
  const avisar = useAviso()
  const idEtiqueta = useId()
  const idDetalle = useId()
  const avisos = useQuery({ queryKey: claves.avisos, queryFn: consultas.avisos })
  const cambiar = useMutation({
    mutationFn: consultas.cambiarAvisos,
    onSuccess: (a) => {
      clientes.setQueryData(claves.avisos, a)
      avisar(a.acepta ? 'Listo. Te enviaremos avisos por WhatsApp.' : 'Listo. Ya no te enviaremos avisos por WhatsApp.')
    },
  })

  if (avisos.isPending) return <Esqueleto><Tarjeta titulo="Avisos" etiqueta="Avisos"><Box sx={{ p: 4 }}><Hueso ancho="70%" /></Box></Tarjeta></Esqueleto>
  if (avisos.isError) return <ErrorDeBloque error={avisos.error} texto="No pudimos cargar tus avisos. Reintenta." onReintentar={() => void avisos.refetch()} />
  const a = avisos.data
  const error = cambiar.error instanceof ErrorDeApi ? cambiar.error.message : cambiar.isError ? 'Algo salió mal. Reintenta.' : null
  return (
    <Tarjeta titulo="Avisos" etiqueta="Avisos">
      <Box sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 3, px: 4, py: 2.5 }}>
        <Box>
          <Box id={idEtiqueta}>Recibir avisos de pago por WhatsApp</Box>
          <Box id={idDetalle} sx={textoSutil}>{textoDeAvisos(a.acepta, a.celular)}</Box>
        </Box>
        <Interruptor
          checked={a.acepta}
          disabled={cambiar.isPending || (!a.acepta && !a.celular)}
          onChange={(e) => cambiar.mutate(e.target.checked)}
          slotProps={{ input: { 'aria-labelledby': idEtiqueta, 'aria-describedby': idDetalle } }}
        />
      </Box>
      {error && <Box role="alert" sx={{ color: 'error.main', px: 4, pb: 2.5, fontSize: 14 }}>{error}</Box>}
    </Tarjeta>
  )
}
