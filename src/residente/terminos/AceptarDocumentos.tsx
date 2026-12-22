import RefreshIcon from '@mui/icons-material/Refresh'
import Box from '@mui/material/Box'
import Button from '@mui/material/Button'
import Checkbox from '@mui/material/Checkbox'
import FormControlLabel from '@mui/material/FormControlLabel'
import { useMutation, useQueryClient } from '@tanstack/react-query'
import { useState, type ReactNode } from 'react'
import { Navigate, useNavigate } from 'react-router-dom'
import { ErrorDeApi } from '../../api/errores'
import { useBajoMd } from '../../lib/medidas'
import { acceso, claves, type Yo } from '../api'
import { EnlaceEnOtraPestana } from '../aviso-privacidad/EnlaceAvisoPrivacidad'
import { AVISO_VIGENTE } from '../aviso-privacidad/versiones'
import { useSalir } from '../Perfil'
import { Alerta, Encabezado, Mono, Subtitulo } from '../piezas'
import { BarraResidente, destinoDe, faltanDocumentos, RUTA_AVISO, RUTA_TERMINOS } from '../Shell'
import { PieResidente } from '../aviso-privacidad/PieResidente'
import { TERMINOS_CONDICIONES_VIGENTES, VERSIONES_TERMINOS } from './versiones'

// Volver a aceptar en una sola pantalla (spec 025, T-8; diseño 025, frame 16, D-10): solo los documentos que faltan (el aviso de
// privacidad, spec 023, y los términos y condiciones). Por documento, su versión, «Qué cambió» o «Qué incluyen» y la liga al texto
// completo en otra pestaña; a la derecha una casilla por documento y «Continuar», que se habilita con todas. Dos POST idempotentes (la API
// no tiene uno combinado, desviación aceptada de la T-5): primero el aviso, como el orden de sus compuertas. Sin navegación.

/** 409 de una versión que la API ya no publica: aceptar otra vez da lo mismo, hay que recargar. */
export const esDocumentoDesactualizado = (e: unknown) =>
  e instanceof ErrorDeApi && e.estado === 409 && (e.error.codigo === 'AVISO_DESACTUALIZADO' || e.error.codigo === 'TERMINOS_DESACTUALIZADOS')

/** La versión anterior de los términos, si la hay: su «Qué cambió» (si no, son nuevos: «Qué incluyen»). */
const ANTERIOR = VERSIONES_TERMINOS.at(-2)

const AYUDA_AVISO = 'InnovAccess usa tu nombre, celular y pagos para darte acceso al portal y mostrarte lo que debes.'
export const AYUDA_TERMINOS = 'Cómo funciona el portal y el pago en línea por SPEI, con su cargo por servicio de $6.00.'

/** Una casilla obligatoria con su liga en otra pestaña y su resumen (`aria-describedby`), como la del registro. */
export function CasillaDocumento({ id, marcada, onCambio, etiqueta, ayuda, deshabilitada = false }: {
  id: string
  marcada: boolean
  onCambio: (v: boolean) => void
  etiqueta: ReactNode
  ayuda: string
  deshabilitada?: boolean
}) {
  return (
    <FormControlLabel
      sx={{ m: 0, alignItems: 'flex-start', gap: 1 }}
      control={<Checkbox checked={marcada} disabled={deshabilitada} onChange={(e) => onCambio(e.target.checked)} sx={{ mt: -1 }} slotProps={{ input: { 'aria-describedby': id } }} />}
      label={
        <Box>
          <Box sx={{ fontWeight: 600 }}>{etiqueta}</Box>
          <Box id={id} sx={{ fontSize: 13, color: 'text.secondary', borderLeft: 3, borderColor: 'hairline', pl: 2.5, py: 0.5, mt: 1.5 }}>{ayuda}</Box>
        </Box>
      }
    />
  )
}

function Documento({ titulo, version, detalle, encabezadoLista, lista, liga, href }: {
  titulo: string
  version: string
  detalle: string | null
  encabezadoLista: string
  lista: readonly string[]
  liga: string
  href: string
}) {
  return (
    <Box component="article" sx={{ bgcolor: 'background.paper', border: 1, borderColor: 'hairline', borderRadius: 1.5, p: 4, display: 'grid', gap: 2 }}>
      <Box component="h2" sx={{ fontSize: 17, m: 0 }}>{titulo}</Box>
      <Box sx={{ fontSize: 13, color: 'text.secondary' }}>
        Versión <Box component="strong" sx={{ color: 'text.primary' }}><Mono>{version}</Mono></Box>{detalle ? ` · ${detalle}` : ''}
      </Box>
      {lista.length > 0 && (
        <>
          <Box component="strong" sx={{ fontSize: 14 }}>{encabezadoLista}</Box>
          <Box component="ul" sx={{ m: 0, pl: 5, fontSize: 14, display: 'grid', gap: 1 }}>
            {lista.map((l) => <li key={l}>{l}</li>)}
          </Box>
        </>
      )}
      <Box><EnlaceEnOtraPestana href={href}>{liga}</EnlaceEnOtraPestana></Box>
    </Box>
  )
}

