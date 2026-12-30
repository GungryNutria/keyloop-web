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
import { ErrorDeApi, esDeLaApi, noSeGuardo } from '../../api/errores'
import type { components } from '../../api/tipos'
import { Panel } from '../../componentes/Panel'
import { colores } from '../../tema/tokens'
import { Tecla } from '../../componentes/Tecla'
import { descargarArchivo } from '../../lib/descarga'
import { borrarPorSaber, guardarPorSaber, leerPorSaber } from '../../lib/importacionPorSaber'
import { formatoMes, formatoNumero } from '../../lib/formato'
import { textoDeCobranza } from '../../lib/estadoCobranza'
import { exigir } from '../../sesion/sesion'
import { mensajeDe } from './datos'
import { ImportacionPorSaber } from './ImportacionPorSaber'
import { PanelCambios } from './PanelCambios'
import { DescargarDomicilios, DescargarNoCoinciden, PanelDomicilios, PanelNoCoinciden } from './PanelDomicilios'
import { AvisoCaja, ID_NOTA_CAJA, PanelHistorial } from './PanelHistorial'
import { agregadoDialogoAmbos, celdasQueEntran, cuerpoDialogoHistorial, esSoloHistorial, modoImportacion, textoBotonImportar, textoFinalHistorial, textoNadaQueImportar, tituloDialogo } from './textosHistorial'
import { useTandas, VerMas } from './Tandas'
import { erroresAparte, muestraDeClaves, noCambiaNada, quienEntra, textoFuera, type QuienEntra } from './textosDomicilios'
import { totalesInnovAccess } from './textosImportacion'

type Resumen = components['schemas']['ResumenImportacionDto']
type TagImportado = components['schemas']['TagImportadoDto']

const MONO = { fontFamily: "'Atkinson Hyperlegible Mono', monospace", fontVariantNumeric: 'tabular-nums' } as const
// Con miles de TAGs o cientos de advertencias la lista se desplaza dentro de su tarjeta (mismas medidas que la de Carga al panel).
const LISTA_DESPLAZABLE = {
  maxHeight: { xs: 320, md: 'max(15rem, calc(100vh - 29rem))' },
  overflow: 'auto',
  overscrollBehavior: 'contain',
  '&:focus-visible': { outline: 2, outlineColor: 'primary.main', outlineOffset: 2 },
} as const
const ADMIN: Record<string, string> = { activo: '—', cancelado: 'CANCELADO' }

// El Excel se muestra como venga en el archivo; lo de InnovAccess, por etiqueta visible (`totalesInnovAccess`, specs 017 y 019).
const porEstado = (t?: Record<string, number>) => Object.entries(t ?? {}).map(([k, n]) => `${k} ${n}`).join(', ') || 'sin TAGs'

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
      <Typography component="span" variant="body2" sx={{ color: 'text.secondary' }}>tiene cobros en InnovAccess: no cambia su pagado hasta</Typography>
    </Box>
  )
}

function Conteo({ n, texto, error }: { n: number; texto: string; error?: boolean }) {
  return (
    <Box sx={{ px: 3, py: 2, bgcolor: 'background.paper', border: 1, borderColor: error && n > 0 ? 'error.main' : 'hairline', borderRadius: 1.5, display: 'flex', alignItems: 'baseline', gap: 1.5 }}>
      <Typography component="span" sx={{ fontSize: 28, color: error && n > 0 ? 'error.main' : 'text.primary' }}>{formatoNumero(n)}</Typography>
      <Typography component="span">{texto}</Typography>
    </Box>
  )
}

/** Errores o advertencias: por tandas y con desplazamiento propio. */
function ListaDeFilas({ nombre, filas }: { nombre: string; filas: Resumen['errores'] }) {
  const tandas = useTandas(filas.length)
  if (filas.length === 0) return null
  return (
    <>
      <Box role="region" aria-label={`${nombre}, desplazable`} tabIndex={0} sx={LISTA_DESPLAZABLE}>
        {filas.slice(0, tandas.vistas).map((e, i) => (
          <Box key={i} id={tandas.idDe(i)} tabIndex={-1} sx={{ mb: 2, outlineOffset: -2 }}>
            <Typography sx={{ fontWeight: 700 }}>Hoja {e.hoja} · fila {e.fila} · columna {e.columna}</Typography>
            <Typography>{e.motivo}</Typography>
          </Box>
        ))}
      </Box>
      <VerMas tandas={tandas} que={nombre.toLowerCase()} />
    </>
  )
}

