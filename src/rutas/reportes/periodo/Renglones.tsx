import Typography from '@mui/material/Typography'
import { useId } from 'react'
import { Panel } from '../../../componentes/Panel'
import { useAltoBajo, useBajoMd } from '../../../lib/medidas'
import { Nota } from '../../corte/reporte/piezas'
import { ListaDeRenglones } from './ListaDeRenglones'
import { TablaDeRenglones } from './TablaDeRenglones'
import { PERIODO, type ReportePeriodo } from './textos'
import { useRegreso } from './useRegreso'

export interface PropsDeRenglones {
  r: ReportePeriodo
  idTitulo: string
  /** `top` del encabezado fijo. */
  arriba: { xs: string; sm: string }
  /** Antes de abrir el día o el mes de un renglón. */
  onSalir: (clave: string) => void
}

/** Día por día o Mes por mes: tabla desde 1024 px y lista por debajo. */
export function Renglones({ r }: { r: ReportePeriodo }) {
  const idTitulo = useId()
  const bajoMd = useBajoMd()
  const altoBajo = useAltoBajo()
  const { region, salirPor } = useRegreso()
  // `main` se desplaza con su margen interior (16 y 24 px): con 0 se verían renglones por encima del encabezado. En un teléfono acostado se
  // desplaza lo que envuelve a `main` (`barraFija` de Shell), que no tiene margen.
  const arriba = bajoMd && altoBajo ? { xs: '0px', sm: '0px' } : { xs: '-16px', sm: '-24px' }
  const Forma = bajoMd ? ListaDeRenglones : TablaDeRenglones
  return (
    <Panel titulo={PERIODO[r.tipo].renglones} idTitulo={idTitulo}>
      <Typography variant="body2" sx={{ mt: -2, mb: 2 }}>{PERIODO[r.tipo].toca}</Typography>
      <div ref={region}><Forma r={r} idTitulo={idTitulo} arriba={arriba} onSalir={salirPor} /></div>
      <Nota>Estas cifras se calculan al momento. «—» es que no hubo movimientos.</Nota>
    </Panel>
  )
}
