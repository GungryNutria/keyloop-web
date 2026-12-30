/* eslint-disable react-refresh/only-export-components */
// Maqueta de lo que ve la caja en el pre-registro (SPEC 051, E3a). El estado llega de `_capturar.mjs` (window.MAQUETA.pre). No es código de la app.
import RadioButtonUncheckedIcon from '@mui/icons-material/RadioButtonUnchecked'
import Box from '@mui/material/Box'
import Button from '@mui/material/Button'
import Dialog from '@mui/material/Dialog'
import DialogActions from '@mui/material/DialogActions'
import DialogContent from '@mui/material/DialogContent'
import ToggleButton from '@mui/material/ToggleButton'
import ToggleButtonGroup from '@mui/material/ToggleButtonGroup'
import Typography from '@mui/material/Typography'
import { useState } from 'react'
import { Campo } from '/src/componentes/Campo'
import { Panel } from '/src/componentes/Panel'
import { Ruta } from '/src/componentes/Ruta'
import { Tecla } from '/src/componentes/Tecla'
import { pieDeFormulario, TituloDeDialogo, useDialogoCompleto } from '/src/componentes/TituloDeDialogo'
import { useBajoSm } from '/src/lib/medidas'
import { CrearUnidad, SelectorUnidad } from '/src/rutas/alta/Unidad'
import { AvisoDeError, FALTA, IconoDeEstado, TOCA } from '/src/rutas/documentos/piezas'
import { Qr } from '/src/rutas/firmas/EnCelular'
import { TIPO_TITULAR } from '/src/rutas/titular/datos'
import { cobranza, colores, fuentes } from '/src/tema/tokens'

const P = () => window.MAQUETA?.pre ?? {}
const HASTA = '31 dic 2026, 11:40'

export function QuienLlena({ modo, onModo }) {
  const bajoSm = useBajoSm()
  return (
    <Box>
      <Typography variant="subtitle2" id="alta-quien" sx={{ mb: 1 }}>Quién llena los datos</Typography>
      <ToggleButtonGroup exclusive size="small" color="primary" value={modo} aria-labelledby="alta-quien" fullWidth={bajoSm} onChange={(_, v) => v && onModo(v)}>
        {[['caja', 'Por caja'], ['residente', 'Por el residente']].map(([v, t]) => <ToggleButton key={v} value={v} sx={{ textTransform: 'none', height: { xs: 44, md: 36 }, px: 3 }}>{t}</ToggleButton>)}
      </ToggleButtonGroup>
      {modo === 'residente' && <Typography color="text.secondary" sx={{ mt: 1 }}>Llena todo en su celular con un QR. Aquí solo eliges el tipo y la unidad.</Typography>}
    </Box>
  )
}

export function PreRegistro({ onModo }) {
  const p = P()
  const bajoSm = useBajoSm()
  const [tipo, setTipo] = useState(p.tipo ?? 'residente')
  const [unidad, setUnidad] = useState(p.unidad ?? null)
  const creado = !!p.vista
  const encabezado = (
    <Box sx={{ mb: 3 }}>
      <Ruta tramos={[{ etiqueta: 'Caja', a: '/' }, { etiqueta: 'Alta de titular' }]} />
      <Typography variant="h1" component="h1">Alta de titular</Typography>
      <Typography role="status" variant="subtitle2">Pre-registro · Lo llena en su celular</Typography>
    </Box>
  )
  if (creado) return <Box sx={{ maxWidth: 1000 }}>{encabezado}<Creado tipo={tipo} unidad={unidad} /></Box>
  return (
    <Box sx={{ maxWidth: 1000 }}>
      {encabezado}
      <Box sx={{ display: 'grid', gridTemplateColumns: tipo === 'residente' ? { xs: 'minmax(0, 1fr)', md: 'minmax(0, 1.5fr) minmax(0, 1fr)' } : 'minmax(0, 1fr)', gap: 4, alignItems: 'start' }}>
        <Panel>
          <Box sx={{ display: 'grid', gap: 3 }}>
            <QuienLlena modo="residente" onModo={onModo} />
            <Box>
              <Typography variant="subtitle2" id="pre-tipo" sx={{ mb: 1 }}>Tipo de titular</Typography>
              <ToggleButtonGroup exclusive size="small" color="primary" value={tipo} aria-labelledby="pre-tipo" orientation={bajoSm ? 'vertical' : 'horizontal'} fullWidth={bajoSm} onChange={(_, v) => v && setTipo(v)}>
                {['residente', 'proveedor', 'escolar'].map((t) => <ToggleButton key={t} value={t} sx={{ textTransform: 'none', height: { xs: 44, md: 36 }, px: 3 }}>{TIPO_TITULAR[t]}</ToggleButton>)}
              </ToggleButtonGroup>
            </Box>
            {tipo === 'residente' && <SelectorUnidad elegida={unidad} onElegir={setUnidad} error={p.sinUnidad ? 'Elige la unidad o crea una.' : undefined} />}
            {p.error && <AvisoDeError titulo="No se pudo crear el pre-registro.">No se pudo conectar. Reintenta.</AvisoDeError>}
            <Box sx={{ display: 'flex', flexDirection: { xs: 'column-reverse', sm: 'row' }, justifyContent: 'space-between', gap: 3 }}>
              <Button variant="text" sx={TOCA}>Ya terminó: retomar con su código</Button>
              <Box sx={{ display: 'flex', gap: 3, '& .MuiButton-root': { ...TOCA, flex: { xs: 1, sm: 'none' } } }}><Button variant="outlined">Cancelar</Button><Button variant="contained">Crear QR</Button></Box>
            </Box>
          </Box>
        </Panel>
        {tipo === 'residente' && <CrearUnidad onCreada={setUnidad} />}
      </Box>
    </Box>
  )
}

