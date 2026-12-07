import ErrorIcon from '@mui/icons-material/Error'
import LockIcon from '@mui/icons-material/LockOutlined'
import ReportIcon from '@mui/icons-material/Report'
import Box from '@mui/material/Box'
import Button from '@mui/material/Button'
import Checkbox from '@mui/material/Checkbox'
import Dialog from '@mui/material/Dialog'
import DialogActions from '@mui/material/DialogActions'
import DialogContent from '@mui/material/DialogContent'
import DialogTitle from '@mui/material/DialogTitle'
import FormControlLabel from '@mui/material/FormControlLabel'
import LinearProgress from '@mui/material/LinearProgress'
import Typography from '@mui/material/Typography'
import { useMutation } from '@tanstack/react-query'
import { useEffect, useRef, useState } from 'react'
import { api } from '../../api/cliente'
import type { components } from '../../api/tipos'
import { Panel } from '../../componentes/Panel'
import { colores } from '../../tema/tokens'
import { Tecla } from '../../componentes/Tecla'
import { descargarArchivo } from '../../lib/descarga'
import { formatoMes } from '../../lib/formato'
import { exigir } from '../../sesion/sesion'
import { mensajeDe } from './datos'

type Resumen = components['schemas']['ResumenImportacionDto']
type TagImportado = components['schemas']['TagImportadoDto']

const MONO = { fontFamily: "'Atkinson Hyperlegible Mono', monospace", fontVariantNumeric: 'tabular-nums' } as const
const ADMIN: Record<string, string> = { activo: '—', sacado: 'SACADO', cancelado: 'CANCELADO' }

const porEstado = (t?: Record<string, number>) =>
  Object.entries(t ?? {}).map(([k, n]) => `${k} ${n}`).join(', ') || 'sin TAGs'

/** Título de sección con ícono: el error y la advertencia se distinguen por título, ícono y texto, no solo por color (FX-16). */
function TituloDeSeccion({ icono, color, children }: { icono: 'error' | 'advertencia'; color: string; children: string }) {
  const Icono = icono === 'error' ? ReportIcon : ErrorIcon
  return (
    <Typography variant="h2" component="h2" sx={{ fontSize: 15, fontWeight: 700, mb: 3, display: 'flex', alignItems: 'center', gap: 1, color }}>
      <Icono aria-hidden="true" sx={{ fontSize: 20 }} />
      {children}
    </Typography>
  )
}

/** REQ-128: el TAG tiene cobros en InnovAccess y la reimportación no cambia su pagado hasta. Etiqueta neutra, nunca un color de cobranza. */
function Conservado() {
  return (
    <Box sx={{ display: 'inline-flex', alignItems: 'center', gap: 1, flexWrap: 'wrap' }}>
      <Box component="span" sx={{ display: 'inline-flex', alignItems: 'center', gap: 0.5, px: 1, border: 1, borderColor: 'text.secondary', borderRadius: 0.5, color: 'text.secondary', fontWeight: 600, fontSize: 13 }}>
        <LockIcon aria-hidden="true" sx={{ fontSize: 14 }} />
        Conservado
      </Box>
      <Typography component="span" variant="body2" color="text.secondary">tiene cobros en InnovAccess: no cambia su pagado hasta</Typography>
    </Box>
  )
}

function Conteo({ n, texto, error }: { n: number; texto: string; error?: boolean }) {
  return (
    <Box sx={{ px: 3, py: 2, bgcolor: 'background.paper', border: 1, borderColor: error && n > 0 ? 'error.main' : 'hairline', borderRadius: 1.5, display: 'flex', alignItems: 'baseline', gap: 1.5 }}>
      <Typography component="span" sx={{ fontSize: 28, color: error && n > 0 ? 'error.main' : 'text.primary' }}>{n}</Typography>
      <Typography component="span">{texto}</Typography>
    </Box>
  )
}

