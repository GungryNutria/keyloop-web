import Box from '@mui/material/Box'
import Button from '@mui/material/Button'
import Checkbox from '@mui/material/Checkbox'
import FormControlLabel from '@mui/material/FormControlLabel'
import MenuItem from '@mui/material/MenuItem'
import Table from '@mui/material/Table'
import TableBody from '@mui/material/TableBody'
import TableCell from '@mui/material/TableCell'
import TableHead from '@mui/material/TableHead'
import TableRow from '@mui/material/TableRow'
import ToggleButton from '@mui/material/ToggleButton'
import ToggleButtonGroup from '@mui/material/ToggleButtonGroup'
import Typography from '@mui/material/Typography'
import { useMutation, useQueryClient } from '@tanstack/react-query'
import { useState } from 'react'
import { api } from '../../api/cliente'
import { Campo } from '../../componentes/Campo'
import { Cargando, ErrorConReintento } from '../../componentes/Estados'
import { Panel } from '../../componentes/Panel'
import { ROL_ETIQUETA, exigir, type SesionVista } from '../../sesion/sesion'
import { Desplazable } from '../corte/reporte/piezas'
import { mensajeDe, useUsuarios, type Usuario } from './datos'
import { DialogoRestablecer, FALTAN_CARACTERES, LARGO_MINIMO } from './DialogoRestablecer'

type RolEmpresa = Usuario['rol']
const ROLES: RolEmpresa[] = ['administrador', 'supervisor', 'cajero']

