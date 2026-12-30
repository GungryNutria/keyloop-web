import ChevronRight from '@mui/icons-material/ChevronRight'
import Box from '@mui/material/Box'
import { Fragment } from 'react'
import { Link as EnlaceRuta } from 'react-router-dom'
import { mesAbreviado } from '../../../lib/formato'
import { useBajoSm } from '../../../lib/medidas'
import { colores } from '../../../tema/tokens'
import { MONO } from '../../corte/reporte/piezas'
import { montoNegativo } from '../../corte/reporte/textos'
import type { PropsDeRenglones } from './Renglones'
import { corteDelDia, cuantosTickets, destinoDeFila, diasCerrados, monto, nombreDeFila, PERIODO, RAYA, separarFilas, sinMovimiento, type FilaDePeriodo, type TipoDePeriodo } from './textos'

// `relative`: contiene los textos solo para lector; si no, alargan la página.
const REJILLA = { position: 'relative', display: 'grid', gridTemplateColumns: { xs: 'minmax(0, 1fr) auto auto 16px', sm: 'minmax(0, 1fr) 150px 150px 20px' }, columnGap: 2, alignItems: 'baseline' } as const
const SOLO_LECTOR = { position: 'absolute', width: '1px', height: '1px', overflow: 'hidden', clip: 'rect(0 0 0 0)', whiteSpace: 'nowrap' } as const
// Los renglones son rejillas sueltas: el ancho mínimo alinea sus cifras.
const ANCHO = { mes: { xs: 92, sm: 0 }, anio: { xs: 104, sm: 0 } } as const satisfies Record<TipoDePeriodo, object>

function Cifra({ tipo, nombre, valor, negritas }: { tipo: TipoDePeriodo; nombre: string; valor: string; negritas?: boolean }) {
  return (
    <Box component="span" sx={{ ...MONO, fontSize: { xs: 13, sm: 14 }, fontWeight: negritas ? 700 : undefined, textAlign: 'right', whiteSpace: 'nowrap', minWidth: ANCHO[tipo] }}>
      <Box component="span" sx={SOLO_LECTOR}>{nombre} </Box>{valor}
    </Box>
  )
}

/** Cada dato entero: «−» y su monto nunca quedan en renglones distintos. */
const enteros = (datos: readonly string[]) => datos.map((x, i) => <Fragment key={x}>{i > 0 && ' · '}<Box component="span" sx={{ whiteSpace: 'nowrap' }}>{x}</Box></Fragment>)

/** Solo lo que hubo. */
const datosDe = (tipo: TipoDePeriodo, f: FilaDePeriodo): string[] => [
  cuantosTickets(f.tickets),
  ...(f.gastosCentavos ? [`gastos ${montoNegativo(f.gastosCentavos)}`] : []),
  ...(f.devolucionesCentavos ? [`devoluciones ${montoNegativo(f.devolucionesCentavos)}`] : []),
  ...(tipo === 'anio' ? [diasCerrados(f.cortes)] : []),
]

/** Por debajo de 1024 px: el día o el mes, Cobrado y Neto; debajo, solo lo que hubo. */
export function ListaDeRenglones({ r, idTitulo, arriba, onSalir }: PropsDeRenglones) {
  const angosta = useBajoSm()
  const { tipo } = r
  const { antes, filas } = separarFilas(r)
  return (
    <>
      <Box aria-hidden="true" sx={{ ...REJILLA, position: 'sticky', top: arriba, zIndex: 1, bgcolor: 'background.paper', borderBottom: 1, borderColor: 'inputBorder', py: 2, fontSize: 13, fontWeight: 600 }}>
        <span>{PERIODO[tipo].unidad}</span>
        {['Cobrado', 'Neto'].map((k) => <Box key={k} sx={{ textAlign: 'right', minWidth: ANCHO[tipo] }}>{k}</Box>)}
        <span />
      </Box>
      <Box component="ul" aria-labelledby={idTitulo} sx={{ listStyle: 'none', m: 0, p: 0 }}>
        {antes && (
          <Box component="li" sx={{ ...REJILLA, minHeight: 44, alignContent: 'center', borderBottom: 1, borderColor: 'hairline', color: 'text.secondary' }}>
            <span>{antes}</span><Cifra tipo={tipo} nombre="Cobrado" valor={RAYA} /><Cifra tipo={tipo} nombre="Neto" valor={RAYA} /><span />
          </Box>
        )}
        {filas.map((f) => {
          const nada = sinMovimiento(f)
          const marca = tipo === 'mes' ? corteDelDia(f, r.hoy) : null
          return (
            <Box component="li" key={f.clave} sx={{ borderBottom: 1, borderColor: 'hairline' }}>
              <Box
                component={EnlaceRuta} to={destinoDeFila(tipo, f.clave)} data-clave={f.clave} onClick={() => onSalir(f.clave)}
                sx={{ ...REJILLA, minHeight: 44, alignContent: 'center', py: nada ? 0 : 2, color: nada ? 'text.secondary' : 'text.primary', textDecoration: 'none', '&:hover': { bgcolor: colores.railText } }}
              >
                <Box component="span" sx={{ color: 'primary.dark', textDecoration: 'underline', textUnderlineOffset: 2 }}>{tipo === 'anio' && angosta ? mesAbreviado(f.clave) : nombreDeFila(tipo, f.clave)}</Box>
                <Cifra tipo={tipo} nombre="Cobrado" valor={nada ? RAYA : monto(f.cobradoCentavos)} />
                <Cifra tipo={tipo} nombre="Neto" valor={nada ? RAYA : monto(f.netoCentavos)} negritas={!nada} />
                <ChevronRight aria-hidden="true" sx={{ fontSize: 18, color: 'text.secondary', alignSelf: 'center' }} />
                {!nada && <Box component="span" sx={{ gridColumn: '1 / 4', fontSize: 13, color: 'text.secondary', mt: 1 }}>{enteros(datosDe(tipo, f))}</Box>}
                {!nada && marca && marca !== 'Cerrado' && <Box component="span" sx={{ gridColumn: '1 / 4', fontSize: 13, fontWeight: 600, mt: 0.5 }}>{marca}</Box>}
              </Box>
            </Box>
          )
        })}
      </Box>
      <Box sx={{ ...REJILLA, borderTop: 2, borderColor: 'text.primary', pt: 2, fontWeight: 700 }}>
        <span>Total</span>
        <Cifra tipo={tipo} nombre="Cobrado" valor={monto(r.formaDePago.granTotalCentavos)} negritas />
        <Cifra tipo={tipo} nombre="Neto" valor={monto(r.resultados.granTotal)} negritas />
        <span />
      </Box>
    </>
  )
}
