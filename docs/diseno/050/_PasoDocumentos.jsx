/* eslint-disable react-refresh/only-export-components */
// Maqueta de la SPEC 050 (F1), paso 4 «Documentos» del alta, con las piezas de `rutas/documentos`. Los estados llegan de `_capturar.mjs` (window.MAQUETA.docs).
// No es código de la app: el frontend implementa lo que dice spec/050-paso-documentos.md.
import InfoIcon from '@mui/icons-material/InfoOutlined'
import Box from '@mui/material/Box'
import Button from '@mui/material/Button'
import Typography from '@mui/material/Typography'
import { useNavigate } from 'react-router-dom'
import { ErrorDeApi } from '/src/api/errores'
import { Avance, AvisoDeError, FALTA, TOCA } from '/src/rutas/documentos/piezas'
import { Accion, Reemplazar, Renglon } from '/src/rutas/documentos/Renglon'
import { DOCUMENTO, falloDeSubida, tituloDelFallo } from '/src/rutas/documentos/textos'
import { cobranza } from '/src/tema/tokens'

const M = () => window.MAQUETA?.docs ?? { filas: [] }
const LISTO = new Set(['listo', 'sobra'])
const lista = (xs) => (xs.length <= 1 ? xs.join('') : `${xs.slice(0, -1).join(', ')} y ${xs.at(-1)}`)
const nombreCorto = { ine: 'la INE', comprobante_domicilio: 'el comprobante', contrato_arrendamiento: 'el contrato' }

/** Lo que dice junto a Siguiente cuando no se puede seguir; `null` si ya se puede. */
export function motivoDeBloqueo() {
  const m = M()
  if (m.caido) return 'No se puede seguir: los documentos no se pueden guardar ahora.'
  const faltan = m.filas.filter((f) => !LISTO.has(f.estado)).map((f) => nombreCorto[f.clase])
  return faltan.length ? `Para seguir, sube ${lista(faltan)}.` : null
}

const SUBIDO = (f) => `${f.paginas ? `${f.paginas} ${f.paginas === 1 ? 'foto' : 'fotos'}` : 'PDF'} · ${f.hora}`

function Fila({ f, ocupado, caido }) {
  const t = DOCUMENTO[f.clase]
  const comun = { enFicha: false, apagado: ocupado || caido }
  if (f.estado === 'sobra') {
    return (
      <Box role="group" aria-label={t.titulo} sx={{ borderTop: 1, borderColor: 'hairline', px: 4, py: 3, display: 'flex', gap: 2 }}>
        <InfoIcon aria-hidden="true" sx={{ color: 'text.secondary', fontSize: 22, flexShrink: 0 }} />
        <Box sx={{ minWidth: 0 }}>
          <Box sx={{ color: 'text.secondary' }}><strong>{t.titulo}</strong> · Ya no se pide</Box>
          <Box sx={{ color: 'text.secondary' }}>Ahora es propietario. No pasa a su ficha y se borra solo.</Box>
        </Box>
      </Box>
    )
  }
  const subir = (
    <>
      <Accion {...comun} onClick={() => {}}>Tomar fotos</Accion>
      <Accion {...comun} onClick={() => {}}>Subir PDF</Accion>
    </>
  )
  const listo = f.estado === 'listo'
  const fallo = f.estado === 'error' ? falloDeSubida(new ErrorDeApi(0, { codigo: 'SIN_RED', mensaje: '' }), 'pdf')
    : f.estado === 'ocupado' ? falloDeSubida(new ErrorDeApi(429, { codigo: 'SUBIDAS_OCUPADAS', mensaje: '' }), 'pdf') : null
  return (
    <Renglon nombre={t.titulo} idFoco={`documento-${f.clase}`} titulo={t.titulo} listo={listo} falta={!listo && f.estado !== 'vencido'} enFicha={false}
      nota={f.estado === 'vencido' ? 'Venció' : undefined}
      detalle={listo ? SUBIDO(f) : f.estado === 'vencido' ? 'Lo subido se guarda 24 horas y se borró. Súbelo otra vez.' : t.ayuda}
      acciones={listo ? <Reemplazar que={t.el} enFicha={false} apagado={ocupado || caido} onElegir={() => {}} /> : subir}>
      {f.estado === 'subiendo' && <Avance que={t.el} parte={0.62} onCancelar={() => {}} />}
      {fallo && <AvisoDeError titulo={tituloDelFallo(fallo, t.el)} accion={<Button variant="outlined" sx={TOCA}>Reintentar</Button>}>{fallo.texto}</AvisoDeError>}
    </Renglon>
  )
}

