/* eslint-disable react-refresh/only-export-components */
// Maqueta de la SPEC 049, con los componentes de la app. Las cifras llegan de `_capturar.mjs` (window.MAQUETA). No es código de la app.
import CheckCircleIcon from '@mui/icons-material/CheckCircleOutlined'
import Box from '@mui/material/Box'
import Button from '@mui/material/Button'
import Dialog from '@mui/material/Dialog'
import DialogActions from '@mui/material/DialogActions'
import DialogContent from '@mui/material/DialogContent'
import DialogTitle from '@mui/material/DialogTitle'
import Typography from '@mui/material/Typography'
import { useState } from 'react'
import { Link } from 'react-router-dom'
import { Campo } from '/src/componentes/Campo'
import { MONO, PIE_DE_DIALOGO, Recuadro } from '/src/rutas/inventario/piezas'
import { miles, nTags } from '/src/rutas/inventario/textos'
import { cobranza } from '/src/tema/tokens'

const N = ({ children }) => <Box component="span" sx={{ ...MONO, whiteSpace: 'nowrap' }}>{children}</Box>
const mas = (n, k) => String(Number(n) + k).padStart(8, '0')

function Renglon({ etiqueta, valor, fuerte, children }) {
  return (
    <Box sx={{ display: 'grid', gridTemplateColumns: 'minmax(0, 1fr) auto', columnGap: 3, py: 2, borderTop: fuerte ? 2 : 1, borderColor: fuerte ? 'text.primary' : 'hairline' }}>
      <Box component="dt" sx={{ fontWeight: fuerte ? 700 : 600 }}>{etiqueta}<Box sx={{ fontWeight: 400, color: 'text.secondary' }}>{children}</Box></Box>
      <Box component="dd" sx={{ m: 0, ...MONO, fontWeight: 700, fontSize: fuerte ? 20 : 16, textAlign: 'right' }}>{valor}</Box>
    </Box>
  )
}

function Dialogo({ onCerrar }) {
  const { hay, faltan, siguiente, privada, yaEstan = 0 } = window.MAQUETA
  const [cuantos, setCuantos] = useState('2000')
  const [desde, setDesde] = useState(siguiente)
  const n = Number(cuantos)
  const nuevos = desde.length === 8 ? n - yaEstan : 0
  const libres = faltan + nuevos
  const sinNada = desde.length === 8 && libres === 0
  return (
    <Dialog open onClose={onCerrar} maxWidth="sm" fullWidth aria-labelledby="base-titulo">
      <DialogTitle id="base-titulo" tabIndex={-1} sx={{ fontWeight: 700 }}>Crear inventario base de {privada}</DialogTitle>
      <DialogContent sx={{ display: 'grid', gridTemplateColumns: 'minmax(0, 1fr)', gap: 3 }}>
        <Box sx={{ display: 'grid', gridTemplateColumns: { xs: 'minmax(0, 1fr)', sm: '180px minmax(0, 1fr)' }, gap: 3, '& input': MONO }}>
          <Campo etiqueta="Cuántos generar" id="base-cuantos" value={cuantos} onChange={(e) => setCuantos(e.target.value)} helperText="De 0 a 5,000" slotProps={{ htmlInput: { inputMode: 'numeric' } }} />
          <Campo etiqueta="Desde qué número (8 dígitos)" id="base-desde" value={desde} onChange={(e) => setDesde(e.target.value)} slotProps={{ htmlInput: { inputMode: 'numeric' } }}
            helperText={hay ? 'Sigue del último registrado. Cámbialo si tus paquetes traen otros números.' : 'Escribe el primer número de tu paquete.'} />
        </Box>
        <Box component="dl" aria-label="Qué va a pasar" sx={{ m: 0 }}>
          <Renglon etiqueta="Ya registrados" valor={miles(hay)}>{hay ? 'No cambian.' : 'Todavía no hay TAGs.'}</Renglon>
          <Renglon etiqueta="Faltan entre ellos" valor={miles(faltan)}>{!hay ? 'Sin TAGs no hay huecos que rellenar.' : faltan ? 'Se rellenan los huecos de hasta 100 números.' : 'No hay huecos que rellenar.'}</Renglon>
          <Renglon etiqueta="Se generan" valor={miles(nuevos)}>{desde.length !== 8 ? 'Falta escribir desde qué número.' : nuevos === 0 ? 'Esos números ya están en el inventario.' : <>Del <N>{desde}</N> al <N>{mas(desde, n - 1)}</N>.</>}</Renglon>
          <Renglon etiqueta="Quedan Libres" valor={miles(libres)} fuerte>{sinNada ? 'No hay números nuevos.' : libres > 0 ? 'Se podrán vender.' : null}</Renglon>
        </Box>
        {libres > 0 && <Recuadro titulo="Los perdidos o dañados también quedarían Libres.">Si sabes cuáles son, bloquéalos en Inventario.</Recuadro>}
      </DialogContent>
      <DialogActions sx={PIE_DE_DIALOGO}>
        <Button variant="outlined" onClick={onCerrar}>Volver</Button>
        <Button variant="contained" disabled={sinNada}>{libres > 0 ? `Crear ${nTags(libres)}` : 'Crear inventario base'}</Button>
      </DialogActions>
    </Dialog>
  )
}

export function BotonBase() {
  const [abierto, setAbierto] = useState(false)
  return (
    <>
      <Button variant="outlined" onClick={() => setAbierto(true)} sx={{ minHeight: { xs: 48, md: 36 }, bgcolor: 'background.paper' }}>Crear inventario base</Button>
      {abierto && <Dialogo onCerrar={() => setAbierto(false)} />}
    </>
  )
}

export function ResultadoBase() {
  const r = window.MAQUETA?.resultado
  if (!r) return null
  return (
    <Box role="status" sx={{ bgcolor: cobranza.ok.bg, border: 1, borderColor: cobranza.ok.ink, borderRadius: 1.5, px: 4, py: 3, mb: 3, display: 'flex', flexDirection: { xs: 'column', md: 'row' }, justifyContent: 'space-between', alignItems: { xs: 'stretch', md: 'center' }, gap: 3 }}>
      <Box>
        <Box sx={{ display: 'flex', alignItems: 'center', gap: 1.5, fontWeight: 700, color: cobranza.ok.ink }}><CheckCircleIcon aria-hidden="true" sx={{ fontSize: 20 }} />{nTags(r.rellenados + r.generados)} quedaron Libres</Box>
        <Typography>{miles(r.rellenados)} que faltaban y {miles(r.generados)} del <N>{r.desde}</N> al <N>{r.hasta}</N>.</Typography>
        <Typography>Para deshacerlo después, entra a «Agregar TAGs».</Typography>
      </Box>
      <Button variant="outlined" component={Link} to="/inventario/agregar" sx={{ bgcolor: 'background.paper', minHeight: { xs: 44, md: 36 } }}>Deshacer</Button>
    </Box>
  )
}
