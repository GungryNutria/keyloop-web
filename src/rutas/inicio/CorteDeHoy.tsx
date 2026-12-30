import Box from '@mui/material/Box'
import Typography from '@mui/material/Typography'
import { Cargando, ErrorConReintento } from '../../componentes/Estados'
import { formatoHora, formatoMoneda } from '../../lib/formato'
import type { SesionVista } from '../../sesion/sesion'
import { pagoEnLinea } from '../../tema/tokens'
import { diferenciaDe, type CierreDia } from '../corte/cierre'
import { useCorteDeHoy } from '../corte/datos'
import { MONO } from '../corte/Etiquetas'
import { Ir, Tarjeta } from './piezas'
import { notaDelSaldo } from './textos'

function Renglon({ signo, etiqueta, nota, valor, fuerte }: { signo?: '+' | '−' | '='; etiqueta: string; nota?: string; valor: string; fuerte?: boolean }) {
  return (
    <Box sx={{ display: 'grid', gridTemplateColumns: 'minmax(0, 1fr) auto', columnGap: 1, py: 1, alignItems: 'start', ...(fuerte ? { borderTop: 1, borderColor: 'hairline', mt: 1, pt: 2 } : {}) }}>
      <Box component="dt" sx={{ display: 'grid', gridTemplateColumns: '16px minmax(0, 1fr)', columnGap: 1, fontWeight: fuerte ? 700 : 400 }}>
        <Box component="span" aria-hidden="true" sx={{ color: 'text.secondary' }}>{signo}</Box>
        <span>{etiqueta}{nota && <Typography component="span" variant="body2" sx={{ display: 'block', color: 'text.secondary' }}>{nota}</Typography>}</span>
      </Box>
      <Box component="dd" sx={{ m: 0, ...MONO, fontWeight: fuerte ? 700 : 500, fontSize: fuerte ? 18 : 15, textAlign: 'right' }}>{valor}</Box>
    </Box>
  )
}

function Marca({ d, zona }: { d: CierreDia; zona: string | undefined }) {
  const c = d.cierre
  return (
    <Box component="span" sx={{ fontSize: 13, fontWeight: 600, px: 1.5, py: 0.5, borderRadius: '2px', whiteSpace: 'nowrap', ...(c ? { bgcolor: pagoEnLinea.enProceso.bg, color: pagoEnLinea.enProceso.ink } : { border: 1, borderColor: 'inputBorder' }) }}>
      {/* Sin la zona de la privada no se dice una hora que podría ser otra. */}
      {c ? `Cerrado${zona ? ` a las ${formatoHora(c.cerradoEn, zona)}` : ''}` : 'Abierto'}
    </Box>
  )
}

function Cuenta({ d }: { d: CierreDia }) {
  const c = d.cierre
  if (c) {
    const diferencia = diferenciaDe(c.contadoCentavos, d.esperadoCentavos)
    return (
      <Box component="dl" sx={{ m: 0 }}>
        <Renglon etiqueta="Esperado en caja" valor={formatoMoneda(d.esperadoCentavos ?? 0)} />
        <Renglon etiqueta="Contado" valor={formatoMoneda(c.contadoCentavos)} />
        <Renglon etiqueta="Diferencia" valor={'texto' in diferencia ? diferencia.texto : 'Cuadra'} />
        <Renglon signo="−" etiqueta="Retiro para corte" valor={formatoMoneda(c.retiroBancoCentavos)} />
        <Renglon signo="=" etiqueta="Saldo a continuar" valor={formatoMoneda(c.saldoAContinuarCentavos)} fuerte />
      </Box>
    )
  }
  return (
    <Box component="dl" sx={{ m: 0 }}>
      <Renglon etiqueta="Saldo inicial" nota={notaDelSaldo(d)} valor={formatoMoneda(d.saldoInicial?.centavos ?? 0)} />
      <Renglon signo="+" etiqueta="Efectivo cobrado" valor={formatoMoneda(d.efectivoCobradoCentavos)} />
      <Renglon signo="−" etiqueta="Gastos" valor={formatoMoneda(d.gastosEfectivoCentavos)} />
      <Renglon signo="−" etiqueta="Devoluciones" valor={formatoMoneda(d.reembolsosEfectivoCentavos)} />
      <Renglon signo="=" etiqueta="Esperado en caja" valor={formatoMoneda(d.esperadoCentavos ?? 0)} fuerte />
    </Box>
  )
}

/** El corte de hoy, de toda la caja: abierto, cuánto debe haber; cerrado, cómo quedó. */
export function CorteDeHoy({ sesion, zona }: { sesion: SesionVista; zona: string | undefined }) {
  const corte = useCorteDeHoy(sesion.privadaActiva?.id)
  const { rol } = sesion.usuario
  const d = corte.data
  return (
    <Tarjeta titulo="Corte de hoy" marca={d && !corte.isError && <Marca d={d} zona={zona} />}>
      {corte.isError ? <ErrorConReintento error={corte.error} onReintentar={() => void corte.refetch()} />
        : !d ? <Cargando filas={5} />
        : d.requiereSaldoInicial ? (
          <Typography>
            Esta privada todavía no tiene su primer cierre. {rol === 'administrador' ? 'Hazlo tú: hay que capturar con cuánto efectivo arrancó la caja.' : 'Lo hace un administrador.'}
          </Typography>
        ) : <Cuenta d={d} />}
      <Box sx={{ pt: 3 }}>
        <Typography variant="body2" sx={{ color: 'text.secondary', mb: 1 }}>Es de toda la caja{rol === 'cajero' ? ', no solo lo tuyo' : ''}.</Typography>
        <Ir a="/corte">Abrir corte de caja</Ir>
      </Box>
    </Tarjeta>
  )
}
