import RadioButtonUncheckedIcon from '@mui/icons-material/RadioButtonUnchecked'
import Box from '@mui/material/Box'
import Button from '@mui/material/Button'
import Dialog from '@mui/material/Dialog'
import DialogActions from '@mui/material/DialogActions'
import DialogContent from '@mui/material/DialogContent'
import ToggleButton from '@mui/material/ToggleButton'
import ToggleButtonGroup from '@mui/material/ToggleButtonGroup'
import Typography from '@mui/material/Typography'
import { useId, useState, type FormEvent } from 'react'
import { useLocation, useNavigate } from 'react-router-dom'
import { useAviso } from '../../componentes/Avisos'
import { ErrorDeApi } from '../../api/errores'
import { Cargando } from '../../componentes/Estados'
import { Panel } from '../../componentes/Panel'
import { Ruta } from '../../componentes/Ruta'
import { pieDeFormulario, TituloDeDialogo } from '../../componentes/TituloDeDialogo'
import { sinRespuesta } from '../../lib/accionDirecta'
import { crearCandado } from '../../lib/candado'
import { formatoFechaHora } from '../../lib/formato'
import { useBajoSm } from '../../lib/medidas'
import { useViva } from '../../lib/useViva'
import { cobranza } from '../../tema/tokens'
import { CrearUnidad, SelectorUnidad, type UnidadElegida } from '../alta/Unidad'
import { useConfiguracion } from '../configuracion/datos'
import { AvisoDeError, FALTA, IconoDeEstado, TOCA } from '../documentos/piezas'
import { Qr } from '../firmas/Qr'
import { TIPO_TITULAR } from '../titular/datos'
import { cancelar, crear, renovar, useEstado } from './datos'
import { PorCorreo } from './PorCorreo'
import { Retomar } from './Retomar'
import { desdeCuando, porQueNo, qrDe, TIPOS_PRE, type Creado, type EnPantalla, type EstadoDelQr, type TipoPre } from './textos'

export type Modo = 'caja' | 'residente'

/** Lo primero del paso 1 (frames 01 y 02). */
export function QuienLlena({ modo, onModo }: { modo: Modo; onModo: (m: Modo) => void }) {
  const bajoSm = useBajoSm()
  return (
    <Box>
      <Typography variant="subtitle2" id="alta-quien" sx={{ mb: 1 }}>Quién llena los datos</Typography>
      <ToggleButtonGroup exclusive size="small" color="primary" value={modo} aria-labelledby="alta-quien" fullWidth={bajoSm} onChange={(_, v: Modo | null) => v && onModo(v)}>
        {([['caja', 'Por caja'], ['residente', 'Por el residente']] as const).map(([v, t]) => <ToggleButton key={v} value={v} sx={{ textTransform: 'none', height: { xs: 44, md: 36 }, px: 3 }}>{t}</ToggleButton>)}
      </ToggleButtonGroup>
      {modo === 'residente' && <Typography sx={{ color: 'text.secondary', mt: 1 }}>Llena todo en su celular con un QR. Aquí solo eliges el tipo y la unidad.</Typography>}
    </Box>
  )
}

