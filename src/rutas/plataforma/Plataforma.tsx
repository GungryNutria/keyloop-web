import Box from '@mui/material/Box'
import Button from '@mui/material/Button'
import MenuItem from '@mui/material/MenuItem'
import Typography from '@mui/material/Typography'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { useState } from 'react'
import { api } from '../../api/cliente'
import { Campo } from '../../componentes/Campo'
import { Cargando, ErrorConReintento, SinPermiso } from '../../componentes/Estados'
import { Panel, PanelConfirmar } from '../../componentes/Panel'
import { exigir, type SesionVista } from '../../sesion/sesion'
import { mensajeDe } from '../configuracion/datos'

const ZONA = 'America/Monterrey'
const SOLO_ENTEROS = /^\d+$/

function useEmpresas() {
  return useQuery({
    queryKey: ['plataforma'],
    queryFn: async () => {
      const empresas = await exigir(api.GET('/api/v1/plataforma/empresas'))
      return Promise.all(
        empresas.map(async (e) => ({
          ...e,
          privadas: await exigir(api.GET('/api/v1/plataforma/empresas/{id}/privadas', { params: { path: { id: e.id } } })),
        })),
      )
    },
  })
}

type Empresa = NonNullable<ReturnType<typeof useEmpresas>['data']>[number]

// Capturas B9 y B19 (FX-26). El operador no ve caja, titulares ni tickets.
function AltaPrivada({ empresa, onListo }: { empresa: Empresa; onListo: () => void }) {
  const [nombre, setNombre] = useState('')
  const [organizacion, setOrganizacion] = useState('')
  const [folio, setFolio] = useState('1')
  const [copiar, setCopiar] = useState('')
  const [resumen, setResumen] = useState(false)
  const clientes = useQueryClient()
  const valido = nombre.trim() !== '' && organizacion.trim() !== '' && SOLO_ENTEROS.test(folio) && Number(folio) >= 1

  const crear = useMutation({
    mutationFn: () =>
      exigir(api.POST('/api/v1/plataforma/empresas/{id}/privadas', {
        params: { path: { id: empresa.id } },
        body: { nombre: nombre.trim(), organizacionCarga: organizacion.trim(), zonaHoraria: ZONA, folioInicial: Number(folio), modalidadCobro: 'por_tag', ...(copiar ? { copiarConfiguracionDe: copiar } : {}) },
      })),
    onSuccess: () => { void clientes.invalidateQueries({ queryKey: ['plataforma'] }); onListo() },
  })

  return (
    <Box sx={{ display: 'grid', gridTemplateColumns: { xs: '1fr', md: 'minmax(0, 1.4fr) minmax(0, 1fr)' }, gap: 4, alignItems: 'start' }}>
      <Panel titulo={`Dar de alta privada en ${empresa.nombre}`}>
        <Box component="form" noValidate onSubmit={(e) => { e.preventDefault(); if (valido) setResumen(true) }} onKeyDown={(e) => { if (e.key === 'Escape') onListo() }} sx={{ display: 'grid', gridTemplateColumns: { xs: '1fr', md: '1fr 1fr' }, gap: 3 }}>
          <Campo etiqueta="Nombre de la privada" autoFocus value={nombre} onChange={(e) => { setNombre(e.target.value); setResumen(false) }} />
          <Campo etiqueta="Organización para la carga al panel" value={organizacion} onChange={(e) => { setOrganizacion(e.target.value); setResumen(false) }} />
          <Campo etiqueta="Folio inicial (propio, nunca se copia)" value={folio} error={!SOLO_ENTEROS.test(folio) || Number(folio) < 1} helperText="Entero, 1 o más." onChange={(e) => { setFolio(e.target.value); setResumen(false) }} />
          <Campo etiqueta="Modalidad de cobro" select value="por_tag" helperText="El cobro por unidad llegará más adelante; hoy solo existe Por TAG.">
            <MenuItem value="por_tag">Por TAG</MenuItem>
          </Campo>
          <Box sx={{ gridColumn: '1 / -1' }}>
            <Campo etiqueta={`Copiar configuración de… (opcional, solo privadas de ${empresa.nombre})`} select value={copiar} onChange={(e) => { setCopiar(e.target.value); setResumen(false) }}>
              <MenuItem value="">No copiar</MenuItem>
              {empresa.privadas.map((p) => <MenuItem key={p.id} value={p.id}>{p.nombre}</MenuItem>)}
            </Campo>
          </Box>
          <Box sx={{ gridColumn: '1 / -1', display: 'flex', gap: 3, justifyContent: 'flex-end' }}>
            <Button variant="outlined" onClick={onListo}>Cancelar</Button>
            <Button type="submit" variant="contained" disabled={!valido}>Ver resumen</Button>
          </Box>
        </Box>
        {resumen && (
          <Box sx={{ mt: 4 }}>
            <PanelConfirmar
              titulo="Resumen antes de guardar"
              filas={[['Privada', `${nombre.trim()} · ${organizacion.trim()} · folio inicial ${folio} · Por TAG`]]}
              nota={copiar ? `Se copia la configuración de ${empresa.privadas.find((p) => p.id === copiar)?.nombre}.` : 'Sin copiar configuración: el administrador debe configurar los precios antes de cobrar.'}
              cargando={crear.isPending}
              error={mensajeDe(crear.error)}
              onConfirmar={() => crear.mutate()}
              onVolver={() => setResumen(false)}
            />
          </Box>
        )}
      </Panel>
      <Panel titulo="Al copiar la configuración">
        <Typography variant="subtitle2" color="primary">Se copia</Typography>
        <Typography>Precios, tasa de IVA, ciclos escolares, meses de gracia, días de aviso, descuentos, formato del ticket y categorías de la carga.</Typography>
        <Typography variant="subtitle2" color="error" sx={{ mt: 2 }}>No se copia</Typography>
        <Typography>Titulares, unidades, calles, TAGs, marbetes, tickets y folios.</Typography>
      </Panel>
    </Box>
  )
}

