/* eslint-disable react-refresh/only-export-components */
// Maqueta de la página pública del pre-registro (SPEC 051, E3b), con las piezas reales de la app. El estado llega de `_capturar.mjs`
// (window.MAQUETA). No es código de la app: el frontend implementa lo que dice spec/051-pre-registro.md.
import '@fontsource/atkinson-hyperlegible-next/400.css'
import '@fontsource/atkinson-hyperlegible-next/600.css'
import '@fontsource/atkinson-hyperlegible-next/700.css'
import '@fontsource/atkinson-hyperlegible-mono/600.css'
import CheckCircleIcon from '@mui/icons-material/CheckCircleOutlined'
import ErrorIcon from '@mui/icons-material/Error'
import Box from '@mui/material/Box'
import Button from '@mui/material/Button'
import CssBaseline from '@mui/material/CssBaseline'
import Dialog from '@mui/material/Dialog'
import DialogActions from '@mui/material/DialogActions'
import DialogContent from '@mui/material/DialogContent'
import Link from '@mui/material/Link'
import MenuItem from '@mui/material/MenuItem'
import ToggleButton from '@mui/material/ToggleButton'
import ToggleButtonGroup from '@mui/material/ToggleButtonGroup'
import Typography from '@mui/material/Typography'
import { ThemeProvider } from '@mui/material/styles'
import { useState } from 'react'
import { createRoot } from 'react-dom/client'
import { Campo } from '/src/componentes/Campo'
import { CampoPlacas } from '/src/componentes/CampoPlacas'
import { CampoTelefono } from '/src/componentes/CampoTelefono'
import { pieDeFormulario, TituloDeDialogo } from '/src/componentes/TituloDeDialogo'
import { ErrorDeApi } from '/src/api/errores'
import { CampoRelacion } from '/src/rutas/alta/CampoRelacion'
import { Avance, AvisoDeError, Dato, FALTA, TOCA } from '/src/rutas/documentos/piezas'
import { Accion, Reemplazar, Renglon } from '/src/rutas/documentos/Renglon'
import { DOCUMENTO, falloDeSubida, tituloDelFallo } from '/src/rutas/documentos/textos'
import { PantallaDeFirma, PantallaDeLectura } from '/src/rutas/firmas/pantallas'
import { SIN_DIBUJO } from '/src/rutas/firmas/Recuadro'
import { enLista, FIRMA } from '/src/rutas/firmas/textos'
import { NIVELES, TENENCIAS } from '/src/rutas/titular/campos'
import { tema } from '/src/tema/tema'
import { cobranza, colores, fuentes } from '/src/tema/tokens'

const M = window.MAQUETA ?? {}
const HASTA = '31 dic 2026, 11:40'
const TIPO = { residente: 'Residente', proveedor: 'Proveedor', escolar: 'Escolar' }
const PASOS = M.tipo === 'residente' ? ['datos', 'vehiculos', 'documentos', 'firmas'] : ['datos', 'vehiculos', 'firmas']
const TITULO = { datos: 'Tus datos', vehiculos: 'Tus vehículos', documentos: 'Tus documentos', firmas: 'Tus firmas' }
const ANCHO = { maxWidth: 640, width: '100%', mx: 'auto', boxSizing: 'border-box' }
const CASA = M.tipo === 'residente' ? ' · UNO-A-102' : ''

const Marco = ({ titulo = 'Demo Norte', accion, children }) => (
  <Box sx={{ height: '100dvh', display: 'flex', flexDirection: 'column', bgcolor: 'background.default' }}>
    <Box component="header" sx={{ bgcolor: colores.rail, color: '#fff', display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 3, px: 4, py: 1, minHeight: 56, boxSizing: 'border-box', flexShrink: 0, fontWeight: 700, fontSize: 17, lineHeight: 1.25 }}><span>{titulo}</span>{accion}</Box>
    <Box component="main" sx={{ flex: 1, minHeight: 0, display: 'flex', flexDirection: 'column' }}>{children}</Box>
  </Box>
)
const enLaBarra = (texto, onClick) => <Button variant="outlined" onClick={onClick} sx={{ ...TOCA, color: '#fff', borderColor: '#fff', flexShrink: 0 }}>{texto}</Button>
const Final = ({ icono, titulo, children }) => (
  <Box sx={{ flex: 1, overflowY: 'auto', p: 4, pt: 10, textAlign: 'center', display: 'grid', alignContent: 'start', justifyItems: 'center', gap: 2 }}>
    {icono === 'listo' ? <CheckCircleIcon aria-hidden="true" sx={{ color: cobranza.ok.ink, fontSize: 64 }} /> : <ErrorIcon aria-hidden="true" sx={{ color: colores.faltaDato, fontSize: 64 }} />}
    <Typography component="h1" sx={{ fontSize: 24, fontWeight: 700 }}>{titulo}</Typography>
    <Box sx={{ maxWidth: 440 }}>{children}</Box>
  </Box>
)

