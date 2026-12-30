import Box from '@mui/material/Box'
import Button from '@mui/material/Button'
import Link from '@mui/material/Link'
import Typography from '@mui/material/Typography'
import { useState } from 'react'
import { Campo } from '../../../componentes/Campo'
import { Cargando, ErrorConReintento } from '../../../componentes/Estados'
import { ListaDeTarjetas } from '../../../componentes/Tarjetas'
import { formatoMes, formatoMoneda, formatoPorcentaje } from '../../../lib/formato'
import { useBajoSm } from '../../../lib/medidas'
import { cobranza, colores } from '../../../tema/tokens'
import { mensajeDe } from '../../configuracion/datos'
import { mensajeDelPdf } from '../../corte/reporte/datos'
import { Desplazable, NUM, Nota, TABLA } from '../../corte/reporte/piezas'
import { esCodigo, useDescargarPdfProyeccion, useHistorialProyeccion, usePrecargarHistorial, type Rango } from '../datosProyeccion'
import { corridasDelHistorial, resultadoDe, type Corrida, type FilaHistorial, type Resultado } from '../textosProyeccion'
import { Bloque, OCULTO, Paginacion } from './piezas'

const MES = /^\d{4}-\d{2}$/
// El campo de mes dispara un cambio por cada dígito del año: solo se pide un año completo.
const completo = (v: string) => MES.test(v) && v >= '2000-01'
const POR_PAGINA = 10

/** Resultado como etiqueta de marco neutro (no es un color de cobranza); "Aún no empieza" va sin marco. */
function EtiquetaResultado({ r }: { r: Resultado }) {
  if (r === 'Aún no empieza') return <Box component="span" sx={{ color: 'text.secondary', whiteSpace: 'nowrap' }}>{r}</Box>
  const marco = r === 'Dentro del rango' ? cobranza.ok.ink : r === 'En curso' ? colores.inputBorder : colores.ink
  return <Box component="span" sx={{ display: 'inline-flex', alignItems: 'center', height: 24, px: 1.5, borderRadius: '2px', border: `1px solid ${marco}`, color: r === 'Dentro del rango' ? cobranza.ok.ink : 'text.primary', fontSize: 13, whiteSpace: 'nowrap' }}>{r}</Box>
}

function Tabla({ corridas, onPdf }: { corridas: Corrida[]; onPdf: (c: Corrida) => void }) {
  const pdf = (c: Corrida) => (
    // El nombre empieza con el texto visible (axe `label-content-name-mismatch`, WCAG 2.5.3); la fecha va solo para lector.
    <Link component="button" type="button" onClick={() => onPdf(c)} sx={{ position: 'relative', whiteSpace: 'nowrap', fontSize: 14 }}>Descargar PDF<Box component="span" sx={OCULTO}> de la corrida del {c.cuando}</Box></Link>
  )
  return (
    <Desplazable nombre="Histórico de corridas">
      <Box component="table" aria-labelledby="proyeccion-historico" sx={{ ...TABLA, minWidth: 900, '& tbody + tbody': { borderTop: 2, borderTopColor: 'text.primary' } }}>
        <thead>
          <tr>
            {['Corrida', 'Mes'].map((c) => <th key={c} scope="col" style={{ textAlign: 'left' }}>{c}</th>)}
            {['Estimado', 'Rango', 'Confianza', 'Cobrado'].map((c) => <Box component="th" key={c} scope="col" sx={{ textAlign: 'right' }}>{c}</Box>)}
            {['Resultado', 'PDF'].map((c) => <th key={c} scope="col" style={{ textAlign: 'left' }}>{c}</th>)}
          </tr>
        </thead>
        {corridas.map((c) => (
          <tbody key={c.corridaId}>
            {c.filas.map((f, i) => (
              <tr key={f.mesObjetivo}>
                {i === 0 && <Box component="th" scope="rowgroup" rowSpan={c.filas.length} sx={{ verticalAlign: 'top !important', fontWeight: '700 !important' }}>{c.cuando}</Box>}
                <td>{formatoMes(f.mesObjetivo)}</td>
                <Box component="td" sx={NUM}>{formatoMoneda(f.estimadoCentavos)}</Box>
                <Box component="td" sx={NUM}>{formatoMoneda(f.rangoMinCentavos)} a {formatoMoneda(f.rangoMaxCentavos)}</Box>
                <Box component="td" sx={NUM}>{formatoPorcentaje(f.confianzaDecimas)}</Box>
                <Box component="td" sx={NUM}>{f.realCentavos === null ? '—' : formatoMoneda(f.realCentavos)}</Box>
                <td><EtiquetaResultado r={resultadoDe(f)} /></td>
                {i === 0 && <Box component="td" rowSpan={c.filas.length} sx={{ verticalAlign: 'top !important' }}>{pdf(c)}</Box>}
              </tr>
            ))}
          </tbody>
        ))}
      </Box>
    </Desplazable>
  )
}

