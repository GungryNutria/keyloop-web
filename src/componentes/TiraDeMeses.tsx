import Box from '@mui/material/Box'
import { useTheme } from '@mui/material/styles'
import { formatoMes } from '../lib/formato'
import { aIndice, rangoDeMeses, sumarMeses } from '../lib/meses'
import { etiquetaDeCobranza, type Suspendido, type Suspension } from '../lib/estadoCobranza'

interface Props {
  /** "2026-11" o `null` si nunca ha pagado. */
  pagadoHasta: string | null
  /** El mes en curso, "2026-12". */
  hoy: string
  /** Enum de la API (algunos DTO lo tipan como texto). */
  estado: string
  /** No cambia el color: todo SUSPENDER pinta el atraso con el fondo de Moroso (spec 017, UX-W2-2; decisión del Chief del 2026-12-18). */
  suspension?: Suspension | null
  /** Meses que este ticket va a cobrar. */
  porCobrar?: { desde: string; hasta: string } | null
  /** Spec 019 (UX-1): la suspensión vigente; sus meses sin pagar (de `desde` al mes en curso) van rayados en violeta y no son atraso. Spec 036: si el ticket
   * cobra ese mes, gana el azul. */
  suspendido?: Suspendido | null
  /** Spec 024 (D-9): solo vencidos + anualidad. La tira crece hacia atrás hasta el primer mes de `porCobrar`; los demás cobros no tienen diseño para eso. */
  crecer?: boolean
}

// Tira de meses (DESIGN.md): 12 celdas de 16 x 20, una por mes. Lleno = pagado, marco = mes en curso,
// color del estado = atraso, rayado = lo que cobra este ticket. Siempre va con su texto "Pagado hasta ...".
// Spec 024 (D-9): con `crecer` (vencidos + anualidad), si lo que cobra el ticket empieza antes de esas 12, la tira crece hasta su primer mes.
export function TiraDeMeses({ pagadoHasta, hoy, estado, suspension, porCobrar, suspendido, crecer }: Props) {
  const { palette } = useTheme()
  const fin = [hoy, pagadoHasta, porCobrar?.hasta].filter((m): m is string => !!m).reduce((a, b) => (aIndice(b) > aIndice(a) ? b : a))
  const doce = sumarMeses(fin, -11)
  const meses = rangoDeMeses(crecer && porCobrar && aIndice(porCobrar.desde) < aIndice(doce) ? porCobrar.desde : doce, fin)
  const atraso = palette.cobranza[etiquetaDeCobranza(estado, suspension).clave]
  const primario = palette.primary.main
  const violeta = palette.cobranza.suspendido.ink

  const celda = (mes: string) => {
    const pagado = pagadoHasta !== null && aIndice(mes) <= aIndice(pagadoHasta)
    const cobra = !!porCobrar && aIndice(mes) >= aIndice(porCobrar.desde) && aIndice(mes) <= aIndice(porCobrar.hasta)
    const pausado = !pagado && !cobra && !!suspendido?.desde && aIndice(mes) >= aIndice(suspendido.desde) && aIndice(mes) <= aIndice(hoy)
    const enAtraso = !pagado && !cobra && !pausado && aIndice(mes) <= aIndice(hoy)
    return (
      <Box
        key={mes}
        title={formatoMes(mes)}
        sx={{
          width: 16,
          height: 20,
          borderRadius: '2px',
          bgcolor: pagado ? primario : enAtraso ? atraso.bg : 'transparent',
          border: mes === hoy ? `2px solid ${palette.text.primary}` : pagado ? 'none' : `1px solid ${palette.hairline}`,
          ...(cobra && !pagado
            ? { backgroundImage: `repeating-linear-gradient(135deg, ${primario}66 0 3px, transparent 3px 6px)`, borderColor: primario }
            : {}),
          ...(pausado ? { backgroundImage: `repeating-linear-gradient(135deg, ${violeta}66 0 3px, transparent 3px 6px)`, borderColor: violeta } : {}),
        }}
      />
    )
  }

  const descripcion = `${pagadoHasta ? `Pagado hasta ${formatoMes(pagadoHasta)}` : 'Sin pagos'}${suspendido?.desde ? `, suspendido desde ${formatoMes(suspendido.desde)}` : ''}, de ${formatoMes(meses[0]!)} a ${formatoMes(fin)}`
  return (
    <Box role="img" aria-label={descripcion} sx={{ display: 'inline-flex', flexWrap: 'wrap', maxWidth: '100%', gap: '2px', verticalAlign: 'middle' }}>
      {meses.map(celda)}
    </Box>
  )
}