/** Un paso: avance, contenido y, abajo, Atrás y Siguiente fijos. */
function Paso({ paso, bloqueo, error, ultimo, children }) {
  const n = PASOS.indexOf(paso)
  const [despues, setDespues] = useState(!!M.despues)
  return (
    <Marco accion={enLaBarra('Seguir después', () => setDespues(true))}>
      <Box data-crece sx={{ flex: 1, minHeight: 0, overflowY: 'auto' }}>
        <Box sx={{ ...ANCHO, p: 4, display: 'grid', gridTemplateColumns: 'minmax(0, 1fr)', gap: 4 }}>
          <Box>
            <Box aria-hidden="true" sx={{ display: 'flex', gap: 1, mb: 2 }}>{PASOS.map((p, i) => <Box key={p} sx={{ flex: 1, height: 6, borderRadius: 3, bgcolor: i <= n ? 'primary.main' : 'hairline' }} />)}</Box>
            <Box role="status" sx={{ fontWeight: 600, fontSize: 14 }}>Paso {n + 1} de {PASOS.length}</Box>
            <Typography component="h1" sx={{ fontSize: 24, fontWeight: 700 }}>{TITULO[paso]}</Typography>
          </Box>
          {children}
        </Box>
      </Box>
      <Box sx={{ borderTop: 1, borderColor: 'hairline', bgcolor: 'background.paper', flexShrink: 0 }}>
        <Box sx={{ ...ANCHO, px: 4, pt: 3, pb: 'calc(12px + env(safe-area-inset-bottom))', display: 'grid', gap: 3 }}>
          {error && <AvisoDeError titulo="No se guardó.">{error}</AvisoDeError>}
          {bloqueo && <Box id="bloqueo" role="status" sx={FALTA}>{bloqueo}</Box>}
          <Box sx={{ display: 'flex', gap: 3 }}>
            {n > 0 && <Button variant="outlined" sx={{ flex: 1, minHeight: 52, fontSize: 17 }}>Atrás</Button>}
            <Button variant="contained" disabled={!!bloqueo} aria-describedby={bloqueo ? 'bloqueo' : undefined} sx={{ flex: n > 0 ? 1 : 'auto', width: n > 0 ? 'auto' : '100%', minHeight: 52, fontSize: 17 }}>{ultimo ? 'Terminar' : 'Siguiente'}</Button>
          </Box>
        </Box>
      </Box>
      {despues && (
        <Dialog open aria-labelledby="despues" onClose={() => setDespues(false)}>
          <TituloDeDialogo id="despues" onCerrar={() => setDespues(false)}>Seguir después</TituloDeDialogo>
          <DialogContent sx={{ display: 'grid', gap: 2 }}>
            <div>Lo que ya guardaste te espera hasta el {HASTA}. Para regresar, copia tu enlace y guárdalo.</div>
            <div>No lo compartas: quien lo abra puede ver y cambiar tus datos.</div>
            <Box role="status" sx={{ color: cobranza.ok.ink, fontWeight: 600 }}>{M.copiado ? 'Enlace copiado.' : ''}</Box>
          </DialogContent>
          <DialogActions sx={{ ...pieDeFormulario, '& .MuiButton-root': TOCA }}>
            <Button variant="outlined" onClick={() => setDespues(false)}>Seguir aquí</Button>
            <Button variant="contained">Copiar enlace</Button>
          </DialogActions>
        </Dialog>
      )}
    </Marco>
  )
}

const HOJA = { bgcolor: 'background.paper', border: 1, borderColor: 'hairline', borderRadius: 1.5 }

