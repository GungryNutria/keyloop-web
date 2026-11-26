import CheckIcon from '@mui/icons-material/Check'
import Snackbar from '@mui/material/Snackbar'
import { createContext, useCallback, useContext, useMemo, useState, type ReactNode } from 'react'

// Aviso breve (captura 08): tinta oscura con texto blanco. No mueve el foco; se anuncia como estado.
const AvisoContexto = createContext<(texto: string) => void>(() => undefined)

export const useAviso = () => useContext(AvisoContexto)

export function AvisosProvider({ children }: { children: ReactNode }) {
  const [texto, setTexto] = useState<string | null>(null)
  const avisar = useCallback((t: string) => setTexto(t), [])
  const valor = useMemo(() => avisar, [avisar])

  return (
    <AvisoContexto.Provider value={valor}>
      {children}
      <Snackbar
        open={texto !== null}
        autoHideDuration={4000}
        onClose={() => setTexto(null)}
        anchorOrigin={{ vertical: 'bottom', horizontal: 'center' }}
        // El contenedor es un estado en vivo; el texto cambia, el foco no.
        message={
          texto && (
            <span role="status" style={{ display: 'inline-flex', alignItems: 'center', gap: 8 }}>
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
