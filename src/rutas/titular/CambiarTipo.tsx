import Box from '@mui/material/Box'
import Button from '@mui/material/Button'
import Dialog from '@mui/material/Dialog'
import DialogActions from '@mui/material/DialogActions'
import DialogContent from '@mui/material/DialogContent'
import MenuItem from '@mui/material/MenuItem'
import Typography from '@mui/material/Typography'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { useState } from 'react'
import { api } from '../../api/cliente'
import { ErrorDeApi } from '../../api/errores'
import type { components } from '../../api/tipos'
import { Campo } from '../../componentes/Campo'
import { CampoTelefono } from '../../componentes/CampoTelefono'
import { pieDeFormulario, TituloDeDialogo, useDialogoCompleto } from '../../componentes/TituloDeDialogo'
import { errorCelular, limpiarCelular, MSG_CELULAR } from '../../lib/validar'
import { exigir } from '../../sesion/sesion'
import type { UnidadElegida } from '../domicilio/datos'
import { ElegirDomicilio, FALTA_DOMICILIO } from '../domicilio/ElegirDomicilio'
import { useEnfocar } from '../inventario/useEnfocar'
import { mensajeDe, useAccesoPadres, useConfiguracion, useTarifa } from '../configuracion/datos'
import { esPorCasa } from '../../lib/casa'
import { efectosDelCambio, pideTelefono, type CambioEnCasa, type TipoTitular } from './cambioDeTipo'
import { TENENCIAS } from './campos'
import { AvisoEnUso, MSG_EN_USO, rechazoPorCelular, useCelularEnUso } from './celularEnUso'
import { TIPO_TITULAR, type Ficha } from './datos'

const MOTIVO_MAXIMO = 300
/** Al pasar a residente se revisa el teléfono que ya tiene, y aquí no se puede cambiar. */
const EN_USO_SIN_CAMPO = `${MSG_EN_USO} Cámbialo primero en su ficha.`

/** La ficha de una unidad (con su casa en una privada por casa, spec 008); misma clave que la Ficha de unidad. */
const useUnidad = (id: string | undefined) =>
  useQuery({ queryKey: ['unidad', id], queryFn: () => exigir(api.GET('/api/v1/unidades/{id}', { params: { path: { id: id! } } })), enabled: !!id })
const ID = {
  tipo: 'cambiar-tipo-nuevo',
  unidad: 'cambiar-tipo-unidad',
  tenencia: 'cambiar-tipo-tenencia',
  celular: 'cambiar-tipo-celular',
  motivo: 'cambiar-tipo-motivo',
} as const
type CampoDelDialogo = keyof typeof ID
type Errores = Partial<Record<CampoDelDialogo, string>>
// Los `campos` del 400 VALIDACION de la API, en los campos del diálogo.
const DE_LA_API: Record<string, CampoDelDialogo> = { unidadId: 'unidad', celular: 'celular', tenencia: 'tenencia', motivo: 'motivo' }
const ORDEN: CampoDelDialogo[] = ['tipo', 'unidad', 'tenencia', 'celular', 'motivo']

/** El foco va al primer campo con error (en el orden del diálogo). */
function enfocarPrimero(errores: Errores) {
  const primero = ORDEN.find((c) => errores[c])
  if (primero) setTimeout(() => document.getElementById(ID[primero])?.focus(), 0)
}

/** "Cambiar tipo de X" (SPEC 005, R-9; mockups 03 a 09): solo lo abre el administrador desde "Más acciones".
 * `periodoEnCurso` es el de `GET /configuracion` (spec 007, R-7), no el reloj de la caja. */