export function AceptarDocumentos({ yo }: { yo: Yo }) {
  const navegar = useNavigate()
  const clientes = useQueryClient()
  const bajoMd = useBajoMd()
  const salir = useSalir()
  const faltaAviso = !yo.avisoPrivacidad.aceptado
  const faltanTerminos = !yo.terminos.aceptado
  const [aviso, setAviso] = useState(false)
  const [terminos, setTerminos] = useState(false)
  const aceptar = useMutation({
    mutationFn: async () => {
      let nuevo: Yo | null = null
      if (faltaAviso) nuevo = await acceso.aceptarAviso({ version: AVISO_VIGENTE.version, sha256: AVISO_VIGENTE.sha256 })
      if (faltanTerminos) nuevo = await acceso.aceptarTerminos()
      return nuevo
    },
    onSuccess: (nuevo) => {
      if (!nuevo) return
      clientes.removeQueries({ queryKey: claves.todo })
      clientes.setQueryData(claves.yo, nuevo)
      navegar(destinoDe(nuevo), { replace: true })
    },
    // Si el aviso ya se aceptó y fallan los términos, el `yo` se relee: la pantalla queda solo con lo que falta.
    onError: () => void clientes.invalidateQueries({ queryKey: claves.yo }),
  })
  const saliendo = useMutation({ mutationFn: acceso.salir, onSettled: salir })

  if (!faltanDocumentos(yo)) return <Navigate to={destinoDe(yo)} replace />

  // La API ya pide otra versión que esta web no trae: aceptar daría 409. Se avisa sin esperar al error.
  const desactualizado = (faltaAviso && yo.avisoPrivacidad.vigente !== AVISO_VIGENTE.version)
    || (faltanTerminos && yo.terminos.vigente !== TERMINOS_CONDICIONES_VIGENTES.version)
    || esDocumentoDesactualizado(aceptar.error)
  const otroError = aceptar.isError && !esDocumentoDesactualizado(aceptar.error)
    ? (aceptar.error instanceof ErrorDeApi ? aceptar.error.message : 'Algo salió mal. Reintenta.')
    : null
  const listo = (!faltaAviso || aviso) && (!faltanTerminos || terminos)

  const tarjeta = (
    <Box component="section" aria-labelledby="para-continuar" sx={{ ...(bajoMd ? {} : { position: 'sticky', top: 24 }), bgcolor: 'background.paper', border: 1, borderColor: 'hairline', borderRadius: 1.5, p: 4, display: 'grid', gap: 3 }}>
      <Box id="para-continuar"><Subtitulo>Para continuar</Subtitulo></Box>
      {desactualizado ? (
        <>
          <Alerta tipo="info" titulo="Actualizamos nuestros documentos otra vez. Recarga la página.">Así verás las versiones nuevas antes de aceptarlas.</Alerta>
          <Button variant="contained" size="large" fullWidth startIcon={<RefreshIcon />} onClick={() => window.location.reload()}>Recargar</Button>
        </>
      ) : (
        <>
          {faltaAviso && (
            <CasillaDocumento id="ayuda-reaceptar-aviso" marcada={aviso} onCambio={setAviso} ayuda={AYUDA_AVISO}
              etiqueta={<>He leído y acepto el <EnlaceEnOtraPestana href={RUTA_AVISO}>aviso de privacidad</EnlaceEnOtraPestana></>} />
          )}
          {faltanTerminos && (
            <CasillaDocumento id="ayuda-reaceptar-terminos" marcada={terminos} onCambio={setTerminos} ayuda={AYUDA_TERMINOS}
              etiqueta={<>Acepto los <EnlaceEnOtraPestana href={RUTA_TERMINOS}>términos y condiciones</EnlaceEnOtraPestana></>} />
          )}
          {otroError && <Box role="alert" sx={{ color: 'error.main', fontSize: 14 }}>{otroError}</Box>}
          <Button variant="contained" size="large" fullWidth disabled={!listo} loading={aceptar.isPending} onClick={() => aceptar.mutate()} sx={{ minHeight: 48 }}>
            Continuar
          </Button>
        </>
      )}
      <Button onClick={() => saliendo.mutate()} loading={saliendo.isPending} sx={{ minHeight: 44, justifySelf: 'center', px: 2 }}>Salir</Button>
    </Box>
  )

  return (
    <Box sx={{ minHeight: '100dvh', display: 'flex', flexDirection: 'column' }}>
      <BarraResidente yo={null} navegacion={false} />
      <Box
        component="main"
        sx={{
          flex: 1, width: '100%', maxWidth: 1132, mx: 'auto', p: { xs: 4, sm: 6 }, pb: { xs: 8, sm: 12 },
          display: 'grid', gap: bajoMd ? 3 : 6, gridTemplateColumns: bajoMd ? '1fr' : 'minmax(0, 720px) 340px', alignItems: 'start', justifyContent: 'center',
        }}
      >
        <Box sx={{ display: 'grid', gap: 3, minWidth: 0 }}>
          <Encabezado titulo="Actualizamos nuestros documentos" apoyo="Para seguir usando el portal, revisa lo que cambió y acepta las versiones nuevas." />
          {faltaAviso && (
            // El aviso vigente (2026-12-20) no trae «Qué cambió»: la versión nueva de la T-7 lo agrega con su manifiesto.
            <Documento titulo="Aviso de privacidad" version={AVISO_VIGENTE.version} detalle={null} encabezadoLista="Qué cambió" lista={[]} liga="Leer el aviso completo" href={RUTA_AVISO} />
          )}
          {faltanTerminos && (
            <Documento titulo="Términos y condiciones" version={TERMINOS_CONDICIONES_VIGENTES.version}
              detalle={ANTERIOR ? `antes ${ANTERIOR.version}` : 'nuevos'} encabezadoLista={ANTERIOR ? 'Qué cambió' : 'Qué incluyen'}
              lista={TERMINOS_CONDICIONES_VIGENTES.resumen} liga="Leer los términos completos" href={RUTA_TERMINOS} />
          )}
        </Box>
        {tarjeta}
      </Box>
      <PieResidente />
    </Box>
  )
}