function Creado({ tipo, unidad }) {
  const p = P()
  const terminado = p.vista === 'terminado'
  return (
    <>
      <Panel>
        <Box sx={{ display: 'grid', gridTemplateColumns: 'minmax(0, 1fr)', gap: 4 }}>
          <Box>
            <Typography variant="h2" component="h2" sx={{ fontSize: 17, fontWeight: 700 }}>{terminado ? 'Ya terminó' : 'Que escanee este QR'}</Typography>
            <div>{TIPO_TITULAR[tipo]}{unidad ? ` · ${unidad.clave}` : ''} · Sirve hasta el {HASTA}</div>
          </Box>
          {terminado ? <Box role="status" sx={{ display: 'flex', alignItems: 'center', gap: 1, fontWeight: 600, color: cobranza.ok.ink }}><IconoDeEstado listo />Pídele su código de 6 dígitos para seguir con los TAGs y el cobro.</Box> : (
            <Box sx={{ display: 'grid', gridTemplateColumns: { xs: 'minmax(0, 1fr)', sm: '258px minmax(0, 1fr)' }, gap: 5, justifyItems: { xs: 'center', sm: 'stretch' }, alignItems: 'center' }}>
              <Qr texto="https://ejemplo.invalid/registro#inventado-Ab_9Ab_9Ab_9Ab_9Ab_9Ab_9Ab_9Ab" />
              <Box sx={{ width: '100%', display: 'grid', gap: 3 }}>
                <Box component="ol" sx={{ m: 0, pl: 5, display: 'grid', gap: 2 }}>
                  <li>Pídele que abra la cámara de su celular y apunte aquí.</li>
                  <li>En su celular {tipo === 'residente' ? 'llena sus datos, sube sus documentos y firma' : 'llena sus datos y firma'}.</li>
                  <li>Al terminar ve un código de 6 dígitos. Con él se retoma en cualquier caja.</li>
                </Box>
                <Box role="status" sx={{ display: 'flex', alignItems: 'center', gap: 1, ...FALTA }}><RadioButtonUncheckedIcon aria-hidden="true" sx={{ fontSize: 22 }} />{p.vista === 'abierto' ? 'Ya lo abrió en su celular. Falta que termine.' : 'Todavía no lo abre.'}</Box>
                <Box sx={{ color: 'text.secondary' }}>Al salir de esta pantalla el QR ya no se puede volver a ver. Si ya lo escaneó, puede seguir.</Box>
              </Box>
            </Box>
          )}
          {p.correo !== undefined && !terminado && <PorCorreo {...p.correo} />}
          <Box sx={{ display: 'flex', flexDirection: { xs: 'column-reverse', sm: 'row' }, gap: 3, '& .MuiButton-root': TOCA }}>
            <Button variant="outlined" color="error" sx={{ mr: { sm: 'auto' } }}>Cancelar pre-registro</Button>
            {!terminado && <Button variant="outlined">QR nuevo</Button>}
            {terminado ? <><Button variant="outlined">Volver a Caja</Button><Button variant="contained">Retomar pre-registro</Button></> : <Button variant="contained">Volver a Caja</Button>}
          </Box>
        </Box>
      </Panel>
      {p.confirmar && (
        <Dialog open aria-labelledby="confirmar">
          <TituloDeDialogo id="confirmar" onCerrar={() => {}}>{p.confirmar === 'cancelar' ? '¿Cancelar el pre-registro?' : '¿Crear un QR nuevo?'}</TituloDeDialogo>
          <DialogContent>{p.confirmar === 'cancelar' ? 'El enlace deja de servir y se borra lo que ya llenó.' : 'El enlace de antes deja de servir. Lo que ya llenó se conserva: sigue con el nuevo.'}</DialogContent>
          <DialogActions sx={{ ...pieDeFormulario, '& .MuiButton-root': TOCA }}>
            {p.confirmar === 'cancelar' ? <><Button variant="outlined" color="error">Sí, cancelar</Button><Button variant="contained">Dejarlo</Button></> : <><Button variant="outlined">Volver</Button><Button variant="contained">Crear QR nuevo</Button></>}
          </DialogActions>
        </Dialog>
      )}
    </>
  )
}