// Captura 14 (T-21) y FX-16: sube un archivo, ve qué pasaría (nada se guarda) y confirma solo las filas válidas.
export function Importacion({ privada }: { privada: string }) {
  const entrada = useRef<HTMLInputElement>(null)
  const [archivo, setArchivo] = useState<string | null>(null)
  const [resumen, setResumen] = useState<Resumen | null>(null)
  const [soloDiferencias, setSoloDiferencias] = useState(false)
  const [confirmando, setConfirmando] = useState(false)
  const [hecho, setHecho] = useState<components['schemas']['ConfirmadaDto'] | null>(null)

  const subir = useMutation({
    mutationFn: (f: File) =>
      exigir(api.POST('/api/v1/importaciones', {
        body: { archivo: f as unknown as string },
        bodySerializer: () => { const d = new FormData(); d.append('archivo', f); return d },
      })),
    onSuccess: setResumen,
  })
  const confirmar = useMutation({
    mutationFn: (id: string) => exigir(api.POST('/api/v1/importaciones/{id}/confirmar', { params: { path: { id } } })),
    onSuccess: (r) => { setConfirmando(false); setHecho(r) },
  })
  const plantilla = useMutation({ mutationFn: () => descargarArchivo('/api/v1/importaciones/plantilla', 'plantilla-innovaccess.xlsx') })

  const validas = resumen ? resumen.conteos.nuevas + resumen.conteos.actualizadas + resumen.conteos.sinCambios : 0
  const cancelar = () => { setResumen(null); setArchivo(null); setSoloDiferencias(false); setConfirmando(false); subir.reset(); confirmar.reset() }
  const reiniciar = () => { cancelar(); setHecho(null) }

  // Enter importa y Esc cancela mientras se ve la vista previa (el foco no esté en un botón, campo ni diálogo).
  useEffect(() => {
    if (!resumen || hecho) return
    const alTeclear = (e: KeyboardEvent) => {
      if (e.defaultPrevented || document.querySelector('[role="dialog"]')) return
      const destino = e.target as HTMLElement
      if (e.key === 'Escape') { e.preventDefault(); cancelar() }
      else if (e.key === 'Enter' && validas > 0 && !destino.closest('button, a, input, textarea, select')) { e.preventDefault(); setConfirmando(true) }
    }
    window.addEventListener('keydown', alTeclear)
    return () => window.removeEventListener('keydown', alTeclear)
    // eslint-disable-next-line react-hooks/exhaustive-deps -- `cancelar` solo limpia estado local
  }, [resumen, hecho, validas])

  if (hecho) {
    return (
      <Panel titulo="Importación guardada" destacado>
        <Typography role="status">Se guardaron {hecho.conteos.nuevas} filas nuevas y {hecho.conteos.actualizadas} actualizadas en {privada}. {hecho.conteos.sinCambios} no cambiaron y {resumen?.conteos.conError ?? hecho.conteos.conError} con error no entraron.{hecho.conteos.conservados > 0 && ` ${hecho.conteos.conservados} se conservaron porque tienen cobros en InnovAccess.`}</Typography>
        {resumen && resumen.unidadesNuevas.length > 0 && <Typography>Unidades creadas: {resumen.unidadesNuevas.join(', ')}.</Typography>}
        {resumen && resumen.diferenciasEstatus.porTag > 0 && <Typography>Diferencias de ESTATUS: {resumen.diferenciasEstatus.porTag}. Se importó el estado calculado por InnovAccess.</Typography>}
        <Button variant="contained" onClick={reiniciar} sx={{ mt: 3 }}>Importar otro archivo</Button>
      </Panel>
    )
  }

  if (!resumen) {
    return (
      <Box sx={{ display: 'grid', gap: 3, maxWidth: 720 }}>
        <Panel titulo="Elige el archivo">
          <Typography sx={{ mb: 2 }}>Excel (.xlsx) o CSV con las hojas Calles, Titulares, Vehiculos y Tags de la plantilla. Primero se ve una vista previa: no se guarda nada hasta que confirmes.</Typography>
          <Box sx={{ display: 'flex', gap: 3, alignItems: 'center', flexWrap: 'wrap' }}>
            <Button variant="contained" disabled={subir.isPending} onClick={() => entrada.current?.click()}>Elegir archivo</Button>
            <Button variant="outlined" disabled={plantilla.isPending} onClick={() => plantilla.mutate()}>Descargar la plantilla</Button>
            <input
              ref={entrada}
              type="file"
              hidden
              data-testid="archivo-importacion"
              aria-label="Archivo de importación"
              accept=".xlsx,.csv"
              onChange={(e) => {
                const f = e.target.files?.[0]
                e.target.value = ''
                if (f) { setArchivo(f.name); subir.mutate(f) }
              }}
            />
          </Box>
          {subir.isPending && (
            <Box sx={{ mt: 3 }}>
              <Typography role="status" sx={{ mb: 1 }}>Analizando {archivo}…</Typography>
              <LinearProgress aria-label="Analizando el archivo" />
            </Box>
          )}
          {mensajeDe(subir.error) && <Typography role="alert" color="error" sx={{ mt: 2 }}>{mensajeDe(subir.error)}</Typography>}
          {mensajeDe(plantilla.error) && <Typography role="alert" color="error" sx={{ mt: 2 }}>{mensajeDe(plantilla.error)}</Typography>}
        </Panel>
      </Box>
    )
  }

  const tags: TagImportado[] = soloDiferencias ? resumen.tags.filter((t) => t.diferencia) : resumen.tags
  const c = resumen.conteos
  const dif = resumen.diferenciasEstatus

  return (
    <>
      <Typography variant="body2" color="text.secondary" sx={{ mb: 2 }}>Archivo: {archivo} · Vista previa: aún no se guardó nada.</Typography>
      <Box sx={{ display: 'flex', gap: 3, flexWrap: 'wrap', mb: 4 }}>
        <Conteo n={c.nuevas} texto="filas nuevas" />
        <Conteo n={c.actualizadas} texto="actualizadas" />
        <Conteo n={c.sinCambios} texto="sin cambios" />
        <Conteo n={c.conAdvertencia} texto="con advertencia (sí entran)" />
        <Conteo n={c.conservados} texto="conservados" />
        <Conteo n={c.conError} texto="con error (no entran)" error />
      </Box>
      <Box sx={{ display: 'grid', gridTemplateColumns: resumen.tags.length ? 'minmax(0, 1fr) minmax(0, 1.2fr)' : 'minmax(0, 1fr)', gap: 4, alignItems: 'start', maxWidth: 1300 }}>
        <Box sx={{ display: 'grid', gap: 4 }}>
          <Panel aria-label={`Errores (${resumen.errores.length})`}>
            <TituloDeSeccion icono="error" color={colores.error}>{`Errores (${resumen.errores.length}): estas filas no se importan`}</TituloDeSeccion>
            {resumen.errores.length === 0 && <Typography role="status">Ninguna fila trae errores.</Typography>}
            {resumen.errores.map((e, i) => (
              <Box key={i} sx={{ mb: 2 }}>
                <Typography sx={{ fontWeight: 700 }}>Hoja {e.hoja} · fila {e.fila} · columna {e.columna}</Typography>
                <Typography>{e.motivo}</Typography>
              </Box>
            ))}
            {resumen.noNormalizadas.length > 0 && (
              <>
                <Typography component="h3" sx={{ fontWeight: 700, mt: 2, color: 'error.main' }}>Direcciones que no se pudieron normalizar ({resumen.noNormalizadas.length})</Typography>
                {resumen.noNormalizadas.map((d, i) => <Typography key={i}>Fila {d.fila} · "{d.direccion}" · {d.motivo}</Typography>)}
              </>
            )}
          </Panel>
          <Panel aria-label={`Advertencias (${resumen.advertencias.length})`}>
            <TituloDeSeccion icono="advertencia" color={colores.faltaDato}>{`Advertencias (${resumen.advertencias.length}): estas filas sí se importan, con el ajuste que dice cada una`}</TituloDeSeccion>
            {resumen.advertencias.length === 0 && <Typography role="status">Ninguna fila trae advertencias.</Typography>}
            {resumen.advertencias.map((w, i) => (
              <Box key={i} sx={{ mb: 2 }}>
                <Typography sx={{ fontWeight: 700 }}>Hoja {w.hoja} · fila {w.fila} · columna {w.columna}</Typography>
                <Typography>{w.motivo}</Typography>
              </Box>
            ))}
          </Panel>
          <Panel titulo="Unidades">
            <Typography>{resumen.unidadesNuevas.length === 0 ? 'No se crea ninguna unidad.' : `${resumen.unidadesNuevas.length} ${resumen.unidadesNuevas.length === 1 ? 'unidad nueva' : 'unidades nuevas'}: ${resumen.unidadesNuevas.join(', ')}.`}</Typography>
            <Typography variant="body2" color="text.secondary" sx={{ mt: 2 }}>La columna REVISIÓN del archivo, si la trae, se ignora.</Typography>
          </Panel>
        </Box>

        {resumen.tags.length > 0 && (
          <Panel titulo="TAGs: pagado hasta y estado, Excel contra InnovAccess">
            <FormControlLabel control={<Checkbox checked={soloDiferencias} onChange={(e) => setSoloDiferencias(e.target.checked)} />} label={`Solo diferencias (${dif.porTag})`} />
            <Box component="table" aria-label="TAGs de la importación" sx={{ width: '100%', borderCollapse: 'collapse', mt: 1, '& th, & td': { textAlign: 'left', py: 0.75, pr: 2 } }}>
              <thead><tr><th scope="col">TAG</th><th scope="col">Pagado</th><th scope="col">Adm.</th><th scope="col">Excel</th><th scope="col">InnovAccess</th><th scope="col">Diferencia</th></tr></thead>
              <tbody>
                {tags.map((t) => (
                  <tr key={t.numero}>
                    <td style={MONO}>{t.numero}</td>
                    <td>
                      {t.pagadoHasta ? formatoMes(t.pagadoHasta) : 'Sin pagos'}
                      {t.accion === 'conservado' && <Conservado />}
                    </td>
                    <td>{ADMIN[t.estadoAdmin] ?? t.estadoAdmin}</td>
                    <td>{t.estatusExcel ?? '—'}</td>
                    <td>{t.estadoKeyloop}</td>
                    <td style={{ fontWeight: t.diferencia ? 700 : 400 }}>{t.estatusExcel === null ? '—' : t.diferencia ? '≠ DIFERENCIA' : t.estadoAdmin !== 'activo' ? 'no se compara' : 'igual'}</td>
                  </tr>
                ))}
              </tbody>
            </Box>
            <Typography variant="body2" color="text.secondary" sx={{ mt: 2 }}>Total por estado. Excel: {porEstado(dif.totales.excel)}. InnovAccess: {porEstado(dif.totales.keyloop)}.</Typography>
            <Typography sx={{ fontWeight: 700, mt: 1 }}>Se importa el estado calculado por InnovAccess. Las diferencias no bloquean la importación. SACAR pasa a SACADO y CANCELAR a CANCELADO.</Typography>
          </Panel>
        )}
      </Box>

      <Box sx={{ display: 'flex', gap: 3, justifyContent: 'flex-end', mt: 4, maxWidth: 1300 }}>
        <Button variant="outlined" onClick={cancelar} sx={{ gap: 2 }}>Cancelar <Tecla>Esc</Tecla></Button>
        <Button variant="contained" disabled={validas === 0} onClick={() => setConfirmando(true)} sx={{ gap: 2 }}>
          Importar {validas} {validas === 1 ? 'fila válida' : 'filas válidas'}{c.conAdvertencia > 0 && ` (${c.conAdvertencia} con ${c.conAdvertencia === 1 ? 'advertencia' : 'advertencias'})`} <Tecla sx={{ bgcolor: 'transparent', color: 'inherit', borderColor: 'currentColor' }}>Enter</Tecla>
        </Button>
      </Box>
      {validas === 0 && <Typography role="status" color="text.secondary" sx={{ textAlign: 'right', mt: 1 }}>No hay filas válidas: corrige el archivo y súbelo de nuevo.</Typography>}

      {confirmando && (
        <Dialog open onClose={() => setConfirmando(false)} maxWidth="xs" fullWidth aria-labelledby="importar-titulo">
          <DialogTitle id="importar-titulo" sx={{ fontWeight: 700 }}>Importar {validas} {validas === 1 ? 'fila válida' : 'filas válidas'} a {privada}</DialogTitle>
          <DialogContent>
            <Typography>Se guardan todas juntas o no se guarda ninguna. {c.conError > 0 ? `Las ${c.conError} filas con error no entran.` : 'Ninguna fila trae errores.'}{c.conAdvertencia > 0 && ` Las ${c.conAdvertencia} con advertencia entran con el ajuste indicado.`} Desde InnovAccess no se deshace.</Typography>
            {confirmar.isError && <Typography role="alert" color="error" sx={{ mt: 2 }}>{mensajeDe(confirmar.error)} No se guardó nada: puedes reintentar.</Typography>}
          </DialogContent>
          <DialogActions sx={{ p: 4, pt: 0 }}>
            <Button variant="outlined" autoFocus onClick={() => setConfirmando(false)}>Volver</Button>
            <Button variant="contained" disabled={confirmar.isPending} onClick={() => confirmar.mutate(resumen.id)}>{confirmar.isError ? 'Reintentar' : 'Importar'}</Button>
          </DialogActions>
        </Dialog>
      )}
    </>
  )
}
