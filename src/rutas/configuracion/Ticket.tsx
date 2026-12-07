import Box from '@mui/material/Box'
import Button from '@mui/material/Button'
import Typography from '@mui/material/Typography'
import { useMutation, useQueryClient } from '@tanstack/react-query'
import { useEffect, useId, useRef, useState } from 'react'
import { api } from '../../api/cliente'
import { useAviso } from '../../componentes/Avisos'
import { Campo } from '../../componentes/Campo'
import { Cargando, ErrorConReintento } from '../../componentes/Estados'
import { Panel } from '../../componentes/Panel'
import { imprimirPdf } from '../../lib/impresion'
import { celularValido, limpiarCelular } from '../../lib/validar'
import { exigir } from '../../sesion/sesion'
import { mensajeDe, useConfiguracion } from './datos'

// FX-8.1 y FX-9 (REQ-34, AC-32, AC-UX-16): el espacio publicitario y el teléfono de emergencia del ticket, con
// la vista previa en vivo del rollo. Los límites son los de la API: 6 renglones de 40 caracteres.
const RENGLONES = 6
const CARACTERES = 40
const ESPERA_MS = 400

// La impresora del ticket y la API solo aceptan Latin-1 imprimible (0x20-0x7E y 0xA0-0xFF, más saltos de línea): letras con acento, números y signos comunes; no emojis ni controles.
const FUERA_DE_LATIN1 = /[^\x20-\x7E\xA0-\xFF\r\n]/g

/** Recorta lo escrito o pegado al límite del rollo: sin renglones de más ni renglones largos, y sin lo que no se imprime. */
function ajustar(texto: string): string {
  return texto.replace(FUERA_DE_LATIN1, '').replace(/\r\n?/g, '\n').split('\n').slice(0, RENGLONES).map((r) => r.slice(0, CARACTERES)).join('\n')
}
const renglonesUsados = (texto: string) => (texto.trim() === '' ? 0 : texto.trimEnd().split('\n').length)
const soloDigitos = (t: string) => limpiarCelular(t).replace(/-/g, '')

/** PDF de 80 mm del ticket de muestra con lo que se está escribiendo; no guarda nada. Espera ESPERA_MS al teclear. */
function useVistaPrevia(texto: string, telefono: string | null) {
  const [url, setUrl] = useState<string | null>(null)
  const [pdf, setPdf] = useState<{ blob: Blob; clave: string } | null>(null)
  const [estado, setEstado] = useState<'cargando' | 'listo' | 'error'>('cargando')
  const [intento, setIntento] = useState(0)
  const vigente = useRef<string | null>(null)
  const clave = JSON.stringify([texto, telefono])
  useEffect(() => {
    const control = new AbortController()
    const t = setTimeout(() => {
      setEstado('cargando')
      exigir(api.POST('/api/v1/configuracion/ticket/vista-previa', { body: { textoPublicitario: texto.trim() === '' ? null : texto.trimEnd(), telefonoEmergencia: telefono }, parseAs: 'blob', signal: control.signal }))
        .then((blob) => {
          if (vigente.current) URL.revokeObjectURL(vigente.current)
          vigente.current = URL.createObjectURL(blob as unknown as Blob)
          setPdf({ blob: blob as unknown as Blob, clave })
          setUrl(vigente.current)
          setEstado('listo')
        })
        .catch(() => { if (!control.signal.aborted) setEstado('error') })
    }, ESPERA_MS)
    return () => { clearTimeout(t); control.abort() }
  }, [texto, telefono, clave, intento])
  useEffect(() => () => { if (vigente.current) URL.revokeObjectURL(vigente.current) }, [])
  // Solo hay PDF imprimible cuando es el de lo que está escrito ahora, no el de la versión anterior que aún se ve.
  const imprimible = estado === 'listo' && pdf?.clave === clave ? pdf.blob : null
  return { url, imprimible, estado, reintentar: () => setIntento((i) => i + 1) }
}

