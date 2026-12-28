import Button from '@mui/material/Button'
import Dialog from '@mui/material/Dialog'
import DialogActions from '@mui/material/DialogActions'
import DialogContent from '@mui/material/DialogContent'
import DialogTitle from '@mui/material/DialogTitle'
import Typography from '@mui/material/Typography'
import { api } from '../../api/cliente'
import { BotonDirecto, ErrorDeAccion } from '../../componentes/AccionDirecta'
import { useAviso } from '../../componentes/Avisos'
import { useAccionDirecta } from '../../lib/accionDirecta'
import { exigir } from '../../sesion/sesion'
import { mensajeDe } from '../configuracion/datos'
import { leerBloques, useReleerInventario } from './datos'
import { PIE_DE_DIALOGO } from './piezas'
import { miles, nTags, type Bloque } from './textos'

/** Quitar un bloque o el inventario base: solo los que siguen Libres y nadie ha tenido. */
export function Deshacer({ b, onCerrar, onHecho }: { b: Bloque; onCerrar: () => void; onHecho: () => void }) {
  const avisar = useAviso()
  const releerInventario = useReleerInventario()
  const { enviar, enviando, enDuda, error } = useAccionDirecta<undefined, number>({
    enviar: async () => (await exigir(api.POST('/api/v1/inventario/bloques/{id}/deshacer', { params: { path: { id: b.id } } }))).quitados,
    releer: async () => { const x = (await leerBloques()).items.find((y) => y.id === b.id); return x?.deshechoEn && x.porQuitar === 0 ? x.quitados : null },
    yaHecha: ['BLOQUE_SIN_LIBRES'],
    alTerminar: (n) => { avisar(`Se ${n === 1 ? 'quitó' : 'quitaron'} ${nTags(n)}.`); void releerInventario(); onHecho() },
    alFallar: () => void releerInventario(),
  })
  const cerrar = () => { if (!enviando) onCerrar() }
  const uno = b.porQuitar === 1
  const base = b.tipo === 'base'
  return (
    <Dialog open onClose={cerrar} maxWidth="xs" fullWidth aria-labelledby="deshacer-titulo">
      <DialogTitle id="deshacer-titulo" sx={{ fontWeight: 700 }}>{base ? 'Deshacer el inventario base' : `Deshacer el bloque ${b.primero} a ${b.ultimo}`}</DialogTitle>
      <DialogContent sx={{ display: 'grid', gap: 2 }}>
        <Typography><strong>Se {uno ? 'quita' : 'quitan'} {nTags(b.porQuitar)} {uno ? 'libre' : 'libres'}.</strong> Ya no se {uno ? 'podrá' : 'podrán'} vender.</Typography>
        {b.seQuedan > 0 && <Typography><strong>{miles(b.seQuedan)} se {b.seQuedan === 1 ? 'queda' : 'quedan'} en el inventario:</strong> ya se {b.seQuedan === 1 ? 'entregó o está bloqueado' : 'entregaron o están bloqueados'}.</Typography>}
        {b.pasados > 0 && <Typography><strong>{miles(b.pasados)} también se {b.pasados === 1 ? 'queda' : 'quedan'}:</strong> ya {b.pasados === 1 ? 'es' : 'son'} de un paquete que se agregó después.</Typography>}
        {!!error && <ErrorDeAccion error={error} titulo={base ? 'No se deshizo el inventario base.' : 'No se deshizo el bloque.'} detalle={mensajeDe(error)} noSeRepite="No se deshará dos veces." />}
      </DialogContent>
      <DialogActions sx={PIE_DE_DIALOGO}>
        <Button variant="outlined" autoFocus onClick={cerrar} disabled={enviando}>Volver</Button>
        <BotonDirecto color="error" enviando={enviando} textoEnviando="Deshaciendo…" enDuda={enDuda} onClick={() => enviar(undefined)}>{base ? 'Deshacer inventario base' : 'Deshacer bloque'}</BotonDirecto>
      </DialogActions>
    </Dialog>
  )
}