function Datos() {
  const [d, setD] = useState({ nombre: '', celular: '', correo: '', tenencia: '', razonSocial: '', puesto: '', alumno: '', nivel: '', escuela: '', ...M.d })
  const e = M.errores ?? {}
  const poner = (k) => (x) => setD({ ...d, [k]: x.target.value })
  return (
    <Paso paso="datos" error={M.errorAlGuardar}>
      <Box sx={{ ...HOJA, p: 3 }}>
        <strong>Tu alta en Demo Norte</strong>
        <div>{TIPO[M.tipo]}{CASA}</div>
        <Box sx={{ color: 'text.secondary' }}>{M.tipo === 'residente' ? 'Si no es tu casa, avisa en la caja antes de seguir. ' : ''}Termina antes del {HASTA}.</Box>
      </Box>
      <Box sx={{ display: 'grid', gridTemplateColumns: 'minmax(0, 1fr)', gap: 4 }}>
        <Campo etiqueta="Nombre completo" id="nombre" autoComplete="name" value={d.nombre} onChange={poner('nombre')} error={!!e.nombre} helperText={e.nombre ?? (M.yaFirmo ? 'Si lo cambias, tendrás que firmar otra vez.' : 'Como está en tu identificación.')} />
        <CampoTelefono id="celular" valor={d.celular} onCambio={(celular) => setD({ ...d, celular })} error={e.celular} ayuda="10 dígitos" />
        {M.tipo === 'residente' && (
          <Box>
            <Typography variant="subtitle2" id="tenencia" sx={{ mb: 1, color: e.tenencia ? 'error.main' : 'text.primary' }}>¿Eres propietario o inquilino?</Typography>
            <ToggleButtonGroup exclusive fullWidth color="primary" value={d.tenencia || null} aria-labelledby="tenencia" onChange={(_, v) => v && setD({ ...d, tenencia: v })}>
              {TENENCIAS.map(([v, t]) => <ToggleButton key={v} value={v} sx={{ textTransform: 'none', height: 48, '&:not(:first-of-type)': { ml: 0, borderLeftWidth: 0 }, '&:first-of-type': { borderRightWidth: 1, borderRightColor: 'hairline' }, ...(e.tenencia ? { borderColor: 'error.main' } : {}) }}>{t}</ToggleButton>)}
            </ToggleButtonGroup>
            {e.tenencia && <Typography role="alert" sx={{ mt: 1, fontSize: 13, color: 'error.main' }}>{e.tenencia}</Typography>}
          </Box>
        )}
        {M.tipo === 'proveedor' && <Campo etiqueta="Razón social (opcional)" autoComplete="organization" value={d.razonSocial} onChange={poner('razonSocial')} />}
        {M.tipo === 'escolar' && <CampoRelacion valor={d.puesto} onElegir={(puesto) => setD({ ...d, puesto })} />}
        {M.tipo === 'escolar' && d.puesto === 'padre de familia' && <Campo etiqueta="Nombre del alumno" value={d.alumno} onChange={poner('alumno')} />}
        {M.tipo === 'escolar' && d.puesto === 'padre de familia' && <Campo etiqueta="Nivel" select value={d.nivel} onChange={poner('nivel')}>{NIVELES.map(([v, t]) => <MenuItem key={v} value={v}>{t}</MenuItem>)}</Campo>}
        <Campo etiqueta="Correo (opcional)" id="correo" type="email" autoComplete="email" value={d.correo} onChange={poner('correo')} placeholder="nombre@correo.example" error={!!e.correo} helperText={e.correo} />
      </Box>
      <Box sx={{ color: 'text.secondary' }}>Usamos tus datos para tu alta, como dice el <Link href="#" sx={{ fontWeight: 600 }}>aviso de privacidad</Link>. Al final te pedimos firmarlo.</Box>
    </Paso>
  )
}

