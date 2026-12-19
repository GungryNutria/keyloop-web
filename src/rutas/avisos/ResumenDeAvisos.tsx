import Box from '@mui/material/Box'
import Link from '@mui/material/Link'
import Table from '@mui/material/Table'
import TableBody from '@mui/material/TableBody'
import TableCell from '@mui/material/TableCell'
import TableHead from '@mui/material/TableHead'
import TableRow from '@mui/material/TableRow'
import Typography from '@mui/material/Typography'
import { useQuery } from '@tanstack/react-query'
import type { ReactNode } from 'react'
import { Link as EnlaceRuta } from 'react-router-dom'
import { api } from '../../api/cliente'
import { Panel } from '../../componentes/Panel'
import { useBajoMd } from '../../lib/medidas'
import { exigir, type SesionVista } from '../../sesion/sesion'
import { cobranza, colores, fuentes } from '../../tema/tokens'
import { useConfiguracion } from '../configuracion/datos'
import { celularDelPendiente, estadoDelResumen, quePaso, textoAviso, textoReintento, veResumen, type Pendiente, type Resumen } from './resumen'

const TITULO = 'Avisos por WhatsApp de hoy'
const MONO = { fontFamily: fuentes.mono, fontVariantNumeric: 'tabular-nums' } as const

/**
 * Spec 021 (D-6, maquetas 11 y 12): el resumen diario en Caja, debajo de la búsqueda. Solo supervisor y administrador, y solo si la
 * privada tiene los avisos encendidos y el servidor WhatsApp. Si la configuración o el resumen fallan, no se muestra nada (como el
 * aviso del día de corte): no le quita el foco a la búsqueda.
 */
export function ResumenDeAvisos({ sesion }: { sesion: SesionVista }) {
  const config = useConfiguracion()
  const ve = !!config.data && veResumen(sesion.usuario.rol, config.data)
  const resumen = useQuery({ queryKey: ['recordatorios', 'resumen'], queryFn: () => exigir(api.GET('/api/v1/recordatorios/resumen')), enabled: ve })
  if (!ve || !resumen.data || !config.data) return null
  return <Contenido r={resumen.data} hora={config.data.recordatoriosHora} zona={config.data.zonaHoraria} />
}

function Contenido({ r, hora, zona }: { r: Resumen; hora: number; zona: string }) {
  const estado = estadoDelResumen(r, hora, zona)
  if (estado.tipo !== 'corrida') {
    return (
      <Box sx={{ mt: 4, maxWidth: 976 }}>
        <Panel titulo={TITULO}><Typography>{estado.texto}</Typography></Panel>
      </Box>
    )
  }
  const cifras: { n: number; etiqueta: string; nota: ReactNode; color?: string }[] = [
    { n: r.enviados, etiqueta: 'Enviados', nota: 'Meta los aceptó.', color: cobranza.ok.ink },
    { n: r.fallidos, etiqueta: 'Fallidos', nota: r.fallidos ? 'Abajo, quiénes.' : 'Ninguno.', color: r.fallidos ? 'error.main' : undefined },
    { n: r.inciertos, etiqueta: 'Sin confirmar', nota: 'No se reintentan.' },
    { n: r.sinCelular, etiqueta: 'Sin celular', nota: <Link component={EnlaceRuta} to="/reportes/sin-telefono" sx={{ fontWeight: 600 }}>Ver en Reportes</Link> },
    // Decisión 1 del Chief: solo el número, sin lista.
    { n: r.noAceptan, etiqueta: 'No aceptan avisos', nota: 'Pregúntales en la caja.' },
  ]
  return (
    <Box component="section" aria-label={TITULO} sx={{ mt: 4, maxWidth: 976, p: 4, bgcolor: 'background.paper', border: 1, borderColor: 'hairline', borderRadius: 1.5 }}>
      <Box sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'baseline', flexWrap: 'wrap', gap: 2, mb: 3 }}>
        <Typography variant="h2" component="h2" sx={{ fontSize: 15, fontWeight: 700 }}>{TITULO}</Typography>
        <Typography variant="body2" sx={{ color: 'text.secondary' }}>{estado.encabezado}</Typography>
      </Box>
      <Box component="ul" aria-label="Cifras de hoy" sx={{ listStyle: 'none', m: 0, p: 0, display: 'grid', gridTemplateColumns: { xs: 'repeat(2, minmax(0, 1fr))', sm: 'repeat(3, minmax(0, 1fr))', md: 'repeat(5, minmax(0, 1fr))' }, border: 1, borderColor: 'hairline', borderRadius: 1, overflow: 'hidden', gap: '1px' }}>
        {cifras.map((c) => (
          <Box component="li" key={c.etiqueta} sx={{ bgcolor: 'background.paper', px: 2, py: 1.5, boxShadow: `0 0 0 1px ${colores.hairline}` }}>
            <Typography sx={{ ...MONO, fontSize: 24, fontWeight: 700, lineHeight: 1.2, color: c.color }}>{c.n}</Typography>
            <Typography sx={{ fontWeight: 600 }}>{c.etiqueta}</Typography>
            <Typography variant="body2" sx={{ color: 'text.secondary' }}>{c.nota}</Typography>
          </Box>
        ))}
      </Box>
      {r.pendientes.length > 0 && <Pendientes pendientes={r.pendientes} />}
      <Typography variant="body2" sx={{ mt: 3, color: 'text.secondary' }}>«Enviado» quiere decir que Meta lo recibió, no que el residente lo leyó.</Typography>
    </Box>
  )
}

