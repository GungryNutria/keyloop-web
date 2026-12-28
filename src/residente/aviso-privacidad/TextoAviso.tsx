import Box from '@mui/material/Box'
import { Fragment, useMemo, type ReactNode } from 'react'
import { colores } from '../../tema/tokens'
import { leerMarkdown, type Bloque, type EnLinea } from './markdown'

// El texto del aviso como elementos de React (spec 023, Q2 ⭐): nunca `dangerouslySetInnerHTML`. Columna de lectura de 16 px con
// interlineado 1.6 (maqueta 03). Los encabezados bajan un nivel: el h1 de la pantalla ya es «Aviso de privacidad».

function enLinea(nodos: EnLinea[]): ReactNode {
  return nodos.map((n, i) => {
    if (n.tipo === 'texto') return <Fragment key={i}>{n.texto}</Fragment>
    if (n.tipo === 'negrita') return <strong key={i}>{enLinea(n.hijos)}</strong>
    const externa = /^https?:/i.test(n.href)
    return <a key={i} href={n.href} {...(externa ? { target: '_blank', rel: 'noopener noreferrer' } : {})}>{n.texto}</a>
  })
}

// Nivel de Markdown (1 a 6) → elemento y tamaño.
const ENCABEZADOS = { 1: ['h2', 20], 2: ['h3', 18], 3: ['h4', 16], 4: ['h5', 16], 5: ['h6', 16], 6: ['h6', 16] } as const
const TAMANO_GRANDE = { 1: 24, 2: 20, 3: 18, 4: 18, 5: 18, 6: 18 } as const

function bloque(b: Bloque, i: number, grande = false): ReactNode {
  switch (b.tipo) {
    case 'titulo': {
      const [elemento, tamano] = ENCABEZADOS[b.nivel]
      return <Box key={i} component={elemento} sx={{ fontSize: grande ? TAMANO_GRANDE[b.nivel] : tamano, lineHeight: 1.3, m: '20px 0 6px' }}>{enLinea(b.hijos)}</Box>
    }
    case 'parrafo':
      return <Box key={i} component="p" sx={{ m: '0 0 10px' }}>{enLinea(b.hijos)}</Box>
    case 'lista':
      return (
        <Box key={i} component={b.ordenada ? 'ol' : 'ul'} sx={{ m: '0 0 10px', pl: grande ? '34px' : '22px', '& li': { my: '2px' } }}>
          {b.elementos.map((e, j) => <li key={j} value={b.ordenada ? b.numeros[j] : undefined}>{enLinea(e)}</li>)}
        </Box>
      )
    case 'cita':
      return (
        <Box
          key={i}
          component="blockquote"
          sx={{ m: '12px 0', px: 3, py: 2, borderLeft: `3px solid ${colores.faltaDato}`, bgcolor: '#FFF8E6', borderRadius: 1, '& p:last-child': { mb: 0 } }}
        >
          {b.bloques.map((x, j) => bloque(x, j, grande))}
        </Box>
      )
  }
}

/** El texto, sin marco. `grande`: para leerlo de corrido antes de firmar (spec 045), con letra de 18 px. */
export function BloquesDeTexto({ texto, grande }: { texto: string; grande?: boolean }) {
  const bloques = useMemo(() => leerMarkdown(texto), [texto])
  return <>{bloques.map((b, i) => bloque(b, i, grande))}</>
}

export function TextoAviso({ texto }: { texto: string }) {
  return (
    <Box
      sx={{
        bgcolor: 'background.paper', border: 1, borderColor: 'hairline', borderRadius: 1.5, px: { xs: 4, sm: 5 }, pt: { xs: 1, sm: 2 }, pb: { xs: 4, sm: 5 },
        fontSize: 16, lineHeight: 1.6, overflowWrap: 'anywhere',
        '& a': { color: 'primary.main', fontWeight: 600 },
      }}
    >
      <BloquesDeTexto texto={texto} />
    </Box>
  )
}