/** Spec 051: la caja elige tipo y unidad, y enseña el QR. El tipo y la unidad son los del alta: cambiar de quién llena no los pierde. */
export function PreRegistro({ tipo, unidad, onTipo, onUnidad, onModo }: {
  tipo: TipoPre; unidad: UnidadElegida | null; onTipo: (t: TipoPre) => void; onUnidad: (u: UnidadElegida | null) => void; onModo: (m: Modo) => void
}) {
  const navegar = useNavigate()
  const bajoSm = useBajoSm()
  // Con el token del QR, que solo vive aquí: al salir ya no se puede volver a enseñar.
  const [creado, setCreado] = useState<Creado | null>(null)
  // Al recargar, o al regresar a esta entrada del historial, queda su id: se ve cómo va y se puede crear otro QR.
  const qr = qrDe(useLocation().state)
  const dejar = (id: string | null) => navegar('/alta', { replace: true, state: id ? { qr: id } satisfies EstadoDelQr : null })
  const [sinUnidad, setSinUnidad] = useState(false)
  const [error, setError] = useState<unknown>(null)
  const [creando, setCreando] = useState(false)
  const [candado] = useState(crearCandado)
  const [retomando, setRetomando] = useState(false)
  const viva = useViva()
  const residente = tipo === 'residente'

  const alCrear = async (e: FormEvent) => {
    e.preventDefault()
    if (residente && !unidad) { setSinUnidad(true); setTimeout(() => document.getElementById('alta-unidad')?.focus(), 0); return }
    if (!candado.tomar()) return
    setError(null)
    setCreando(true)
    try { const c = await crear({ tipo, ...(residente ? { unidadId: unidad!.id } : {}) }); if (viva()) { setCreado(c); dejar(c.id) } } catch (x) { setError(x) } finally { setCreando(false); candado.soltar() }
  }
  const elegirUnidad = (u: UnidadElegida | null) => { setSinUnidad(false); setError(null); onUnidad(u) }

  return (
    <Box sx={{ maxWidth: 1000 }}>
      <Box sx={{ mb: 3 }}>
        <Ruta tramos={[{ etiqueta: 'Caja', a: '/' }, { etiqueta: 'Alta de titular' }]} />
        <Typography variant="h1" component="h1">Alta de titular</Typography>
        <Typography role="status" variant="subtitle2">Pre-registro · Lo llena en su celular</Typography>
      </Box>
      {creado ? <ElQr creado={creado} onRenovado={setCreado} onOtro={() => { setCreado(null); dejar(null) }} onRetomar={() => setRetomando(true)} />
        : qr ? <SinToken key={qr} id={qr} onRenovado={setCreado} onOtro={() => dejar(null)} onRetomar={() => setRetomando(true)} /> : (
        <Box sx={{ display: 'grid', gridTemplateColumns: residente ? { xs: 'minmax(0, 1fr)', md: 'minmax(0, 1.5fr) minmax(0, 1fr)' } : 'minmax(0, 1fr)', gap: 4, alignItems: 'start' }}>
          <Panel>
            <Box component="form" noValidate onSubmit={(e) => void alCrear(e)} sx={{ display: 'grid', gap: 3 }}>
              <QuienLlena modo="residente" onModo={onModo} />
              <Box>
                <Typography variant="subtitle2" id="pre-tipo" sx={{ mb: 1 }}>Tipo de titular</Typography>
                <ToggleButtonGroup exclusive size="small" color="primary" value={tipo} aria-labelledby="pre-tipo" orientation={bajoSm ? 'vertical' : 'horizontal'} fullWidth={bajoSm} onChange={(_, v: TipoPre | null) => { if (v) { setSinUnidad(false); setError(null); onTipo(v) } }}>
                  {TIPOS_PRE.map((t) => <ToggleButton key={t} value={t} sx={{ textTransform: 'none', height: { xs: 44, md: 36 }, px: 3 }}>{TIPO_TITULAR[t]}</ToggleButton>)}
                </ToggleButtonGroup>
              </Box>
              {residente && <SelectorUnidad elegida={unidad} onElegir={elegirUnidad} error={sinUnidad ? 'Elige la unidad o crea una.' : undefined} />}
              {error !== null && <AvisoDeError titulo="No se pudo crear el pre-registro.">{porQueNo(error)}</AvisoDeError>}
              <Box sx={{ display: 'flex', flexDirection: { xs: 'column-reverse', sm: 'row' }, justifyContent: 'space-between', gap: 3 }}>
                <Button variant="text" onClick={() => setRetomando(true)} sx={TOCA}>Ya terminó: retomar con su código</Button>
                <Box sx={{ display: 'flex', gap: 3, '& .MuiButton-root': { ...TOCA, flex: { xs: 1, sm: 'none' } } }}>
                  <Button variant="outlined" onClick={() => navegar('/')}>Cancelar</Button>
                  <Button id="alta-siguiente" type="submit" variant="contained" disabled={creando}>{creando ? 'Creando…' : 'Crear QR'}</Button>
                </Box>
              </Box>
            </Box>
          </Panel>
          {residente && <CrearUnidad onCreada={elegirUnidad} />}
        </Box>
      )}
      {retomando && <Retomar onCerrar={() => setRetomando(false)} />}
    </Box>
  )
}

