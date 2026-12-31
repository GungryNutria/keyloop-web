import Box from '@mui/material/Box'
import Button from '@mui/material/Button'
import Table from '@mui/material/Table'
import TableBody from '@mui/material/TableBody'
import TableCell from '@mui/material/TableCell'
import TableHead from '@mui/material/TableHead'
import TableRow from '@mui/material/TableRow'
import { useState } from 'react'
import { BotonDirecto, ErrorDeAccion } from '../../../componentes/AccionDirecta'
import { formatoNumero } from '../../../lib/formato'
import { useBajoSm } from '../../../lib/medidas'
import { TOCA } from '../../documentos/piezas'
import { Cuerpo, Volver, type DelPaso } from './Cuerpo'
import { porQueNo } from './datos'
import { MONO, NOTA } from './piezas'
import { dentroQueda, domicilios, residentes, type Vista } from './textos'

const A_LA_VISTA = 10
type FilaVista = Vista['movimientos'][number]['filas'][number]
const despuesDe = (f: FilaVista) => (f.seJuntaCon ? `Se junta con ${f.seJuntaCon.nombre}${f.despues ? ` de ${f.despues}` : ''}` : f.despues ?? 'Sin colonia')

/** Qué se mueve y cómo queda (frames 7d y 7e). El foco empieza en «Volver». */
export function ComoQueda({ vista, baja, accion, onMover, ...paso }: DelPaso & { vista: Vista; /** Lo que se da de baja al terminar. */ baja: string | null; accion: { enviando: boolean; enDuda: boolean; error: unknown }; onMover: () => void }) {
  const bajoSm = useBajoSm()
  const [todas, setTodas] = useState(false)
  const filas = vista.movimientos.flatMap((m) => m.filas)
  const visibles = todas || filas.length <= A_LA_VISTA ? filas : filas.slice(0, A_LA_VISTA)
  const nombre = (f: FilaVista) => f.nombre ?? 'Casas sin edificio'
  const nota = dentroQueda(vista.dentroDistinto)
  const n = vista.domicilios
  return (
    <Cuerpo {...paso} enfocar={false} apilado titulo={`${n === 1 ? 'Se mueve' : 'Se mueven'} ${domicilios(n)} y ${residentes(vista.residentes)}`} intro={baja && `Después, ${baja} se da de baja.`}
      pie={<><Volver autoFocus disabled={accion.enviando} onClick={paso.onVolver} />
        <BotonDirecto color={baja ? 'error' : 'primary'} enviando={accion.enviando} textoEnviando="Moviendo…" enDuda={accion.enDuda} disabled={paso.ocupado && !accion.enviando} onClick={onMover}>{baja ? 'Mover y dar de baja' : 'Mover'}</BotonDirecto></>}>
      {bajoSm ? (
        <Box component="ul" aria-label="Cómo queda" sx={{ listStyle: 'none', m: 0, p: 0 }}>
          {visibles.map((f, i) => (
            <Box component="li" key={f.id ?? `sin-${i}`} sx={{ borderTop: 1, borderColor: 'hairline', py: 2, overflowWrap: 'anywhere' }}>
              <Box sx={{ fontWeight: 700 }}>{nombre(f)}</Box>
              <div>Antes: {f.antes ?? 'Sin colonia'}</div>
              <div>Después: <strong>{despuesDe(f)}</strong></div>
              <Box sx={{ color: 'text.secondary' }}>{domicilios(f.domicilios)} · {residentes(f.residentes)}</Box>
            </Box>
          ))}
        </Box>
      ) : (
        <Table aria-label="Cómo queda">
          <TableHead><TableRow>
            <TableCell>{filas[0]?.nivel === 'calle' ? 'Calle' : 'Edificio'}</TableCell><TableCell>Antes</TableCell><TableCell>Después</TableCell><TableCell align="right">Domicilios</TableCell><TableCell align="right">Residentes</TableCell>
          </TableRow></TableHead>
          <TableBody>
            {visibles.map((f, i) => (
              <TableRow key={f.id ?? `sin-${i}`} sx={{ '& td, & th': { overflowWrap: 'anywhere' } }}>
                <TableCell component="th" scope="row" sx={{ fontWeight: 700 }}>{nombre(f)}</TableCell><TableCell>{f.antes ?? 'Sin colonia'}</TableCell><TableCell sx={{ fontWeight: 700 }}>{despuesDe(f)}</TableCell>
                <TableCell align="right" sx={MONO}>{formatoNumero(f.domicilios)}</TableCell><TableCell align="right" sx={MONO}>{formatoNumero(f.residentes)}</TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      )}
      {visibles.length < filas.length && <Button variant="outlined" onClick={() => setTodas(true)} sx={{ ...TOCA, justifySelf: 'start' }}>Ver las {formatoNumero(filas.length)}</Button>}
      <Box sx={NOTA}>
        {nota.map((x) => <Box key={x} sx={{ mb: 1 }}>{x}</Box>)}
        Sus TAGs, pagos y tickets se conservan. Si reimprimes un ticket, sale con el domicilio nuevo.
      </Box>
      <ErrorDeAccion error={accion.error} titulo="No se movió nada." detalle={porQueNo(accion.error)} noSeRepite="No se mueve dos veces." />
    </Cuerpo>
  )
}
