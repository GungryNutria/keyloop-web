import Box from '@mui/material/Box'
import Checkbox from '@mui/material/Checkbox'
import FormControlLabel from '@mui/material/FormControlLabel'
import type { ReactNode } from 'react'
import { EnlaceAvisoPrivacidad, EnlaceEnOtraPestana } from '../aviso-privacidad/EnlaceAvisoPrivacidad'
import { RUTA_TERMINOS } from '../Shell'
import { AYUDA_TERMINOS, CasillaDocumento } from '../terminos/AceptarDocumentos'

// Las casillas al crear la cuenta, las mismas con código (spec 023, 025 y 021) y sin él (spec 031, maqueta 11). Una casilla obligatoria
// nueva se agrega aquí, en `obligatoriasMarcadas` y en `documentosAceptados` de `../api`.

export interface Casillas {
  /** Spec 023 (R-2): aceptación expresa del aviso de privacidad; sin ella no se crea la cuenta. */
  aviso: boolean
  /** Spec 025 (T-5): igual con los términos y condiciones; sin ellos la API no crea la cuenta (400). */
  terminos: boolean
  /** Spec 021: consentimiento explícito de WhatsApp; llega desmarcada y no bloquea el botón. */
  whatsapp: boolean
}

export const SIN_MARCAR: Casillas = { aviso: false, terminos: false, whatsapp: false }

export const obligatoriasMarcadas = (c: Casillas) => c.aviso && c.terminos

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

/** Spec 023 (maqueta 01): las obligatorias primero (aviso y términos), separadas de la contraseña por una línea; la de WhatsApp (021) debajo. */
export function CasillasDeLaCuenta({ valor, onCambio }: { valor: Casillas; onCambio: (c: Casillas) => void }) {
  return (
    <Box sx={{ display: 'grid', gap: 3, borderTop: 1, borderColor: 'hairline', pt: 4 }}>
      <Casilla id="ayuda-aviso" marcada={valor.aviso} onCambio={(aviso) => onCambio({ ...valor, aviso })} etiqueta={<>He leído y acepto el <EnlaceAvisoPrivacidad /></>}>
        {/* Aviso simplificado (Q6): responsable, finalidad principal y la liga al integral (en la etiqueta). */}
        <Box id="ayuda-aviso" sx={{ fontSize: 13, color: 'text.secondary', borderLeft: 3, borderColor: 'hairline', pl: 2.5, py: 0.5, mt: 1.5 }}>
          InnovAccess usa tu nombre, celular y pagos para darte acceso al portal y mostrarte lo que debes. El aviso completo explica tus derechos y cómo ejercerlos.
        </Box>
      </Casilla>
      <CasillaDocumento id="ayuda-terminos" marcada={valor.terminos} onCambio={(terminos) => onCambio({ ...valor, terminos })} ayuda={AYUDA_TERMINOS}
        etiqueta={<>Acepto los <EnlaceEnOtraPestana href={RUTA_TERMINOS}>términos y condiciones</EnlaceEnOtraPestana></>} />
      <Casilla id="ayuda-avisos" marcada={valor.whatsapp} onCambio={(whatsapp) => onCambio({ ...valor, whatsapp })} etiqueta="Acepto recibir notificaciones vía WhatsApp">
        <Box id="ayuda-avisos" sx={{ fontSize: 13, color: 'text.secondary' }}>Opcional. Todavía no enviamos avisos. Si aceptas, te escribiremos cuando empiecen. Lo quitas cuando quieras en Perfil.</Box>
      </Casilla>
    </Box>
  )
}
