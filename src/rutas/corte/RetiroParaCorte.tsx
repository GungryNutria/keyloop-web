import Box from '@mui/material/Box'
import Button from '@mui/material/Button'
import Typography from '@mui/material/Typography'
import { useEffect, useRef } from 'react'
import { Campo } from '../../componentes/Campo'
import { Panel } from '../../componentes/Panel'
import { formatoMoneda } from '../../lib/formato'
import { Casilla, CASILLA } from './Casilla'
import { ID_CAMPO, idRetiro, LARGO_RECIBE, type ErroresCierre, type RetiroEscrito } from './cierre'
import { cara, nombreDe, piezasEscritas, SIN_CONTAR, sumaDe, TODAS, type Captura, type Denominacion } from './denominaciones'
import { MONO } from './Etiquetas'
import { NUM, TABLA, TOTAL } from './reporte/piezas'

const CELDA = { ...TABLA['& th, & td'], px: { xs: 0.5, md: 1.5 }, py: 0.75 } as const

/** «Retiro para corte» (D2, D3): opcional, cerrado por omisión y solo de lo contado, con el tope de cada denominación a la vista. */
export function RetiroParaCorte({ contado, retiro, onCambio, errores, listo, conTeclado }: {
  contado: Captura
  retiro: RetiroEscrito | null
  onCambio: (r: RetiroEscrito | null) => void
  errores: ErroresCierre
  /** Ya no falta nada por contar. */
  listo: boolean
  conTeclado: boolean
}) {
  const tabla = useRef<HTMLTableElement>(null)
  const recienAbierto = useRef(false)
  useEffect(() => {
    if (!retiro || !recienAbierto.current) return
    recienAbierto.current = false
    tabla.current?.querySelector<HTMLElement>(CASILLA)?.focus()
  }, [retiro])

  const titulo = <Typography variant="h2" component="h2" sx={{ fontSize: 15, fontWeight: 700 }}>Retiro para corte <Box component="span" sx={{ fontWeight: 400, color: 'text.secondary' }}>(opcional)</Box></Typography>
  if (!retiro) {
    return (
      <Panel aria-label="Retiro para corte">
        <Box sx={{ display: 'flex', alignItems: 'center', gap: 3, flexWrap: 'wrap' }}>
          <Box sx={{ flex: '1 1 240px' }}>
            {titulo}
            <Typography id="ayuda-retiro" variant="body2" sx={{ color: 'text.secondary' }}>Solo si alguien se lleva efectivo ahora. {listo ? 'Si no, déjalo así.' : 'Primero termina de contar.'}</Typography>
          </Box>
          <Button
            variant="outlined" aria-disabled={!listo || undefined} aria-describedby="ayuda-retiro"
            onClick={() => { if (listo) { recienAbierto.current = true; onCambio({ nombre: '', piezas: SIN_CONTAR }) } }}
            sx={{ minHeight: 44, ...(listo ? {} : { color: 'text.disabled', borderColor: 'action.disabledBackground', cursor: 'default' }) }}
          >
            Agregar retiro
          </Button>
        </Box>
      </Panel>
    )
  }

  const hay = piezasEscritas(contado)
  const sale = piezasEscritas(retiro.piezas)
  const renglones = TODAS.filter((d) => hay[d] > 0 || sale[d] > 0)
  const deMas = renglones.some((d) => sale[d] > hay[d])
  const poner = (d: Denominacion, v: string) => onCambio({ ...retiro, piezas: { ...retiro.piezas, [d]: v } })
  return (
    <Panel aria-label="Retiro para corte">
      <Box sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 2, mb: 1 }}>
        {titulo}
        <Button variant="text" onClick={() => onCambio(null)} sx={{ minHeight: 44 }}>Quitar retiro</Button>
      </Box>
      <Typography variant="body2" sx={{ color: 'text.secondary', mb: 2 }}>Escribe cuántas piezas salen. Las que dejes vacías se quedan en la caja.</Typography>
      <Box
        component="table" ref={tabla} aria-label="Qué sale y qué queda"
        sx={{ ...TABLA, '& th, & td': CELDA, '& thead th': { ...TABLA['& thead th'], textAlign: 'right' }, '& thead th:first-of-type': { textAlign: 'left' } }}
      >
        <thead><tr><th scope="col">Pieza</th><th scope="col">Hay</th><th scope="col">Sale</th><td /><th scope="col">Queda</th></tr></thead>
        <tbody>
          {renglones.map((d) => {
            const pasa = sale[d] > hay[d]
            const idError = `${idRetiro(d)}-error`
            return (
              <tr key={d}>
                <Box component="th" scope="row" sx={{ ...MONO, fontSize: 16, '&&': { fontWeight: 600 } }}>{cara(d)}</Box>
                <Box component="td" sx={{ ...NUM, fontSize: 15 }}>{hay[d]}</Box>
                <td>
                  <Box sx={{ display: 'flex', justifyContent: 'flex-end' }}>
                    <Casilla
                      id={idRetiro(d)} nombre={`Salen, ${nombreDe(d).toLowerCase()}, de ${hay[d]} que hay`} valor={retiro.piezas[d]} onCambio={(v) => poner(d, v)}
                      error={pasa} describe={pasa ? idError : undefined} conTeclado={conTeclado} ancho={72}
                    />
                  </Box>
                </td>
                <Box component="td" sx={{ width: { xs: 56, md: 72 } }}>
                  <Button variant="text" aria-label={`Todas, ${hay[d]} ${nombreDe(d).toLowerCase()}`} onClick={() => poner(d, String(hay[d]))} sx={{ minHeight: 44, px: { xs: 1, md: 2 }, minWidth: 44, whiteSpace: 'nowrap' }}>Todas</Button>
                </Box>
                <Box component="td" sx={{ ...NUM, fontSize: 15, minWidth: { xs: 0, md: 84 }, ...(pasa ? { fontFamily: 'inherit', color: 'error.main', fontWeight: 600 } : {}) }}>
                  {pasa ? <span id={idError} role="alert">Solo hay {hay[d]}</span> : hay[d] - sale[d]}
                </Box>
              </tr>
            )
          })}
          <Box component="tr" sx={TOTAL}>
            <th scope="row">Total</th>
            <Box component="td" sx={NUM}><Box component="span" sx={{ display: { xs: 'none', md: 'inline' } }}>{formatoMoneda(sumaDe(hay))}</Box></Box>
            <Box component="td" sx={NUM}>{formatoMoneda(sumaDe(sale))}</Box>
            <td />
            <Box component="td" sx={NUM}>{deMas ? '—' : formatoMoneda(sumaDe(hay) - sumaDe(sale))}</Box>
          </Box>
        </tbody>
      </Box>
      {errores.retiro && <Typography role="alert" sx={{ color: 'error.main', mt: 2 }}>{errores.retiro}</Typography>}
      <Box sx={{ mt: 3 }}>
        <Campo
          id={ID_CAMPO.recibe} etiqueta="Nombre de quien lo recibe" placeholder="Nombre y apellido" autoComplete="off" value={retiro.nombre}
          onChange={(e) => onCambio({ ...retiro, nombre: e.target.value.slice(0, LARGO_RECIBE) })} error={!!errores.recibe} helperText={errores.recibe ?? 'Queda en el corte.'}
          slotProps={{ htmlInput: { maxLength: LARGO_RECIBE } }} sx={{ '& .MuiOutlinedInput-root': { minHeight: 44 } }}
        />
      </Box>
    </Panel>
  )
}
