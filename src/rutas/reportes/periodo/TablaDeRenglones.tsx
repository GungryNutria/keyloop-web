import Box from '@mui/material/Box'
import Link from '@mui/material/Link'
import type { MouseEvent } from 'react'
import { Link as EnlaceRuta, useNavigate } from 'react-router-dom'
import { formatoNumero } from '../../../lib/formato'
import { colores } from '../../../tema/tokens'
import { ChipNeutro, NUM, TABLA, TOTAL } from '../../corte/reporte/piezas'
import { montoNegativo } from '../../corte/reporte/textos'
import type { PropsDeRenglones } from './Renglones'
import { cerrados, corteDelDia, destinoDeFila, enlaceDeFila, monto, nombreDeFila, PERIODO, RAYA, separarFilas, sinMovimiento, type FilaDePeriodo } from './textos'

type Cifras = Pick<FilaDePeriodo, 'cobradoCentavos' | 'gastosCentavos' | 'devolucionesCentavos' | 'netoCentavos' | 'tickets'>
const COLUMNAS: readonly { nombre: string; de: (c: Cifras) => string; cero: (c: Cifras) => boolean }[] = [
  { nombre: 'Cobrado', de: (c) => monto(c.cobradoCentavos), cero: (c) => c.cobradoCentavos === 0 },
  { nombre: 'Gastos', de: (c) => montoNegativo(c.gastosCentavos), cero: (c) => c.gastosCentavos === 0 },
  { nombre: 'Devoluciones', de: (c) => montoNegativo(c.devolucionesCentavos), cero: (c) => c.devolucionesCentavos === 0 },
  { nombre: 'Neto', de: (c) => monto(c.netoCentavos), cero: () => false },
  { nombre: 'Tickets', de: (c) => formatoNumero(c.tickets), cero: () => false },
]
const GRIS = { color: 'text.secondary' } as const

export function TablaDeRenglones({ r, idTitulo, arriba, onSalir }: PropsDeRenglones) {
  const navegar = useNavigate()
  const mes = r.tipo === 'mes'
  const { antes, filas } = separarFilas(r)
  const { reembolsos, totalesColumna: [, gastos = 0], granTotal } = r.resultados
  const columnas = COLUMNAS.filter((c) => c.nombre !== 'Devoluciones' || reembolsos)
  const total: Cifras = { cobradoCentavos: r.formaDePago.granTotalCentavos, gastosCentavos: gastos, devolucionesCentavos: reembolsos?.totalCentavos ?? 0, netoCentavos: granTotal, tickets: r.tickets }
  const CORTE = mes ? { '&&': { pl: 8 }, width: 140 } : NUM
  // El enlace es el día o el mes; el clic en otra celda hace lo mismo. Sin `position: relative` en el `tr`: falla en Safari viejo.
  const abrir = (clave: string) => (e: MouseEvent) => {
    onSalir(clave)
    if (!(e.target as Element).closest('a')) void navegar(destinoDeFila(r.tipo, clave))
  }
  return (
    <Box component="table" aria-labelledby={idTitulo} sx={{ ...TABLA, '& th, & td': { ...TABLA['& th, & td'], py: 0, height: 44 }, '& thead th': { ...TABLA['& thead th'], bgcolor: 'background.paper' } }}>
      <Box component="thead" sx={{ position: 'sticky', top: arriba, zIndex: 1, boxShadow: `0 1px 0 ${colores.hairline}` }}>
        <tr>
          <th scope="col" style={{ textAlign: 'left' }}>{PERIODO[r.tipo].unidad}</th>
          {columnas.map((c) => <th key={c.nombre} scope="col" style={{ textAlign: 'right' }}>{c.nombre}</th>)}
          <Box component="th" scope="col" sx={{ ...(mes ? CORTE : {}), textAlign: mes ? 'left' : 'right' }}>{mes ? 'Corte' : 'Días cerrados'}</Box>
        </tr>
      </Box>
      <tbody>
        {antes && (
          <Box component="tr" sx={GRIS}>
            <th scope="row">{antes}</th>
            {columnas.map((c) => <Box component="td" key={c.nombre} sx={NUM}>{RAYA}</Box>)}
            <Box component="td" sx={CORTE}>{RAYA}</Box>
          </Box>
        )}
        {filas.map((f) => {
          const nada = sinMovimiento(f)
          const corte = corteDelDia(f, r.hoy)
          return (
            <Box
              component="tr" key={f.clave} aria-current={f.clave === r.hoy.slice(0, f.clave.length) ? 'date' : undefined} onClick={abrir(f.clave)}
              sx={{ cursor: 'pointer', '&:hover': { bgcolor: colores.railText }, ...(nada ? { '& > td': GRIS } : {}) }}
            >
              <th scope="row">
                <Link component={EnlaceRuta} to={destinoDeFila(r.tipo, f.clave)} data-clave={f.clave} aria-label={enlaceDeFila(r.tipo, f.clave)} sx={{ display: 'flex', alignItems: 'center', minHeight: 44, minWidth: 56 }}>
                  {nombreDeFila(r.tipo, f.clave)}
                </Link>
              </th>
              {/* El cero va en gris: lo que hubo resalta. */}
              {columnas.map((c) => (
                <Box component="td" key={c.nombre} sx={{ ...NUM, ...(nada ? {} : c.nombre === 'Neto' ? { fontWeight: 700 } : c.cero(f) ? GRIS : {}) }}>{nada ? RAYA : c.de(f)}</Box>
              ))}
              <Box component="td" sx={CORTE}>
                {nada ? RAYA : !mes ? formatoNumero(f.cortes) : corte === 'Sin cerrar' ? <ChipNeutro>{corte}</ChipNeutro> : corte ?? RAYA}
              </Box>
            </Box>
          )
        })}
        <Box component="tr" sx={TOTAL}>
          <th scope="row">Total</th>
          {columnas.map((c) => <Box component="td" key={c.nombre} sx={NUM}>{c.de(total)}</Box>)}
          <Box component="td" sx={CORTE}>{mes ? cerrados(r.cortes.diasCerrados) : formatoNumero(r.cortes.diasCerrados)}</Box>
        </Box>
      </tbody>
    </Box>
  )
}
