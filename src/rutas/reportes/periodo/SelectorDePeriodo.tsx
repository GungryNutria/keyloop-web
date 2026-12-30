import ArrowDropDown from '@mui/icons-material/ArrowDropDown'
import ChevronLeft from '@mui/icons-material/ChevronLeft'
import ChevronRight from '@mui/icons-material/ChevronRight'
import Box from '@mui/material/Box'
import Button from '@mui/material/Button'
import IconButton from '@mui/material/IconButton'
import Menu from '@mui/material/Menu'
import MenuItem from '@mui/material/MenuItem'
import Popover from '@mui/material/Popover'
import { useState } from 'react'
import { formatoMes, mesAbreviado } from '../../../lib/formato'
import { PERIODO, type TipoDePeriodo } from './textos'

const LADO = { width: 44, height: 44 } as const
const anioDe = (periodo: string) => Number(periodo.slice(0, 4))

interface Limites {
  /** El primer periodo con datos; `undefined` mientras no se sabe. */
  primero: string | undefined
  ultimo: string
}

/** Flecha anterior, el periodo (abre la lista) y flecha siguiente. En el límite, `aria-disabled` y no `disabled`: conserva el foco al llegar. */
export function SelectorDePeriodo({ tipo, periodo, primero, ultimo, onElegir }: Limites & { tipo: TipoDePeriodo; periodo: string; onElegir: (periodo: string) => void }) {
  const t = PERIODO[tipo]
  const [ancla, setAncla] = useState<HTMLElement | null>(null)
  const cerrar = () => setAncla(null)
  const elegir = (p: string) => { cerrar(); onElegir(p) }
  const flecha = (n: 1 | -1, puede: boolean) => {
    const texto = n < 0 ? t.anterior : t.siguiente
    const Icono = n < 0 ? ChevronLeft : ChevronRight
    const a = t.mover(periodo, n)
    return (
      <IconButton
        aria-label={puede ? `${texto}: ${t.corto(a)}` : texto} aria-disabled={!puede || undefined} onClick={() => { if (puede) onElegir(a) }}
        sx={{ ...LADO, flex: 'none', border: 1, borderRadius: 1, borderColor: puede ? 'inputBorder' : 'hairline', bgcolor: puede ? 'background.paper' : 'transparent', color: puede ? 'text.primary' : 'inputBorder', cursor: puede ? 'pointer' : 'default' }}
      >
        <Icono aria-hidden="true" />
      </IconButton>
    )
  }
  return (
    <Box role="group" aria-label={t.nombre} sx={{ width: { xs: 1, sm: 'auto' } }}>
      <Box aria-hidden="true" sx={{ fontSize: 13, fontWeight: 600, height: 22 }}>{t.nombre}</Box>
      <Box sx={{ display: 'flex', gap: 2 }}>
        {flecha(-1, primero === undefined || periodo > primero)}
        <Button
          variant="outlined" endIcon={<ArrowDropDown />} aria-haspopup={tipo === 'mes' ? 'dialog' : 'menu'} aria-expanded={!!ancla}
          aria-label={`${t.largo(periodo)}, elegir ${t.nombre.toLowerCase()}`} onClick={(e) => setAncla(e.currentTarget)}
          sx={{ height: 44, flex: { xs: 1, sm: 'none' }, minWidth: { sm: tipo === 'mes' ? 200 : 120 }, bgcolor: 'background.paper', borderColor: 'inputBorder', color: 'text.primary' }}
        >
          {t.largo(periodo)}
        </Button>
        {flecha(1, periodo < ultimo)}
      </Box>
      {tipo === 'anio' ? (
        <Menu anchorEl={ancla} open={!!ancla} onClose={cerrar}>
          {aniosPara(periodo, { primero, ultimo }).map((a) => <MenuItem key={a} selected={a === periodo} onClick={() => elegir(a)} sx={{ height: 44, minWidth: 120 }}>{a}</MenuItem>)}
        </Menu>
      ) : (
        <Popover
          anchorEl={ancla} open={!!ancla} onClose={cerrar} anchorOrigin={{ vertical: 'bottom', horizontal: 'left' }}
          slotProps={{ paper: { role: 'dialog', 'aria-label': 'Elegir mes', elevation: 8, sx: { mt: 1, p: 3, width: 300, border: 1, borderColor: 'hairline' } } }}
        >
          {/* Se monta al abrir: siempre empieza en el año del mes elegido. */}
          <MesesDelAnio elegido={periodo} primero={primero} ultimo={ultimo} onElegir={elegir} />
        </Popover>
      )}
    </Box>
  )
}

/** Del más nuevo al más viejo. */
function aniosPara(periodo: string, { primero, ultimo }: Limites): string[] {
  const desde = Math.min(anioDe(primero ?? periodo), anioDe(ultimo))
  return Array.from({ length: anioDe(ultimo) - desde + 1 }, (_, i) => String(anioDe(ultimo) - i))
}

function MesesDelAnio({ elegido, primero, ultimo, onElegir }: Limites & { elegido: string; onElegir: (mes: string) => void }) {
  const [anio, setAnio] = useState(anioDe(elegido))
  const flecha = (n: 1 | -1, deshabilitada: boolean) => (
    <IconButton aria-label={n < 0 ? 'Año anterior' : 'Año siguiente'} disabled={deshabilitada} onClick={() => setAnio(anio + n)} sx={LADO}>
      {n < 0 ? <ChevronLeft aria-hidden="true" /> : <ChevronRight aria-hidden="true" />}
    </IconButton>
  )
  return (
    <>
      <Box sx={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', mb: 2 }}>
        {flecha(-1, primero !== undefined && anio <= anioDe(primero))}
        <Box aria-live="polite" sx={{ fontWeight: 700 }}>{anio}</Box>
        {flecha(1, anio >= anioDe(ultimo))}
      </Box>
      <Box sx={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: 2 }}>
        {Array.from({ length: 12 }, (_, i) => `${anio}-${String(i + 1).padStart(2, '0')}`).map((m) => {
          const actual = m === elegido
          return (
            <Button
              key={m} variant={actual ? 'contained' : 'text'} autoFocus={actual} aria-current={actual || undefined} aria-label={formatoMes(m)}
              disabled={!actual && (m > ultimo || (primero !== undefined && m < primero))} onClick={() => onElegir(m)}
              sx={{ height: 44, minWidth: 0, ...(actual ? {} : { color: 'text.primary' }) }}
            >
              {mesAbreviado(m)}
            </Button>
          )
        })}
      </Box>
    </>
  )
}
