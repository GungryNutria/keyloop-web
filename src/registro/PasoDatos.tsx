import Box from '@mui/material/Box'
import Link from '@mui/material/Link'
import MenuItem from '@mui/material/MenuItem'
import ToggleButton from '@mui/material/ToggleButton'
import ToggleButtonGroup from '@mui/material/ToggleButtonGroup'
import Typography from '@mui/material/Typography'
import { useState } from 'react'
import { Campo } from '../componentes/Campo'
import { CampoTelefono } from '../componentes/CampoTelefono'
import { formatoFechaHora } from '../lib/formato'
import { CampoRelacion } from '../rutas/alta/CampoRelacion'
import { ID_RELACION } from '../rutas/alta/relacion'
import { camposDeEscolar, NIVELES, TENENCIAS } from '../rutas/titular/campos'
import { guardarDatos, type Vista } from './api'
import { HOJA, MarcoDePaso, UNA_COLUMNA, type Fallo } from './Marcos'
import { enfocar, type Registro } from './registro'
import { erroresDeLaApi, porGuardar, revisarDatos, TIPO, type Datos, type Errores } from './textos'

export const LIGA_AVISO = 'liga-aviso'
const LARGO = 120

/** Frames 20 a 24 y 36. `d` vive en la página: al ir a otro paso no se pierde lo escrito. */
export function PasoDatos({ registro, d, onCambio, sinGuardar, foco, enviar, onAviso }: {
  registro: Registro; d: Datos; onCambio: (d: Datos) => void; sinGuardar: boolean; foco: string | null
  /** Guarda y sigue; `false` si ya se estaba guardando. */ enviar: (guardar: () => Promise<Vista>, onFallo: (e: unknown) => Promise<void>) => Promise<void>
  onAviso: () => void
}) {
  const { vista: v } = registro
  const [errores, setErrores] = useState<Errores>({})
  const [fallo, setFallo] = useState<Fallo | null>(null)
  const [guardando, setGuardando] = useState(false)
  const poner = (k: keyof Datos, id: string = k) => (x: string) => { onCambio({ ...d, [k]: x }); if (errores[id]) setErrores({ ...errores, [id]: '' }) }
  const escrito = (k: keyof Datos) => (e: { target: { value: string } }) => poner(k)(e.target.value)
  const mostrar = (e: Errores) => { setErrores(e); const primero = Object.keys(e)[0]; if (primero) enfocar(primero) }
  const seguir = async () => {
    setFallo(null)
    const mal = revisarDatos(v.tipo, d)
    mostrar(mal)
    if (Object.keys(mal).length > 0) return
    setGuardando(true)
    await enviar(() => guardarDatos(registro.token, porGuardar(v.tipo, d)), async (e) => {
      const deLaApi = erroresDeLaApi(e)
      if (Object.keys(deLaApi).length > 0) { mostrar(deLaApi); return }
      const texto = await registro.falla(e, 'Siguiente')
      if (texto) setFallo({ titulo: 'No se guardó.', texto })
    })
    setGuardando(false)
  }
  const texto = (k: keyof Datos, etiqueta: string, x: { ayuda?: string; autoComplete?: string } = {}) => (
    <Campo etiqueta={etiqueta} id={k} value={d[k]} onChange={escrito(k)} autoComplete={x.autoComplete} error={!!errores[k]} helperText={errores[k] || x.ayuda} slotProps={{ htmlInput: { maxLength: LARGO } }} />
  )
  const escolares = v.tipo === 'escolar' ? camposDeEscolar(d.puesto) : []
  const yaFirmo = v.firmas.length > 0 || v.firmasPendientes.some((p) => p.motivo === 'DATOS_CAMBIARON')
  return (
    <MarcoDePaso registro={registro} paso="datos" foco={foco} fallo={fallo} guardando={guardando} sinGuardar={sinGuardar} onSiguiente={() => void seguir()}>
      <Box sx={{ ...HOJA, p: 3 }}>
        <strong>Tu alta en {v.privada}</strong>
        <div>{TIPO[v.tipo]}{v.unidad ? ` · ${v.unidad}` : ''}</div>
        <Box sx={{ color: 'text.secondary' }}>{v.unidad ? 'Si no es tu casa, avisa en la caja antes de seguir. ' : ''}Termina antes del {formatoFechaHora(v.venceEn)}.</Box>
      </Box>
      {/* Con el dedo, 44 px a cualquier ancho. */}
      <Box sx={{ ...UNA_COLUMNA, gap: 4, '& .MuiToggleButton-root, & .MuiInputBase-root': { minHeight: 44 } }}>
        {texto('nombre', 'Nombre completo', { ayuda: yaFirmo ? 'Si lo cambias, tendrás que firmar otra vez.' : 'Como está en tu identificación.', autoComplete: 'name' })}
        <CampoTelefono id="celular" valor={d.celular} onCambio={poner('celular')} error={errores.celular} ayuda="10 dígitos" />
        {v.tipo === 'residente' && (
          <Box>
            <Typography variant="subtitle2" id="tenencia-etiqueta" sx={{ mb: 1, color: errores.tenencia ? 'error.main' : 'text.primary' }}>¿Eres propietario o inquilino?</Typography>
            <ToggleButtonGroup exclusive fullWidth color="primary" value={d.tenencia || null} aria-labelledby="tenencia-etiqueta" onChange={(_, x: string | null) => { if (x) poner('tenencia')(x) }}>
              {TENENCIAS.map(([x, t], i) => <ToggleButton key={x} value={x} id={i === 0 ? 'tenencia' : undefined} aria-describedby={errores.tenencia ? 'tenencia-error' : undefined} sx={{ textTransform: 'none', height: 48, px: 1, '&:not(:first-of-type)': { ml: 0, borderLeftWidth: 0 }, '&:first-of-type': { borderRightWidth: 1, borderRightColor: 'hairline' }, ...(errores.tenencia ? { borderColor: 'error.main' } : {}) }}>{t}</ToggleButton>)}
            </ToggleButtonGroup>
            <Box role="status" sx={{ color: 'text.secondary', fontSize: 14, mt: d.tenencia === 'inquilino' ? 1 : 0 }}>{d.tenencia === 'inquilino' ? 'Más adelante te pediremos tu contrato de arrendamiento.' : ''}</Box>
            {errores.tenencia && <Typography id="tenencia-error" role="alert" sx={{ mt: 1, fontSize: 13, color: 'error.main' }}>{errores.tenencia}</Typography>}
          </Box>
        )}
        {v.tipo === 'proveedor' && texto('razonSocial', 'Razón social (opcional)', { autoComplete: 'organization' })}
        {v.tipo === 'escolar' && <CampoRelacion valor={d.puesto} error={errores[ID_RELACION] || undefined} onElegir={poner('puesto', ID_RELACION)} />}
        {escolares.includes('alumno') && texto('alumno', 'Nombre del alumno')}
        {escolares.includes('nivel') && <Campo etiqueta="Nivel" id="nivel" select value={d.nivel} onChange={escrito('nivel')} error={!!errores.nivel} helperText={errores.nivel}>{NIVELES.map(([x, t]) => <MenuItem key={x} value={x} sx={{ minHeight: 44 }}>{t}</MenuItem>)}</Campo>}
        {escolares.includes('escuela') && texto('escuela', 'Escuela')}
        <Campo etiqueta="Correo (opcional)" id="correo" type="email" autoComplete="email" value={d.correo} onChange={escrito('correo')} placeholder="nombre@correo.example" error={!!errores.correo} helperText={errores.correo} slotProps={{ htmlInput: { maxLength: 254 } }} />
      </Box>
      <Box component="p" sx={{ m: 0, color: 'text.secondary' }}>Usamos tus datos para tu alta, como dice el <Link id={LIGA_AVISO} component="button" type="button" onClick={onAviso} sx={{ fontWeight: 600, fontSize: 'inherit', verticalAlign: 'baseline', textAlign: 'inherit' }}>aviso de privacidad</Link>. Al final te pedimos firmarlo.</Box>
    </MarcoDePaso>
  )
}
