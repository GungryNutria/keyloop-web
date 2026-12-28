import CheckIcon from '@mui/icons-material/Check'
import Box from '@mui/material/Box'
import Button from '@mui/material/Button'
import Typography from '@mui/material/Typography'
import { useMutation, useQueryClient } from '@tanstack/react-query'
import { Navigate, useLocation, useNavigate, useParams } from 'react-router-dom'
import { api } from '../../api/cliente'
import { Cargando, ErrorConReintento } from '../../componentes/Estados'
import { Ruta } from '../../componentes/Ruta'
import { useBajoMd } from '../../lib/medidas'
import { exigir, useSesion } from '../../sesion/sesion'
import { cobranza } from '../../tema/tokens'
import { useConfiguracion } from '../configuracion/datos'
import { textoDe } from '../titular/campos'
import { ValorCompletable } from '../titular/Completar'
import { DatosImpresos, useDomicilio } from '../firmas/DatosImpresos'
import { ListaDeFirmas } from '../firmas/ListaDeFirmas'
import { detenido, renglonesDeFirma } from '../firmas/textos'
import { TIPO_TITULAR, useFicha } from '../titular/datos'
import { SUPERFICIE } from '../titular/Seccion'
import { useDocumentos } from './datos'
import { ListaDeDocumentos } from './ListaDeDocumentos'
import { FALTA, TOCA } from './piezas'
import { cuantosFaltan } from './textos'

/** De dónde se llega: del ticket de un alta (`Cobro` o `Entrega`), o de un alta sin TAG. Desde la ficha no hay nada. */
export type DesdeElAlta = 'Cobro' | 'Entrega' | 'sinTag'