/** Paso 4 del alta de un residente: lo que se le pide, en la misma lista que `/titular/:id/documentos`, sin abrir ni «Terminar después». */
export function PasoDocumentos({ tenencia }) {
  const m = M()
  const ocupado = m.filas.some((f) => f.estado === 'subiendo')
  const faltan = m.filas.filter((f) => !LISTO.has(f.estado)).length
  return (
    <>
      <Box role="status" sx={{ mt: -2 }}>
        Residente, {tenencia === 'inquilino' ? 'inquilino' : 'propietario'} · {faltan > 0
          ? <Box component="span" sx={FALTA}>{faltan === 1 ? 'Falta 1' : `Faltan ${faltan}`}</Box>
          : <Box component="span" sx={{ color: cobranza.ok.ink, fontWeight: 600 }}>Completos</Box>}
      </Box>
      <Typography color="text.secondary">Obligatorios para dar de alta a un residente. Pasan a su ficha al confirmar el alta; si no se termina, se borran solos en 24 horas.</Typography>
      {m.caido && (
        <AvisoDeError titulo="Los documentos no se pueden guardar ahora." accion={<Button variant="outlined" sx={TOCA}>Reintentar</Button>}>
          Sin ellos no se puede dar de alta a un residente. Lo que ya subiste no se pierde. Intenta en unos minutos; si sigue igual, avisa a un administrador.
        </AvisoDeError>
      )}
      <Box sx={{ mx: -4, borderBottom: 1, borderColor: 'hairline' }}>
        {m.filas.map((f) => <Fila key={f.clase} f={f} ocupado={ocupado} caido={m.caido} />)}
      </Box>
    </>
  )
}

/** En el Resumen: lo que ya se subió, para que se vea que sigue ahí al volver del cobro. */
export function FilaDocumentos() {
  const subidos = M().filas.filter((f) => f.estado === 'listo').map((f) => DOCUMENTO[f.clase].titulo)
  return (
    <Box sx={{ display: 'flex', gap: 1.5, flexWrap: 'wrap' }}>
      <Typography component="dt" color="text.secondary">Documentos</Typography>
      <Box component="dd" sx={{ m: 0 }}>{subidos.join(' · ')}</Box>
    </Box>
  )
}

export const TEXTO_REQUERIDOS = (faltan) => `No se guardó el alta y no se cobró nada: falta ${lista(faltan.map((c) => nombreCorto[c]))}. Lo subido se guarda 24 horas. Vuelve a Documentos para subirlo.`

/** 422 DOCUMENTOS_REQUERIDOS: lleva al paso 4 con lo capturado. */
export function VolverADocumentos({ compacto }) {
  const navegar = useNavigate()
  return <Button variant={compacto ? 'outlined' : 'contained'} fullWidth={!compacto} onClick={() => navegar('/alta')} sx={{ ...TOCA, mt: compacto ? 0 : 2, mb: compacto ? 2 : 0 }}>Volver a Documentos</Button>
}

/** Alta sin TAG (Guardar): el mismo 422 en el Resumen. */
export function RechazoDocs() {
  return (
    <AvisoDeError titulo="No se guardó el alta." accion={<Button variant="outlined" sx={TOCA}>Volver a Documentos</Button>}>
      {TEXTO_REQUERIDOS(window.MAQUETA.rechazo).replace('No se guardó el alta y no se cobró nada: f', 'F')}
    </AvisoDeError>
  )
}
