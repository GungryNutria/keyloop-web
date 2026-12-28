import ArrowDropDownIcon from '@mui/icons-material/ArrowDropDown'
import ArrowRightIcon from '@mui/icons-material/ArrowRight'
import Box from '@mui/material/Box'
import Button from '@mui/material/Button'
import Table from '@mui/material/Table'
import TableBody from '@mui/material/TableBody'
import TableCell from '@mui/material/TableCell'
import TableHead from '@mui/material/TableHead'
import TableRow from '@mui/material/TableRow'
import Typography from '@mui/material/Typography'
import { useState } from 'react'
import { EstadoAdministrativo } from '../../componentes/Indicadores'
import { ListaDeTarjetas, TarjetaDeLista } from '../../componentes/Tarjetas'
import { formatoFechaHora } from '../../lib/formato'
import type { TagVista } from './datos'
import { porQueNoSeReactiva } from './reactivar'
import { SUPERFICIE } from './Seccion'

const MONO = { fontFamily: "'Atkinson Hyperlegible Mono', monospace", fontVariantNumeric: 'tabular-nums' } as const

/** Fecha de baja ("6 dic 2026") de un instante ISO, en la zona de la privada. */
const diaDeBaja = (instante: string) => formatoFechaHora(instante).split(',')[0]
const MOTIVO_SIN_DATO = 'Sin motivo'
const conInicialMayuscula = (t: string) => t.charAt(0).toUpperCase() + t.slice(1)

/**
 * "Reactivar" de un TAG dado de baja (spec 017, UX-W3-2). Un repuesto o anulado lleva el mismo botón con `aria-disabled`:
 * enfocable, no hace nada y dice al lado por qué (sin tooltip, que en táctil no se ve).
 */
function Reactivar({ tag, enTarjeta, onReactivar }: { tag: TagVista; enTarjeta: boolean; onReactivar: (t: TagVista) => void }) {
  const porQue = porQueNoSeReactiva(tag.noReactivable)
  const idPorQue = `no-reactivable-${tag.id}`
  // Spec 041: el número ya no es de esta persona; no hay nada que reactivar.
  if (tag.noReactivable === 'REASIGNADO') return <Typography component="span" sx={{ fontSize: 13, lineHeight: '18px', color: 'text.secondary' }}>{porQue}</Typography>
  const boton = (
    <Button variant="outlined" size={enTarjeta ? 'medium' : 'small'} aria-label={`Reactivar el TAG ${tag.numero}`}
      {...(porQue ? { 'aria-disabled': true, 'aria-describedby': idPorQue } : { onClick: () => onReactivar(tag) })}
      fullWidth={enTarjeta && !porQue}
      sx={{ flexShrink: 0, ...(enTarjeta ? { minHeight: 44 } : {}), ...(porQue ? { color: 'text.disabled', borderColor: 'action.disabledBackground', cursor: 'default', '&:hover': { bgcolor: 'transparent', borderColor: 'action.disabledBackground' } } : {}) }}>
      Reactivar
    </Button>
  )
  if (!porQue) return boton
  return (
    <Box sx={{ display: 'flex', alignItems: 'center', gap: 2 }}>
      {boton}
      <Typography id={idPorQue} component="span" sx={{ fontSize: 13, lineHeight: '18px', color: 'text.secondary' }}>{porQue}</Typography>
    </Box>
  )
}

const CUERPO = 'tags-baja-cuerpo'

const datoDe = (t: TagVista) => ({
  baja: t.bajaEn ? diaDeBaja(t.bajaEn) : '—',
  motivo: t.motivoEstado ? conInicialMayuscula(t.motivoEstado) : MOTIVO_SIN_DATO,
  reemplazo: t.reemplazadoPor ? `Reemplazado por ${t.reemplazadoPor.numero}` : '—',
})

/**
 * Spec 019 (UX-2, frames 02 y 03): con la tabla, "Dados de baja (N)" se pliega en la cabecera de TAGs y la lista abre dentro de la
 * misma sección; nada de esto agrega altura a la ficha por omisión.
 */
export function BotonDadosDeBaja({ n, abierta, onAlternar }: { n: number; abierta: boolean; onAlternar: () => void }) {
  return (
    <Button variant="text" size="small" aria-expanded={abierta} aria-controls={CUERPO} onClick={onAlternar}
      startIcon={abierta ? <ArrowDropDownIcon aria-hidden="true" /> : <ArrowRightIcon aria-hidden="true" />} sx={{ minHeight: 32, whiteSpace: 'nowrap', '& .MuiButton-startIcon': { mr: 0 } }}>
      Dados de baja ({n})
    </Button>
  )
}