/** Con la API anterior a la E2 (sin `noCoinciden`): se ven aquí, sin descarga. */
function DireccionesDeAntes({ filas }: { filas: Resumen['noNormalizadas'] }) {
  const tandas = useTandas(filas.length)
  return (
    <>
      <Box role="region" aria-label="Direcciones que no se pudieron normalizar, desplazable" tabIndex={0} sx={LISTA_DESPLAZABLE}>
        {filas.slice(0, tandas.vistas).map((d, i) => <Typography key={i} id={tandas.idDe(i)} tabIndex={-1}>Fila {d.fila} · "{d.direccion}" · {d.motivo}</Typography>)}
      </Box>
      <VerMas tandas={tandas} que="direcciones" />
    </>
  )
}

/** Antes de confirmar: cuántas personas entran y cuántas quedan fuera. */
function Personas({ quien: { entran, fuera, tagsEntran, tagsFuera } }: { quien: QuienEntra }) {
  return (
    <Box role="group" aria-label="Personas del archivo" sx={{ display: 'flex', gap: 3, flexWrap: 'wrap', mb: 3, '& > *': { width: { xs: '100%', sm: 'auto' } } }}>
      {entran !== null && <Conteo n={entran} texto={entran === 1 ? 'persona entra' : 'personas entran'} />}
      <Conteo n={fuera} texto={fuera === 1 ? 'persona queda fuera' : 'personas quedan fuera'} error />
      {tagsEntran > 0 && <Conteo n={tagsEntran} texto={tagsEntran === 1 ? 'TAG entra' : 'TAGs entran'} />}
      {tagsFuera > 0 && <Conteo n={tagsFuera} texto={tagsFuera === 1 ? 'TAG queda fuera' : 'TAGs quedan fuera'} error />}
    </Box>
  )
}

function PanelErrores({ resumen, errores }: { resumen: Resumen; errores: Resumen['errores'] }) {
  return (
    <Panel aria-label={`Errores (${errores.length})`}>
      <TituloDeSeccion icono="error" color={colores.error}>{`Errores (${formatoNumero(errores.length)}): estas filas no se importan`}</TituloDeSeccion>
      {errores.length === 0 && <Typography role="status">{resumen.noCoinciden ? 'Ninguna otra fila trae errores.' : 'Ninguna fila trae errores.'}</Typography>}
      <ListaDeFilas nombre="Lista de errores" filas={errores} />
      {resumen.noCoinciden === undefined && resumen.noNormalizadas.length > 0 && (
        <>
          <Typography component="h3" sx={{ fontWeight: 700, mt: 2, color: 'error.main' }}>Direcciones que no se pudieron normalizar ({resumen.noNormalizadas.length})</Typography>
          <DireccionesDeAntes filas={resumen.noNormalizadas} />
        </>
      )}
    </Panel>
  )
}

function PanelAdvertencias({ advertencias }: { advertencias: Resumen['advertencias'] }) {
  return (
    <Panel aria-label={`Advertencias (${advertencias.length})`}>
      <TituloDeSeccion icono="advertencia" color={colores.faltaDato}>{`Advertencias (${formatoNumero(advertencias.length)}): estas filas sí se importan, con el ajuste que dice cada una`}</TituloDeSeccion>
      {advertencias.length === 0 && <Typography role="status">Ninguna fila trae advertencias.</Typography>}
      <ListaDeFilas nombre="Lista de advertencias" filas={advertencias} />
    </Panel>
  )
}

/** Spec 041: lo que cambió después de la vista previa (la caja lo vendió, se devolvió o se bloqueó) y por eso no se escribió. */
function Omitidos({ omitidos }: { omitidos: components['schemas']['TagOmitidoDto'][] }) {
  const n = omitidos.length
  return (
    <Box role="note" sx={{ mt: 3, border: 1, borderColor: 'text.primary', borderRadius: 1, px: 3, py: 2 }}>
      <TituloDeSeccion icono="advertencia" color={colores.faltaDato}>{`${n} ${n === 1 ? 'TAG no se importó: cambió' : 'TAGs no se importaron: cambiaron'} después de la vista previa`}</TituloDeSeccion>
      <Box component="ul" aria-label="TAGs que no se importaron" tabIndex={0} sx={{ ...LISTA_DESPLAZABLE, listStyle: 'none', m: 0, p: 0, display: 'grid', gap: 1 }}>
        {omitidos.map((x) => <li key={x.numero}><span style={{ ...MONO, fontWeight: 700 }}>{x.numero}</span> · {x.motivo}</li>)}
      </Box>
    </Box>
  )
}

