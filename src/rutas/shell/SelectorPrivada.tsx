import CheckIcon from '@mui/icons-material/Check'
import ExpandMoreIcon from '@mui/icons-material/ExpandMore'
import Box from '@mui/material/Box'
import Button from '@mui/material/Button'
import Dialog from '@mui/material/Dialog'
import DialogActions from '@mui/material/DialogActions'
import DialogContent from '@mui/material/DialogContent'
import DialogTitle from '@mui/material/DialogTitle'
import Menu from '@mui/material/Menu'
import MenuItem from '@mui/material/MenuItem'
import Typography from '@mui/material/Typography'
import { useMutation, useQueryClient } from '@tanstack/react-query'
import { useState, type KeyboardEvent } from 'react'
import { useNavigate } from 'react-router-dom'
import { useAviso } from '../../componentes/Avisos'
import { useFraseSinGuardar } from '../../componentes/DatosSinGuardar'
import { Tecla } from '../../componentes/Tecla'
import { claveSesion, elegirPrivada, recordarPrivada, type SesionVista } from '../../sesion/sesion'
import { colores } from '../../tema/tokens'
import { PlacaLogo } from './PlacaLogo'

interface Props {
  sesion: SesionVista
  abierto: boolean
  onAbrir: () => void
  onCerrar: () => void
}

const soloLector = { position: 'absolute', width: 1, height: 1, overflow: 'hidden', clip: 'rect(0 0 0 0)', whiteSpace: 'nowrap' } as const

const enRiel = {
  '&:focus-visible': { outline: `2px solid ${colores.railText}`, outlineOffset: 2 },
}