// Capturas B8. El administrador no lleva privadas asignadas: ve todas las de la empresa.
export function Usuarios({ sesion }: { sesion: SesionVista }) {
  const lista = useUsuarios()
  const clientes = useQueryClient()
  const privadas = sesion.privadas
  const nombreDe = (id: string) => privadas.find((p) => p.id === id)?.nombre ?? id
  const [filtro, setFiltro] = useState('todas')
  const [usuario, setUsuario] = useState('')
  const [nombre, setNombre] = useState('')
  const [contrasena, setContrasena] = useState('')
  const [rol, setRol] = useState<RolEmpresa>('cajero')
  const [asignadas, setAsignadas] = useState<string[]>([])
  const [restableciendo, setRestableciendo] = useState<Usuario | null>(null)

  const sinPrivadas = rol !== 'administrador' && asignadas.length === 0
  const completo = usuario.trim() !== '' && nombre.trim() !== '' && contrasena.length >= LARGO_MINIMO && !sinPrivadas
  const refrescar = () => void clientes.invalidateQueries({ queryKey: ['usuarios'] })

  const crear = useMutation({
    mutationFn: () =>
      exigir(api.POST('/api/v1/usuarios', {
        body: { usuario: usuario.trim(), nombre: nombre.trim(), rol, contrasena, ...(rol === 'administrador' ? {} : { privadaIds: asignadas }) },
      })),
    onSuccess: () => { refrescar(); setUsuario(''); setNombre(''); setContrasena(''); setAsignadas([]) },
  })
  const alternar = useMutation({
    mutationFn: (u: Usuario) => exigir(api.PATCH('/api/v1/usuarios/{id}', { params: { path: { id: u.id } }, body: { activo: !u.activo } })),
    onSuccess: refrescar,
  })

  if (lista.isPending) return <Cargando />
  if (lista.isError) return <ErrorConReintento error={lista.error} onReintentar={() => void lista.refetch()} />
  const visibles = lista.data.filter((u) => filtro === 'todas' || u.privadaIds.includes(filtro))

  return (
    <Box sx={{ display: 'grid', gridTemplateColumns: { xs: '1fr', md: 'minmax(0, 1.5fr) minmax(0, 1fr)' }, gap: 4, alignItems: 'start' }}>
      <Panel titulo={`Usuarios de ${sesion.empresa?.nombre ?? ''}`}>
        <Box sx={{ maxWidth: 260, mb: 3 }}>
          <Campo etiqueta="Privada" select value={filtro} onChange={(e) => setFiltro(e.target.value)}>
            <MenuItem value="todas">Todas las privadas de la empresa</MenuItem>
            {privadas.map((p) => <MenuItem key={p.id} value={p.id}>{p.nombre}</MenuItem>)}
          </Campo>
        </Box>
        <Desplazable nombre="Usuarios">
          <Table aria-label="Usuarios">
            <TableHead>
              <TableRow>
                <TableCell>Usuario</TableCell>
                <TableCell>Rol</TableCell>
                <TableCell>Privadas</TableCell>
                <TableCell>Estado</TableCell>
              </TableRow>
            </TableHead>
            <TableBody>
              {visibles.length === 0 && <TableRow><TableCell colSpan={4}>Nadie tiene asignada esta privada.</TableCell></TableRow>}
              {visibles.map((u) => (
                <TableRow key={u.id}>
                  <TableCell>{u.usuario}</TableCell>
                  <TableCell>{ROL_ETIQUETA[u.rol]}</TableCell>
                  <TableCell>{u.rol === 'administrador' ? 'Todas' : u.privadaIds.map(nombreDe).join(', ')}</TableCell>
                  <TableCell>
                    {u.activo ? 'Activo' : 'Desactivado'}
                    {/* El margen negativo compensa el relleno del botón: su texto queda alineado con el estado. */}
                    <Box sx={{ display: 'flex', flexWrap: 'wrap', ml: -4 }}>
                      <Button variant="text" size="small" sx={{ height: 28 }} disabled={alternar.isPending} onClick={() => alternar.mutate(u)} aria-label={`${u.activo ? 'Desactivar' : 'Activar'} ${u.usuario}`}>
                        {u.activo ? 'Desactivar' : 'Activar'}
                      </Button>
                      {/* La propia se cambia en «Cambiar contraseña», que pide la actual. */}
                      {u.id !== sesion.usuario.id && (
                        <Button variant="text" size="small" sx={{ height: 'auto', minHeight: 28, py: 1, lineHeight: 1.35, textAlign: 'left' }} onClick={() => setRestableciendo(u)} aria-label={`Restablecer contraseña de ${u.usuario}`}>
                          Restablecer contraseña
                        </Button>
                      )}
                    </Box>
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </Desplazable>
        {mensajeDe(alternar.error) && <Typography role="alert" color="error" sx={{ mt: 2 }}>{mensajeDe(alternar.error)}</Typography>}
        <Typography variant="body2" sx={{ color: 'text.secondary', mt: 2 }}>
          El filtro muestra a quienes tienen asignada la privada. Desactivar a alguien cierra sus sesiones.
        </Typography>
      </Panel>

      <Panel titulo="Alta de usuario">
        <Box component="form" noValidate onSubmit={(e) => { e.preventDefault(); if (completo) crear.mutate() }} sx={{ display: 'grid', gap: 3 }}>
          <Campo etiqueta="Usuario" value={usuario} onChange={(e) => setUsuario(e.target.value)} autoComplete="off" />
          <Campo etiqueta="Nombre" value={nombre} onChange={(e) => setNombre(e.target.value)} />
          <Campo etiqueta={`Contraseña inicial (mínimo ${LARGO_MINIMO} caracteres)`} type="password" value={contrasena} onChange={(e) => setContrasena(e.target.value)} autoComplete="new-password"
            error={contrasena !== '' && contrasena.length < LARGO_MINIMO} helperText={contrasena !== '' && contrasena.length < LARGO_MINIMO ? FALTAN_CARACTERES : undefined} />
          <Box>
            <Typography variant="subtitle2" id="rol-usuario" sx={{ mb: 1 }}>Rol</Typography>
            <ToggleButtonGroup exclusive color="primary" size="small" value={rol} aria-labelledby="rol-usuario" onChange={(_, v: RolEmpresa | null) => v && setRol(v)}>
              {ROLES.map((r) => <ToggleButton key={r} value={r} sx={{ textTransform: 'none', height: 36 }}>{ROL_ETIQUETA[r]}</ToggleButton>)}
            </ToggleButtonGroup>
          </Box>
          {rol === 'administrador' ? (
            <Typography variant="body2" sx={{ color: 'text.secondary' }}>Con rol Administrador, las casillas se sustituyen por “Todas las privadas de la empresa”.</Typography>
          ) : (
            <Box role="group" aria-labelledby="privadas-usuario">
              <Typography variant="subtitle2" id="privadas-usuario">Privadas asignadas</Typography>
              {privadas.map((p) => (
                <FormControlLabel key={p.id} sx={{ display: 'flex' }} label={p.nombre}
                  control={<Checkbox checked={asignadas.includes(p.id)} onChange={(e) => setAsignadas(e.target.checked ? [...asignadas, p.id] : asignadas.filter((a) => a !== p.id))} />} />
              ))}
              {sinPrivadas && <Typography role="alert" color="error">Marca al menos una privada para guardar.</Typography>}
            </Box>
          )}
          {mensajeDe(crear.error) && <Typography role="alert" color="error">{mensajeDe(crear.error)}</Typography>}
          <Button type="submit" variant="contained" disabled={!completo || crear.isPending}>Crear usuario</Button>
        </Box>
      </Panel>
      {restableciendo && <DialogoRestablecer usuario={restableciendo} onCerrar={() => setRestableciendo(null)} />}
    </Box>
  )
}