function PanelUnidades({ unidades }: { unidades: string[] }) {
  return (
    <Panel titulo="Unidades">
      <Typography>{unidades.length === 0 ? 'No se crea ninguna unidad.' : `${formatoNumero(unidades.length)} ${unidades.length === 1 ? 'unidad nueva' : 'unidades nuevas'}: ${muestraDeClaves(unidades)}.`}</Typography>
      <Typography variant="body2" sx={{ color: 'text.secondary', mt: 2 }}>La columna REVISIÓN del archivo, si la trae, se ignora.</Typography>
    </Panel>
  )
}

function PanelTags({ resumen, soloDiferencias, onSoloDiferencias }: { resumen: Resumen; soloDiferencias: boolean; onSoloDiferencias: (v: boolean) => void }) {
  const tags: TagImportado[] = soloDiferencias ? resumen.tags.filter((t) => t.diferencia) : resumen.tags
  return (
    <Panel titulo="TAGs: pagado hasta y estado, Excel contra InnovAccess">
      <FormControlLabel control={<Checkbox checked={soloDiferencias} onChange={(e) => onSoloDiferencias(e.target.checked)} />} label={`Solo diferencias (${resumen.diferenciasEstatus.porTag})`} />
      <Box role="region" aria-label="TAGs de la importación, desplazable" tabIndex={0} sx={{ ...LISTA_DESPLAZABLE, mt: 1 }}>
        <Box component="table" aria-label="TAGs de la importación" sx={{ width: '100%', borderCollapse: 'collapse', '& th, & td': { textAlign: 'left', py: 0.75, pr: 2 }, '& thead th': { position: 'sticky', top: 0, zIndex: 1, bgcolor: 'background.paper', boxShadow: `inset 0 -1px ${colores.hairline}` } }}>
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
                <td>{textoDeCobranza(t.estadoKeyloop)}</td>
                <td style={{ fontWeight: t.diferencia ? 700 : 400 }}>{t.estatusExcel === null ? '—' : t.diferencia ? '≠ DIFERENCIA' : t.estadoAdmin !== 'activo' ? 'no se compara' : 'igual'}</td>
              </tr>
            ))}
          </tbody>
        </Box>
      </Box>
      <Typography variant="body2" sx={{ color: 'text.secondary', mt: 2 }}>Total por estado. Excel: {porEstado(resumen.diferenciasEstatus.totales.excel)}. InnovAccess: {totalesInnovAccess(resumen.diferenciasEstatus.totales.keyloop)}.</Typography>
      <Typography sx={{ fontWeight: 700, mt: 1 }}>Se importa el estado calculado por InnovAccess. Las diferencias no bloquean la importación. SACAR y CANCELAR del Excel pasan a Cancelado.</Typography>
    </Panel>
  )
}

