import Box from '@mui/material/Box'
import Checkbox from '@mui/material/Checkbox'
import FormControlLabel from '@mui/material/FormControlLabel'
import type { ReactNode } from 'react'
import { EnlaceAvisoPrivacidad } from '../aviso-privacidad/EnlaceAvisoPrivacidad'

// Las casillas al crear la cuenta, las mismas con código (spec 023 y 021) y sin él (spec 031). Una casilla obligatoria nueva (los
// términos de la spec 025, entre el aviso y WhatsApp) se agrega aquí, en `obligatoriasMarcadas` y en `documentosAceptados` de `../api`.

export interface Casillas {
  /** Spec 023 (R-2): aceptación expresa del aviso de privacidad; sin ella no se crea la cuenta. */
  aviso: boolean
  /** Spec 021: consentimiento explícito de WhatsApp; llega desmarcada y no bloquea el botón. */
  whatsapp: boolean
}

export const SIN_MARCAR: Casillas = { aviso: false, whatsapp: false }

export const obligatoriasMarcadas = (c: Casillas) => c.aviso

function Casilla({ id, marcada, onCambio, etiqueta, children }: { id: string; marcada: boolean; onCambio: (v: boolean) => void; etiqueta: ReactNode; children: ReactNode }) {
  return (
    <FormControlLabel
      sx={{ m: 0, alignItems: 'flex-start', gap: 1 }}
      control={<Checkbox checked={marcada} onChange={(e) => onCambio(e.target.checked)} sx={{ mt: '-11px', minWidth: 44, minHeight: 44 }} slotProps={{ input: { 'aria-describedby': id } }} />}
      label={
        <Box>
          <Box sx={{ fontWeight: 600 }}>{etiqueta}</Box>
          {children}
        </Box>
      }
    />
  )
}

/** Spec 023 (maqueta 01): la obligatoria primero, separada de la contraseña por una línea; la de WhatsApp (021) debajo. */
export function CasillasDeLaCuenta({ valor, onCambio, ayudaWhatsapp }: { valor: Casillas; onCambio: (c: Casillas) => void; ayudaWhatsapp: string }) {
  return (
    <Box sx={{ display: 'grid', gap: 3, borderTop: 1, borderColor: 'hairline', pt: 4 }}>
      <Casilla id="ayuda-aviso" marcada={valor.aviso} onCambio={(aviso) => onCambio({ ...valor, aviso })} etiqueta={<>He leído y acepto el <EnlaceAvisoPrivacidad /></>}>
        {/* Aviso simplificado (Q6): responsable, finalidad principal y la liga al integral (en la etiqueta). */}
        <Box id="ayuda-aviso" sx={{ fontSize: 13, color: 'text.secondary', borderLeft: 3, borderColor: 'hairline', pl: 2.5, py: 0.5, mt: 1.5 }}>
          InnovAccess usa tu nombre, celular y pagos para darte acceso al portal y mostrarte lo que debes. El aviso completo explica tus derechos y cómo ejercerlos.
        </Box>
      </Casilla>
      <Casilla id="ayuda-avisos" marcada={valor.whatsapp} onCambio={(whatsapp) => onCambio({ ...valor, whatsapp })} etiqueta="Acepto recibir notificaciones vía WhatsApp">
        <Box id="ayuda-avisos" sx={{ fontSize: 13, color: 'text.secondary' }}>{ayudaWhatsapp}</Box>
      </Casilla>
    </Box>
  )
}