function FormTicket({ textoGuardado, telefonoGuardado }: { textoGuardado: string; telefonoGuardado: string }) {
  const clientes = useQueryClient()
  const avisar = useAviso()
  const idContador = useId()
  const [texto, setTexto] = useState(textoGuardado)
  const [telefono, setTelefono] = useState(telefonoGuardado)
  const [sinImprimir, setSinImprimir] = useState(false)
  const digitos = soloDigitos(telefono)
  const telefonoMalo = digitos !== '' && !celularValido(digitos)
  const usados = renglonesUsados(texto)
  const lleno = texto.split('\n').length >= RENGLONES
  const cambia = texto.trimEnd() !== textoGuardado || digitos !== telefonoGuardado
  const vista = useVistaPrevia(texto, telefonoMalo || digitos === '' ? null : digitos)

  const guardar = useMutation({
    mutationFn: () => exigir(api.PATCH('/api/v1/configuracion', { body: { textoPublicitario: texto.trim() === '' ? '' : texto.trimEnd(), telefonoEmergencia: digitos === '' ? null : digitos } })),
    onSuccess: () => { void clientes.invalidateQueries({ queryKey: ['configuracion'] }); avisar('Guardado. Aplica a los tickets siguientes.') },
  })
  const imprimirPrueba = () => {
    if (vista.imprimible) imprimirPdf(vista.imprimible).catch(() => avisar('No se pudo mandar la prueba a imprimir.'))
  }
  const descartar = () => { setTexto(textoGuardado); setTelefono(telefonoGuardado); guardar.reset() }
  const error = mensajeDe(guardar.error)

  return (
    <Box sx={{ display: 'grid', gridTemplateColumns: { xs: '1fr', md: 'minmax(0, 1fr) minmax(0, 1fr)' }, gap: 4, alignItems: 'start' }}>
      <Panel titulo="Espacio y teléfono del ticket">
        <Campo
          etiqueta="Espacio publicitario (opcional)"
          multiline
          minRows={RENGLONES}
          value={texto}
          onChange={(e) => { setSinImprimir(new RegExp(FUERA_DE_LATIN1).test(e.target.value)); setTexto(ajustar(e.target.value)); guardar.reset() }}
          slotProps={{ htmlInput: { 'aria-describedby': idContador, style: { textAlign: 'center' } } }}
        />
        <Typography id={idContador} variant="body2" color="text.secondary" sx={{ mt: 1 }}>
          {usados === 0 ? 'Sin espacio publicitario: el ticket no lo imprime.' : `${usados} de ${RENGLONES} renglones`} · máximo {CARACTERES} caracteres por renglón
        </Typography>
        <Typography role="status" variant="body2" sx={{ mt: 0.5, minHeight: 20 }}>
          {[
            lleno ? `Llegaste al límite de ${RENGLONES} renglones: es lo que cabe en el rollo.` : '',
            sinImprimir ? 'Se quitaron emojis o símbolos que la impresora del ticket no imprime. Usa letras, números y acentos.' : '',
          ].filter(Boolean).join(' ')}
        </Typography>

        {/* La ayuda del teléfono va igual que los demás textos de ayuda del formulario: letra body2, sin sangría y a todo el ancho. */}
        <Box sx={{ mt: 3, '& .MuiInputBase-root': { maxWidth: 280 }, '& .MuiFormHelperText-root': { mx: 0, mt: 1, typography: 'body2' } }}>
          <Campo
            etiqueta="Teléfono de emergencia (opcional)"
            type="tel"
            autoComplete="off"
            value={telefono}
            error={telefonoMalo}
            helperText={telefonoMalo ? 'El teléfono tiene 10 dígitos.' : '10 dígitos. Vacío, el ticket no imprime ese bloque.'}
            onChange={(e) => { setTelefono(e.target.value.replace(/[^\d\s-]/g, '')); guardar.reset() }}
            slotProps={{ htmlInput: { inputMode: 'numeric', maxLength: 14 } }}
          />
        </Box>

        {error && <Typography role="alert" sx={{ mt: 3, color: 'error.main' }}>{error}</Typography>}
        <Box sx={{ display: 'flex', gap: 2, mt: 4 }}>
          <Button variant="contained" disabled={!cambia || telefonoMalo || guardar.isPending} onClick={() => guardar.mutate()}>Guardar</Button>
          <Button variant="outlined" disabled={!cambia || guardar.isPending} onClick={descartar}>Descartar</Button>
        </Box>
        <Typography variant="body2" color="text.secondary" sx={{ mt: 2 }}>Los cambios aplican a los tickets que se impriman después. Solo cambian esta privada.</Typography>
      </Panel>

      <Panel titulo="Vista previa en vivo · rollo de 80 mm, monocromo">
        <Box sx={{ display: 'flex', gap: 3, flexDirection: { xs: 'column', md: 'row' }, alignItems: { xs: 'stretch', md: 'flex-start' } }}>
          <Box sx={{ position: 'relative', flex: '0 0 auto', width: { xs: '100%', md: 300 }, maxWidth: 300, mx: { xs: 'auto', md: 0 } }}>
            {vista.url && (
              <Box
                component="iframe"
                title="Vista previa del ticket de 80 mm"
                src={`${vista.url}#toolbar=0&navpanes=0&view=FitH`}
                sx={{ display: 'block', width: '100%', height: 560, border: 1, borderColor: 'hairline', bgcolor: 'background.paper', opacity: vista.estado === 'cargando' ? 0.5 : 1 }}
              />
            )}
            {!vista.url && vista.estado !== 'error' && <Cargando filas={6} />}
            {vista.estado === 'error' && (
              <Box role="alert" sx={{ p: 3, border: 1, borderColor: 'error.main', borderRadius: 1 }}>
                <Typography sx={{ mb: 2 }}>No se pudo generar la vista previa.</Typography>
                <Button variant="outlined" onClick={vista.reintentar}>Reintentar</Button>
              </Box>
            )}
            <Button variant="outlined" sx={{ mt: 2 }} disabled={!vista.imprimible} onClick={imprimirPrueba}>Imprimir prueba</Button>
          </Box>
          <Box sx={{ flex: 1, minWidth: 0 }}>
            <Typography variant="body2" color="text.secondary">Con la publicidad vacía, el recuadro desaparece y no deja hueco.</Typography>
            <Typography variant="body2" color="text.secondary" sx={{ mt: 2 }}>El contador impide pasar de {RENGLONES} renglones para que el recuadro quepa en el rollo.</Typography>
            <Typography role="status" variant="body2" sx={{ mt: 2 }}>{vista.estado === 'cargando' && vista.url ? 'Actualizando…' : ''}</Typography>
          </Box>
        </Box>
      </Panel>
    </Box>
  )
}

export function Ticket() {
  const config = useConfiguracion()
  if (config.isPending) return <Cargando />
  if (config.isError) return <ErrorConReintento error={config.error} onReintentar={() => void config.refetch()} />
  return <FormTicket key={config.dataUpdatedAt} textoGuardado={config.data.textoPublicitario ?? ''} telefonoGuardado={config.data.telefonoEmergencia ?? ''} />
}