const ID_ELEGIR = 'importar-elegir'
/** 409: ya se había guardado (un envío anterior cuya respuesta se perdió). Es el único que no significa «no se guardó». */
const YA_GUARDADA = 'IMPORTACION_RESUELTA'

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
  const [porSaber, setPorSaber] = useState(leerPorSaber)
  const olvidar = () => { borrarPorSaber(); setPorSaber(null) }
  /** Un envío se perdió sin respuesta: pudo guardarse. */
  const [enDuda, setEnDuda] = useState(false)
  const enviando = useRef(false)
  // Si se salió de la pantalla a media importación, su id se queda: al volver se dice cómo terminó.
  const montada = useRef(false)
  useEffect(() => { montada.current = true; return () => { montada.current = false } }, [])
  const confirmar = useMutation({
    mutationFn: (id: string) => exigir(api.POST('/api/v1/importaciones/{id}/confirmar', { params: { path: { id } } })),
    onSuccess: (r) => { if (!montada.current) return; olvidar(); setConfirmando(false); setHecho(r) },
    onError: (e, id) => {
      if (!montada.current) return
      if (e instanceof ErrorDeApi && e.error.codigo === YA_GUARDADA) { cancelar(); setPorSaber(id); return }
      // Con un envío anterior en duda, un 401 o un 500 no dicen cómo terminó aquel.
      const nadaSeGuardo = e instanceof ErrorDeApi && (noSeGuardo(e) || (!enDuda && esDeLaApi(e)))
      setEnDuda(!nadaSeGuardo)
      if (nadaSeGuardo) olvidar()
    },
    onSettled: () => { enviando.current = false },
  })
  const enviar = (id: string) => {
    // El segundo de un doble clic llega antes de que el botón se apague.
    if (enviando.current) return
    enviando.current = true
    guardarPorSaber(id)
    confirmar.mutate(id)
  }
  const guardando = confirmar.isPending
  useEffect(() => {
    if (!guardando) return
    const alSalir = (e: BeforeUnloadEvent) => e.preventDefault()
    window.addEventListener('beforeunload', alSalir)
    return () => window.removeEventListener('beforeunload', alSalir)
  }, [guardando])
  const plantilla = useMutation({ mutationFn: () => descargarArchivo('/api/v1/importaciones/plantilla', 'plantilla-innovaccess.xlsx') })

  const validas = resumen ? resumen.conteos.nuevas + resumen.conteos.actualizadas + resumen.conteos.sinCambios : 0
  // SPEC 015 (D-9): confirmar también con solo celdas del historial que entran (`validas > 0 || historialEntra`).
  const quien = resumen ? quienEntra(resumen) : null
  const fuera = quien ? textoFuera(quien) : ''
  // 409: algo cambió desde la vista previa. Reintentar daría lo mismo, hay que volver a subirlo; menos con `TITULAR_CAMBIO`, que fue un cruce del momento.
  const hayQueSubirOtraVez = confirmar.error instanceof ErrorDeApi && confirmar.error.estado === 409 && confirmar.error.error.codigo !== 'TITULAR_CAMBIO'
  const mensajeAlConfirmar = mensajeDe(confirmar.error) ?? ''
  const queHacer = enDuda ? ' No sabemos si se guardó. Reintenta: si ya se guardó, no se repite.'
    : !hayQueSubirOtraVez ? ' No se guardó nada: puedes reintentar.'
      : /no se guardó nada/i.test(mensajeAlConfirmar) ? '' : ' No se guardó nada: sube el archivo otra vez.'
  const noCambia = resumen !== null && noCambiaNada(resumen)
  const modo = modoImportacion(validas, resumen?.historial)
  const puedeImportar = modo !== 'nada' && !noCambia
  const cancelar = () => { setResumen(null); setArchivo(null); setSoloDiferencias(false); setConfirmando(false); setEnDuda(false); setPorSaber(leerPorSaber()); subir.reset(); confirmar.reset() }
  const reiniciar = () => { cancelar(); setHecho(null) }

  const subirOtraVez = () => {
    cancelar()
    setTimeout(() => document.getElementById(ID_ELEGIR)?.focus(), 0)
  }

  // Enter importa y Esc cancela mientras se ve la vista previa (el foco no esté en un botón, campo ni diálogo).
  useEffect(() => {
    if (!resumen || hecho) return
    const alTeclear = (e: KeyboardEvent) => {
      if (e.defaultPrevented || document.querySelector('[role="dialog"]')) return
      const destino = e.target as HTMLElement
      if (e.key === 'Escape') { e.preventDefault(); cancelar() }
      else if (e.key === 'Enter' && puedeImportar && !destino.closest('button, a, input, textarea, select')) { e.preventDefault(); setConfirmando(true) }
    }
    window.addEventListener('keydown', alTeclear)
    return () => window.removeEventListener('keydown', alTeclear)
    // eslint-disable-next-line react-hooks/exhaustive-deps -- `cancelar` solo limpia estado local
  }, [resumen, hecho, puedeImportar])

  if (hecho) {
    return (
      <Panel titulo="Importación guardada" destacado>
        {/* ConfirmadaDto no trae el historial (D-11): el mensaje usa el resumen de la vista previa, como unidadesNuevas. */}
        {resumen?.historial && esSoloHistorial(resumen) ? (
          <Typography role="status">{textoFinalHistorial(resumen.historial)}</Typography>
        ) : (
          <>
            <Typography role="status">Se guardaron {hecho.conteos.nuevas} filas nuevas y {hecho.conteos.actualizadas} actualizadas en {privada}. {hecho.conteos.sinCambios} no cambiaron y {resumen?.conteos.conError ?? hecho.conteos.conError} con error no entraron.{hecho.conteos.conservados > 0 && ` ${hecho.conteos.conservados} se conservaron porque tienen cobros en InnovAccess.`}</Typography>
            {resumen?.historial && (modo === 'ambos' || modo === 'historial') && <Typography>{textoFinalHistorial(resumen.historial)}</Typography>}
          </>
        )}
        {resumen && resumen.unidadesNuevas.length > 0 && <Typography>Unidades creadas: {muestraDeClaves(resumen.unidadesNuevas)}.</Typography>}
        {resumen && resumen.diferenciasEstatus.porTag > 0 && <Typography>Diferencias de ESTATUS: {resumen.diferenciasEstatus.porTag}. Se importó el estado calculado por InnovAccess.</Typography>}
        {fuera && <Typography>Quedaron fuera {fuera}.</Typography>}
        {resumen && !!resumen.noCoinciden && <Box sx={{ mt: 2 }}><DescargarNoCoinciden id={resumen.id}>Descargar los que no coincidieron</DescargarNoCoinciden></Box>}
        {hecho.omitidos?.length > 0 && <Omitidos omitidos={hecho.omitidos} />}
        <Button variant="contained" onClick={reiniciar} sx={{ mt: 3 }}>Importar otro archivo</Button>
      </Panel>
    )
  }

  if (!resumen) {
    return (
      <Box sx={{ display: 'grid', gap: 3, maxWidth: 720 }}>
        {porSaber && <ImportacionPorSaber key={porSaber} id={porSaber} privada={privada} onVista={() => { olvidar(); setTimeout(() => document.getElementById(ID_ELEGIR)?.focus(), 0) }} />}
        <Panel titulo="Elige el archivo">
          <Typography sx={{ mb: 2 }}>Excel (.xlsx) o CSV con las hojas Calles, Domicilios, Titulares, Vehiculos y Tags de la plantilla. Primero se ve una vista previa: no se guarda nada hasta que confirmes.</Typography>
          <Typography sx={{ mb: 2 }}>La hoja <Box component="strong" sx={{ fontWeight: 700 }}>Historial</Box> es opcional: trae cuántos meses pagó cada TAG en cada mes desde marzo de 2022 (columnas tag, mes y meses_pagados). Un archivo puede traer solo esa hoja.</Typography>
          <Box sx={{ display: 'flex', gap: 3, alignItems: 'center', flexWrap: 'wrap' }}>
            <Button id={ID_ELEGIR} variant="contained" disabled={subir.isPending} onClick={() => entrada.current?.click()}>Elegir archivo</Button>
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
          <DescargarDomicilios />
        </Panel>
      </Box>
    )
  }

  const c = resumen.conteos
  const h = resumen.historial
  const soloHistorial = esSoloHistorial(resumen)
  // Solo historial (frame 02): sin conteos de filas, Unidades ni TAGs; Errores y Advertencias solo si traen algo.
  const errores = erroresAparte(resumen)
  const verPersonas = quien !== null && (noCambia ? quien.fuera : (quien.entran ?? 0) + quien.fuera) > 0
  const verErrores = !soloHistorial || resumen.errores.length + resumen.noNormalizadas.length > 0
  const verAdvertencias = !soloHistorial || resumen.advertencias.length > 0
  const verTags = !soloHistorial && resumen.tags.length > 0

  return (
    <>
      <Typography variant="body2" sx={{ color: 'text.secondary', mb: 2 }}>Archivo: {archivo} · Vista previa: aún no se guardó nada.</Typography>
      {noCambia && (
        <Box role="status" sx={{ mb: 3, maxWidth: 1300, px: 4, py: 3, bgcolor: 'background.paper', border: 1, borderColor: 'text.primary', borderRadius: 1.5 }}>
          <Typography sx={{ fontSize: 18, fontWeight: 700 }}>Este archivo no cambia nada</Typography>
          <Typography>No hay nada que importar.</Typography>
        </Box>
      )}
      {verPersonas && <Personas quien={noCambia ? { ...quien, entran: null, tagsEntran: 0 } : quien} />}
      {!soloHistorial && (
        <Box role="group" aria-label="Filas de todas las hojas" sx={{ display: 'flex', gap: 3, flexWrap: 'wrap', mb: 4 }}>
          <Conteo n={c.nuevas} texto="filas nuevas" />
          <Conteo n={c.actualizadas} texto="actualizadas" />
          <Conteo n={c.sinCambios} texto="sin cambios" />
          <Conteo n={c.conAdvertencia} texto="con advertencia (sí entran)" />
          <Conteo n={c.conservados} texto="conservados" />
          <Conteo n={c.conError} texto="con error (no entran)" error />
        </Box>
      )}
      {resumen.domicilios && <Box sx={{ mb: 4, maxWidth: 1300 }}><PanelDomicilios domicilios={resumen.domicilios} /></Box>}
      {!!resumen.noCoinciden && <Box sx={{ mb: 4, maxWidth: 1300 }}><PanelNoCoinciden id={resumen.id} total={resumen.noCoinciden} filas={resumen.noNormalizadas} /></Box>}
      {!soloHistorial && <Box sx={{ mb: 4, maxWidth: 1300 }}><PanelCambios cambios={resumen.titularesQueCambian} /></Box>}
      {h && <PanelHistorial historial={h} privada={privada} />}
      {(verErrores || verAdvertencias) && (
        <Box sx={{ display: 'grid', gridTemplateColumns: verTags ? { xs: 'minmax(0, 1fr)', md: 'minmax(0, 1fr) minmax(0, 1.2fr)' } : 'minmax(0, 1fr)', gap: 4, alignItems: 'start', maxWidth: 1300 }}>
          <Box sx={{ display: 'grid', gap: 4 }}>
            {verErrores && <PanelErrores resumen={resumen} errores={errores} />}
            {verAdvertencias && <PanelAdvertencias advertencias={resumen.advertencias} />}
            {!soloHistorial && <PanelUnidades unidades={resumen.unidadesNuevas} />}
          </Box>
          {verTags && <PanelTags resumen={resumen} soloDiferencias={soloDiferencias} onSoloDiferencias={setSoloDiferencias} />}
        </Box>
      )}

      <Box sx={{ display: 'flex', gap: 3, justifyContent: 'flex-end', mt: 4, maxWidth: 1300 }}>
        <Button variant="outlined" onClick={cancelar} sx={{ gap: 2 }}>Cancelar <Tecla>Esc</Tecla></Button>
        {!noCambia && <Button variant="contained" disabled={!puedeImportar} onClick={() => setConfirmando(true)} sx={{ gap: 2 }} aria-describedby={celdasQueEntran(h) > 0 ? ID_NOTA_CAJA : undefined}>
          {textoBotonImportar(modo, validas, c.conAdvertencia, soloHistorial)} <Tecla sx={{ bgcolor: 'transparent', color: 'inherit', borderColor: 'currentColor' }}>Enter</Tecla>
        </Button>}
      </Box>
      {!puedeImportar && !noCambia && <Typography role="status" sx={{ color: 'text.secondary', textAlign: 'right', mt: 1 }}>{textoNadaQueImportar(h)}</Typography>}

      {confirmando && (
        <Dialog open onClose={() => { if (!guardando) setConfirmando(false) }} maxWidth="xs" fullWidth aria-labelledby="importar-titulo">
          <DialogTitle id="importar-titulo" sx={{ fontWeight: 700 }}>{tituloDialogo(modo, validas, privada)}</DialogTitle>
          <DialogContent>
            {modo === 'historial' && h ? (
              <Typography>{cuerpoDialogoHistorial(h, c.conError)}</Typography>
            ) : (
              <Typography>Se guardan todas juntas o no se guarda ninguna. {c.conError > 0 ? `Las ${formatoNumero(c.conError)} filas con error no entran.` : 'Ninguna fila trae errores.'}{c.conAdvertencia > 0 && ` Las ${c.conAdvertencia} con advertencia entran con el ajuste indicado.`} Desde InnovAccess no se deshace.{modo === 'ambos' && h && agregadoDialogoAmbos(h)}</Typography>
            )}
            {fuera && <Typography sx={{ mt: 2, fontWeight: 700 }}>Quedan fuera {fuera}.</Typography>}
            {h && modo !== 'filas' && <AvisoCaja titulo="Hazlo fuera del horario de caja." cuerpo={`Mientras se guarda, los cobros de ${privada} esperan a que termine.`} />}
            {confirmar.isError && <Typography role="alert" color="error" sx={{ mt: 2 }}>{mensajeAlConfirmar}{queHacer}</Typography>}
            {guardando && <Typography role="status" sx={{ mt: 2, fontWeight: 700 }}>Guardando… No cierres ni recargues esta página.</Typography>}
          </DialogContent>
          <DialogActions sx={{ p: 4, pt: 0 }}>
            <Button variant="outlined" autoFocus disabled={guardando} onClick={() => setConfirmando(false)}>Volver</Button>
            {hayQueSubirOtraVez
              ? <Button variant="contained" onClick={subirOtraVez}>Subir el archivo otra vez</Button>
              : <Button variant="contained" disabled={guardando} onClick={() => enviar(resumen.id)}>{confirmar.isError ? 'Reintentar' : 'Importar'}</Button>}
          </DialogActions>
        </Dialog>
      )}
    </>
  )
}
