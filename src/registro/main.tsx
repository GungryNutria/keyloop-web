import '@fontsource/atkinson-hyperlegible-next/400.css'
import '@fontsource/atkinson-hyperlegible-next/600.css'
import '@fontsource/atkinson-hyperlegible-next/700.css'
import '@fontsource/atkinson-hyperlegible-mono/600.css'
import CssBaseline from '@mui/material/CssBaseline'
import { ThemeProvider } from '@mui/material/styles'
import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import { createBrowserRouter, RouterProvider } from 'react-router-dom'
import { tema } from '../tema/tema'
import { tomarEnlace } from './enlace'
import { PaginaDeRegistro } from './PaginaDeRegistro'

// Spec 051: el pre-registro en el celular de la persona. Es otra página (`registro.html`), aparte de la aplicación y sin su sesión. El enrutador solo
// lleva los pasos en el historial, para que «Atrás» del celular regrese un paso; la dirección es siempre `/registro`.

const raiz = createRoot(document.getElementById('root')!)
let enrutador: ReturnType<typeof createBrowserRouter> | undefined
let vuelta = 0
const pintar = () => {
  // Antes que nada: quita el enlace de la dirección.
  const enlace = tomarEnlace()
  enrutador?.dispose()
  enrutador = createBrowserRouter([{ path: '*', element: <PaginaDeRegistro enlace={enlace} /> }])
  raiz.render(
    <StrictMode>
      <ThemeProvider theme={tema}>
        <CssBaseline />
        <RouterProvider key={++vuelta} router={enrutador} />
      </ThemeProvider>
    </StrictMode>,
  )
}
// Otro enlace en la misma pestaña solo cambia lo que va después de #: el navegador no recarga. Se escucha antes que el enrutador, que no debe verlo.
const otroEnlace = (e: Event) => { if (window.location.hash.length > 1) { e.stopImmediatePropagation(); pintar() } }
window.addEventListener('popstate', otroEnlace)
window.addEventListener('hashchange', otroEnlace)
pintar()