/** Entrega 4 (SCRUM-61): aparte. En la E3 esta sección no se pinta. */
function PorCorreo({ valor = '', enviado, error }) {
  const [v, setV] = useState(valor)
  return (
    <Box component="section" aria-labelledby="por-correo" sx={{ mx: -4, px: 4, py: 3, borderTop: 1, borderBottom: 1, borderColor: 'hairline', display: 'grid', gap: 2 }}>
      <Typography id="por-correo" component="h3" sx={{ fontSize: 16, fontWeight: 700 }}>O envíalo por correo</Typography>
      <Box sx={{ display: 'grid', gridTemplateColumns: { xs: 'minmax(0, 1fr)', sm: 'minmax(0, 1fr) auto' }, gap: 2, alignItems: 'end' }}>
        <Campo etiqueta="Correo del residente" type="email" value={v} onChange={(e) => setV(e.target.value)} placeholder="nombre@correo.example" />
        <Button variant="outlined" sx={TOCA}>{enviado ? 'Enviar otra vez' : 'Enviar enlace'}</Button>
      </Box>
      {enviado && <Box role="status" sx={{ display: 'flex', alignItems: 'center', gap: 1, fontWeight: 600, color: cobranza.ok.ink }}><IconoDeEstado listo />Enviado a {valor}, 11:42. Si no le llega, que revise su correo no deseado.</Box>}
      {error && <AvisoDeError titulo="No se envió el correo.">Revisa que esté bien escrito y reintenta, o usa el QR.</AvisoDeError>}
    </Box>
  )
}

export function BotonRetomar() {
  const r = P().retomar
  const [abierto, setAbierto] = useState(!!r)
  return (
    <>
      <Button variant="text" onClick={() => setAbierto(true)} sx={{ mt: 2 }}>Retomar pre-registro</Button>
      {abierto && <Retomar {...r} onCerrar={() => setAbierto(false)} />}
    </>
  )
}
function Retomar({ codigo = '', error, tomado, espera, onCerrar }) {
  const [v, setV] = useState(codigo)
  const completo = v.replace(/\D/g, '').length === 6
  return (
    <Dialog open fullWidth fullScreen={useDialogoCompleto()} aria-labelledby="retomar" onClose={onCerrar} slotProps={{ paper: { sx: { maxWidth: { sm: 480 } } } }}>
      <TituloDeDialogo id="retomar" onCerrar={onCerrar}>Retomar pre-registro</TituloDeDialogo>
      <DialogContent sx={{ display: 'grid', gridTemplateColumns: 'minmax(0, 1fr)', gap: 3, alignContent: 'start' }}>
        <Campo etiqueta="Código de 6 dígitos" id="codigo" value={v} onChange={(e) => setV(e.target.value.replace(/[^\d ]/g, '').slice(0, 7))} disabled={!!espera} error={!!error} helperText={error ?? 'Está en su celular, al terminar.'}
          slotProps={{ htmlInput: { inputMode: 'numeric', autoComplete: 'off', style: { fontFamily: fuentes.mono, fontSize: 24, letterSpacing: 3 } } }} />
        {espera && <AvisoDeError titulo="Demasiados intentos.">Espera {espera} minutos y vuelve a intentar.</AvisoDeError>}
        {tomado && <Box role="alert" sx={{ borderLeft: 4, borderColor: cobranza.avisar.ink, bgcolor: cobranza.avisar.bg, borderRadius: 1, px: 3, py: 2 }}><strong>Lo está atendiendo caja.sur desde las 11:32.</strong><div>Si lo tomas aquí, esa caja ya no podrá guardarlo.</div></Box>}
      </DialogContent>
      <DialogActions sx={{ ...pieDeFormulario, '& .MuiButton-root': TOCA }}>
        <Button variant="outlined" onClick={onCerrar}>Cerrar</Button>
        <Button variant="contained" disabled={!completo || !!espera}>{tomado ? 'Tomarlo aquí' : 'Retomar'}</Button>
      </DialogActions>
    </Dialog>
  )
}

/** Arriba del panel en los pasos de un pre-registro retomado. */
export const DelPreRegistro = ({ unidad }) => (P().retomado ? (
  <Box role="note" sx={{ borderLeft: 4, borderColor: colores.primary, bgcolor: 'background.paper', borderRadius: 1, px: 3, py: 2, mb: 3 }}>
    <strong>Pre-registro{unidad ? ` de ${unidad.clave}` : ''}, llenado en su celular.</strong> Revisa sus datos en Titular y Vehículos. Ahí también van la nota y la factura.
  </Box>
) : null)
export { Tecla }