const VERDE = { display: 'flex', alignItems: 'center', gap: 1, fontWeight: 600, color: cobranza.ok.ink } as const

type AlQr = { onRenovado: (c: Creado) => void; onOtro: () => void; onRetomar: () => void }

/** Al recargar con un QR no se pudo saber cómo va. */
export const SinMostrar = ({ onReintentar }: { onReintentar: () => void }) => (
  <AvisoDeError titulo="No pudimos mostrar el pre-registro." accion={<Button variant="outlined" onClick={onReintentar} sx={TOCA}>Reintentar</Button>}>Si ya lo escaneó, puede seguir en su celular.</AvisoDeError>
)

/** Un pre-registro que se dejó en pantalla, sin su token. */
function SinToken({ id, ...resto }: AlQr & { id: string }) {
  const { data, error, refetch } = useEstado(id, 0)
  // De otra privada, o ya no existe: se empieza de nuevo.
  if (error instanceof ErrorDeApi && error.estado === 404) return <Panel><Box sx={{ display: 'grid', gap: 3, justifyItems: 'start' }}><div>Ese pre-registro ya no está.</div><Button variant="contained" onClick={resto.onOtro} sx={TOCA}>Crear otro</Button></Box></Panel>
  if (!data) return error ? <SinMostrar onReintentar={() => void refetch()} /> : <Cargando />
  return <ElQr creado={{ ...data, token: null }} {...resto} />
}

