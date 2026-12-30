import Box from '@mui/material/Box'
import { useId } from 'react'
import { MuestraDeMetodo, Rayado, RELLENO } from '../../../componentes/graficas/rellenos'
import { Panel } from '../../../componentes/Panel'
import { formatoFechaConDia, formatoMes, formatoNumero, mesAbreviado } from '../../../lib/formato'
import { centroDelDia, columnasPorDia, ejeDeMontos } from '../../../lib/graficas'
import { useBajoMd, useBajoSm } from '../../../lib/medidas'
import { colores } from '../../../tema/tokens'
import { Nota } from '../../corte/reporte/piezas'
import { diasDelMes, METODO, type Metodo } from '../../corte/reporte/textos'
import { apagada, conMasCobro, monto, PERIODO, type ReportePeriodo } from './textos'

const CAMPO = { efectivo: 'efectivoCentavos', tarjeta: 'tarjetaCentavos', transferencia: 'transferenciaCentavos', en_linea: 'enLineaCentavos' } as const satisfies Record<Metodo, string>
const LETRA = 12
const IZQUIERDA = LETRA * 5.6

/** Qué días (o meses) se junta el cobro y cuánto es efectivo. Los montos están en los renglones. Sin cobros, no sale. */
export function GraficaDelPeriodo({ r }: { r: ReportePeriodo }) {
  const mayor = conMasCobro(r.filas)
  if (r.formaDePago.granTotalCentavos === 0 || !mayor) return null
  const mes = r.tipo === 'mes'
  const titulo = `Cobrado por ${mes ? 'día' : 'mes'} y forma de pago`
  return (
    <Panel titulo={titulo}>
      <Box sx={{ display: 'flex', flexWrap: 'wrap', columnGap: 5, rowGap: 1, mb: 2, fontSize: 14 }}>
        <Box component="span" sx={{ color: 'text.secondary' }}>De abajo hacia arriba:</Box>
        {r.metodos.map((m) => <span key={m}><MuestraDeMetodo clave={m} />{METODO[m]}</span>)}
        {mes && <span><Box component="span" aria-hidden="true" sx={{ display: 'inline-block', width: 11, height: 11, mr: 1, bgcolor: colores.paper, outline: `1px solid ${colores.hairline}` }} />Domingo</span>}
      </Box>
      <Columnas r={r} nombre={`${titulo}. Los montos están en la lista ${PERIODO[r.tipo].renglones.toLowerCase()}.`} />
      <Nota>{mes ? `Día con más cobro: ${formatoFechaConDia(mayor.clave)}` : `Mes con más cobro: ${formatoMes(mayor.clave)}`}, {monto(mayor.cobradoCentavos)}.</Nota>
    </Panel>
  )
}

/** El ancho del dibujo sigue al de la pantalla, para que la letra no se encoja con él. */
function useMedidas() {
  const movil = useBajoSm()
  const tableta = useBajoMd()
  return movil ? { ancho: 326, alto: 190 } : { ancho: tableta ? 660 : 1040, alto: 230 }
}

function Columnas({ r, nombre }: { r: ReportePeriodo; nombre: string }) {
  const { ancho, alto } = useMedidas()
  const idRayas = `rayas-${useId().replace(/[^a-zA-Z0-9]/g, '')}`
  const mes = r.tipo === 'mes'
  const n = mes ? diasDelMes(`${r.periodo}-01`) : 12
  const arriba = LETRA
  const base = alto - LETRA * 1.8
  const eje = ejeDeMontos(Math.max(...r.filas.map((f) => f.cobradoCentavos)))
  const g = columnasPorDia(
    r.filas.map((f, i) => ({ dia: i + 1, segmentos: r.metodos.map((m) => ({ clave: m, centavos: f[CAMPO[m]] })) })),
    { ancho, base, izquierda: IZQUIERDA, arriba, diasDelMes: n, maximo: eje.tope },
  )
  const posiciones = Array.from({ length: n }, (_, i) => i + 1)
  const cabenTodos = !mes || g.paso > LETRA * 1.5
  const esDomingo = (dia: number) => new Date(`${r.periodo}-${String(dia).padStart(2, '0')}T00:00:00Z`).getUTCDay() === 0
  return (
    <svg role="img" aria-label={nombre} width="100%" viewBox={`0 0 ${ancho} ${alto}`} fontSize={LETRA} fill={colores.ink} style={{ display: 'block' }}>
      <defs><Rayado id={idRayas} /></defs>
      {mes && posiciones.filter(esDomingo).map((d) => <rect key={d} x={IZQUIERDA + (d - 1) * g.paso} y={arriba} width={g.paso} height={base - arriba} fill={colores.paper} />)}
      {eje.marcas.map((centavos) => {
        const y = base - ((base - arriba) * centavos) / eje.tope
        return (
          <g key={centavos}>
            <line x1={IZQUIERDA} x2={ancho} y1={y} y2={y} stroke={colores.hairline} />
            <text x={IZQUIERDA - 6} y={y + LETRA * 0.35} textAnchor="end" fill={colores.inkMuted}>${formatoNumero(centavos / 100)}</text>
          </g>
        )
      })}
      {posiciones.filter((p) => cabenTodos || p === 1 || p % 5 === 0).map((p) => (
        <text key={p} x={centroDelDia(p, IZQUIERDA, g.paso)} y={base + LETRA * 1.3} textAnchor="middle" fill={apagada(r, r.filas[p - 1]) ? colores.inkMuted : undefined}>
          {mes ? p : mesAbreviado(`${r.periodo}-${String(p).padStart(2, '0')}`)}
        </text>
      ))}
      {/* La línea blanca separa las formas de pago sin depender del color. */}
      {g.dias.flatMap((d) => d.segmentos.map((s) => (
        <rect key={`${d.dia}-${s.clave}`} x={d.cx - g.anchoBarra / 2} y={s.y} width={g.anchoBarra} height={s.alto} stroke={colores.surface} strokeWidth="0.8" fill={s.clave === 'transferencia' ? `url(#${idRayas})` : RELLENO[s.clave]} />
      )))}
      <line x1={IZQUIERDA} x2={ancho} y1={base} y2={base} stroke={colores.inkMuted} />
    </svg>
  )
}
