import Box from '@mui/material/Box'
import Typography from '@mui/material/Typography'
import type { ReactNode } from 'react'
import { Panel } from '../../componentes/Panel'
import { formatoMes, formatoNumero } from '../../lib/formato'
import {
  celdasQueEntran,
  NOTA_CELDAS,
  notaArranque,
  renglonesEntran,
  renglonesNoEntran,
  textoMesesDelArchivo,
  textoSeGuardan,
  textoTagsInexistentes,
  textoTicketsArranque,
  type Historial,
  type Renglon,
} from './textosHistorial'

const MONO = { fontFamily: "'Atkinson Hyperlegible Mono', monospace", fontVariantNumeric: 'tabular-nums' } as const

/** Id del aviso de horario de caja: el botón de importar lo enlaza con `aria-describedby`. */
export const ID_NOTA_CAJA = 'nota-caja'

/** Aviso de horario de caja (riesgo de T-0: los cobros esperan los candados mientras se guarda el historial). */
export function AvisoCaja({ id, titulo, cuerpo }: { id?: string; titulo: string; cuerpo: string }) {
  // Sin colores de cobranza ni de error: es una consecuencia, como la advertencia de PanelConfirmar.
  return (
    <Box role="note" id={id} sx={{ mt: 3, px: 3, py: 2, border: 1, borderColor: 'text.primary', borderRadius: 1 }}>
      <Typography>
        <Box component="strong" sx={{ fontWeight: 700 }}>{titulo}</Box> {cuerpo}
      </Typography>
    </Box>
  )
}

/** Tabla compacta de pares etiqueta/cifra con su total: sin `thead`, la etiqueta es `th scope="row"`. */
function TablaCeldas({ titulo, renglones, resaltar }: { titulo: string; renglones: Renglon[]; resaltar?: boolean }) {
  const total = renglones.reduce((a, r) => a + r.n, 0)
  const celda = { py: 0.75, px: 1, borderBottom: 1, borderColor: 'hairline' }
  return (
    <Box component="table" sx={{ width: 1, borderCollapse: 'collapse', alignSelf: 'start' }}>
      <Box component="caption" sx={{ textAlign: 'left', fontSize: 14, mb: 1, captionSide: 'top' }}>
        <Box component="strong" sx={{ fontWeight: 700 }}>{titulo}</Box>{' '}
        <Box component="span" sx={{ color: 'text.secondary', fontSize: 13 }}>(celdas)</Box>
      </Box>
      <tbody>
        {renglones.map((r) => {
          const color = r.n === 0 ? 'text.secondary' : 'text.primary'
          return (
            <tr key={r.etiqueta}>
              <Box component="th" scope="row" sx={{ ...celda, textAlign: 'left', fontWeight: 400, color }}>{r.etiqueta}</Box>
              <Box component="td" sx={{ ...celda, ...MONO, textAlign: 'right', color, fontWeight: resaltar && r.n > 0 && !r.esperado ? 700 : 400 }}>{formatoNumero(r.n)}</Box>
            </tr>
          )
        })}
        {/* El total no se distingue solo por color: línea superior y 700. */}
        <tr>
          <Box component="th" scope="row" sx={{ ...celda, textAlign: 'left', fontWeight: 700, borderTop: 2, borderTopColor: 'text.primary' }}>Total</Box>
          <Box component="td" sx={{ ...celda, ...MONO, textAlign: 'right', fontWeight: 700, borderTop: 2, borderTopColor: 'text.primary' }}>{formatoNumero(total)}</Box>
        </tr>
      </tbody>
    </Box>
  )
}

function Par({ termino, children }: { termino: string; children: ReactNode }) {
  return (
    <>
      <Box component="dt" sx={{ color: 'text.secondary' }}>{termino}</Box>
      <Box component="dd" sx={{ m: 0 }}>{children}</Box>
    </>
  )
}

// SPEC 015 (D-9, D-11; docs/diseno/015, frames 01 y 02): qué pasa con la hoja Historial. La unidad es la celda (un TAG en un mes).
export function PanelHistorial({ historial: h, privada }: { historial: Historial; privada: string }) {
  const inexistentes = textoTagsInexistentes(h, privada)
  return (
    <Box sx={{ maxWidth: 1300, mb: 4 }}>
      <Panel titulo="Historial de pagos (hoja Historial)">
        <Box sx={{ display: 'grid', gridTemplateColumns: 'minmax(0, 1fr)', gap: 4, '@media (min-width: 1200px)': { gridTemplateColumns: 'repeat(2, minmax(0, 1fr))' } }}>
          <Box>
            <Box component="dl" sx={{ m: 0, display: 'grid', gridTemplateColumns: 'auto minmax(0, 1fr)', columnGap: 6, rowGap: 1 }}>
              <Par termino="Meses del archivo">{textoMesesDelArchivo(h)}</Par>
              <Par termino="Mes de arranque">
                {h.arranque ? (
                  <>
                    <Box component="strong" sx={{ fontWeight: 700 }}>{formatoMes(h.arranque.mes)}</Box> · {textoTicketsArranque(h.arranque.tickets)}
                  </>
                ) : 'Sin tickets de servicio todavía'}
              </Par>
              <Par termino="Se guardan">
                <Box component="strong" sx={{ fontWeight: 700 }}>{textoSeGuardan(h)}</Box>
              </Par>
            </Box>
            <Typography variant="body2" sx={{ color: 'text.secondary', mt: 3 }}>{notaArranque(h, privada)}</Typography>
          </Box>
          <Box sx={{ display: 'grid', gridTemplateColumns: 'repeat(2, minmax(0, 1fr))', gap: 4, alignItems: 'start' }}>
            <TablaCeldas titulo="Entran" renglones={renglonesEntran(h)} />
            <TablaCeldas titulo="No entran" renglones={renglonesNoEntran(h)} resaltar />
          </Box>
        </Box>
        <Typography variant="body2" sx={{ color: 'text.secondary', mt: 4 }}>{NOTA_CELDAS}</Typography>
        {inexistentes && (
          <Typography variant="body2" sx={{ mt: 1 }}>
            <Box component="strong" sx={{ fontWeight: 700 }}>{inexistentes.encabezado}</Box> <Box component="span" sx={MONO}>{inexistentes.lista}</Box>. {inexistentes.accion}
          </Typography>
        )}
        {/* Solo si algo del historial se va a guardar: sin celdas que entren no hay candados que esperar. */}
        {celdasQueEntran(h) > 0 && <AvisoCaja id={ID_NOTA_CAJA} titulo="Conviene confirmar fuera del horario de caja." cuerpo={`Mientras se guarda el historial, los cobros de ${privada} esperan a que termine.`} />}
      </Panel>
    </Box>
  )
}