function Vehiculos() {
  const [vs, setVs] = useState(M.vehiculos ?? [])
  const cambiar = (i, x) => setVs(vs.map((v, k) => (k === i ? { ...v, ...x } : v)))
  return (
    <Paso paso="vehiculos">
      <div>Opcional. Si no tienes, toca Siguiente.</div>
      {vs.map((v, i) => (
        <Box key={i} role="group" aria-label={`Vehículo ${i + 1}`} sx={{ ...HOJA, p: 3, display: 'grid', gridTemplateColumns: 'minmax(0, 1fr)', gap: 3 }}>
          <Box sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}><strong>Vehículo {i + 1}</strong><Button variant="text" aria-label={`Quitar vehículo ${i + 1}`} onClick={() => setVs(vs.filter((_, k) => k !== i))} sx={TOCA}>Quitar</Button></Box>
          <Campo etiqueta="Marca y modelo" value={v.marcaModelo} onChange={(e) => cambiar(i, { marcaModelo: e.target.value })} error={!!v.error} helperText={v.error} />
          <CampoPlacas valor={v.placas} onCambio={(placas) => cambiar(i, { placas })} invalido={!!v.error} />
        </Box>
      ))}
      <Button variant="outlined" onClick={() => setVs([...vs, { marcaModelo: '', placas: '' }])} sx={{ minHeight: 48 }}>{vs.length ? 'Agregar otro vehículo' : 'Agregar vehículo'}</Button>
    </Paso>
  )
}

function Documentos() {
  const filas = M.filas
  const ocupado = filas.some((f) => f.estado === 'subiendo')
  const apagado = ocupado || !!M.caido || !!M.tope
  const faltan = filas.filter((f) => f.estado !== 'listo').map((f) => DOCUMENTO[f.clase].el)
  const bloqueo = ocupado ? 'Espera a que termine de subir.' : M.caido ? 'No se puede seguir: tus documentos no se pueden guardar ahora.' : faltan.length ? `Para seguir, sube ${enLista(faltan)}.` : null
  return (
    <Paso paso="documentos" bloqueo={bloqueo}>
      <div>Toma fotos claras o sube un PDF. Solo los ve el personal autorizado.</div>
      {M.caido && <AvisoDeError titulo="Tus documentos no se pueden guardar ahora." accion={<Button variant="outlined" sx={TOCA}>Reintentar</Button>}>Lo que ya subiste no se pierde. Intenta en unos minutos.</AvisoDeError>}
      {M.tope && <AvisoDeError titulo="Ya no se pueden subir más archivos con este enlace.">Lo que ya subiste no se pierde. Pide ayuda en la caja.</AvisoDeError>}
      <Box sx={{ ...HOJA, '& > :first-of-type': { borderTop: 0 } }}>
        {filas.map((f) => {
          const t = DOCUMENTO[f.clase]
          const fallo = f.estado === 'error' ? falloDeSubida(new ErrorDeApi(0, { codigo: 'SIN_RED', mensaje: '' }), 'fotos') : null
          return (
            <Renglon key={f.clase} nombre={t.titulo} idFoco={`documento-${f.clase}`} titulo={t.titulo} listo={f.estado === 'listo'} falta={f.estado !== 'listo'} enFicha={false} detalle={f.estado === 'listo' ? f.detalle : t.ayuda}
              acciones={f.estado === 'listo' ? <Reemplazar que={t.el} enFicha={false} apagado={apagado} onElegir={() => {}} /> : <><Accion enFicha={false} apagado={apagado} onClick={() => {}}>Tomar fotos</Accion><Accion enFicha={false} apagado={apagado} onClick={() => {}}>Subir PDF</Accion></>}>
              {f.estado === 'subiendo' && <Avance que={t.el} parte={0.62} onCancelar={() => {}} />}
              {fallo && <AvisoDeError titulo={tituloDelFallo(fallo, t.el)} accion={<Button variant="outlined" sx={TOCA}>Reintentar</Button>}>{fallo.texto}</AvisoDeError>}
            </Renglon>
          )
        })}
      </Box>
    </Paso>
  )
}

function Firmas() {
  const faltan = M.firmas.filter((f) => f.estado !== 'listo').map((f) => FIRMA[f.clase].el)
  return (
    <Paso paso="firmas" ultimo bloqueo={faltan.length ? `Para terminar, firma ${enLista(faltan)}.` : null} error={M.errorAlGuardar}>
      <div>Lee cada documento y fírmalo con el dedo.</div>
      <Box sx={{ ...HOJA, '& > :first-of-type': { borderTop: 0 } }}>
        {M.firmas.map((f) => (
          <Renglon key={f.clase} nombre={FIRMA[f.clase].corto} idFoco={`firma-${f.clase}`} titulo={FIRMA[f.clase].corto} listo={f.estado === 'listo'} falta={f.estado === 'falta'} nota={f.estado === 'cambio' ? 'Vuelve a firmar' : undefined} enFicha={false}
            detalle={f.estado === 'listo' ? `Firmado el ${f.hora}` : f.estado === 'cambio' ? 'Cambiaste tu nombre después de firmar.' : 'Por firmar'}
            acciones={f.estado !== 'listo' && <Accion enFicha={false} apagado={false} principal etiqueta={`Leer y firmar ${FIRMA[f.clase].el}`} onClick={() => {}}>Leer y firmar</Accion>} />
        ))}
      </Box>
    </Paso>
  )
}

