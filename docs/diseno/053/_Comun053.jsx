// Maqueta de la SPEC 053: lo que comparten la captura, el día cerrado y el ajuste. No es código de la app.
import Box from '@mui/material/Box'
import InputBase from '@mui/material/InputBase'
import Typography from '@mui/material/Typography'
import { formatoMoneda, formatoMonedaConSigno } from '/src/lib/formato.ts'
import { diferenciaDe } from '/src/rutas/corte/cierre.ts'
import { Cuadra, MONO } from '/src/rutas/corte/Etiquetas.tsx'
import { NUM, TABLA, TOTAL } from '/src/rutas/corte/reporte/piezas.tsx'

export const BILLETES = [100000, 50000, 20000, 10000, 5000, 2000]
export const MONEDAS = [1000, 500, 200, 100, 50]
export const TODAS = [...BILLETES, ...MONEDAS]

/** «$1,000», «$5», «50¢». */
export const cara = (d) => (d < 100 ? `${d}¢` : `$${(d / 100).toLocaleString('es-MX')}`)
/** Nombre de la casilla para el lector de pantalla: «Billetes de 1,000 pesos», «Monedas de 50 centavos». */
export const nombreDe = (d) => `${BILLETES.includes(d) ? 'Billetes' : 'Monedas'} de ${d < 100 ? `${d} centavos` : `${(d / 100).toLocaleString('es-MX')} ${d === 100 ? 'peso' : 'pesos'}`}`
export const n = (v) => Number(v || 0)
export const suma = (des, lista = TODAS) => lista.reduce((t, d) => t + n(des?.[d]) * d, 0)
/** «$1,000, $20 y 50¢». */
export const enLista = (xs) => (xs.length < 2 ? xs.join('') : `${xs.slice(0, -1).join(', ')} y ${xs.at(-1)}`)
export const nota = { border: 1, borderColor: 'text.primary', borderRadius: 1, px: 2, py: 1.5 }
/** El signo menos tipográfico, como en `conSigno` de la 052. */
export const pesosConSigno = (c) => formatoMonedaConSigno(c).replace('-', '−')

export function Diferencia({ contado, esperado }) {
  const dif = diferenciaDe(contado, esperado)
  if (dif.tipo === 'vacia') return '—'
  if (dif.tipo === 'cuadra') return <Cuadra />
  return <b>{dif.texto}</b>
}

export function Renglon({ op, etiqueta, sub, children, fuerte, vivo }) {
  return (
    <Box sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'baseline', gap: 2, py: 0.75, ...(fuerte ? { borderTop: 2, borderColor: 'text.primary', mt: 1, pt: 1.5 } : {}) }}>
      <Box component="dt" sx={{ fontWeight: fuerte ? 700 : 400 }}>
        {op && <span aria-hidden="true">{op} </span>}{etiqueta}
        {sub && <Box component="span" sx={{ display: 'block', fontSize: 13, fontWeight: 400, color: 'text.secondary' }}>{sub}</Box>}
      </Box>
      <Box component="dd" aria-live={vivo ? 'polite' : undefined} sx={{ m: 0, ...MONO, fontWeight: fuerte ? 700 : 500, fontSize: fuerte ? 18 : 15, whiteSpace: 'nowrap', textAlign: 'right' }}>{children}</Box>
    </Box>
  )
}

/** La casilla que sigue a `el` en el orden de captura (el del documento). */
export const siguienteDe = (el) => {
  const todas = [...document.querySelectorAll('[data-cuenta]')]
  return todas[todas.indexOf(el) + 1] ?? null
}