/** Spec 045 (frames 06 a 08, 10, 22, 26 y 29): lo que se le pide a la persona, por subir y por firmar. */
export function Documentos() {
  const { id = '' } = useParams()
  const navegar = useNavigate()
  const clientes = useQueryClient()
  const desde = (useLocation().state as { alta?: DesdeElAlta } | null)?.alta
  const ficha = useFicha(id)
  const f = ficha.data
  const { q, vigente: d, poner, releer } = useDocumentos(id, f ? `${f.tipo} ${f.tenencia ?? ''}` : '', !!f)
  const zona = useConfiguracion().data?.zonaHoraria
  const sesion = useSesion().data
  const rol = sesion?.usuario.rol
  const privada = sesion?.privadaActiva?.nombre ?? ''
  const domicilio = useDomicilio(f?.unidad, privada)
  const bajoMd = useBajoMd()
  const completar = useMutation({
    mutationFn: (tenencia: string) => exigir(api.POST('/api/v1/titulares/{id}/completar', { params: { path: { id } }, body: { tenencia: tenencia as 'propietario' | 'inquilino' } })),
    onSuccess: (nueva) => clientes.setQueryData(['titular', id], nueva),
  })

  // Si lo que falla es una relectura se queda lo que hay: aquí puede haber fotos sin subir.
  if (ficha.isError && !f) return <ErrorConReintento error={ficha.error} onReintentar={() => void ficha.refetch()} />
  if (q.isError && !q.data) return <ErrorConReintento error={q.error} onReintentar={() => void q.refetch()} />
  if (!f || q.isPending) return <Cargando />
  const aLaFicha = `/titular/${id}`
  const paraSubir = !!d && d.requeridos.length + d.documentos.length > 0
  const paraFirmar = !!d && renglonesDeFirma(d, f.tipo).actuales.length > 0
  // Apagada, de una API anterior, dado de baja o alguien a quien no se le pide nada.
  if (!d || f.estado !== 'activo' || (!paraSubir && !paraFirmar)) return <Navigate to={aLaFicha} replace state={desde === 'sinTag' ? { sinTag: true } : null} />

  const faltan = cuantosFaltan(d)
  const terminar = () => {
    if (desde && desde !== 'sinTag') void navegar('/')
    else void navegar(aLaFicha, { state: desde === 'sinTag' ? { sinTag: true } : null })
  }
  const sinTenencia = f.tipo === 'residente' && !f.tenencia
  const pasos = ['Titular', 'Vehículos', 'TAGs', ...(desde && desde !== 'sinTag' ? [desde] : [])]
  return (
    <Box sx={{ maxWidth: 900, display: 'grid', gridTemplateColumns: 'minmax(0, 1fr)', gap: 3 }}>
      <Box>
        <Ruta tramos={[{ etiqueta: 'Caja', a: '/' }, { etiqueta: f.nombre, a: aLaFicha }, { etiqueta: 'Documentos' }]} />
        <Typography variant="h1" component="h1" sx={{ overflowWrap: 'anywhere' }}>Documentos de {f.nombre}</Typography>
        <div role="status">
          {TIPO_TITULAR[f.tipo]}{f.tenencia ? `, ${textoDe('tenencia', f.tenencia).toLowerCase()}` : ''} · {faltan > 0 ? <Box component="span" sx={FALTA}>{faltan === 1 ? 'Falta 1' : `Faltan ${faltan}`}</Box> : <Box component="span" sx={{ color: cobranza.ok.ink, fontWeight: 600 }}>Completos</Box>}
        </div>
      </Box>
      {desde && !bajoMd && (
        <Box role="list" aria-label="Pasos del alta" sx={{ display: 'flex', gap: 2 }}>
          {[...pasos, 'Documentos'].map((p) => {
            const aqui = p === 'Documentos'
            return (
              <Box key={p} role="listitem" aria-current={aqui ? 'step' : undefined} sx={{ display: 'inline-flex', alignItems: 'center', gap: 1, px: 3, py: 1.5, borderRadius: 1.5, border: 1, fontWeight: 600, borderColor: aqui ? 'primary.main' : 'hairline', bgcolor: aqui ? 'primary.main' : 'background.paper', color: aqui ? 'primary.contrastText' : cobranza.ok.ink }}>
                {!aqui && <CheckIcon aria-hidden="true" sx={{ fontSize: 16 }} />}{p}{!aqui && <Box component="span" sx={{ position: 'absolute', width: '1px', height: '1px', overflow: 'hidden', clip: 'rect(0 0 0 0)' }}>, listo</Box>}
              </Box>
            )
          })}
        </Box>
      )}
      {sinTenencia && (
        <Box role="note" sx={{ ...SUPERFICIE, px: 4, py: 2, display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: 2 }}>
          <strong>Falta saber si es propietario o inquilino.</strong>
          <ValorCompletable campo="tenencia" clave="tenencia" valor={null} marcar={false} textoVacio="" puedeCompletar onGuardar={(v) => completar.mutateAsync(v)} onConflicto={() => void ficha.refetch()} />
        </Box>
      )}
      {paraSubir && <Box component="section" aria-labelledby="para-subir" sx={SUPERFICIE}>
        <Typography id="para-subir" component="h2" sx={{ fontSize: 16, fontWeight: 700, px: 4, py: 2.5 }}>Para subir</Typography>
        <ListaDeDocumentos titularId={id} nombre={f.nombre} d={d} rol={rol} zona={zona} activo enFicha={false} onLista={poner} onReleer={releer} />
      </Box>}
      {paraFirmar && <Box component="section" aria-labelledby="para-firmar" sx={SUPERFICIE}>
        {/* Aquí, a la derecha del título, va «Firmar en su celular» (frame 14) cuando su API esté lista. */}
        <Typography id="para-firmar" component="h2" sx={{ fontSize: 16, fontWeight: 700, px: 4, py: 2.5 }}>Para firmar</Typography>
        {d.firmasPendientes.some((p) => !detenido(p)) && <DatosImpresos titularId={id} nombre={f.nombre} domicilio={domicilio} />}
        <ListaDeFirmas titularId={id} tipo={f.tipo} nombre={f.nombre} domicilio={domicilio.domicilio} privada={privada} atendio={sesion?.usuario.nombre ?? ''} d={d} rol={rol} zona={zona} activo enFicha={false} onLista={poner} onReleer={releer} />
      </Box>}
      <Box sx={{ display: 'flex', flexDirection: { xs: 'column', md: 'row' }, alignItems: { xs: 'stretch', md: 'center' }, justifyContent: 'flex-end', gap: 3 }}>
        {faltan > 0 && <Box sx={{ color: 'text.secondary' }}>La ficha dirá «Faltan documentos».</Box>}
        <Button variant={faltan > 0 ? 'outlined' : 'contained'} onClick={terminar} sx={{ ...TOCA, px: 4 }}>{faltan > 0 ? 'Terminar después' : 'Terminar'}</Button>
      </Box>
    </Box>
  )
}
