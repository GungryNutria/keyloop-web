/* eslint-disable react-refresh/only-export-components */
// Maqueta de la SPEC 050 (F2), paso 5 «Firmas» del alta, con las piezas reales de `rutas/firmas` y `rutas/documentos`.
// No es código de la app: el frontend implementa lo que dice spec/050-paso-firmas.md.
import Box from '@mui/material/Box'
import Button from '@mui/material/Button'
import Typography from '@mui/material/Typography'
import { useState } from 'react'
import { AvisoDeError, FALTA, TOCA } from '/src/rutas/documentos/piezas'
import { DatosPorConfirmar } from '/src/rutas/firmas/DatosImpresos'
import { EnCelular } from '/src/rutas/firmas/EnCelular'
import { ListaDeFirmas } from '/src/rutas/firmas/ListaDeFirmas'
import { enLista, FIRMA } from '/src/rutas/firmas/textos'
import { formatoFechaHora } from '/src/lib/formato'
import { TIPO_TITULAR } from '/src/rutas/titular/datos'
import { cobranza } from '/src/tema/tokens'

/** Los tipos que firman (`firmaDocumentos` de keyloop-api). */
export const FIRMAN = ['residente', 'proveedor', 'escolar']
export const HORAS = () => window.MAQUETA?.horas ?? 24

/** Lo que dice junto a Siguiente; `null` si ya se puede. */
export function bloqueoDeFirmas(d, caido) {
  if (caido) return 'No se puede seguir: las firmas no se pueden guardar ahora.'
  const faltan = d?.firmasPendientes.map((p) => FIRMA[p.clase].el) ?? []
  return faltan.length ? `Para seguir, falta firmar ${enLista(faltan)}.` : null
}

export function PasoFirmas({ altaId, tipo, tenencia, nombre, atendio, rol, d, zona, caido, onLista, onReleer, onCorregir }) {
  const [enCelular, setEnCelular] = useState(false)
  const [abiertoCon, setAbiertoCon] = useState(null)
  const faltan = d.firmasPendientes.length
  const firmable = d.firmasPendientes.find((p) => p.faltanDatos.length === 0)?.clase
  return (
    <>
      <Box role="status" sx={{ mt: -2 }}>
        {TIPO_TITULAR[tipo]}{tenencia ? `, ${tenencia}` : ''} · {faltan > 0
          ? <Box component="span" sx={FALTA}>{faltan === 1 ? 'Falta 1' : `Faltan ${faltan}`}</Box>
          : <Box component="span" sx={{ color: cobranza.ok.ink, fontWeight: 600 }}>Completas</Box>}
      </Box>
      <Typography color="text.secondary">Obligatorias para dar de alta. Pasan a su ficha al confirmar el alta; si no se termina, se borran solas en {HORAS()} horas.</Typography>
      {caido && (
        <AvisoDeError titulo="Las firmas no se pueden guardar ahora." accion={<Button variant="outlined" sx={TOCA}>Reintentar</Button>}>
          Sin ellas no se puede dar de alta. Lo que ya se firmó no se pierde. Intenta en unos minutos; si sigue igual, avisa a un administrador.
        </AvisoDeError>
      )}
      <Box sx={{ mx: -4, borderBottom: 1, borderColor: 'hairline' }}>
        {firmable && !caido && (
          <Box sx={{ borderTop: 1, borderColor: 'hairline', px: 4, py: 3, display: 'grid', gridTemplateColumns: 'minmax(0, 1fr)', gap: 3 }}>
            <DatosPorConfirmar titularId={altaId} clase={firmable} titulo="Confirma estos datos con la persona: salen impresos." onCorregir={onCorregir} />
            <Box sx={{ display: 'flex', flexDirection: { xs: 'column', sm: 'row' }, justifyContent: 'space-between', alignItems: { xs: 'stretch', sm: 'center' }, gap: 2 }}>
              <Box sx={{ color: 'text.secondary' }}>
                <div>Firma aquí, o todo junto en su celular. En papel: abre el documento y toca «Firmar en papel».</div>
                {d.enlaceFirma && <Box sx={{ color: 'text.primary' }}>Hay un código que sirve hasta las {formatoFechaHora(d.enlaceFirma.venceEn, zona).split(', ')[1]}. Lo que firme en su celular aparece aquí.</Box>}
              </Box>
              <Button id="firmar-en-celular" variant="outlined" onClick={() => { setAbiertoCon(firmable); setEnCelular(true) }} sx={{ ...TOCA, flexShrink: 0 }}>Firmar en su celular</Button>
            </Box>
          </Box>
        )}
        <Box sx={caido ? { '& button': { pointerEvents: 'none', opacity: 0.45 } } : {}}>
          <ListaDeFirmas titularId={altaId} tipo={tipo} nombre={nombre} atendio={atendio} d={d} rol={rol} zona={zona} activo enFicha={false} onLista={onLista} onReleer={onReleer} />
        </Box>
      </Box>
      {enCelular && abiertoCon && <EnCelular titularId={altaId} clase={abiertoCon} d={d} onLista={onLista} onReleer={onReleer} onCerrar={() => setEnCelular(false)} />}
    </>
  )
}

/** En el Resumen: lo que ya se firmó. */
export function FilaFirmas({ d }) {
  const xs = d?.firmas.filter((f) => f.alCorriente) ?? []
  if (xs.length === 0) return null
  return (
    <Box sx={{ display: 'flex', gap: 1.5, flexWrap: 'wrap' }}>
      <Typography component="dt" color="text.secondary">Firmas</Typography>
      <Box component="dd" sx={{ m: 0 }}>{Object.keys(FIRMA).filter((c) => xs.some((f) => f.clase === c)).map((c) => FIRMA[c].corto).join(' · ')}</Box>
    </Box>
  )
}

/** 422 con firmas pendientes: `faltan` trae además `firmas`. */
export const queFirmaFalta = (faltan) => (faltan.length === 0 && faltan.firmas?.length ? `falta firmar ${enLista(faltan.firmas.map((f) => FIRMA[f.clase].el))}. Vuelve a Firmas.` : null)
