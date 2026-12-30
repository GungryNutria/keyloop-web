import Box from '@mui/material/Box'
import Typography from '@mui/material/Typography'
import { Cargando, ErrorConReintento } from '../../componentes/Estados'
import { formatoFechaConDia } from '../../lib/formato'
import type { SesionVista } from '../../sesion/sesion'
import { colores } from '../../tema/tokens'
import { MONO } from '../corte/Etiquetas'
import { useMiResumen } from './datos'
import { Tarjeta } from './piezas'
import { barrasDelRitmo, cuantasAtenciones, DIAS_PARA_PROMEDIO, notaDelRitmo, type Ritmo } from './textos'

const ALTO = 112
const COLUMNAS = { display: 'grid', gridTemplateColumns: 'repeat(10, minmax(0, 1fr))', columnGap: { xs: 1, sm: 3 } } as const

function Grafica({ r, hoy }: { r: Ritmo; hoy: string | undefined }) {
  const barras = barrasDelRitmo(r, hoy)
  const tope = Math.max(1, r.promedio ?? 0, ...barras.map((b) => b.atenciones))
  const alto = (n: number) => Math.round((n / tope) * ALTO)
  return (
    <Box role="img" aria-label={`Atenciones por día: ${barras.map((b) => `${b.fecha ? formatoFechaConDia(b.fecha) : 'hoy'}, ${b.atenciones}`).join('; ')}.${r.promedio === null ? '' : ` Tu promedio, ${r.promedio}.`}`}>
      <Box sx={{ ...COLUMNAS, position: 'relative', alignItems: 'end', borderBottom: 1, borderColor: 'inputBorder' }}>
        {barras.map((b) => (
          <Box key={b.fecha ?? 'hoy'} sx={{ textAlign: 'center' }}>
            {/* Con fondo y por encima de la línea del promedio, para que no lo tache. */}
            <Typography component="span" sx={{ ...MONO, position: 'relative', zIndex: 1, display: 'inline-block', px: { xs: 0.5, sm: 1 }, bgcolor: 'background.paper', fontSize: 14, lineHeight: '18px', fontWeight: b.esHoy ? 700 : 500 }}>{b.atenciones}</Typography>
            <Box sx={{ height: alto(b.atenciones), borderRadius: '3px 3px 0 0', bgcolor: b.esHoy ? 'primary.main' : colores.railTextMuted }} />
          </Box>
        ))}
        {r.promedio !== null && <Box data-promedio sx={{ position: 'absolute', left: 0, right: 0, bottom: alto(r.promedio), borderTop: `2px dashed ${colores.ink}` }} />}
      </Box>
      <Box sx={{ ...COLUMNAS, mt: 1 }}>
        {barras.map((b) => {
          const [semana, dia] = b.fecha ? formatoFechaConDia(b.fecha).split(' ') : []
          return <Typography key={b.fecha ?? 'hoy'} sx={{ fontSize: 13, textAlign: 'center', lineHeight: 1.25, fontWeight: b.esHoy ? 700 : 400, color: b.esHoy ? 'text.primary' : 'text.secondary' }}>{b.esHoy ? 'hoy' : semana}<br />{dia}</Typography>
        })}
      </Box>
      {r.promedio !== null && <Typography variant="body2" sx={{ mt: 2, display: 'flex', alignItems: 'center', gap: 2 }}><Box component="span" sx={{ width: 24, borderTop: `2px dashed ${colores.ink}` }} />Tu promedio</Typography>}
    </Box>
  )
}

/** Spec 056 (E3): cuánta gente atiende por día, contra sí mismo. Sin metas, porcentajes ni comparación con otros. El promedio es el de la API. */
export function MiRitmo({ sesion, hoy }: { sesion: SesionVista; hoy: string | undefined }) {
  const consulta = useMiResumen(sesion)
  const r = consulta.data?.ritmo
  const sinActividad = !!r && r.hoy === 0 && r.dias.length === 0
  return (
    <Tarjeta titulo="Mi ritmo" nota={r && !consulta.isError && !sinActividad ? notaDelRitmo(r) : undefined}>
      {consulta.isError ? <ErrorConReintento error={consulta.error} onReintentar={() => void consulta.refetch()} />
        : !r ? <Cargando filas={5} />
        : sinActividad ? <Typography sx={{ color: 'text.secondary' }}>Aquí verás cuánta gente atiendes por día. Tu promedio sale cuando juntes {DIAS_PARA_PROMEDIO} días con actividad.</Typography>
        : (
          <>
            <Typography sx={{ mb: 4 }}>
              Hoy llevas <b>{cuantasAtenciones(r.hoy)}</b>.{' '}
              {r.promedio === null ? <>Tu promedio sale cuando juntes {DIAS_PARA_PROMEDIO} días con actividad; llevas {r.diasDelPromedio}.</> : <>Tu promedio es de <b>{r.promedio} por día</b>.</>}
            </Typography>
            <Grafica r={r} hoy={hoy} />
          </>
        )}
    </Tarjeta>
  )
}
