import BlockIcon from '@mui/icons-material/Block'
import CheckCircleIcon from '@mui/icons-material/CheckCircleOutlined'
import ErrorIcon from '@mui/icons-material/Error'
import PersonIcon from '@mui/icons-material/Person'
import Box from '@mui/material/Box'
import Link from '@mui/material/Link'
import type { ReactNode } from 'react'
import { Link as EnlaceRuta } from 'react-router-dom'
import { administrativo, cobranza, pagoEnLinea } from '../../tema/tokens'
import { ESTADO, type EstadoInventario } from './textos'

export const MONO = { fontFamily: "'Atkinson Hyperlegible Mono', monospace", fontVariantNumeric: 'tabular-nums' } as const

const MARCA: Record<EstadoInventario, { par: { bg: string; ink: string }; Icono: typeof BlockIcon }> = {
  libre: { par: cobranza.ok, Icono: CheckCircleIcon },
  en_uso: { par: pagoEnLinea.enProceso, Icono: PersonIcon },
  no_devuelto: { par: cobranza.avisar, Icono: ErrorIcon },
  bloqueado: { par: administrativo.cancelado, Icono: BlockIcon },
}

/** En qué está el plástico (spec 041). No es la cobranza ni el estado administrativo de quien lo tiene. */
export function MarcaDeInventario({ estado }: { estado: EstadoInventario }) {
  const { par, Icono } = MARCA[estado]
  return (
    <Box component="span" sx={{ display: 'inline-flex', alignItems: 'center', gap: 1, height: 24, px: 2, borderRadius: 999, fontSize: 13, fontWeight: 600, whiteSpace: 'nowrap', bgcolor: par.bg, color: par.ink }}>
      <Icono aria-hidden="true" sx={{ fontSize: 16 }} />{ESTADO[estado]}
    </Box>
  )
}

export const OCULTO = { position: 'absolute', width: '1px', height: '1px', overflow: 'hidden', clip: 'rect(0 0 0 0)' } as const

/** Los números de TAG de una frase, con su letra y sin partirse. */
export const ConNumeros = ({ children }: { children: string }) => <>{children.split(/(\d{8})/).map((x, i) => (i % 2 ? <Box key={i} component="span" sx={{ ...MONO, whiteSpace: 'nowrap' }}>{x}</Box> : x))}</>

/** Lo que se acaba de hacer, arriba de la pantalla; recibe el foco. */
export const Franja = ({ id, titulo, acciones, children }: { id: string; titulo: string; acciones?: ReactNode; children: ReactNode }) => (
  <Box id={id} role="status" tabIndex={-1} sx={{ bgcolor: cobranza.ok.bg, border: 1, borderColor: cobranza.ok.ink, borderRadius: 1.5, px: 4, py: 3, mb: 3, display: 'flex', flexDirection: { xs: 'column', md: 'row' }, justifyContent: 'space-between', alignItems: { xs: 'stretch', md: 'center' }, gap: 3, '&:focus': { outline: 'none' } }}>
    <Box>
      <Box sx={{ display: 'flex', alignItems: 'center', gap: 1.5, fontWeight: 700, color: cobranza.ok.ink }}><CheckCircleIcon aria-hidden="true" sx={{ fontSize: 20 }} />{titulo}</Box>
      {children}
    </Box>
    {acciones && <Box sx={{ display: 'flex', gap: 2, '& .MuiButton-root': { bgcolor: 'background.paper', flex: { xs: 1, md: 'none' }, minHeight: { xs: 44, md: 36 } } }}>{acciones}</Box>}
  </Box>
)

/** Enlace de una tabla o tarjeta; en el celular mide 44 px. */
export const Enlace = ({ a, estado, mono, children }: { a: string; estado?: unknown; mono?: boolean; children: ReactNode }) => (
  <Link component={EnlaceRuta} to={a} state={estado} sx={{ fontWeight: 600, display: 'inline-flex', alignItems: 'center', minHeight: { xs: 44, md: 24 }, ...(mono ? MONO : {}) }}>{children}</Link>
)

/** Título de una sección fuera de su tarjeta; recibe el foco cuando el botón que lo tenía ya no existe. */
export const Subtitulo = ({ id, children }: { id: string; children: ReactNode }) => (
  <Box component="h2" id={id} tabIndex={-1} sx={{ fontSize: 16, fontWeight: 700, m: 0, mt: 4, mb: 2, '&:focus': { outline: 'none' } }}>{children}</Box>
)

export const Recuadro = ({ titulo, children }: { titulo: string; children: ReactNode }) => (
  <Box role="note" sx={{ border: 1, borderColor: 'text.primary', borderRadius: 1, px: 3, py: 2 }}><strong>{titulo}</strong><div>{children}</div></Box>
)

/** Como `TarjetaDeLista`, con un enlace por título. */
export function TarjetaDatos({ titulo, marca, pares, children }: { titulo: ReactNode; marca?: ReactNode; pares: (readonly [string, string])[]; children?: ReactNode }) {
  return (
    <Box component="li" sx={{ bgcolor: 'background.paper', border: 1, borderColor: 'hairline', borderRadius: 1.5, p: 3 }}>
      <Box sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 2, flexWrap: 'wrap' }}>{titulo}{marca}</Box>
      <Box component="dl" sx={{ m: 0, mt: 1, display: 'grid', gap: 1 }}>
        {pares.map(([k, v]) => (
          <Box key={k} sx={{ display: 'flex', justifyContent: 'space-between', gap: 3 }}>
            <Box component="dt" sx={{ color: 'text.secondary', flexShrink: 0 }}>{k}</Box><Box component="dd" sx={{ m: 0, textAlign: 'right', minWidth: 0, overflowWrap: 'anywhere' }}>{v}</Box>
          </Box>
        ))}
      </Box>
      {children}
    </Box>
  )
}

/** Botones de un diálogo: en el celular, uno sobre otro y a todo lo ancho. */
export const PIE_DE_DIALOGO = { p: 4, pt: 0, '@media (max-width: 599.95px)': { flexDirection: 'column-reverse', gap: 2, '& .MuiButton-root': { width: '100%', minHeight: 44, m: '0 !important' } } } as const
