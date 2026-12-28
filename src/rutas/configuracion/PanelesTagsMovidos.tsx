import ErrorIcon from '@mui/icons-material/Error'
import Box from '@mui/material/Box'
import Typography from '@mui/material/Typography'
import { Panel } from '../../componentes/Panel'
import { formatoMes, formatoNumero } from '../../lib/formato'
import { cobranza, colores } from '../../tema/tokens'
import { ListaPorTandas, Marca, type Columna } from './ListaPorTandas'
import { detalleDeNoMueve, esLaMisma, FICHA, leQueda, quienLoTiene, sinTag, tituloResaltado, type CambianDePersona, type NoSeMueven, type TagQueCambia, type TagQueNoSeMueve } from './textosTagsMovidos'

const GRIS = { color: 'text.secondary' } as const
const Numero = ({ t }: { t: { numero: string; fila: number } }) => <><Box sx={{ fontFamily: "'Atkinson Hyperlegible Mono', monospace", fontVariantNumeric: 'tabular-nums', fontWeight: 700 }}>{t.numero}</Box><Box sx={GRIS}>Fila {t.fila}</Box></>
const mes = (m: string | null) => (m ? formatoMes(m) : 'Sin pagos')

const CAMBIAN: Columna<TagQueCambia>[] = [
  { titulo: 'TAG', ancho: 16, celda: (t) => <Numero t={t} /> },
  { titulo: 'Lo tiene hoy', ancho: 29, celda: (t) => <><strong>{t.loTiene}</strong>{t.leQuedan === 0 ? <div><Marca color={cobranza.moroso}>Se queda sin TAG</Marca></div> : <Box sx={GRIS}>{leQueda(t.leQuedan)}</Box>}</> },
  { titulo: 'Pasa a', ancho: 32, celda: (t) => (
    <>
      <strong>{t.pasaA}</strong>
      <Box sx={GRIS}>{FICHA[t.ficha]}</Box>
      {t.ficha === 'aparte' && <div><Marca color={cobranza.avisar}>Puede ser la misma persona</Marca></div>}
      {/* Casi siempre se parece a quien lo tiene hoy, que está al lado; si no, hay que decir a quién. */}
      {t.parecidaA && t.parecidaA !== t.loTiene && <Box sx={GRIS}>Ya hay una ficha a nombre de {t.parecidaA}.</Box>}
    </>
  ) },
  { titulo: 'Pagado hasta', ancho: 23, celda: (t) => <><div><Box component="span" sx={GRIS}>Antes:</Box> {mes(t.pagadoAntes)}</div><div><Box component="span" sx={GRIS}>Después:</Box> <strong>{mes(t.pagadoDespues)}</strong></div></> },
]

/** Frames 01 y 03. Sin confirmación por fila: se lee y se confirma todo junto. El orden es de la API. */
export function PanelCambianDePersona({ cambian }: { /** Ausente en una importación anterior a la 047. */ cambian: CambianDePersona | undefined }) {
  const titulo = 'TAGs que cambian de persona'
  if (!cambian) return <Panel titulo={titulo}><Typography role="note">Esta vista previa no dice qué TAGs cambian de persona. Vuelve a subir el archivo para verlo.</Typography></Panel>
  if (cambian.total === 0) return null
  const muchos = tituloResaltado(cambian)
  const sin = sinTag(cambian)
  return (
    <Panel titulo={`${titulo} (${formatoNumero(cambian.total)})`}>
      {muchos && (
        <Box role="note" sx={{ border: 2, borderColor: 'error.main', borderRadius: 1, px: 3, py: 2, mb: 3, display: 'flex', gap: 2 }}>
          <ErrorIcon aria-hidden="true" sx={{ color: 'error.main', fontSize: 24, flexShrink: 0 }} />
          <div><Box sx={{ fontWeight: 700, color: 'error.main' }}>{muchos}</Box><div>Revisa que sea el Excel correcto y que los números no se hayan recorrido de renglón.</div></div>
        </Box>
      )}
      <Typography>Cada TAG pasa a la persona que dice el Excel, en su propia ficha. La persona de antes conserva todos sus datos.</Typography>
      <Typography><strong>Los meses pagados no pasan:</strong> para la persona nueva cuenta lo del Excel.</Typography>
      {sin && <Typography sx={{ mt: 1, display: 'flex', alignItems: 'center', gap: 1, fontWeight: 700, color: colores.faltaDato }}><ErrorIcon aria-hidden="true" sx={{ fontSize: 20 }} /><span>{sin}</span></Typography>}
      <ListaPorTandas titulo={titulo} columnas={CAMBIAN} lista={cambian.lista} total={cambian.total} ylosOtros={cambian.total - cambian.lista.length === 1 ? 'pero también cambia de persona' : 'pero también cambian de persona'} />
    </Panel>
  )
}

const NO_SE_MUEVEN: Columna<TagQueNoSeMueve>[] = [
  { titulo: 'TAG', ancho: 16, celda: (t) => <Numero t={t} /> },
  { titulo: 'Hoy', ancho: 22, celda: quienLoTiene },
  { titulo: 'El Excel dice', ancho: 20, celda: (t) => (esLaMisma(t) ? 'La misma persona' : t.enElArchivo) },
  { titulo: 'Por qué no se mueve', ancho: 42, celda: (t) => { const d = detalleDeNoMueve(t); return <><strong>{d.porque}</strong><div>{d.haz}</div></> } },
]

/** Frame 02. Cuentan en Errores, que dice que están aquí. */
export function PanelNoSeMueven({ noSeMueven: n }: { noSeMueven: NoSeMueven | undefined }) {
  const titulo = 'TAGs que no se mueven'
  if (!n || n.total === 0) return null
  return (
    <Panel titulo={`${titulo} (${formatoNumero(n.total)})`}>
      <Typography>{n.total === 1 ? 'Se queda como está. Esta fila no se importa; las demás sí.' : 'Se quedan como están. Estas filas no se importan; las demás sí.'}</Typography>
      <ListaPorTandas titulo={titulo} columnas={NO_SE_MUEVEN} lista={n.lista} total={n.total} ylosOtros={n.total - n.lista.length === 1 ? 'pero tampoco se mueve' : 'pero tampoco se mueven'} />
    </Panel>
  )
}
