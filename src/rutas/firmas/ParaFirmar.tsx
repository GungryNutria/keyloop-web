import Box from '@mui/material/Box'
import Button from '@mui/material/Button'
import Typography from '@mui/material/Typography'
import { useState, type ReactNode } from 'react'
import { formatoFechaHora } from '../../lib/formato'
import { TOCA } from '../documentos/piezas'
import type { ListaDeDocumentos } from '../documentos/textos'
import { SUPERFICIE } from '../titular/Seccion'
import { DatosPorConfirmar } from './DatosImpresos'
import { EnCelular } from './EnCelular'

/** La caja «Para firmar» del paso Documentos: el celular del cliente en el encabezado, los datos que salen impresos y, dentro, los renglones. */
export function ParaFirmar({ titularId, d, zona, onLista, onReleer, children }: { titularId: string; d: ListaDeDocumentos; zona: string | undefined; onLista: (d: ListaDeDocumentos) => void; onReleer: () => void; children: ReactNode }) {
  const [enCelular, setEnCelular] = useState(false)
  // Al terminar de firmar ya no hay ninguno, y el diálogo sigue abierto para decirlo.
  const [abiertoCon, setAbiertoCon] = useState(d.firmasPendientes[0]?.clase)
  const firmable = d.firmasPendientes.find((p) => p.faltanDatos.length === 0)?.clase
  const ofrece = !!firmable && d.enlaceFirma !== undefined
  return (
    <Box component="section" aria-labelledby="para-firmar" sx={SUPERFICIE}>
      <Box sx={{ px: 4, py: 2.5, display: 'flex', flexDirection: { xs: 'column', sm: 'row' }, justifyContent: 'space-between', alignItems: { xs: 'stretch', sm: 'center' }, gap: 2 }}>
        <Box>
          <Typography id="para-firmar" component="h2" sx={{ fontSize: 16, fontWeight: 700 }}>Para firmar</Typography>
          {ofrece && <Box sx={{ color: 'text.secondary' }}>Aquí, o todo junto en su celular.</Box>}
          {d.enlaceFirma && <div>Hay un código que sirve hasta las {formatoFechaHora(d.enlaceFirma.venceEn, zona).split(', ')[1]}.</div>}
        </Box>
        {ofrece && <Button id="firmar-en-celular" variant="outlined" onClick={() => { setAbiertoCon(firmable); setEnCelular(true) }} sx={{ ...TOCA, flexShrink: 0 }}>Firmar en su celular</Button>}
      </Box>
      {firmable && <Box sx={{ borderTop: 1, borderColor: 'hairline', px: 4, py: 3 }}><DatosPorConfirmar titularId={titularId} clase={firmable} titulo="Confirma estos datos con la persona: salen impresos." /></Box>}
      {children}
      {enCelular && abiertoCon && <EnCelular titularId={titularId} clase={abiertoCon} d={d} onLista={onLista} onReleer={onReleer} onCerrar={() => setEnCelular(false)} />}
    </Box>
  )
}
