import Box from '@mui/material/Box'
import Button from '@mui/material/Button'
import Typography from '@mui/material/Typography'
import { useQueryClient } from '@tanstack/react-query'
import { useRef, useState } from 'react'
import { api } from '../../api/cliente'
import { comoErrorDeApi, errorDeRed } from '../../api/errores'
import { Panel, PanelConfirmar } from '../../componentes/Panel'
import { claveSesion, exigir, type SesionVista } from '../../sesion/sesion'
import { useLogo } from '../shell/useLogo'
import { subirVersionLogo, useVersionLogo } from '../shell/versionLogo'
import { mensajeDe } from './datos'

type Ambito = 'empresa' | 'privada'
const TIPOS = ['image/png', 'image/jpeg', 'image/webp']
const MAXIMO = 1024 * 1024

async function subir(ambito: Ambito, archivo: File): Promise<void> {
  const cuerpo = new FormData()
  cuerpo.append('archivo', archivo)
  let r: Response
  try {
    r = await fetch(`/api/v1/configuracion/logo?ambito=${ambito}`, { method: 'PUT', body: cuerpo, credentials: 'same-origin' })
  } catch {
    throw errorDeRed()
  }
  if (!r.ok) throw comoErrorDeApi(r.status, await r.json().catch(() => null))
}

// Capturas B7. La vista previa es el logo ya resuelto de la privada activa, en color y en monocromo.
export function Logo({ sesion }: { sesion: SesionVista }) {
  const clientes = useQueryClient()
  const entrada = useRef<HTMLInputElement>(null)
  const [ambito, setAmbito] = useState<Ambito>('empresa')
  const [error, setError] = useState<string | null>(null)
  const version = useVersionLogo()
  const [quitando, setQuitando] = useState(false)
  const [ocupado, setOcupado] = useState(false)
  const [aviso, setAviso] = useState<string | null>(null)
  const privada = sesion.privadaActiva?.nombre ?? ''
  const empresa = sesion.empresa?.nombre ?? ''

  async function elegido(archivo: File | undefined) {
    if (!archivo) return
    setAviso(null)
    if (!TIPOS.includes(archivo.type)) return setError(`${archivo.name} no se puede usar: solo PNG, JPEG o WebP. El logo anterior no cambió.`)
    if (archivo.size > MAXIMO) return setError(`${archivo.name} pesa más de 1 MB. El logo anterior no cambió.`)
    setError(null)
    setOcupado(true)
    try {
      await subir(ambito, archivo)
      subirVersionLogo()
      void clientes.invalidateQueries({ queryKey: claveSesion })
      setAviso(ambito === 'empresa' ? 'Logo de la empresa guardado.' : `Logo de ${privada} guardado.`)
    } catch (e) {
      setError(`${mensajeDe(e)} El logo anterior no cambió.`)
    } finally {
      setOcupado(false)
    }
  }

  function abrir(a: Ambito) {
    setAmbito(a)
    entrada.current?.click()
  }

  async function quitar() {
    setOcupado(true)
    try {
      await exigir(api.DELETE('/api/v1/configuracion/logo', { params: { query: { ambito: 'privada' } } }))
      subirVersionLogo()
      void clientes.invalidateQueries({ queryKey: claveSesion })
      setQuitando(false)
      setAviso(`${privada} vuelve a usar el logo de la empresa.`)
    } catch (e) {
      setError(mensajeDe(e))
    } finally {
      setOcupado(false)
    }
  }

  const color = useLogo('color', true, version, sesion.privadaActiva?.id)
  const mono = useLogo('mono', true, version, sesion.privadaActiva?.id)

  return (
    <Box sx={{ display: 'grid', gridTemplateColumns: { xs: '1fr', md: 'minmax(0, 1fr) minmax(0, 1fr)' }, gap: 4, alignItems: 'start' }}>
      <Box sx={{ display: 'grid', gap: 4 }}>
        <input ref={entrada} type="file" accept={TIPOS.join(',')} hidden aria-label="Archivo del logo" onChange={(e) => { void elegido(e.target.files?.[0]); e.target.value = '' }} />
        <Panel titulo={`Logo de la empresa (${empresa})`}>
          <Button variant="outlined" disabled={ocupado} onClick={() => abrir('empresa')}>Subir o reemplazar el de la empresa</Button>
          <Typography variant="body2" sx={{ color: 'text.secondary', mt: 2 }}>
            PNG con fondo transparente (recomendado), JPEG o WebP. Hasta 2000 × 2000 px y 1 MB; de cuadrado a 4:1.
          </Typography>
        </Panel>
        <Panel titulo={`Logo de esta privada (${privada})`}>
          <Box sx={{ display: 'flex', gap: 3 }}>
            <Button variant="outlined" disabled={ocupado} onClick={() => abrir('privada')}>Subir logo propio</Button>
            <Button variant="outlined" color="error" disabled={ocupado} onClick={() => setQuitando(true)}>Quitar el de la privada</Button>
          </Box>
          <Typography variant="body2" sx={{ color: 'text.secondary', mt: 2 }}>
            Quitar el de la privada pide confirmación y vuelve al logo de la empresa. Sin ningún logo, se muestra el nombre de la privada.
          </Typography>
        </Panel>
        {error && <Typography role="alert" color="error">{error}</Typography>}
        {aviso && <Typography role="status" color="primary">{aviso}</Typography>}
        {quitando && (
          <PanelConfirmar
            titulo={`Quitar el logo propio de ${privada}`}
            nota="Volverá a usar el logo de la empresa. No cambia las otras privadas."
            textoConfirmar="Quitar"
            cargando={ocupado}
            onConfirmar={() => void quitar()}
            onVolver={() => setQuitando(false)}
          />
        )}
      </Box>

      <Panel titulo="Vista previa del logo vigente">
        {!color ? (
          <Typography>Sin logo: se muestra el nombre de la privada, {privada}.</Typography>
        ) : (
          <Box sx={{ display: 'grid', gap: 3 }}>
            <Typography variant="subtitle2">Placa del riel</Typography>
            <Box sx={{ bgcolor: 'rail.main', p: 3, display: 'flex', alignItems: 'center', gap: 3, color: 'rail.text' }}>
              <Box sx={{ width: 40, height: 32, bgcolor: '#fff', borderRadius: '4px', display: 'grid', placeItems: 'center' }}>
                <img src={color} alt="Logo en color" style={{ maxWidth: 40, maxHeight: 32 }} />
              </Box>
              {privada}
            </Box>
            <Typography variant="subtitle2">Ticket de 80 mm (monocromo: blanco y negro, sin grises)</Typography>
            <Box sx={{ border: 1, borderColor: 'text.primary', p: 3, textAlign: 'center', bgcolor: '#fff' }}>
              {mono && <img src={mono} alt="Logo monocromo" style={{ maxWidth: 160, maxHeight: 64 }} />}
              <Typography sx={{ fontWeight: 700 }}>{privada}</Typography>
            </Box>
          </Box>
        )}
      </Panel>
    </Box>
  )
}