const TEXTO = ['# Aviso de privacidad', ...Array.from({ length: 9 }, (_, i) => `## ${i + 1}. Parte de ejemplo\n\nEste es un texto de ejemplo; no trae ninguna regla. Se lee como una página normal, con letra grande, y baja con el dedo.`)].join('\n\n')
const LLEVA = M.tipo === 'residente' ? 'El documento llevará tu nombre completo, la fecha y el domicilio de UNO-A-102.' : 'El documento llevará tu nombre completo y la fecha.'
function Leer() {
  const [leido, setLeido] = useState(false)
  return <Marco titulo="Aviso de privacidad" accion={enLaBarra('Cerrar')}><PantallaDeLectura texto={{ titulo: 'Aviso de privacidad', borrador: true, texto: TEXTO }} aviso={null} leido={leido} onFinal={() => setLeido(true)} onFirmar={() => {}} nota={LLEVA} /></Marco>
}
function Firmar() {
  const [dibujo, setDibujo] = useState(SIN_DIBUJO)
  return <Marco titulo="Firma del aviso de privacidad" accion={enLaBarra('Volver a leer')}><PantallaDeFirma clase="aviso_privacidad" dibujo={dibujo} onDibujo={setDibujo} error={null} onSinError={() => {}} guardando={false} onGuardar={() => {}} datos={<><Dato k="Nombre completo">María Ejemplo</Dato><Box sx={{ color: 'text.secondary' }}>{LLEVA}</Box></>} /></Marco>
}

const Listo = () => (
  <Marco>
    <Final icono="listo" titulo="Listo, ya terminaste">
      <div>Este es tu código. Enséñalo en la caja de Demo Norte para recoger tu TAG y pagar.</div>
      <Box sx={{ ...HOJA, my: 4, py: 4, px: 6 }}>
        <Box sx={{ color: 'text.secondary', fontSize: 14 }}>Código</Box>
        <Box role="text" aria-label="4 8 2 9 1 3" sx={{ fontFamily: fuentes.mono, fontWeight: 600, fontSize: 44, letterSpacing: 2, lineHeight: 1.2 }}>482 913</Box>
        <Box sx={{ color: 'text.secondary', fontSize: 14 }}>Sirve hasta el {HASTA}</Box>
      </Box>
      <Box sx={{ display: 'grid', gap: 2 }}><strong>Anótalo o toma una captura de pantalla.</strong><div>Si algo quedó mal, dilo en la caja: ahí lo corrigen.</div></Box>
    </Final>
  </Marco>
)

const PANTALLAS = {
  datos: Datos, vehiculos: Vehiculos, documentos: Documentos, firmas: Firmas, leer: Leer, firmar: Firmar, listo: Listo,
  'no vigente': () => <Marco titulo="Registro"><Final icono="falta" titulo="Este enlace ya venció o ya se usó">Pide otro en la caja.</Final></Marco>,
  'sin enlace': () => <Marco titulo="Registro"><Final icono="falta" titulo="Abre otra vez tu enlace">Escanea el QR de la caja o abre el enlace que guardaste. Lo que ya llenaste no se pierde.</Final></Marco>,
  intentos: () => <Marco titulo="Registro"><Final icono="falta" titulo="Demasiados intentos"><div>Espera 5 minutos y vuelve a intentar, o pide ayuda en la caja.</div><Button variant="contained" disabled sx={{ ...TOCA, mt: 4 }}>Volver a intentar</Button></Final></Marco>,
  'sin red': () => <Marco titulo="Registro"><Box sx={{ p: 4 }}><AvisoDeError titulo="No hay conexión." accion={<Button variant="outlined" sx={TOCA}>Reintentar</Button>}>Revisa tu internet y reintenta.</AvisoDeError></Box></Marco>,
}
const Pantalla = PANTALLAS[M.pantalla ?? 'datos']
createRoot(document.getElementById('root')).render(<ThemeProvider theme={tema}><CssBaseline /><Pantalla /></ThemeProvider>)
