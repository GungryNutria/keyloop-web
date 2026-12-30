import Box from '@mui/material/Box'
import Button from '@mui/material/Button'
import Checkbox from '@mui/material/Checkbox'
import Dialog from '@mui/material/Dialog'
import DialogActions from '@mui/material/DialogActions'
import DialogContent from '@mui/material/DialogContent'
import ToggleButton from '@mui/material/ToggleButton'
import ToggleButtonGroup from '@mui/material/ToggleButtonGroup'
import Typography from '@mui/material/Typography'
import { useState, type FormEvent } from 'react'
import { Campo } from '../../componentes/Campo'
import { CampoMonto } from '../../componentes/CampoMonto'
import { pieDeFormulario, TituloDeDialogo, useDialogoCompleto } from '../../componentes/TituloDeDialogo'
import { formatoMoneda } from '../../lib/formato'
import { mensajeDe } from '../configuracion/datos'
import {
  erroresDeApi, hayErrores, LARGO_JUSTIFICACION, validarDescuento,
  type Alcance, type DescuentoAplicado, type ErroresDescuento, type TagElegible,
} from './descuento'

const MONO = { fontFamily: "'Atkinson Hyperlegible Mono', monospace", fontVariantNumeric: 'tabular-nums' } as const

// Spec 006 (mockups 02, 03, 04 y 08): el cajero arma el descuento libre. Al aplicar se pregunta a la vista previa;
// un 422 del descuento se muestra en su campo y el diálogo sigue abierto.
export function DialogoDescuento({ elegibles, soloReposicion, inicial, probar, onAplicar, onCerrar, ayudaPorTag, admin }: {
  elegibles: TagElegible[]
  /** Números de los TAGs del ticket que solo llevan reposición: no pueden tener descuento. */
  soloReposicion: string[]
  inicial: DescuentoAplicado | null
  /** Pide la vista previa con este descuento; rechaza con el error de la API. */
  probar: (d: DescuentoAplicado) => Promise<unknown>
  onAplicar: (d: DescuentoAplicado) => void
  onCerrar: () => void
  /** Spec 008 (P-12): en privada por casa, por qué Por TAG no aplica a la cuota de la casa. */
  ayudaPorTag?: string
  /** Spec 035: el descuento de un administrador nace aprobado. */
  admin: boolean
}) {
  const completo = useDialogoCompleto()
  const [alcance, setAlcance] = useState<Alcance>(inicial?.alcance ?? 'total')
  const [monto, setMonto] = useState<number | null>(inicial ? (inicial.alcance === 'total' ? inicial.montoCentavos : inicial.tags[0]?.montoCentavos ?? null) : null)
  // TAGs marcados -> su monto. CampoMonto solo lee `valor` al montarse: `copia` lo remonta cuando se rellena desde fuera.
  const [elegidos, setElegidos] = useState<Record<string, number | null>>(() =>
    inicial?.alcance === 'tags' ? Object.fromEntries(inicial.tags.map((t) => [t.clave, t.montoCentavos])) : {})
  const [copia, setCopia] = useState(0)
  const [motivo, setMotivo] = useState(inicial?.motivo ?? '')
  const [errores, setErrores] = useState<ErroresDescuento>({})
  const [probando, setProbando] = useState(false)

  const marcados = elegibles.filter((t) => t.clave in elegidos)
  const suma = alcance === 'total' ? monto ?? 0 : marcados.reduce((s, t) => s + (elegidos[t.clave] ?? 0), 0)

  const cambiarAlcance = (a: Alcance) => {
    setAlcance(a)
    setErrores({})
    if (a === 'tags' && Object.keys(elegidos).length === 0) {
      setElegidos(Object.fromEntries(elegibles.map((t) => [t.clave, monto])))
      setCopia((c) => c + 1)
    }
  }
  const cambiarMonto = (c: number | null) => {
    setMonto(c)
    if (alcance === 'tags') {
      setElegidos((e) => Object.fromEntries(Object.keys(e).map((k) => [k, c])))
      setCopia((n) => n + 1)
    }
  }
  const marcar = (clave: string, si: boolean) =>
    setElegidos((e) => (si ? { ...e, [clave]: monto } : Object.fromEntries(Object.entries(e).filter(([k]) => k !== clave))))

  const enfocarPrimero = (e: ErroresDescuento) => {
    const id = e.monto ? 'descuento-monto'
      : e.tags ? `descuento-marca-${elegibles[0]?.clave}`
      : e.porTag && Object.keys(e.porTag).length ? `descuento-tag-${marcados.find((t) => e.porTag![t.clave])?.clave}`
      : e.motivo ? 'descuento-motivo' : null
    if (id) document.getElementById(id)?.focus()
  }

  async function aplicar(ev: FormEvent) {
    ev.preventDefault()
    if (probando) return
    const d: DescuentoAplicado = {
      alcance,
      montoCentavos: alcance === 'total' ? monto ?? 0 : 0,
      tags: alcance === 'tags' ? marcados.map((t) => ({ clave: t.clave, montoCentavos: elegidos[t.clave] ?? 0 })) : [],
      motivo: motivo.trim(),
    }
    const locales = validarDescuento(d, elegibles)
    setErrores(locales)
    if (hayErrores(locales)) { enfocarPrimero(locales); return }
    setProbando(true)
    try {
      await probar(d)
      onAplicar(d)
    } catch (error) {
      const deApi = erroresDeApi(error, alcance, elegibles) ?? { general: mensajeDe(error) ?? 'Algo salió mal. Reintenta.' }
      setErrores(deApi)
      enfocarPrimero(deApi)
    } finally {
      setProbando(false)
    }
  }

  const titulo = inicial ? 'Editar descuento' : 'Agregar descuento'
  return (
    <Dialog open onClose={onCerrar} maxWidth="sm" fullWidth fullScreen={completo} aria-labelledby="dialogo-descuento-titulo">
      <form onSubmit={aplicar} noValidate style={{ display: 'flex', flexDirection: 'column', flex: 1, minHeight: 0 }}>
        <TituloDeDialogo id="dialogo-descuento-titulo" onCerrar={onCerrar}>{titulo}</TituloDeDialogo>
        <DialogContent sx={{ display: 'grid', gap: 3, alignContent: 'start' }}>
          <Box>
            <Typography variant="subtitle2" id="descuento-alcance" sx={{ mb: 1 }}>Alcance</Typography>
            <ToggleButtonGroup exclusive size="small" color="primary" fullWidth={completo} value={alcance} aria-labelledby="descuento-alcance" onChange={(_, v: Alcance | null) => v && cambiarAlcance(v)}>
              <ToggleButton value="total" sx={{ textTransform: 'none', height: { xs: 44, sm: 36 }, px: 4 }}>Del total</ToggleButton>
              <ToggleButton value="tags" disabled={elegibles.length === 0} aria-describedby={ayudaPorTag ? 'descuento-ayuda-por-tag' : undefined} sx={{ textTransform: 'none', height: { xs: 44, sm: 36 }, px: 4 }}>Por TAG</ToggleButton>
            </ToggleButtonGroup>
            {ayudaPorTag && <Typography id="descuento-ayuda-por-tag" variant="body2" sx={{ color: 'text.secondary', mt: 1 }}>{ayudaPorTag}</Typography>}
          </Box>
          <Box sx={{ maxWidth: { sm: 320 } }}>
            <CampoMonto
              id="descuento-monto" autoFocus etiqueta={alcance === 'total' ? 'Monto del descuento' : 'Monto para cada TAG'}
              valor={monto} onCambio={cambiarMonto} error={!!errores.monto}
              helperText={errores.monto ?? (alcance === 'total' ? 'En pesos, antes de IVA.' : 'Se copia a cada TAG elegido; abajo puedes cambiar cada uno.')}
            />
          </Box>
          {alcance === 'tags' && (
            <Box component="fieldset" sx={{ border: 0, m: 0, p: 0, minWidth: 0 }}>
              <Typography component="legend" variant="subtitle2" sx={{ mb: 1, p: 0 }}>TAGs con descuento</Typography>
              <Box sx={{ display: 'grid', gridTemplateColumns: { xs: 'minmax(0, 1fr)', sm: 'minmax(0, 1fr) 200px' }, gap: 2, columnGap: 3, alignItems: 'end' }}>
                {elegibles.map((t) => {
                  const marcado = t.clave in elegidos
                  return (
                    <Box key={t.clave} sx={{ display: 'contents' }}>
                      <Box component="label" sx={{ display: 'flex', alignItems: 'center', gap: 1, minHeight: 44, cursor: 'pointer' }}>
                        <Checkbox id={`descuento-marca-${t.clave}`} checked={marcado} onChange={(e) => marcar(t.clave, e.target.checked)} sx={{ ml: -1 }} />
                        <span>
                          <span style={MONO}>{t.numero}</span> · {t.detalle}
                          {t.importeCentavos !== null && <Typography component="span" variant="body2" sx={{ color: 'text.secondary', display: 'block' }}>Cobra {formatoMoneda(t.importeCentavos)}</Typography>}
                        </span>
                      </Box>
                      <Box>
                        {marcado && (
                          <CampoMonto
                            key={`${t.clave}-${copia}`} id={`descuento-tag-${t.clave}`} etiqueta={`Descuento para ${t.numero}`}
                            valor={elegidos[t.clave] ?? null} onCambio={(c) => setElegidos((e) => ({ ...e, [t.clave]: c }))}
                            error={!!errores.porTag?.[t.clave]} helperText={errores.porTag?.[t.clave]}
                          />
                        )}
                      </Box>
                    </Box>
                  )
                })}
              </Box>
              {errores.tags && <Typography role="alert" variant="body2" color="error" sx={{ mt: 1 }}>{errores.tags}</Typography>}
              {soloReposicion.map((n) => (
                <Typography key={n} variant="body2" sx={{ color: 'text.secondary', mt: 1 }}>El TAG {n} no aparece: solo lleva reposición.</Typography>
              ))}
            </Box>
          )}
          <Campo
            etiqueta="Justificación (obligatoria)" id="descuento-motivo" multiline minRows={2} value={motivo}
            onChange={(e) => setMotivo(e.target.value.slice(0, LARGO_JUSTIFICACION))}
            slotProps={{ htmlInput: { maxLength: LARGO_JUSTIFICACION } }}
            error={!!errores.motivo}
            helperText={
              <Box component="span" sx={{ display: 'flex', justifyContent: 'space-between', gap: 2 }}>
                <span>{errores.motivo ?? 'Por qué se hace el descuento.'}</span>
                <span>{motivo.length}/{LARGO_JUSTIFICACION}</span>
              </Box>
            }
          />
          <Box role="note" sx={{ border: 1, borderColor: 'text.primary', borderRadius: 1.5, p: 2 }}>
            <Typography sx={{ fontWeight: 700 }}>{admin ? 'Se aprueba al cobrar.' : 'Se generará una solicitud de descuento para revisión.'}</Typography>
            <Typography variant="body2">{admin ? 'Queda en el Historial de Solicitudes.' : 'El cobro sí se completa con el descuento. Un supervisor o administrador la revisa después; aprobarla o rechazarla no cambia el ticket.'}</Typography>
          </Box>
          {errores.general && <Typography role="alert" color="error">{errores.general}</Typography>}
        </DialogContent>
        <DialogActions disableSpacing sx={{ ...pieDeFormulario, pt: 3, borderTop: 1, borderColor: 'divider', justifyContent: 'space-between', flexWrap: 'wrap', gap: 2 }}>
          <Box role="status" aria-live="polite" sx={{ display: 'flex', gap: 2, justifyContent: 'space-between', alignItems: 'baseline', width: { xs: '100%', sm: 'auto' } }}>
            <Typography variant="body2" sx={{ color: 'text.secondary' }} component="span">
              {alcance === 'total' ? 'Descuento' : `Descuento en ${marcados.length} ${marcados.length === 1 ? 'TAG' : 'TAGs'}`}
            </Typography>
            <Box component="span" sx={{ ...MONO, fontWeight: 700 }}>−{formatoMoneda(suma)}</Box>
          </Box>
          <Box sx={{ display: 'flex', gap: 2, width: { xs: '100%', sm: 'auto' }, '& .MuiButton-root': { flex: { xs: 1, sm: 'none' }, minHeight: { xs: 48, sm: 36 } } }}>
            <Button variant="outlined" onClick={onCerrar}>Cancelar</Button>
            <Button type="submit" variant="contained" disabled={probando}>Aplicar descuento</Button>
          </Box>
        </DialogActions>
      </form>
    </Dialog>
  )
}
