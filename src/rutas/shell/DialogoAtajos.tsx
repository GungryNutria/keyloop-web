import Box from '@mui/material/Box'
import Dialog from '@mui/material/Dialog'
import DialogContent from '@mui/material/DialogContent'
import DialogTitle from '@mui/material/DialogTitle'
import Typography from '@mui/material/Typography'
import { Tecla } from '../../componentes/Tecla'
import { ATAJOS, type GrupoAtajo } from '../../lib/atajos'

const TITULO: Record<GrupoAtajo, string> = {
  global: 'En cualquier pantalla',
  listas: 'Listas, resultados y formularios',
  cobro: 'En el cobro',
  confirmacion: 'En la confirmación del ticket',
}

const COLUMNAS: GrupoAtajo[][] = [
  ['global', 'listas'],
  ['cobro', 'confirmacion'],
]

// Captura 06: el mapa sale de la misma tabla que usa el teclado, así no se desalinean.
export function DialogoAtajos({ abierto, onCerrar }: { abierto: boolean; onCerrar: () => void }) {
  return (
    <Dialog open={abierto} onClose={onCerrar} maxWidth="md" fullWidth aria-labelledby="titulo-atajos">
      <DialogTitle id="titulo-atajos" sx={{ fontWeight: 700 }}>
        Atajos de teclado
      </DialogTitle>
      <DialogContent>
        <Typography sx={{ color: 'text.secondary', mb: 4 }}>
          Todo se puede hacer sin mouse. Cada atajo también aparece junto a su acción en pantalla.
        </Typography>
        <Box sx={{ display: 'grid', gridTemplateColumns: '1fr 1fr', columnGap: 8 }}>
          {COLUMNAS.map((grupos, i) => (
            <Box key={i}>
              {grupos.map((g) => (
                <Box key={g} component="section" sx={{ mb: 3 }}>
                  <Typography variant="subtitle2" component="h3" color="primary" sx={{ mb: 1 }}>
                    {TITULO[g]}
                  </Typography>
                  <Box component="dl" sx={{ m: 0 }}>
                    {ATAJOS.filter((a) => a.grupo === g).map((a) => (
                      <Box key={a.id} sx={{ display: 'flex', justifyContent: 'space-between', gap: 3, py: 1 }}>
                        <Typography component="dt" variant="body2" sx={{ fontSize: 15 }}>
                          {a.accion}
                        </Typography>
                        <Typography component="dd" variant="body2" sx={{ m: 0, display: 'flex', gap: 2, alignItems: 'center' }}>
                          {a.teclas.map((t, k) => (
                            <span key={t}>
                              {k > 0 && <span style={{ marginRight: 8 }}>o</span>}
                              <Tecla>{t}</Tecla>
                            </span>
                          ))}
                        </Typography>
                      </Box>
                    ))}
                  </Box>
                </Box>
              ))}
            </Box>
          ))}
        </Box>
        <Typography variant="body2" sx={{ color: 'text.secondary' }}>
          Los atajos de una letra (/ y ?) no actúan mientras se escribe en un campo. Esc cierra esta ventana.
        </Typography>
      </DialogContent>
    </Dialog>
  )
}