export function CambiarTipo({ ficha, periodoEnCurso, onCerrar, onCambiado }: { ficha: Ficha; periodoEnCurso: string; onCerrar: () => void; onCambiado: (f: Ficha) => void }) {
  const clientes = useQueryClient()
  const unidadActual = ficha.unidad ? { id: ficha.unidad.id, clave: ficha.unidad.clave } : null
  const [destino, setDestino] = useState<TipoTitular | ''>('')
  const [unidad, setUnidad] = useState<UnidadElegida | null>(unidadActual)
  const [tenencia, setTenencia] = useState(ficha.tenencia ?? '')
  const [celular, setCelular] = useState('')
  const [motivo, setMotivo] = useState('')
  const [errores, setErrores] = useState<Errores>({})
  const [general, setGeneral] = useState<string | null>(null)
  // 409 TITULAR_EN_BAJA: ya no hay nada que cambiar; solo se cierra.
  const [enBaja, setEnBaja] = useState(false)
  const tarifa = useTarifa()
  const acceso = useAccesoPadres()
  const completo = useDialogoCompleto()
  const enfocar = useEnfocar()

  // Si la ficha se releyó (422 TIPO_SIN_CAMBIO) y el elegido ya es el actual, vuelve a pedirse.
  const elegido = destino && destino !== ficha.tipo ? destino : ''
  const conTelefono = !!elegido && pideTelefono(ficha, elegido)
  const { enUso, rechazo } = useCelularEnUso(celular, { excepto: ficha.id, activo: conTelefono })
  // Spec 008 (P-15): en una privada por casa, "Qué cambia" depende de la casa de la unidad elegida o de la que deja.
  const porCasa = esPorCasa(useConfiguracion().data)
  const casaDestino = useUnidad(porCasa && elegido === 'residente' ? unidad?.id : undefined).data?.casa
  const actual = useUnidad(porCasa && ficha.casa ? ficha.casa.unidadId : undefined).data
  const enCasa: CambioEnCasa | undefined = !porCasa ? undefined : {
    destino: casaDestino ? { clave: casaDestino.clave, pagadoHasta: casaDestino.pagadoHasta, estado: casaDestino.estadoCobranza, suspension: casaDestino.suspension } : null,
    actual: ficha.casa ? {
      clave: ficha.casa.clave, pagadoHasta: ficha.casa.pagadoHasta, estado: ficha.casa.estadoCobranza, suspension: ficha.casa.suspension,
      otrosResidentes: !!actual?.titulares.some((t) => t.id !== ficha.id && t.tipo === 'residente' && t.estado === 'activo'),
    } : null,
  }
  const efectos = elegido ? efectosDelCambio(ficha, elegido, tarifa.data?.mensualPersonalEspecial ?? null, periodoEnCurso, enCasa, acceso.data?.suspendido === true) : []

  const cambiar = useMutation({
    mutationFn: (body: components['schemas']['ConvertirTipoDto']) =>
      exigir(api.POST('/api/v1/titulares/{id}/tipo', { params: { path: { id: ficha.id } }, body })),
    onSuccess: onCambiado,
    onError: (e) => {
      const releer = () => void clientes.invalidateQueries({ queryKey: ['titular', ficha.id] })
      if (rechazoPorCelular(e)) {
        if (conTelefono) { rechazo(e); document.getElementById(ID.celular)?.focus() }
        else setGeneral(EN_USO_SIN_CAMPO)
        return
      }
      if (e instanceof ErrorDeApi && e.estado === 400 && e.error.campos?.some((c) => DE_LA_API[c.campo])) {
        const deCampos: Errores = {}
        for (const c of e.error.campos) if (DE_LA_API[c.campo]) deCampos[DE_LA_API[c.campo]!] ??= c.mensaje
        setErrores(deCampos)
        enfocarPrimero(deCampos)
        return
      }
      if (e instanceof ErrorDeApi && e.error.codigo === 'MOTIVO_REQUERIDO') {
        setErrores({ motivo: e.error.mensaje })
        enfocarPrimero({ motivo: e.error.mensaje })
        return
      }
      if (e instanceof ErrorDeApi && e.error.codigo === 'TIPO_SIN_CAMBIO') releer()
      if (e instanceof ErrorDeApi && e.error.codigo === 'TITULAR_EN_BAJA') { releer(); setEnBaja(true) }
      setGeneral(mensajeDe(e))
    },
  })

  const elegirDestino = (t: TipoTitular) => {
    // Al cambiar de destino se limpian sus campos; el motivo se queda.
    setDestino(t)
    setUnidad(unidadActual)
    setTenencia(ficha.tenencia ?? '')
    setCelular('')
    setErrores((e) => ({ motivo: e.motivo }))
  }

  const enviar = () => {
    const e: Errores = {}
    if (!elegido) e.tipo = 'Elige el tipo nuevo.'
    if (elegido === 'residente' && !unidad) e.unidad = FALTA_DOMICILIO
    if (conTelefono) e.celular = celular.trim() ? errorCelular(celular) ?? undefined : MSG_CELULAR
    if (!motivo.trim()) e.motivo = 'Escribe el motivo del cambio.'
    setErrores(e)
    setGeneral(null)
    const primero = enUso ? { ...e, celular: MSG_EN_USO } : e
    if (ORDEN.some((c) => primero[c]) || !elegido) { enfocarPrimero(primero); return }
    cambiar.mutate({
      tipo: elegido,
      motivo: motivo.trim(),
      ...(elegido === 'residente' && unidad ? { unidadId: unidad.id } : {}),
      ...(elegido === 'residente' && tenencia ? { tenencia } : {}),
      ...(conTelefono ? { celular: limpiarCelular(celular) } : {}),
    })
  }

  const opciones = (Object.keys(TIPO_TITULAR) as TipoTitular[]).filter((t) => t !== ficha.tipo)
  return (
    <Dialog open onClose={onCerrar} maxWidth="sm" fullWidth fullScreen={completo} aria-labelledby="cambiar-tipo-titulo">
      <TituloDeDialogo id="cambiar-tipo-titulo" onCerrar={onCerrar}>Cambiar tipo de {ficha.nombre}</TituloDeDialogo>
      <DialogContent sx={{ display: 'grid', gap: 3, pt: 1, alignContent: 'start' }}>
        <Typography sx={{ color: 'text.secondary' }}>Tipo actual: <Box component="b" sx={{ color: 'text.primary' }}>{TIPO_TITULAR[ficha.tipo]}</Box></Typography>
        <Box>
          <Campo etiqueta="Tipo nuevo" id={ID.tipo} select autoFocus value={elegido} error={!!errores.tipo} helperText={errores.tipo}
            onChange={(e) => elegirDestino(e.target.value as TipoTitular)}
            slotProps={{ select: { displayEmpty: true, renderValue: (v) => (v ? TIPO_TITULAR[v as TipoTitular] : <Box component="span" sx={{ color: 'text.secondary' }}>Elige el tipo nuevo</Box>) } }}>
            {opciones.map((t) => <MenuItem key={t} value={t}>{TIPO_TITULAR[t]}</MenuItem>)}
          </Campo>
          {!elegido && <Typography variant="body2" sx={{ color: 'text.secondary', mt: 2 }}>Al elegirlo verás qué datos pide y qué cambia en el cobro y en la carga al panel.</Typography>}
        </Box>
        {elegido === 'residente' && (
          <ElegirDomicilio id={ID.unidad} estrecho elegida={unidad} error={errores.unidad} onElegir={(u) => {
            setUnidad(u)
            setErrores((e) => ({ ...e, unidad: undefined }))
            if (u) enfocar(ID.tenencia)
          }} />
        )}
        {(elegido === 'residente' || conTelefono) && (
          <Box sx={{ display: 'grid', gridTemplateColumns: { xs: 'minmax(0, 1fr)', sm: 'repeat(2, minmax(0, 1fr))' }, gap: 3, alignItems: 'start' }}>
            {elegido === 'residente' && (
              <Campo etiqueta="Tipo de residente (opcional)" id={ID.tenencia} select value={tenencia} onChange={(e) => setTenencia(e.target.value)}
                error={!!errores.tenencia} helperText={errores.tenencia} slotProps={{ select: { displayEmpty: true } }}>
                <MenuItem value="">Sin indicar</MenuItem>
                {TENENCIAS.map(([v, t]) => <MenuItem key={v} value={v}>{t}</MenuItem>)}
              </Campo>
            )}
            {conTelefono && (
              <CampoTelefono id={ID.celular} valor={celular} onCambio={setCelular} error={enUso ? <AvisoEnUso de={enUso} /> : errores.celular}
                ayuda={`${TIPO_TITULAR[elegido]} pide teléfono y este titular no tiene uno real.`} sx={{ fontFamily: "'Atkinson Hyperlegible Mono', monospace" }} />
            )}
          </Box>
        )}
        {elegido && (
          <Box component="section" aria-live="polite" aria-labelledby="cambiar-tipo-efectos"
            sx={{ bgcolor: 'paper', border: 1, borderColor: 'hairline', borderRadius: 1.5, px: 4, py: 3 }}>
            <Typography id="cambiar-tipo-efectos" component="h3" sx={{ m: 0, mb: 1, fontSize: 14, fontWeight: 700 }}>Qué cambia</Typography>
            <Box component="ul" sx={{ m: 0, pl: 5, display: 'grid', gap: 1 }}>
              {efectos.map((l) => <li key={l}>{l}</li>)}
            </Box>
          </Box>
        )}
        <Box>
          <Campo etiqueta="Motivo (obligatorio)" id={ID.motivo} multiline minRows={2} value={motivo} placeholder="Por qué cambia el tipo"
            onChange={(e) => setMotivo(e.target.value)} error={!!errores.motivo} helperText={errores.motivo}
            slotProps={{ htmlInput: { maxLength: MOTIVO_MAXIMO, 'aria-describedby': errores.motivo ? `${ID.motivo}-helper-text cambiar-tipo-contador` : 'cambiar-tipo-contador' } }} />
          <Typography id="cambiar-tipo-contador" sx={{ fontSize: 12, color: 'text.secondary', textAlign: 'right', mt: 1, mx: 3 }}>{motivo.length} de {MOTIVO_MAXIMO}</Typography>
        </Box>
        {general && <Typography role="alert" color="error">{general}</Typography>}
      </DialogContent>
      <DialogActions sx={pieDeFormulario}>
        <Button variant="outlined" onClick={onCerrar}>{enBaja ? 'Cerrar' : 'Cancelar'}</Button>
        <Button variant="contained" disabled={cambiar.isPending || enBaja} onClick={enviar}>Cambiar tipo</Button>
      </DialogActions>
    </Dialog>
  )
}
