import Box from '@mui/material/Box'
import Button from '@mui/material/Button'
import Typography from '@mui/material/Typography'
import { useEffect, useRef, useState } from 'react'
import type { components } from '../../api/tipos'
import { ErrorDeApi } from '../../api/errores'
import type { CatalogoFiscal } from './datos'
import { textoDeClave } from './validar'

type Version = components['schemas']['VersionFiscalDto'] & { id: string }
export interface Versiones { anteriores: Version; vigentes: Version }

const esVersion = (x: unknown): x is Version => !!x && typeof (x as Version).id === 'string' && typeof (x as Version).rfc === 'string'
/** Las dos versiones que trae el 409 `DATOS_FISCALES_CAMBIARON`; `null` si es otro error. */
export function versionesDe(e: unknown): Versiones | null {
  if (!(e instanceof ErrorDeApi) || e.error.codigo !== 'DATOS_FISCALES_CAMBIARON') return null
  const { anteriores, vigentes } = e.error.detalles ?? {}
  return esVersion(anteriores) && esVersion(vigentes) ? { anteriores, vigentes } : null
}

const MONO = { fontFamily: "'Atkinson Hyperlegible Mono', monospace" } as const
const BOTON = { minHeight: { xs: 44, md: 36 } } as const

/** SCRUM-85: corrigieron los datos después de que se vio la factura. keyloop no sabe con cuáles salió ante el SAT: lo dice quien la hizo. */
export function DatosQueCambiaron({ versiones: { anteriores, vigentes }, catalogo, guardando, error, onElegir, onVolver }: {
  versiones: Versiones; catalogo: CatalogoFiscal; guardando: boolean; error: string | null
  onElegir: (cual: keyof Versiones) => void; onVolver: () => void
}) {
  const titulo = useRef<HTMLHeadingElement>(null)
  const grupo = useRef<HTMLDivElement>(null)
  // El campo que tenía el foco ya no está, y los botones quedarían debajo de lo que se ve.
  useEffect(() => {
    titulo.current?.focus()
    grupo.current?.scrollIntoView?.({ block: 'nearest' })
  }, [])
  const [pulsado, setPulsado] = useState<keyof Versiones | null>(null)
  const elegir = (cual: keyof Versiones) => { setPulsado(cual); onElegir(cual) }
  const pares: [etiqueta: string, valor: (v: Version) => string, mono?: boolean][] = [
    ['RFC', (v) => v.rfc, true],
    ['Nombre', (v) => v.razonSocial],
    ['Régimen', (v) => textoDeClave(catalogo.regimenes, v.regimenFiscal)],
    ['Código postal', (v) => v.codigoPostal, true],
    ['Uso de CFDI', (v) => textoDeClave(catalogo.usos, v.usoCfdi)],
    ['Correo', (v) => v.correo ?? ''],
  ]
  return (
    <Box ref={grupo} role="group" aria-labelledby="datos-cambiaron" sx={{ borderTop: 1, borderColor: 'hairline', pt: 3, display: 'grid', gridTemplateColumns: 'minmax(0, 1fr)', gap: 3 }}>
      <div>
        <Typography ref={titulo} id="datos-cambiaron" tabIndex={-1} component="h3" sx={{ fontWeight: 700, outline: 'none' }}>Los datos de facturación cambiaron</Typography>
        <div>Todavía no se guarda. ¿Con cuáles hiciste la factura ante el SAT?</div>
      </div>
      <Box component="dl" sx={{ m: 0, display: 'grid', gridTemplateColumns: 'minmax(96px, auto) minmax(0, 1fr)', columnGap: 4, rowGap: 2 }}>
        {pares.map(([etiqueta, valor, mono]) => {
          const [antes, ahora] = [valor(anteriores), valor(vigentes)]
          const texto = (v: string) => <Box component="span" sx={mono ? MONO : undefined}>{v || 'Sin dato'}</Box>
          return (
            <Box key={etiqueta} sx={{ display: 'contents' }}>
              <Typography component="dt" sx={{ color: 'text.secondary' }}>{etiqueta}</Typography>
              <Box component="dd" sx={{ m: 0, overflowWrap: 'anywhere' }}>
                {antes === ahora ? texto(ahora) : <><div>Antes: {texto(antes)}</div><Box sx={{ fontWeight: 700 }}>Ahora: {texto(ahora)}</Box></>}
              </Box>
            </Box>
          )
        })}
      </Box>
      {error && <Typography role="alert" color="error">{error}</Typography>}
      <Box sx={{ display: 'grid', gap: 2, justifyItems: { xs: 'stretch', md: 'start' } }}>
        {/* Los dos pesan igual: keyloop no recomienda ninguno. */}
        <Button variant="outlined" disabled={guardando} loading={guardando && pulsado === 'anteriores'} onClick={() => elegir('anteriores')} sx={BOTON}>La hice con los datos de antes</Button>
        <Button variant="outlined" disabled={guardando} loading={guardando && pulsado === 'vigentes'} onClick={() => elegir('vigentes')} sx={BOTON}>La hice con los datos de ahora</Button>
        <Button variant="text" disabled={guardando} onClick={onVolver} sx={BOTON}>Volver sin guardar</Button>
      </Box>
    </Box>
  )
}