/** Frames 06 a 10: el QR y cómo va. La API nunca le da a la caja el código de 6 dígitos: lo dicta la persona. */
function ElQr({ creado, onRenovado, onOtro, onRetomar }: AlQr & { creado: EnPantalla }) {
  const navegar = useNavigate()
  const avisar = useAviso()
  const id = useId()
  const zona = useConfiguracion().data?.zonaHoraria
  const [vuelta, setVuelta] = useState(0)
  const [confirmando, setConfirmando] = useState<'nuevo' | 'cancelar' | null>(null)
  const [ocupado, setOcupado] = useState(false)
  const [error, setError] = useState<unknown>(null)
  const [candado] = useState(crearCandado)
  const viva = useViva()
  // Se perdió la respuesta de «QR nuevo»: pudo crearse, y entonces el de aquí ya no sirve. No se enseña hasta tener otro.
  const [qrEnDuda, setQrEnDuda] = useState(false)
  const [noVigente, setNoVigente] = useState(false)
  const [enviando, setEnviando] = useState(false)
  const [agotados, setAgotados] = useState(false)
  const { data, isError, refetch } = useEstado(creado.id, vuelta)
  const estado = data?.estado ?? 'sin_abrir'
  const vencido = estado === 'vencido'
  const yaTermino = estado === 'terminado' || estado === 'tomado'
  const conQr = estado === 'sin_abrir' || estado === 'abierto'
  const sinQr = qrEnDuda || noVigente || creado.token === null
  // Sin el QR a la vista, pero ya lo abrió o no se sabe: otro le quitaría el enlace a quien lo está llenando.
  const puedeSeguir = creado.token === null && !qrEnDuda && (estado === 'abierto' || isError)
  // Con `noVigente` igual: el nuevo ya puede estar en uso.
  const urgeOtro = sinQr && !puedeSeguir && (qrEnDuda || !noVigente)
  // Solo con `true`: una API sin el campo o con el correo apagado no lo ofrece.
  const conCorreo = (data ? data.correoDisponible : creado.correoDisponible) === true

  const abrirConfirmar = (que: 'nuevo' | 'cancelar') => { setError(null); setConfirmando(que) }
  const cerrar = () => { if (!ocupado) setConfirmando(null) }
  const hacer = async () => {
    if (!candado.tomar()) return
    setError(null)
    setOcupado(true)
    try {
      if (confirmando === 'nuevo') {
        const c = await renovar(creado.id)
        if (!viva()) return
        onRenovado(c)
        setVuelta((n) => n + 1)
        setQrEnDuda(false)
        setNoVigente(false)
        setConfirmando(null)
      } else {
        await cancelar(creado.id)
        avisar('Pre-registro cancelado')
        if (viva()) navegar('/')
      }
    } catch (e) {
      setError(e)
      if (confirmando === 'nuevo' && e instanceof ErrorDeApi && sinRespuesta(e)) setQrEnDuda(true)
      // Pudo terminar, vencer o tomarlo otra caja en lo que se confirmaba.
      void refetch()
    } finally { setOcupado(false); candado.soltar() }
  }
  const siYaAbrio = <Box role="status" sx={{ display: 'flex', alignItems: 'center', gap: 1, ...FALTA }}><RadioButtonUncheckedIcon aria-hidden="true" sx={{ fontSize: 22 }} />{isError ? 'Sin conexión: no sabemos si ya lo abrió.' : estado === 'abierto' ? 'Ya lo abrió en su celular. Falta que termine.' : 'Todavía no lo abre.'}</Box>
  const aCaja = (principal: boolean) => <Button key="caja" variant={principal ? 'contained' : 'outlined'} onClick={() => navegar('/')}>Volver a Caja</Button>

  return (
    <>
      <Panel>
        <Box sx={{ display: 'grid', gridTemplateColumns: 'minmax(0, 1fr)', gap: 4 }}>
          <Box>
            <Typography variant="h2" component="h2" sx={{ fontSize: 17, fontWeight: 700 }}>{vencido ? 'Este pre-registro ya no sirve' : estado === 'registrado' ? 'Ya se dio de alta' : yaTermino ? 'Ya terminó' : qrEnDuda ? 'Falta crear el QR nuevo' : noVigente ? 'Hay un QR más reciente' : sinQr ? 'El QR ya no está a la vista' : 'Que escanee este QR'}</Typography>
            <div>{TIPO_TITULAR[creado.tipo]}{creado.unidad ? ` · ${creado.unidad.clave}` : ''}{conQr || yaTermino ? ` · Sirve hasta el ${formatoFechaHora(creado.venceEn, zona)}` : ''}</div>
          </Box>
          {conQr && qrEnDuda ? (
            <AvisoDeError titulo="No sabemos si el QR de antes todavía sirve.">Se perdió la conexión al crear el nuevo. Créalo otra vez: lo que ya llenó se conserva.</AvisoDeError>
          ) : conQr && noVigente ? (
            <AvisoDeError titulo="Este QR ya no sirve.">Se creó otro en su lugar y no se envió el correo. Si la persona ya tiene el nuevo, puede seguir. Si no, crea otro.</AvisoDeError>
          ) : conQr && creado.token === null ? (
            <Box sx={{ display: 'grid', gap: 2 }}>
              {siYaAbrio}
              {puedeSeguir ? <div>Puede seguir en su celular. Crea un QR nuevo solo si perdió su enlace: el de antes deja de servir.</div> : <>
                <div>No se puede volver a ver. Si ya lo escaneó{conCorreo ? ' o le llegó el correo' : ''}, puede seguir.</div>
                <div>Si no, crea un QR nuevo: {conCorreo ? 'el QR y los correos de antes dejan' : 'el de antes deja'} de servir. Lo que ya llenó se conserva.</div>
              </>}
            </Box>
          ) : conQr ? (
            <Box sx={{ display: 'grid', gridTemplateColumns: { xs: 'minmax(0, 1fr)', sm: '258px minmax(0, 1fr)' }, gap: 5, justifyItems: { xs: 'center', sm: 'stretch' }, alignItems: 'center' }}>
              <Qr texto={`${window.location.origin}/registro#${creado.token}`} etiqueta="QR para llenar sus datos en el celular" />
              <Box sx={{ width: '100%', display: 'grid', gap: 3 }}>
                <Box component="ol" sx={{ m: 0, pl: 5, display: 'grid', gap: 2 }}>
                  <li>Pídele que abra la cámara de su celular y apunte aquí.</li>
                  <li>En su celular {creado.tipo === 'residente' ? 'llena sus datos, sube sus documentos y firma' : 'llena sus datos y firma'}.</li>
                  <li>Al terminar ve un código de 6 dígitos. Con él se retoma en cualquier caja.</li>
                </Box>
                {siYaAbrio}
                <Box sx={{ color: 'text.secondary' }}>Al salir de esta pantalla el QR ya no se puede volver a ver. Si ya lo escaneó, puede seguir.</Box>
              </Box>
            </Box>
          ) : estado === 'terminado' ? <Box role="status" sx={VERDE}><IconoDeEstado listo />Pídele su código de 6 dígitos para seguir con los TAGs y el cobro.</Box>
            : estado === 'tomado' ? <Box role="status">Lo está atendiendo {data?.tomadoPor?.nombre || 'otra caja'}{desdeCuando(data?.tomadoEn ?? null, zona)}.</Box>
              : <Box role="status">{vencido ? 'Pasaron 48 horas o se canceló. Lo que se llenó se borra. Crea otro para empezar de nuevo.' : 'Ya quedó registrado. Búscalo por su nombre.'}</Box>}
          {conQr && !sinQr && conCorreo && creado.token !== null && <PorCorreo id={creado.id} token={creado.token} tipo={creado.tipo} zona={zona} enviando={enviando} agotados={agotados} onEnviando={setEnviando} onAgotados={setAgotados} onRechazo={() => void refetch()} onNoVigente={() => setNoVigente(true)} />}
          <Box sx={{ display: 'flex', flexDirection: { xs: 'column-reverse', sm: 'row' }, justifyContent: 'flex-end', gap: 3, '& .MuiButton-root': TOCA }}>
            {(conQr || estado === 'terminado') && <Button variant="outlined" color="error" onClick={() => abrirConfirmar('cancelar')} sx={{ mr: { sm: 'auto' } }}>Cancelar pre-registro</Button>}
            {/* El principal, al final: a la derecha, y arriba en el celular. */}
            {urgeOtro && aCaja(estado === 'registrado')}
            {conQr && <Button key="nuevo" variant={urgeOtro ? 'contained' : 'outlined'} disabled={enviando} onClick={() => abrirConfirmar('nuevo')}>QR nuevo</Button>}
            {!urgeOtro && aCaja(conQr || estado === 'registrado')}
            {yaTermino && <Button variant="contained" onClick={onRetomar}>Retomar pre-registro</Button>}
            {vencido && <Button variant="contained" onClick={onOtro}>Crear otro</Button>}
          </Box>
        </Box>
      </Panel>
      {confirmando && (
        <Dialog open aria-labelledby={id} onClose={cerrar}>
          <TituloDeDialogo id={id} onCerrar={cerrar}>{confirmando === 'cancelar' ? '¿Cancelar el pre-registro?' : '¿Crear un QR nuevo?'}</TituloDeDialogo>
          <DialogContent sx={{ display: 'grid', gap: 3 }}>
            <div>{confirmando === 'cancelar' ? `${estado === 'terminado' ? 'Su código' : 'El enlace'} deja de servir y se borra lo que ya llenó.` : conCorreo ? 'El QR de antes y los correos enviados dejan de servir. Lo que ya llenó se conserva: sigue con el nuevo.' : 'El enlace de antes deja de servir. Lo que ya llenó se conserva: sigue con el nuevo.'}</div>
            {confirmando === 'nuevo' && conCorreo && agotados && <div>Ya no quedan envíos por correo: tendrá que escanearlo.</div>}
            {error !== null && <AvisoDeError titulo={confirmando === 'cancelar' ? 'No se canceló.' : qrEnDuda ? 'No sabemos si se creó el QR nuevo.' : 'No se creó el QR nuevo.'}>{porQueNo(error)}</AvisoDeError>}
          </DialogContent>
          <DialogActions sx={{ ...pieDeFormulario, '& .MuiButton-root': TOCA }}>
            {confirmando === 'cancelar' ? <>
              <Button variant="outlined" color="error" loading={ocupado} disabled={ocupado} onClick={() => void hacer()}>Sí, cancelar</Button>
              <Button variant="contained" autoFocus disabled={ocupado} onClick={cerrar}>Dejarlo</Button>
            </> : <>
              <Button variant="outlined" disabled={ocupado} onClick={cerrar}>Volver</Button>
              <Button variant="contained" autoFocus loading={ocupado} disabled={ocupado} onClick={() => void hacer()}>Crear QR nuevo</Button>
            </>}
          </DialogActions>
        </Dialog>
      )}
    </>
  )
}