/** La lista de bajas (tabla o tarjetas). Con `onReactivar` (supervisor y titular activo) lleva la acción. */
export function CuerpoDadosDeBaja({ tags, enTarjetas, onReactivar, abierta, conTitulo = false }: { tags: TagVista[]; enTarjetas: boolean; onReactivar?: (t: TagVista) => void; abierta: boolean; conTitulo?: boolean }) {
  // Cerrada sigue en el DOM (vacía y oculta): el `aria-controls` del botón siempre apunta a algo.
  if (!abierta) return <Box id={CUERPO} hidden />
  return (
    <Box id={CUERPO} sx={conTitulo ? { borderTop: 1, borderColor: 'hairline', pt: 2 } : undefined}>
      {conTitulo && <Typography component="h3" sx={{ fontSize: 15, fontWeight: 700, px: 4 }}>Dados de baja ({tags.length})</Typography>}
      {enTarjetas ? (
        <Box sx={{ px: 3, pb: 3 }}>
          <ListaDeTarjetas etiqueta="TAGs dados de baja">
            {tags.map((t) => {
              const d = datoDe(t)
              return (
                <TarjetaDeLista key={t.id} titulo={t.numero} indicadores={<EstadoAdministrativo estado={t.estadoAdmin} />}
                  pares={[['Baja', d.baja], ['Motivo', d.motivo], ...(t.reemplazadoPor ? [['Reemplazo', d.reemplazo] as [string, string]] : [])]}
                  pie={onReactivar && <Reactivar tag={t} enTarjeta onReactivar={onReactivar} />} />
              )
            })}
          </ListaDeTarjetas>
        </Box>
      ) : (
        <Table aria-label="TAGs dados de baja" sx={{ '& .MuiTableCell-root': { px: 2 }, '& .MuiTableCell-root:first-of-type': { pl: 4 }, '& .MuiTableCell-root:last-of-type': { pr: 4 } }}>
          <TableHead>
            <TableRow>
              <TableCell>TAG</TableCell>
              <TableCell>Baja</TableCell>
              <TableCell>Motivo</TableCell>
              <TableCell>Reemplazo</TableCell>
              <TableCell align="right">Estado</TableCell>
              {onReactivar && <TableCell>Acciones</TableCell>}
            </TableRow>
          </TableHead>
          <TableBody>
            {tags.map((t) => {
              const d = datoDe(t)
              return (
                <TableRow key={t.id} sx={{ height: 48 }}>
                  <TableCell sx={MONO}>{t.numero}</TableCell>
                  <TableCell>{d.baja}</TableCell>
                  <TableCell>{d.motivo}</TableCell>
                  <TableCell>{d.reemplazo}</TableCell>
                  <TableCell align="right"><EstadoAdministrativo estado={t.estadoAdmin} /></TableCell>
                  {onReactivar && <TableCell><Reactivar tag={t} enTarjeta={false} onReactivar={onReactivar} /></TableCell>}
                </TableRow>
              )
            })}
          </TableBody>
        </Table>
      )}
    </Box>
  )
}

/**
 * "Dados de baja (N)" en tarjetas (frame 08): sección aparte, colapsada por omisión; el botón del encabezado la abre (UX-D8, FX-2
 * paso 4). Los sacados de antes de la spec 017 llegan como cancelados con motivo "sacado" (D-8).
 */
export function TagsDadosDeBaja({ tags, enTarjetas, onReactivar }: { tags: TagVista[]; enTarjetas: boolean; onReactivar?: (t: TagVista) => void }) {
  const [abierta, setAbierta] = useState(false)
  return (
    <Box component="section" aria-labelledby="sec-tags-baja" sx={{ minWidth: 0, ...SUPERFICIE }}>
      <Typography id="sec-tags-baja" component="h2" sx={{ m: 0, fontSize: 16, fontWeight: 700, lineHeight: 1.25 }}>
        <Box component="button" type="button" aria-expanded={abierta} aria-controls={CUERPO} onClick={() => setAbierta((a) => !a)}
          sx={{ all: 'unset', boxSizing: 'border-box', width: '100%', display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 2, px: 4, minHeight: 44, cursor: 'pointer', borderRadius: 1.5,
            '&:focus-visible': { outline: '2px solid', outlineColor: 'primary.main', outlineOffset: -2 } }}>
          <Box component="span" sx={{ display: 'inline-flex', alignItems: 'center', gap: 1 }}>
            {abierta ? <ArrowDropDownIcon aria-hidden="true" /> : <ArrowRightIcon aria-hidden="true" />}
            Dados de baja ({tags.length})
          </Box>
          <Box component="span" aria-hidden="true" sx={{ fontSize: 14, fontWeight: 400, color: 'text.secondary' }}>{abierta ? 'Ocultar' : 'Mostrar'}</Box>
        </Box>
      </Typography>
      <CuerpoDadosDeBaja tags={tags} enTarjetas={enTarjetas} onReactivar={onReactivar} abierta={abierta} />
    </Box>
  )
}
