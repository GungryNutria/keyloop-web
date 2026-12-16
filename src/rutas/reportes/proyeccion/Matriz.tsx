import Box from '@mui/material/Box'
import { useState } from 'react'
import type { components } from '../../../api/tipos'
import { formatoMes, mesAbreviado } from '../../../lib/formato'
import { colores, fuentes } from '../../../tema/tokens'
import { Desplazable, TABLA } from '../../corte/reporte/piezas'
import { rangoDeColumnas } from '../textosProyeccion'
import { Bloque, OCULTO, Paginacion } from './piezas'

type Matriz = components['schemas']['MatrizProyeccionDto']

const MONO = { fontFamily: fuentes.mono, fontVariantNumeric: 'tabular-nums', fontSize: 13 } as const
const BORDE_M = { borderLeft: `2px solid ${colores.ink}` } as const

/** B5 · Meses pagados por TAG (o por casa) de M−11 a M. Solo con una privada; paginada en cliente (25 por omisión). */
export function MatrizDeMeses({ matriz, mes, porCasa }: { matriz: Matriz; mes: string; porCasa: boolean }) {
  const [pagina, setPagina] = useState(0)
  const [porPagina, setPorPagina] = useState(25)
  const quien = porCasa ? 'casa' : 'TAG'
  const titulo = `Meses pagados por ${quien} · ${rangoDeColumnas(matriz.columnas)}`
  const visibles = matriz.filas.slice(pagina * porPagina, (pagina + 1) * porPagina)
  const enM = (i: number) => matriz.columnas[i] === mes
  const columnas = 2 + (porCasa ? 0 : 1) + matriz.columnas.length + 1

  return (
    <Bloque titulo={titulo} id="proyeccion-matriz">
      <Box sx={{ fontSize: 14, color: 'text.secondary', mb: 2 }}>
        Cada celda: meses que el {quien} pagó en ese periodo (12 = anualidad, resaltado). · = no pagó. Grupo y pagado hasta, al inicio de {formatoMes(mes)}. La columna con borde es el mes en curso.
      </Box>
      {/* `position: relative`: los "0" solo para lector (absolutos) quedan dentro de la región que se desplaza; sin él
          desbordaban el documento a 360 (AGENTS.md, gotcha de `width: 1`). */}
      <Desplazable nombre={`Meses pagados por ${quien}`}>
        <Box component="table" aria-labelledby="proyeccion-matriz" sx={{ ...TABLA, position: 'relative', '& th, & td': { py: 1, px: 1.5, borderBottom: 1, borderColor: 'hairline', whiteSpace: 'nowrap' } }}>
          <thead>
            <tr>
              <th scope="col" style={{ textAlign: 'left' }}>{porCasa ? 'Casa' : 'TAG'}</th>
              {!porCasa && <th scope="col" style={{ textAlign: 'left' }}>Casa</th>}
              <th scope="col" style={{ textAlign: 'left' }}>Al inicio de {mesAbreviado(mes)}</th>
              <th scope="col" style={{ textAlign: 'left' }}>Pagado hasta</th>
              {matriz.columnas.map((c, i) => (
                <Box component="th" scope="col" key={c} sx={{ textAlign: 'center', ...(enM(i) ? BORDE_M : {}) }}>
                  {mesAbreviado(c)}<br />{c.slice(0, 4)}
                </Box>
              ))}
            </tr>
          </thead>
          <tbody>
            {matriz.filas.length === 0 ? (
              <tr><Box component="td" colSpan={columnas} sx={{ color: 'text.secondary' }}>Sin {porCasa ? 'casas' : 'TAGs'} en la proyección.</Box></tr>
            ) : visibles.map((f) => (
              <tr key={f.clave}>
                <Box component="th" scope="row" sx={MONO}>{f.clave}</Box>
                {!porCasa && <td>{f.unidad ?? '—'}</td>}
                <Box component="td" sx={f.grupo === 'atraso' ? { fontWeight: 700 } : undefined}>{f.grupo === 'atraso' ? '1 de atraso' : 'Al corriente'}</Box>
                <Box component="td" sx={MONO}>{formatoMes(f.pagadoInicio)}</Box>
                {f.meses.map((n, i) => (
                  <Box component="td" key={matriz.columnas[i] ?? i} sx={{ ...MONO, textAlign: 'center', ...(n >= 12 ? { bgcolor: colores.railText, fontWeight: 700 } : {}), ...(enM(i) ? BORDE_M : {}) }}>
                    {n === 0 ? <><Box component="span" aria-hidden="true" sx={{ color: colores.inputBorder }}>·</Box><Box component="span" sx={OCULTO}>0</Box></> : n}
                  </Box>
                ))}
              </tr>
            ))}
          </tbody>
        </Box>
      </Desplazable>
      {matriz.filas.length > 0 && (
        <Paginacion total={matriz.filas.length} pagina={pagina} filas={porPagina} opciones={[25, 50, 100]} onPagina={setPagina} onFilas={(n) => { setPorPagina(n); setPagina(0) }} />
      )}
    </Bloque>
  )
}