/** Casilla de cantidad: entera, hasta 4 dígitos. Al entrar, lo que tiene queda seleccionado y la primera tecla lo reemplaza. */
export function Casilla({ id, nombre, valor, onCambio, error, describe, conTeclado, autoFocus, ancho = 76 }) {
  return (
    <InputBase
      id={id} value={valor} autoFocus={autoFocus} error={!!error}
      onChange={(e) => onCambio(e.target.value.replace(/\D/g, '').replace(/^0+(?=\d)/, '').slice(0, 4))}
      onFocus={(e) => { e.target.select(); e.target.dataset.fresco = '1' }}
      onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); siguienteDe(e.target)?.focus() } }}
      slotProps={{ input: {
        inputMode: conTeclado ? 'none' : 'numeric', pattern: '[0-9]*', autoComplete: 'off', enterKeyHint: 'next', 'aria-label': nombre, 'aria-invalid': !!error || undefined,
        'aria-describedby': describe, 'data-cuenta': '',
      } }}
      sx={{
        width: ancho, height: 44, border: 1, borderColor: error ? 'error.main' : 'inputBorder', borderRadius: 1.5, bgcolor: 'background.paper',
        '& input': { ...MONO, fontSize: 18, fontWeight: 600, textAlign: 'right', px: 2, py: 0, height: 1, outline: 'none' },
        '&.Mui-focused': { borderColor: error ? 'error.main' : 'primary.main', boxShadow: (t) => `inset 0 0 0 1px ${error ? t.palette.error.main : t.palette.primary.main}` },
      }}
    />
  )
}

/** Piezas por denominación: contado, lo que salió, el ajuste y lo que queda. Solo las que hubo; las demás, en un renglón. */
export function Desglose({ des, retiro, ajuste, etiqueta }) {
  const vistas = TODAS.filter((d) => n(des[d]) || n(ajuste?.[d]))
  const cero = TODAS.filter((d) => !vistas.includes(d))
  const conSigno = (v) => (v === 0 ? '0' : `${v > 0 ? '+' : '−'}${Math.abs(v)}`)
  const columnas = [['Contado', (d) => n(des[d]), formatoMoneda(suma(des))]]
  if (retiro) columnas.push(['Retiro', (d) => conSigno(-n(retiro[d])), pesosConSigno(-suma(retiro))])
  if (ajuste) columnas.push(['Ajuste', (d) => conSigno(n(ajuste[d])), pesosConSigno(suma(ajuste))])
  if (retiro || ajuste) columnas.push(['Queda', (d) => n(des[d]) - n(retiro?.[d]) + n(ajuste?.[d]), formatoMoneda(suma(des) - suma(retiro) + suma(ajuste))])
  return (
    <Box>
      <Box component="table" aria-label={etiqueta} sx={{ ...TABLA, '& th, & td': { ...TABLA['& th, & td'], px: { xs: 0.5, sm: 1 }, py: 0.75 } }}>
        <thead>
          <tr><Box component="th" scope="col" sx={{ textAlign: 'left' }}>Pieza</Box>{columnas.map(([k]) => <Box component="th" key={k} scope="col" sx={{ textAlign: 'right' }}>{k}</Box>)}</tr>
        </thead>
        <tbody>
          {vistas.map((d) => (
            <tr key={d}><Box component="th" scope="row" sx={{ ...MONO, fontSize: 14 }}>{cara(d)}</Box>{columnas.map(([k, f]) => <Box component="td" key={k} sx={{ ...NUM, fontSize: 14 }}>{f(d)}</Box>)}</tr>
          ))}
          <Box component="tr" sx={TOTAL}><th scope="row">Total</th>{columnas.map(([k, , t]) => <Box component="td" key={k} sx={NUM}><Box component="span" sx={{ display: { xs: ajuste && (k === 'Retiro' || k === 'Ajuste') ? 'none' : 'inline', sm: 'inline' } }}>{t}</Box></Box>)}</Box>
        </tbody>
      </Box>
      {cero.length > 0 && <Typography variant="body2" sx={{ mt: 1.5, color: 'text.secondary' }}>En cero: {enLista(cero.map(cara))}.</Typography>}
    </Box>
  )
}
