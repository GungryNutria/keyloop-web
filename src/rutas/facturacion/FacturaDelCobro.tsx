import Box from '@mui/material/Box'
import Button from '@mui/material/Button'
import Dialog from '@mui/material/Dialog'
import DialogActions from '@mui/material/DialogActions'
import DialogContent from '@mui/material/DialogContent'
import ToggleButton from '@mui/material/ToggleButton'
import ToggleButtonGroup from '@mui/material/ToggleButtonGroup'
import Typography from '@mui/material/Typography'
import { useId, useState, type Ref } from 'react'
import { useAviso } from '../../componentes/Avisos'
import { pieDeFormulario, TituloDeDialogo, useDialogoCompleto } from '../../componentes/TituloDeDialogo'
import { useBajoMd } from '../../lib/medidas'
import { estanCompletos, useGuardarDatosFiscales, type CatalogoFiscal, type DatosFiscales, type DatosFiscalesGuardados } from './datos'
import { DatosEnPares } from './DatosEnPares'
import { DialogoFacturacion } from './DialogoFacturacion'
import { paraEditar } from './validar'

const ID_DATOS = 'factura-datos'
const enfocar = () => setTimeout(() => document.getElementById(ID_DATOS)?.focus(), 0)

/**
 * Frames 12 a 14: «¿Requiere factura?», justo antes del método. `valor` nulo: falta elegir. Los datos que falten se agregan aquí mismo; los de un
 * titular nuevo viajan con su alta (`onDatosDelAlta`) y los de uno que ya existe se guardan en su ficha.
 */
export function FacturaDelCobro({ ref, valor, onElegir, datos, catalogo, titularId, onDatosDelAlta, supervisa }: {
  ref: Ref<HTMLDivElement>
  valor: boolean | null; onElegir: (si: boolean) => void
  datos: DatosFiscalesGuardados | null; catalogo: CatalogoFiscal
  titularId: string | undefined
  /** En el alta. */
  onDatosDelAlta: ((d: DatosFiscales) => void) | null
  supervisa: boolean
}) {
  const bajoMd = useBajoMd()
  const avisar = useAviso()
  const [abierto, setAbierto] = useState<'ver' | 'capturar' | null>(null)
  const cerrar = () => { setAbierto(null); enfocar() }
  const guardar = useGuardarDatosFiscales(titularId ?? '', () => { cerrar(); avisar('Datos de facturación guardados') })
  const capturar = () => { guardar.reset(); setAbierto('capturar') }
  // Los que ya están los corrige un supervisor o un administrador; los del alta todavía no se guardan.
  const puedeEditar = !!onDatosDelAlta || supervisa
  return (
    <Box sx={{ display: 'grid', gridTemplateColumns: 'minmax(0, 1fr)', gap: 2 }}>
      <Box sx={{ display: 'flex', gap: { xs: 1, md: 3 }, alignItems: { xs: 'stretch', md: 'center' }, flexDirection: { xs: 'column', md: 'row' } }}>
        <Typography variant="body2" id="factura-etiqueta" sx={{ fontWeight: 700 }}>¿Requiere factura?</Typography>
        <ToggleButtonGroup ref={ref} tabIndex={-1} exclusive size="small" color="primary" fullWidth={bajoMd} value={valor} aria-labelledby="factura-etiqueta" aria-describedby={valor === null ? 'factura-falta' : undefined}
          onChange={(_, v: boolean | null) => { if (v !== null) onElegir(v) }} sx={{ scrollMarginBottom: '200px' }}>
          {([[false, 'No'], [true, 'Sí']] as const).map(([v, texto]) => (
            <ToggleButton key={texto} value={v} sx={{ textTransform: 'none', height: { xs: 44, md: 36 }, minWidth: { md: 72 } }}>{texto}</ToggleButton>
          ))}
        </ToggleButtonGroup>
        {valor === null && <Typography variant="body2" id="factura-falta" sx={{ fontWeight: 600 }}>Falta elegir.</Typography>}
      </Box>
      {valor && (estanCompletos(datos) ? (
        <Box sx={{ bgcolor: '#EEF2F9', borderRadius: 1, px: 3, py: 2, display: 'flex', gap: 2, alignItems: { xs: 'flex-start', md: 'center' }, justifyContent: 'space-between', flexDirection: { xs: 'column', md: 'row' } }}>
          <Box sx={{ minWidth: 0, overflowWrap: 'anywhere' }}>
            <div><span style={{ fontFamily: "'Atkinson Hyperlegible Mono', monospace" }}>{datos.rfc}</span> · {datos.razonSocial}</div>
            <Box sx={{ color: 'text.secondary' }}>Correo: {datos.correo}</Box>
          </Box>
          <Button id={ID_DATOS} variant="text" onClick={() => setAbierto('ver')} sx={{ flexShrink: 0, minHeight: { xs: 44, md: 36 }, ml: { xs: -2, md: 0 } }}>Ver datos</Button>
        </Box>
      ) : (
        <Box role="group" aria-labelledby="factura-faltan" sx={{ border: 1, borderColor: 'error.main', borderRadius: 1, px: 3, py: 2, display: 'grid', gap: 2, justifyItems: { xs: 'stretch', md: 'start' } }}>
          <div>
            <Typography id="factura-faltan" color="error" sx={{ fontWeight: 700 }}>{datos ? 'Los datos de facturación están incompletos' : 'Faltan los datos de facturación'}</Typography>
            <div>{!datos || puedeEditar ? 'Sin ellos no se puede cobrar con factura.' : 'Los completa un supervisor o un administrador, en su ficha.'}</div>
          </div>
          {(!datos || puedeEditar) && <Button id={ID_DATOS} variant="outlined" onClick={capturar} sx={{ minHeight: { xs: 44, md: 36 } }}>{datos ? 'Completar datos' : 'Agregar datos'}</Button>}
        </Box>
      ))}
      {abierto === 'ver' && datos && <VerDatos datos={datos} catalogo={catalogo} onEditar={puedeEditar ? capturar : null} onCerrar={cerrar} />}
      {abierto === 'capturar' && (
        <DialogoFacturacion catalogo={catalogo} inicial={datos && paraEditar(datos)} guardando={guardar.isPending} error={guardar.error} onCerrar={cerrar}
          onGuardar={(d) => { if (onDatosDelAlta) { onDatosDelAlta(d); cerrar() } else if (!guardar.isPending) guardar.mutate(d) }} />
      )}
    </Box>
  )
}

function VerDatos({ datos, catalogo, onEditar, onCerrar }: { datos: DatosFiscalesGuardados; catalogo: CatalogoFiscal; onEditar: (() => void) | null; onCerrar: () => void }) {
  const id = useId()
  return (
    <Dialog open fullWidth fullScreen={useDialogoCompleto()} aria-labelledby={id} onClose={onCerrar} slotProps={{ paper: { sx: { maxWidth: { sm: 520 } } } }}>
      <TituloDeDialogo id={id} onCerrar={onCerrar}>Datos de facturación</TituloDeDialogo>
      <DialogContent><DatosEnPares datos={datos} catalogo={catalogo} /></DialogContent>
      <DialogActions sx={pieDeFormulario}>
        {onEditar && <Button variant="outlined" onClick={onEditar}>Editar</Button>}
        <Button variant="contained" autoFocus onClick={onCerrar}>Listo</Button>
      </DialogActions>
    </Dialog>
  )
}
