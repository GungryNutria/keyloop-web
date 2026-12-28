import '@fontsource/atkinson-hyperlegible-next/400.css'
import '@fontsource/atkinson-hyperlegible-next/600.css'
import '@fontsource/atkinson-hyperlegible-next/700.css'
import CssBaseline from '@mui/material/CssBaseline'
import { ThemeProvider } from '@mui/material/styles'
import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import { tema } from '../tema/tema'
import { tomarCodigo } from './codigo'
import { PaginaDeFirma } from './PaginaDeFirma'

// Spec 045: la firma en el celular del cliente. Es otra página (`firma.html`), aparte de la aplicación: sin enrutador, sin sesión y sin sus archivos.

const raiz = createRoot(document.getElementById('root')!)
let escaneo = 0
const pintar = (codigo: string | null) => raiz.render(
  <StrictMode>
    <ThemeProvider theme={tema}>
      <CssBaseline />
      <PaginaDeFirma key={++escaneo} codigo={codigo} />
    </ThemeProvider>
  </StrictMode>,
)
pintar(tomarCodigo())
// Otro escaneo en la misma pestaña solo cambia lo que va después de #: el navegador no recarga.
window.addEventListener('hashchange', () => { const otro = tomarCodigo(); if (otro) pintar(otro) })
