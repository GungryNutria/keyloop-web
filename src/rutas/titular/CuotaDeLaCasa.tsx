import Box from '@mui/material/Box'
import Typography from '@mui/material/Typography'
import type { ReactNode } from 'react'
import type { components } from '../../api/tipos'
import { EstadoCobranza, MarcaSuspensionPendiente } from '../../componentes/Indicadores'
import { TiraDeMeses } from '../../componentes/TiraDeMeses'
import { entraConEstado, textoDeCobertura } from '../../lib/casa'
import { suspendidoVigente, suspensionAutomatica } from '../../lib/estadoCobranza'
import { formatoMes } from '../../lib/formato'

export type CasaVista = components['schemas']['CasaVistaDto']
type UnidadFicha = components['schemas']['UnidadFichaDto']

const MONO = { fontFamily: "'Atkinson Hyperlegible Mono', monospace", fontVariantNumeric: 'tabular-nums' } as const

/** El titular de cada TAG que cubre la casa, en el orden de la unidad (para el pie "Cubre N TAGs: …"). */
/** El `id` de la marca "Suspensión pendiente" de la casa: lo cita "Solicitar suspensión" deshabilitado (UX-5). */
export const idPendienteCasa = (unidadId: string) => `suspension-pendiente-casa-${unidadId}`

export const titularesCubiertos = (u: Pick<UnidadFicha, 'titulares'>): string[] =>
  u.titulares.flatMap((t) => t.tags.filter((g) => g.cubiertoPorCasa).map(() => t.nombre))

// Spec 008 (pantalla 6, frames 20 a 23): estado de la casa en la ficha del titular y en la de la unidad. Cuatro datos en fila
// (en móvil, lista con la tira arriba) y el pie con quién está cubierto.
export function CuotaDeLaCasa({ casa, hoy, titulares, cierre, conClave, accion, accionEstado, pendiente = false }: {
  casa: CasaVista
  /** Periodo en curso de la privada ("AAAA-MM"). */
  hoy: string
  /** Titular de cada TAG cubierto; `null` mientras se lee la unidad (el pie espera). */
  titulares: string[] | null
  /** Frase que sigue al conteo del pie (solo si cubre algún TAG). */
  cierre: string
  /** La ficha del titular pone la clave en el título; la de la unidad ya la tiene en su encabezado. */
  conClave: boolean
  accion?: ReactNode
  /** Spec 019 (UX-5): "Solicitar suspensión" o "Reanudar casa", a la izquierda de `accion`. */
  accionEstado?: ReactNode
  /** Spec 019: hay una solicitud de suspensión pendiente (la marca va junto a la píldora y el pie lo dice). */
  pendiente?: boolean
}) {
  const id = `cuota-casa-${casa.unidadId}`
  const suspendido = suspendidoVigente(casa.suspendido)
  const tira = <TiraDeMeses pagadoHasta={casa.pagadoHasta} hoy={hoy} estado={casa.estadoCobranza} suspension={casa.suspension} suspendido={suspendido} />
  const datos: [string, ReactNode][] = [
    ['Estado', (
      <Box key="e" component="span" sx={{ display: 'inline-flex', gap: 1, flexWrap: 'wrap', flexDirection: { xs: 'column', md: 'row' }, alignItems: 'flex-start' }}>
        <EstadoCobranza estado={casa.estadoCobranza} suspension={casa.suspension} suspendido={suspendidoVigente(casa.suspendido, true)} />
        {pendiente && <MarcaSuspensionPendiente id={idPendienteCasa(casa.unidadId)} />}
      </Box>
    )],
    ['Pagado hasta', (
      <Box key="p" component="span" sx={{ display: 'inline-flex', alignItems: 'center', gap: 2, flexWrap: 'wrap' }}>
        {casa.pagadoHasta ? formatoMes(casa.pagadoHasta) : 'Sin pagos'}
        <Box component="span" sx={{ display: { xs: 'none', md: 'inline-flex' } }}>{tira}</Box>
      </Box>
    )],
    ['Atraso', suspendido ? 'No corre' : casa.mesesAtraso > 0 ? `${casa.mesesAtraso} ${casa.mesesAtraso === 1 ? 'mes' : 'meses'}` : 'Sin atraso'],
    ['Próxima carga', !suspendido && entraConEstado(casa.estadoCobranza) ? 'Sus TAGs entran en la carga' : 'Sus TAGs salen de la carga'],
  ]
  // Frames 09 y 12: suspendida, ni la cuota ni sus TAGs se cobran; con la solicitud pendiente, todo sigue igual.
  // Spec 027 (P1): la suspendida por no tener pagos sí se cobra: la cuota del mes en curso la reactiva.
  const pie = suspensionAutomatica(casa.suspendido) ? 'Se reactiva al cobrarle la cuota hasta el mes en curso.'
    : suspendido ? 'Mientras esté suspendida, ni la cuota ni sus TAGs se cobran.'
    : pendiente ? 'La suspensión está pendiente: hasta que se apruebe, todo sigue igual.' : cierre
  return (
    <Box component="section" aria-labelledby={id} sx={{ bgcolor: 'background.paper', border: 1, borderColor: 'hairline', borderRadius: 1.5, minWidth: 0 }}>
      {/* A 360 px "Ver la casa" baja bajo el título; ni la clave ni el enlace se cortan. */}
      <Box sx={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between', columnGap: 2, px: 4, minHeight: { xs: 44, md: 36 } }}>
        <Typography id={id} component="h2" sx={{ m: 0, fontSize: 16, fontWeight: 700, lineHeight: 1.25, display: 'flex', alignItems: 'center', minHeight: { xs: 44, md: 36 } }}>
          <span>Cuota de la casa{conClave && <> <span style={{ ...MONO, whiteSpace: 'nowrap' }}>{casa.clave}</span></>}</span>
        </Typography>
        <Box sx={{ display: 'flex', alignItems: 'center', flexWrap: 'wrap', columnGap: 1, ml: { xs: -4, md: 0 } }}>{accionEstado}{accion}</Box>
      </Box>
      <Box sx={{ borderTop: 1, borderColor: 'hairline', px: 4, py: 2 }}>
        <Box sx={{ display: { xs: 'block', md: 'none' }, mb: 2 }}>{tira}</Box>
        <Box component="dl" sx={{ m: 0, display: 'grid', gridTemplateColumns: { xs: 'minmax(0, 1fr)', md: 'repeat(4, auto)' }, justifyContent: 'start', columnGap: 6, rowGap: 1.5 }}>
          {datos.map(([k, v]) => (
            <Box key={k} sx={{ display: { xs: 'flex', md: 'block' }, gap: 3, alignItems: 'center' }}>
              <Typography component="dt" variant="body2" color="text.secondary" sx={{ width: { xs: 112, md: 'auto' }, flexShrink: 0 }}>{k}</Typography>
              <Box component="dd" sx={{ m: 0, mt: { md: 0.5 } }}>{v}</Box>
            </Box>
          ))}
        </Box>
        {titulares && (
          <Typography sx={{ mt: 2 }}>{textoDeCobertura(titulares)}{titulares.length > 0 || suspendido || pendiente ? ` ${pie}` : ''}</Typography>
        )}
      </Box>
    </Box>
  )
}
