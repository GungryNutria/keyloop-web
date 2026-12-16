import Box from '@mui/material/Box'
import { Pastel } from '../../../componentes/graficas/Pastel'
import { formatoMes, formatoPorcentaje } from '../../../lib/formato'
import { MONO, NOTA_REDONDEO, Nota, TABLA } from '../../corte/reporte/piezas'
import { comoSeMideLaConfianza, NIVEL, notaDeMezcla, segmentosDelPastel, type MesDelResumen, type Proyeccion } from '../textosProyeccion'
import { Bloque, DosColumnas, Medidor, OCULTO } from './piezas'

/** B3 · izquierda: lo pendiente (Z) del mes en curso por método. */
function Reparto({ proyeccion, m }: { proyeccion: Proyeccion; m: MesDelResumen }) {
  const titulo = `Lo pendiente (Z) de ${formatoMes(m.mes)} por método`
  return (
    <Bloque titulo={titulo} id="proyeccion-reparto">
      <Pastel titulo="Pendiente (Z)" periodo={formatoMes(m.mes)} nombre={titulo} textoVacio="Nada pendiente" totalCentavos={m.zCentavos} segmentos={segmentosDelPastel(m.reparto)} />
      <Nota>{notaDeMezcla(proyeccion)} {NOTA_REDONDEO}</Nota>
    </Bloque>
  )
}

const LECTURA = [
  ['Alta', '(70 % o más): el estimado suele acertar; sirve para planear.'],
  ['Media', '(de 40 % a 69.9 %): úsalo como referencia; lo cobrado puede caer en cualquier punto del rango.'],
  ['Baja', '(menos de 40 %): tómalo con cautela; hay poca historia o mucha variación.'],
] as const

/** B3 · derecha: la confianza explicada para dirección. */
function Confianza({ proyeccion, meses }: { proyeccion: Proyeccion; meses: readonly MesDelResumen[] }) {
  return (
    <Bloque titulo="Confianza: qué tanto creer en el estimado" id="proyeccion-confianza">
      <Box component="table" aria-labelledby="proyeccion-confianza" sx={TABLA}>
        <thead>
          <tr>
            <th scope="col" style={{ textAlign: 'left' }}>Mes</th>
            <Box component="th" scope="col" sx={{ textAlign: 'right' }}>Confianza</Box>
            <th scope="col" style={{ textAlign: 'left' }}>Nivel</th>
            <th scope="col"><Box component="span" sx={OCULTO}>Medidor</Box></th>
          </tr>
        </thead>
        <tbody>
          {meses.map((m) => (
            <tr key={m.mes}>
              <th scope="row">{formatoMes(m.mes)}</th>
              <Box component="td" sx={{ ...MONO, textAlign: 'right', whiteSpace: 'nowrap' }}>{formatoPorcentaje(m.confianzaDecimas)}</Box>
              <Box component="td" sx={{ fontWeight: 700, whiteSpace: 'nowrap', overflowWrap: 'normal' }}>{NIVEL[m.etiqueta]}</Box>
              <Box component="td" sx={{ width: '45%', '& > span': { width: 1 } }}><Medidor decimas={m.confianzaDecimas} /></Box>
            </tr>
          ))}
        </tbody>
      </Box>
      <Box component="ul" sx={{ pl: 4, mt: 3, mb: 0, fontSize: 14, display: 'grid', gap: 1 }}>
        {LECTURA.map(([nivel, texto]) => <li key={nivel}><b>{nivel}</b> {texto}</li>)}
      </Box>
      <Nota>{comoSeMideLaConfianza(proyeccion)}</Nota>
    </Bloque>
  )
}

export function RepartoYConfianza({ proyeccion, meses }: { proyeccion: Proyeccion; meses: readonly MesDelResumen[] }) {
  return (
    <DosColumnas>
      <Reparto proyeccion={proyeccion} m={meses[0]!} />
      <Confianza proyeccion={proyeccion} meses={meses} />
    </DosColumnas>
  )
}
