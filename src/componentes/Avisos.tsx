import Button from '@mui/material/Button'
import CheckIcon from '@mui/icons-material/Check'
import Snackbar from '@mui/material/Snackbar'
import { useQueryClient } from '@tanstack/react-query'
import { createContext, useCallback, useContext, useState, type ReactNode } from 'react'
import { Link } from 'react-router-dom'
import { ALTO_DE_LA_BARRA } from './BarraDeAccion'
import { useViva } from '../lib/useViva'
import { claveSesion, type SesionVista } from '../sesion/sesion'

// Aviso breve (captura 08): tinta oscura con texto blanco. No mueve el foco; se anuncia como estado.
interface Enlace { a: string; texto: string }
const AvisoContexto = createContext<(texto: string, enlace?: Enlace) => void>(() => undefined)

export const useAviso = () => useContext(AvisoContexto)

/**
 * Para lo que se guarda y abre otra pantalla: si la persona ya salió de esta, la respuesta tardía no la mueve de donde está; se avisa, con un enlace
 * para abrirlo. Si la sesión ya es de otra persona o de otra privada, no se dice nada.
 */
export function useAlTerminar() {
  const viva = useViva()
  const avisar = useAviso()
  const clientes = useQueryClient()
  const deQuien = () => { const x = clientes.getQueryData<SesionVista | null>(claveSesion); return x ? `${x.usuario.id}.${x.privadaActiva?.id}` : null }
  const [alAbrir] = useState(deQuien)
  return (abrir: () => void, texto: string, enlace: Enlace) => {
    if (viva()) abrir()
    else if (deQuien() === alAbrir) avisar(texto, enlace)
  }
}

/** `privada`: al cambiarla se quita el aviso que lleva a algo de la anterior. */
export function AvisosProvider({ children, privada }: { children: ReactNode; privada?: string }) {
  const [aviso, setAviso] = useState<{ texto: string; enlace?: Enlace } | null>(null)
  const valor = useCallback((texto: string, enlace?: Enlace) => setAviso({ texto, enlace }), [])
  const [suya, setSuya] = useState(privada)
  if (suya !== privada) { setSuya(privada); if (aviso?.enlace) setAviso(null) }
  const { texto = null, enlace } = aviso ?? {}

  return (
    <AvisoContexto.Provider value={valor}>
      {children}
      <Snackbar
        open={texto !== null}
        // Con enlace hay que alcanzar a leerlo y tocarlo: un clic en otra parte no lo quita. Uno largo también dura más.
        autoHideDuration={enlace ? 12_000 : (texto?.length ?? 0) > 70 ? 8000 : 4000}
        onClose={(_, motivo) => { if (!enlace || motivo !== 'clickaway') setAviso(null) }}
        action={enlace && <Button component={Link} to={enlace.a} onClick={() => setAviso(null)} sx={{ minHeight: 44, color: 'inherit', textDecoration: 'underline' }}>{enlace.texto}</Button>}
        anchorOrigin={{ vertical: 'bottom', horizontal: 'center' }}
        // El que lleva un enlace sale solo, a destiempo: debajo de un diálogo, para no tapar su pregunta.
        sx={{ zIndex: (t) => (enlace ? t.zIndex.modal - 1 : t.zIndex.snackbar), bottom: { xs: `calc(8px + var(${ALTO_DE_LA_BARRA}, 0px))`, sm: `calc(24px + var(${ALTO_DE_LA_BARRA}, 0px))` } }}
        // El contenedor es un estado en vivo; el texto cambia, el foco no.
        message={
          texto && (
            <span role="status" style={{ display: 'inline-flex', alignItems: 'center', gap: 8, overflowWrap: 'anywhere' }}>
              <CheckIcon fontSize="small" aria-hidden="true" />
              {texto}
            </span>
          )
        }
        slotProps={{ content: { sx: { bgcolor: 'text.primary', color: '#fff', fontSize: 15, boxShadow: 8 } } }}
      />
    </AvisoContexto.Provider>
  )
}