function AltaEmpresa({ onListo }: { onListo: () => void }) {
  const [v, setV] = useState({ empresa: '', adminNombre: '', usuario: '', contrasena: '', privada: '', organizacion: '', folio: '1' })
  const [resumen, setResumen] = useState(false)
  const [hecho, setHecho] = useState<string | null>(null)
  const clientes = useQueryClient()
  const poner = (k: keyof typeof v) => (e: { target: { value: string } }) => { setV({ ...v, [k]: e.target.value }); setResumen(false) }
  const valido = Object.entries(v).every(([k, x]) => (k === 'folio' ? SOLO_ENTEROS.test(x) && Number(x) >= 1 : x.trim() !== '')) && v.contrasena.length >= 10

  const crear = useMutation({
    mutationFn: async () => {
      const e = await exigir(api.POST('/api/v1/plataforma/empresas', { body: { nombre: v.empresa.trim(), admin: { usuario: v.usuario.trim(), nombre: v.adminNombre.trim(), contrasenaInicial: v.contrasena } } }))
      await exigir(api.POST('/api/v1/plataforma/empresas/{id}/privadas', {
        params: { path: { id: e.id } },
        body: { nombre: v.privada.trim(), organizacionCarga: v.organizacion.trim(), zonaHoraria: ZONA, folioInicial: Number(v.folio), modalidadCobro: 'por_tag' },
      }))
    },
    onSuccess: () => { void clientes.invalidateQueries({ queryKey: ['plataforma'] }); setHecho(`Se creó la empresa ${v.empresa.trim()}, su administrador ${v.usuario.trim()} y su primera privada ${v.privada.trim()}.`) },
  })

  if (hecho) return (
    <Panel titulo="Empresa creada">
      <Typography role="status">{hecho}</Typography>
      <Button variant="contained" sx={{ mt: 3 }} onClick={onListo}>Listo</Button>
    </Panel>
  )

  return (
    <Box sx={{ display: 'grid', gridTemplateColumns: { xs: '1fr', md: 'minmax(0, 1.4fr) minmax(0, 1fr)' }, gap: 4, alignItems: 'start' }}>
      <Panel titulo="Dar de alta empresa">
        <Box component="form" noValidate onSubmit={(e) => { e.preventDefault(); if (valido) setResumen(true) }} onKeyDown={(e) => { if (e.key === 'Escape') onListo() }} sx={{ display: 'grid', gridTemplateColumns: { xs: '1fr', md: '1fr 1fr' }, gap: 3 }}>
          <Typography variant="subtitle2" color="primary" sx={{ gridColumn: '1 / -1' }}>Empresa</Typography>
          <Box sx={{ gridColumn: '1 / -1' }}><Campo etiqueta="Nombre de la empresa" autoFocus value={v.empresa} onChange={poner('empresa')} /></Box>
          <Typography variant="subtitle2" color="primary" sx={{ gridColumn: '1 / -1' }}>Primer administrador</Typography>
          <Campo etiqueta="Nombre" value={v.adminNombre} onChange={poner('adminNombre')} />
          <Campo etiqueta="Usuario" value={v.usuario} onChange={poner('usuario')} autoComplete="off" />
          <Box sx={{ gridColumn: '1 / -1' }}>
            <Campo etiqueta="Contraseña inicial (mínimo 10 caracteres)" type="password" value={v.contrasena} onChange={poner('contrasena')} autoComplete="new-password"
              error={v.contrasena !== '' && v.contrasena.length < 10} helperText={v.contrasena !== '' && v.contrasena.length < 10 ? 'Faltan caracteres: mínimo 10.' : undefined} />
          </Box>
          <Typography variant="subtitle2" color="primary" sx={{ gridColumn: '1 / -1' }}>Primera privada</Typography>
          <Campo etiqueta="Nombre de la privada" value={v.privada} onChange={poner('privada')} />
          <Campo etiqueta="Organización para la carga al panel" value={v.organizacion} onChange={poner('organizacion')} />
          <Campo etiqueta="Folio inicial (propio)" value={v.folio} onChange={poner('folio')} error={!SOLO_ENTEROS.test(v.folio) || Number(v.folio) < 1} />
          <Campo etiqueta="Modalidad de cobro" select value="por_tag"><MenuItem value="por_tag">Por TAG</MenuItem></Campo>
          <Box sx={{ gridColumn: '1 / -1', display: 'flex', gap: 3, justifyContent: 'flex-end' }}>
            <Button variant="outlined" onClick={onListo}>Cancelar</Button>
            <Button type="submit" variant="contained" disabled={!valido}>Ver resumen</Button>
          </Box>
        </Box>
      </Panel>
      {resumen && (
        <PanelConfirmar
          titulo="Resumen antes de guardar"
          filas={[['Empresa', v.empresa.trim()], ['Administrador', `${v.adminNombre.trim()} · ${v.usuario.trim()}`], ['Privada', `${v.privada.trim()} · ${v.organizacion.trim()} · folio inicial ${v.folio} · Por TAG`]]}
          nota="Sin copiar configuración: el administrador debe configurar los precios antes de cobrar."
          cargando={crear.isPending}
          error={mensajeDe(crear.error)}
          onConfirmar={() => crear.mutate()}
          onVolver={() => setResumen(false)}
        />
      )}
    </Box>
  )
}

