import ErrorIcon from '@mui/icons-material/Error'
import Box from '@mui/material/Box'
import Button from '@mui/material/Button'
import Typography from '@mui/material/Typography'
import { memo, useMemo, useState } from 'react'
import { Panel } from '../../componentes/Panel'
import { cobranza, colores, administrativo } from '../../tema/tokens'
import { conservaDe, marcasDe, ordenadas, otrosDe, porRevisar, renglonesDe, type Cambios, type Marca, type PersonaQueCambia } from './textosCambios'

/** Con miles de personas pintarlas todas traba la pantalla: se ven por tandas, y las que hay que revisar van en la primera. */
export const POR_TANDA = 100
const numero = (n: number) => n.toLocaleString('es-MX')
const ID = 'cambia-'
const COLOR: Record<Marca['tono'], { bg: string; ink: string }> = { otra: cobranza.moroso, baja: administrativo.cancelado }

const Persona = memo(function Persona({ p, i }: { p: PersonaQueCambia; i: number }) {
  const marcas = marcasDe(p)
  const renglones = renglonesDe(p)
  const otros = otrosDe(p)
  const conserva = conservaDe(p)
  const alto = renglones.length + (otros ? 1 : 0) + (conserva ? 1 : 0)
  const quien = (
    <th scope="rowgroup" rowSpan={alto}>
      <Box sx={{ fontWeight: 700, overflowWrap: 'anywhere' }}>{p.antes.nombre}</Box>
      <Box sx={{ fontWeight: 400, color: 'text.secondary' }}>Fila {p.fila}</Box>
      {marcas.map((m) => (
        <Box key={m.texto} sx={{ mt: 1, fontWeight: 400 }}>
          <Box component="span" sx={{ display: 'inline-flex', alignItems: 'center', gap: 0.5, px: 1.5, borderRadius: 0.5, bgcolor: COLOR[m.tono].bg, color: COLOR[m.tono].ink, fontWeight: 700, fontSize: 13 }}><ErrorIcon aria-hidden="true" sx={{ fontSize: 14 }} />{m.texto}</Box>
          {m.porque && <Box sx={{ fontSize: 14 }}>{m.porque}</Box>}
        </Box>
      ))}
    </th>
  )
  return (
    <tbody id={`${ID}${i}`} tabIndex={-1}>
      {renglones.map((r, k) => (
        <tr key={r.campo}>{k === 0 && quien}<td>{r.dato}</td><td>{r.antes}</td><td><strong>{r.despues}</strong></td></tr>
      ))}
      {otros && <tr>{renglones.length === 0 && quien}<td colSpan={3}>{otros}</td></tr>}
      {conserva && <tr>{renglones.length === 0 && !otros && quien}<td colSpan={3}><Box sx={{ borderLeft: 4, borderColor: cobranza.avisar.ink, bgcolor: cobranza.avisar.bg, borderRadius: 1, px: 3, py: 1, fontWeight: 700 }}>{conserva}</Box></td></tr>}
    </tbody>
  )
})

/** Spec 046: a quién que ya existe le cambiaría los datos la importación, antes de confirmar. Solo se lee. */
export function PanelCambios({ cambios }: { /** Ausente en una importación anterior a este aviso. */ cambios: Cambios | undefined }) {
  const [vistas, setVistas] = useState(POR_TANDA)
  const lista = useMemo(() => (cambios ? ordenadas(cambios.lista) : []), [cambios])
  const revisar = useMemo(() => (cambios ? porRevisar(cambios) : null), [cambios])
  const titulo = 'Personas que van a cambiar'
  if (!cambios) return <Panel titulo={titulo}><Typography role="note">Esta vista previa no dice a quién le cambiarían los datos. Vuelve a subir el archivo para verlo.</Typography></Panel>
  const faltan = lista.length - vistas
  const mas = Math.min(POR_TANDA, faltan)
  const verMas = () => {
    setVistas(vistas + POR_TANDA)
    // El botón se va o cambia: el foco sigue en la primera de las nuevas.
    setTimeout(() => document.getElementById(`${ID}${vistas}`)?.focus(), 0)
  }
  return (
    <Panel titulo={`${titulo} (${numero(cambios.total)})`}>
      {cambios.total === 0 ? <Typography role="status">A nadie que ya exista le cambian sus datos personales. Sus TAGs y vehículos se ven aparte.</Typography> : <>
        <Typography>Ya existen en InnovAccess. Al importar, sus datos pasan de «Antes» a «Después».</Typography>
        {revisar && <Typography sx={{ mt: 1, display: 'flex', alignItems: 'center', gap: 1, fontWeight: 700, color: colores.faltaDato }}><ErrorIcon aria-hidden="true" sx={{ fontSize: 20 }} /><span>{revisar}</span></Typography>}
        <Box role="region" aria-label={`${titulo}, desplazable`} tabIndex={0} sx={{ mt: 2, maxHeight: 'max(18rem, calc(100vh - 24rem))', overflow: 'auto', overscrollBehavior: 'contain', '&:focus-visible': { outline: 2, outlineColor: 'primary.main', outlineOffset: 2 } }}>
          <Box component="table" aria-label={titulo} sx={{
            width: '100%', borderCollapse: 'collapse', tableLayout: 'fixed', '& th, & td': { textAlign: 'left', verticalAlign: 'top', py: 1.5, pr: 3, overflowWrap: 'anywhere' },
            '& thead th': { position: 'sticky', top: 0, zIndex: 1, bgcolor: 'background.paper', boxShadow: `inset 0 -1px ${colores.hairline}` },
            '& tbody': { borderBottom: 1, borderColor: 'hairline', outlineOffset: -2 }, '& tbody td': { py: 1 }, '& tbody th': { fontWeight: 400 },
          }}>
            <colgroup><col style={{ width: '32%' }} /><col style={{ width: '16%' }} /><col style={{ width: '26%' }} /><col style={{ width: '26%' }} /></colgroup>
            <thead><tr><th scope="col">Persona</th><th scope="col">Dato</th><th scope="col">Antes</th><th scope="col">Después</th></tr></thead>
            {lista.slice(0, vistas).map((p, i) => <Persona key={`${p.fila}-${p.titularId}`} p={p} i={i} />)}
          </Box>
        </Box>
        {faltan > 0 && (
          <Box sx={{ mt: 2, display: 'flex', alignItems: 'center', gap: 3 }}>
            <Button variant="outlined" onClick={verMas}>Ver {mas} más</Button>
            <Typography role="status" sx={{ color: 'text.secondary' }}>Se ven {numero(vistas)} de {numero(lista.length)}.</Typography>
          </Box>
        )}
      </>}
    </Panel>
  )
}