/** 360: una tarjeta por corrida con los pares mes / estimado / resultado. */
function Tarjetas({ corridas, onPdf }: { corridas: Corrida[]; onPdf: (c: Corrida) => void }) {
  return (
    <ListaDeTarjetas etiqueta="Histórico de corridas">
      {corridas.map((c) => (
        <Box component="li" key={c.corridaId} sx={{ border: 1, borderColor: 'hairline', borderRadius: 1.5, p: 3 }}>
          <Box sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'baseline', gap: 2, mb: 2 }}>
            <Box sx={{ fontWeight: 700 }}>Corrida del {c.cuando}</Box>
            <Link component="button" type="button" onClick={() => onPdf(c)} sx={{ position: 'relative' }}>PDF<Box component="span" sx={OCULTO}> de la corrida del {c.cuando}</Box></Link>
          </Box>
          <Box component="dl" sx={{ m: 0, display: 'grid', gap: 2 }}>
            {c.filas.map((f: FilaHistorial) => (
              <Box key={f.mesObjetivo}>
                <Box component="dt" sx={{ fontSize: 13, color: 'text.secondary' }}>{formatoMes(f.mesObjetivo)}</Box>
                <Box component="dd" sx={{ m: 0 }}>
                  <Box sx={{ ...NUM, textAlign: 'left' }}>{formatoMoneda(f.estimadoCentavos)}</Box>
                  <EtiquetaResultado r={resultadoDe(f)} />
                </Box>
              </Box>
            ))}
          </Box>
        </Box>
      ))}
    </ListaDeTarjetas>
  )
}

/** B6 · Histórico de la privada activa: lo estimado en cada corrida contra lo cobrado. */
export function Historico({ privada, privadaId, zona }: { privada: string; privadaId: string | undefined; zona: string }) {
  const [rango, setRango] = useState<Rango>({})
  const consulta = useHistorialProyeccion(privadaId, rango, true)
  const precargar = usePrecargarHistorial(privadaId)
  const [editado, setEditado] = useState<Rango>({})
  const [error, setError] = useState<string | null>(null)
  const [pagina, setPagina] = useState(0)
  const pdf = useDescargarPdfProyeccion()
  const movil = useBajoSm()

  const datos = consulta.data
  // Los campos muestran lo que la API usó (`desde`/`hasta`) hasta que se editan.
  const desde = editado.desde ?? datos?.desde ?? ''
  const hasta = editado.hasta ?? datos?.hasta ?? ''
  const cambia = (campo: keyof Rango) => (v: string) => {
    const nuevo = { desde, hasta, [campo]: v }
    setEditado(nuevo)
    setError(null)
    if (!completo(nuevo.desde) || !completo(nuevo.hasta)) return
    precargar(nuevo)
      .then(() => { setRango(nuevo); setPagina(0) })
      .catch((e: unknown) => setError(esCodigo(e, 'RANGO_INVALIDO') ? e.message : mensajeDe(e)))
  }
  const corridas = datos ? corridasDelHistorial(datos.filas, zona) : []
  const visibles = corridas.slice(pagina * POR_PAGINA, (pagina + 1) * POR_PAGINA)
  const descargar = (c: Corrida) => pdf.mutate({ corridaId: c.corridaId, fechaCorrida: c.filas[0]!.fechaCorrida })

  return (
    <Bloque titulo={`Histórico de ${privada}`} id="proyeccion-historico">
      <Box sx={{ display: 'flex', flexWrap: 'wrap', gap: 3 }}>
        <Box sx={{ width: { xs: 1, sm: 180 } }}>
          <Campo etiqueta="Desde" type="month" value={desde} error={!!error} onChange={(e) => cambia('desde')(e.target.value)} slotProps={{ inputLabel: { shrink: true } }} />
        </Box>
        <Box sx={{ width: { xs: 1, sm: 180 } }}>
          <Campo etiqueta="Hasta" type="month" value={hasta} error={!!error} onChange={(e) => cambia('hasta')(e.target.value)} slotProps={{ inputLabel: { shrink: true } }} />
        </Box>
      </Box>
      {error && <Typography role="alert" color="error" variant="body2" sx={{ mt: 1 }}>{error}</Typography>}
      <Nota>Lo estimado en cada corrida contra lo cobrado en caja en ese periodo, para saber qué tan bien acierta. Cobrado se calcula hoy; en el periodo en curso todavía cambia.</Nota>
      {pdf.isError && (
        <Box role="alert" sx={{ mt: 3, p: 3, border: 1, borderColor: 'error.main', borderRadius: 1, display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: 3 }}>
          <Typography sx={{ flex: '1 1 240px' }}>{mensajeDelPdf(pdf.error)}</Typography>
          <Button variant="outlined" onClick={() => pdf.variables && pdf.mutate(pdf.variables)}>Reintentar</Button>
        </Box>
      )}
      <Typography component="p" variant="body2" aria-live="polite" sx={{ minHeight: 0 }}>{pdf.isPending ? 'Generando PDF…' : ''}</Typography>
      <Box sx={{ mt: 2 }}>
        {consulta.isPending && <Cargando />}
        {consulta.isError && <ErrorConReintento error={consulta.error} onReintentar={() => void consulta.refetch()} />}
        {datos && corridas.length === 0 && <Typography sx={{ color: 'text.secondary' }}>Todavía no hay corridas en estos meses.</Typography>}
        {corridas.length > 0 && (
          <>
            {movil ? <Tarjetas corridas={visibles} onPdf={descargar} /> : <Tabla corridas={visibles} onPdf={descargar} />}
            <Paginacion total={corridas.length} pagina={pagina} filas={POR_PAGINA} opciones={[POR_PAGINA]} onPagina={setPagina} de="corridas" />
          </>
        )}
      </Box>
    </Bloque>
  )
}