export function Plataforma({ sesion }: { sesion: SesionVista }) {
  const lista = useEmpresas()
  const [modo, setModo] = useState<{ tipo: 'lista' } | { tipo: 'empresa' } | { tipo: 'privada'; empresa: Empresa }>({ tipo: 'lista' })
  if (sesion.usuario.rol !== 'operador') return <SinPermiso pantalla="Plataforma" quien="del operador" rol={sesion.usuario.rol} />
  if (lista.isPending) return <Cargando />
  if (lista.isError) return <ErrorConReintento error={lista.error} onReintentar={() => void lista.refetch()} />
  const volver = () => setModo({ tipo: 'lista' })

  return (
    <>
      <Box sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', mb: 3 }}>
        <Box>
          <Typography variant="h1" component="h1">Empresas y privadas</Typography>
          <Typography variant="body2" color="text.secondary">El operador no ve caja, titulares ni tickets.</Typography>
        </Box>
        {modo.tipo === 'lista' && <Button variant="outlined" onClick={() => setModo({ tipo: 'empresa' })}>Dar de alta empresa</Button>}
      </Box>
      {modo.tipo === 'empresa' && <AltaEmpresa onListo={volver} />}
      {modo.tipo === 'privada' && <AltaPrivada empresa={modo.empresa} onListo={volver} />}
      {modo.tipo === 'lista' && (
        <Box sx={{ display: 'grid', gap: 3, maxWidth: 720 }}>
          {lista.data.length === 0 && <Typography color="text.secondary">Todavía no hay empresas. Da de alta la primera.</Typography>}
          {lista.data.map((e) => (
            <Panel key={e.id} titulo={e.nombre}>
              <Typography>{e.privadas.map((p) => p.nombre).join(', ') || 'Sin privadas'}</Typography>
              <Button variant="outlined" sx={{ mt: 2 }} onClick={() => setModo({ tipo: 'privada', empresa: e })} aria-label={`Dar de alta privada en ${e.nombre}`}>
                Dar de alta privada
              </Button>
            </Panel>
          ))}
        </Box>
      )}
    </>
  )
}