function Etiqueta() {
  return <Box component="span" sx={{ display: 'inline-block', px: 1, mr: 1, border: 1, borderColor: 'text.primary', borderRadius: 0.5, fontSize: 12, lineHeight: '18px' }}>sin confirmar</Box>
}

function Pendientes({ pendientes }: { pendientes: Pendiente[] }) {
  const tarjetas = useBajoMd()
  const titulo = `Fallidos y sin confirmar (${pendientes.length})`
  const titular = (p: Pendiente) => <Link component={EnlaceRuta} to={`/titular/${p.titularId}`} sx={{ fontWeight: 600 }}>{p.nombre}</Link>
  return (
    <Box sx={{ mt: 4 }}>
      <Typography component="h3" sx={{ fontWeight: 700, mb: 1 }}>{titulo}</Typography>
      {tarjetas ? (
        // A 768 la tabla pasa a tarjetas (D-6).
        <Box component="ul" aria-label={titulo} sx={{ listStyle: 'none', m: 0, p: 0, display: 'grid', gap: 2 }}>
          {pendientes.map((p) => (
            <Box component="li" key={`${p.titularId}-${p.tipo}`} sx={{ border: 1, borderColor: 'hairline', borderRadius: 1, p: 2, display: 'grid', gap: 0.5 }}>
              <Box sx={{ display: 'flex', justifyContent: 'space-between', gap: 2, flexWrap: 'wrap' }}>{titular(p)}<Box component="span" sx={MONO}>{celularDelPendiente(p.celular)}</Box></Box>
              <Typography>{p.estado === 'incierto' && <Etiqueta />}{textoAviso(p.tipo)}: {quePaso(p)}</Typography>
              <Typography variant="body2" sx={{ color: 'text.secondary' }}>{textoReintento(p)}</Typography>
            </Box>
          ))}
        </Box>
      ) : (
        <Table size="small" aria-label={titulo}>
          <TableHead>
            <TableRow>{['Titular', 'Celular', 'Aviso', 'Qué pasó', 'Reintento'].map((t) => <TableCell key={t}>{t}</TableCell>)}</TableRow>
          </TableHead>
          <TableBody>
            {pendientes.map((p) => (
              <TableRow key={`${p.titularId}-${p.tipo}`}>
                <TableCell>{titular(p)}</TableCell>
                <TableCell sx={{ ...MONO, whiteSpace: 'nowrap' }}>{celularDelPendiente(p.celular)}</TableCell>
                <TableCell>{textoAviso(p.tipo)}</TableCell>
                <TableCell>{p.estado === 'incierto' && <Etiqueta />}{quePaso(p)}</TableCell>
                <TableCell sx={{ color: 'text.secondary' }}>{textoReintento(p)}</TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      )}
    </Box>
  )
}