// FX-27 paso 4 y capturas 03 a 05: el riel siempre dice la privada activa; con varias, es el selector.
export function SelectorPrivada({ sesion, abierto, onAbrir, onCerrar }: Props) {
  const { privadas, privadaActiva, empresa } = sesion
  const [ancla, setAncla] = useState<HTMLButtonElement | null>(null)
  const [pendiente, setPendiente] = useState<{ id: string; nombre: string } | null>(null)
  const sinGuardar = useFraseSinGuardar()
  const navegar = useNavigate()
  const clientes = useQueryClient()
  const avisar = useAviso()

  const cambiar = useMutation({
    mutationFn: (id: string) => elegirPrivada(id),
    onSuccess: (vista) => {
      recordarPrivada(vista.usuario.id, vista.privadaActiva?.id ?? '')
      // Nada de la privada anterior debe quedar a la vista (REQ-2): se tira todo y se vuelve a la caja.
      clientes.clear()
      clientes.setQueryData(claveSesion, vista)
      navegar('/')
      avisar(`Ahora trabajas en ${vista.privadaActiva?.nombre ?? ''}`)
    },
    onError: () => {
      // Privada a la que ya no tiene acceso: misma respuesta que una inexistente; vuelve a Elegir privada.
      void clientes.invalidateQueries({ queryKey: claveSesion })
      navegar('/privada')
    },
  })

  if (!privadaActiva) return null

  const bloque = (
    <>
      <PlacaLogo privada={privadaActiva} />
      <Box sx={{ minWidth: 0, flex: 1, textAlign: 'left' }}>
        <Typography sx={{ fontSize: 15, lineHeight: 1.2, fontWeight: 600 }} noWrap>
          {privadaActiva.nombre}
        </Typography>
        {empresa && (
          <Typography sx={{ fontSize: 13, color: colores.railTextMuted }} noWrap>
            {empresa.nombre}
          </Typography>
        )}
      </Box>
    </>
  )

  // Con una sola privada el bloque no es interactivo: sin chevron, sin borde, sin foco.
  if (privadas.length <= 1) {
    return (
      <Box sx={{ display: 'flex', alignItems: 'center', gap: 3, p: 3 }} data-testid="privada-activa">
        {bloque}
      </Box>
    )
  }

  function elegir(id: string, nombre: string) {
    onCerrar()
    if (id === privadaActiva?.id) return
    if (sinGuardar()) setPendiente({ id, nombre })
    else cambiar.mutate(id)
  }

  function numero(e: KeyboardEvent) {
    if (/^[1-9]$/.test(e.key)) {
      const destino = privadas[Number(e.key) - 1]
      if (destino) {
        e.preventDefault()
        elegir(destino.id, destino.nombre)
      }
    }
  }

  return (
    <>
      <Button
        ref={setAncla}
        onClick={abierto ? onCerrar : onAbrir}
        aria-haspopup="menu"
        aria-expanded={abierto}
        data-testid="privada-activa"
        sx={{
          ...enRiel,
          width: '100%',
          height: 'auto',
          justifyContent: 'flex-start',
          gap: 3,
          p: 3,
          color: 'rail.text',
          bgcolor: colores.railBlock,
          border: 1,
          borderColor: colores.railBlockBorder,
          '&:hover': { bgcolor: colores.railActive },
        }}
      >
        {bloque}
        {/* El nombre accesible empieza con el texto visible (nombre y empresa) y agrega la acción. */}
        <Box component="span" sx={soloLector}>
          Cambiar de privada
        </Box>
        <ExpandMoreIcon fontSize="small" aria-hidden="true" />
      </Button>

      <Menu
        anchorEl={ancla}
        open={abierto}
        onClose={onCerrar}
        onKeyDown={numero}
        slotProps={{ list: { 'aria-label': 'Tus privadas', sx: { width: 300, py: 1 } } }}
      >
        <Typography variant="body2" sx={{ color: 'text.secondary', px: 3, py: 1 }}>
          {empresa?.nombre} · tus privadas
        </Typography>
        {privadas.map((p, i) => {
          const activa = p.id === privadaActiva.id
          return (
            <MenuItem key={p.id} selected={activa} onClick={() => elegir(p.id, p.nombre)} sx={{ minHeight: 48, gap: 3 }}>
              <Box sx={{ flex: 1 }}>
                <Typography>{p.nombre}</Typography>
                {activa && (
                  <Typography variant="body2" color="primary" sx={{ display: 'flex', alignItems: 'center', gap: 1 }}>
                    <CheckIcon sx={{ fontSize: 16 }} aria-hidden="true" /> Activa ahora
                  </Typography>
                )}
              </Box>
              <Tecla>{String(i + 1)}</Tecla>
            </MenuItem>
          )
        })}
        <Typography variant="body2" sx={{ color: 'text.secondary', px: 3, pt: 2, pb: 1 }}>
          Alt P abre el menú. Flechas o número eligen y Enter cambia. Esc cierra.
        </Typography>
      </Menu>

      <Dialog open={pendiente !== null} onClose={() => setPendiente(null)} maxWidth="xs" aria-labelledby="titulo-cambio">
        <DialogTitle id="titulo-cambio" sx={{ fontWeight: 700 }}>
          Cambiar a {pendiente?.nombre}
        </DialogTitle>
        <DialogContent>
          <Typography sx={{ mb: 3 }}>{sinGuardar()}</Typography>
          <Typography sx={{ color: 'text.secondary' }}>
            Los tickets en espera de {privadaActiva.nombre} no se pierden: los verás al volver a esa privada.
          </Typography>
        </DialogContent>
        <DialogActions sx={{ p: 4, pt: 0 }}>
          {/* El foco inicial es "Seguir": nunca la acción destructiva (AC-UX-10). */}
          <Button variant="outlined" autoFocus onClick={() => setPendiente(null)}>
            Seguir en {privadaActiva.nombre}
          </Button>
          <Button
            variant="outlined"
            color="error"
            onClick={() => {
              const destino = pendiente
              setPendiente(null)
              if (destino) cambiar.mutate(destino.id)
            }}
          >
            Cambiar y descartar
          </Button>
        </DialogActions>
      </Dialog>
    </>
  )
}
