import Box from '@mui/material/Box'
import Button from '@mui/material/Button'
import Typography from '@mui/material/Typography'
import { useMutation, useQueryClient } from '@tanstack/react-query'
import { useId, useState } from 'react'
import { api } from '../../api/cliente'
import { Campo } from '../../componentes/Campo'
import { Cargando, ErrorConReintento } from '../../componentes/Estados'
import { Panel, PanelConfirmar } from '../../componentes/Panel'
import { useAviso } from '../../componentes/Avisos'
import { exigir } from '../../sesion/sesion'
import { mensajeDe, useConfiguracion } from './datos'
import { AvisosWhatsapp } from './AvisosWhatsapp'
import { ModalidadCobro } from './ModalidadCobro'
import {
  cambiosDeCobranza, diaValido, diasParaPagarValido, maximoDiasParaPagar, textoAviso, textoDiasParaPagar, textoGracia, textoPeriodo, type ValoresCobranza,
} from './textosCobranza'

const entero = (t: string) => (/^\d+$/.test(t.trim()) ? Number(t) : null)
const NUMERO_A_LA_DERECHA = { style: { textAlign: 'right' } } as const

const ADVERTENCIA_DIA = (dia: number) => ({
  titulo: 'Cambiar el día mueve los vencimientos al instante.',
  cuerpo: `Al guardar, el vencimiento, el aviso, la morosidad y la suspensión de todos los TAGs de esta privada se cuentan desde el día ${dia}. Lo pagado no se toca: cada TAG sigue pagado hasta el mismo periodo, pero algunos pueden cambiar de estado y entrar o salir de la carga al panel.`,
})

// Captura B6, spec 007 y spec 017 (W-1: días para pagar). El conteo de TAGs que cambian de estado (D-7) llega en la E2 con `POST /configuracion/impacto`.
function FormCobranza({ guardado, periodoEnCurso }: { guardado: ValoresCobranza; periodoEnCurso: string }) {
  const clientes = useQueryClient()
  const [d, setD] = useState(String(guardado.diaInicioPeriodo))
  const [n, setN] = useState(String(guardado.diasParaPagar))
  const [g, setG] = useState(String(guardado.mesesGracia))
  const [a, setA] = useState(String(guardado.diasAviso))
  const [revisando, setRevisando] = useState(false)
  const avisar = useAviso()
  const idDia = useId()
  const idAyudaDia = useId()
  const idDias = useId()
  const idAyudaDias = useId()
  const dn = diaValido(d)
  const nv = diasParaPagarValido(n, dn)
  const nn = 'valor' in nv ? nv.valor : null
  const gn = entero(g)
  const an = entero(a)
  const valido = dn !== null && nn !== null && gn !== null && an !== null
  const cambios = valido ? cambiosDeCobranza(guardado, { diaInicioPeriodo: dn, diasParaPagar: nn, mesesGracia: gn, diasAviso: an }) : []
  const cambiaDia = cambios.find((c) => c.clave === 'diaInicioPeriodo')
  // Los textos se leen con el borrador; si el día o los días para pagar no son válidos, el par D + N se lee con lo guardado (UX-W1-2).
  const parValido = dn !== null && nn !== null
  const dia = parValido ? dn : guardado.diaInicioPeriodo
  const dias = parValido ? nn : guardado.diasParaPagar
  const gracia = gn ?? guardado.mesesGracia

  const guardar = useMutation({
    // Solo viajan los campos que cambian: la bitácora de la API registra antes/después de esos.
    mutationFn: () => exigir(api.PATCH('/api/v1/configuracion', { body: Object.fromEntries(cambios.map((c) => [c.clave, c.despues])) as Partial<ValoresCobranza> })),
    onSuccess: () => { void clientes.invalidateQueries({ queryKey: ['configuracion'] }); setRevisando(false); avisar('Cobranza guardada. Solo cambia esta privada.') },
  })
  const editar = (fijar: (v: string) => void) => (e: { target: { value: string } }) => { fijar(e.target.value); setRevisando(false) }

  return (
    <Box sx={{ display: 'grid', gap: 4, maxWidth: 640 }}>
      <Panel titulo="Cobranza">
        {/* Rejilla 2×2 en md+ (UX-W1-1): el día y los días para pagar forman el par D + N que se valida. */}
        <Box sx={{ display: 'grid', gridTemplateColumns: { xs: '1fr', md: 'repeat(2, 200px)' }, rowGap: 3, columnGap: 6 }}>
          <Box>
            <Campo id={idDia} etiqueta="Día de inicio del periodo" type="number" value={d} error={dn === null} helperText={dn === null ? 'Escribe un día del 1 al 28.' : undefined}
              onChange={editar(setD)}
              slotProps={{ htmlInput: { ...NUMERO_A_LA_DERECHA, min: 1, max: 28, 'aria-describedby': dn === null ? `${idDia}-helper-text ${idAyudaDia}` : idAyudaDia } }} />
          </Box>
          <Box>
            <Campo id={idDias} etiqueta="Días para pagar" type="number" value={n} error={'error' in nv} helperText={'error' in nv ? nv.error : undefined}
              onChange={editar(setN)}
              slotProps={{ htmlInput: { ...NUMERO_A_LA_DERECHA, min: 0, max: maximoDiasParaPagar(dn ?? guardado.diaInicioPeriodo), 'aria-describedby': 'error' in nv ? `${idDias}-helper-text ${idAyudaDias}` : idAyudaDias } }} />
          </Box>
          <Box>
            <Campo etiqueta="Meses de gracia" type="number" value={g} error={gn === null} helperText={gn === null ? 'Escribe un entero, 0 o más.' : undefined}
              onChange={editar(setG)} slotProps={{ htmlInput: NUMERO_A_LA_DERECHA }} />
          </Box>
          <Box>
            <Campo etiqueta="Días de aviso" type="number" value={a} error={an === null} helperText={an === null ? 'Escribe un entero, 0 o más.' : undefined}
              onChange={editar(setA)} slotProps={{ htmlInput: NUMERO_A_LA_DERECHA }} />
          </Box>
        </Box>
        <Typography id={idAyudaDia} sx={{ mt: 3 }}>{textoPeriodo(dia, periodoEnCurso)}</Typography>
        <Typography id={idAyudaDias} sx={{ mt: 2 }}>{textoDiasParaPagar(dias, dia, gracia)}</Typography>
        <Typography sx={{ mt: 2 }}>{textoGracia(gracia, dia, dias)}</Typography>
        <Typography sx={{ mt: 2 }}>{textoAviso(an ?? guardado.diasAviso, dia)}</Typography>
        <Button variant="contained" sx={{ mt: 3 }} disabled={cambios.length === 0} onClick={() => setRevisando(true)}>
          Revisar cambio
        </Button>
      </Panel>
      {revisando && cambios.length > 0 && (
        <PanelConfirmar
          titulo={cambios.length === 1
            ? `Confirmar cambio: ${cambios[0]!.etiqueta.toLowerCase()} de ${cambios[0]!.antes} a ${cambios[0]!.despues}`
            : `Confirmar ${cambios.length} cambios`}
          filas={cambios.length > 1 ? cambios.map((c) => [c.etiqueta, `de ${c.antes} a ${c.despues}`]) : undefined}
          advertencia={cambiaDia ? ADVERTENCIA_DIA(cambiaDia.despues) : undefined}
          nota={cambiaDia ? 'Solo cambia esta privada.' : 'Cambia el estado de cobranza de los TAGs de esta privada y, con él, quién entra a la carga al panel. Solo cambia esta privada.'}
          cargando={guardar.isPending}
          error={mensajeDe(guardar.error)}
          onConfirmar={() => guardar.mutate()}
          onVolver={() => setRevisando(false)}
        />
      )}
    </Box>
  )
}

export function Cobranza() {
  const config = useConfiguracion()
  if (config.isPending) return <Cargando />
  if (config.isError) return <ErrorConReintento error={config.error} onReintentar={() => void config.refetch()} />
  const c = config.data
  // Spec 008 (D-3): la modalidad va arriba, con su propia confirmación; no se remonta al guardar la cobranza.
  return (
    <Box sx={{ display: 'grid', gap: 4, maxWidth: 640 }}>
      <ModalidadCobro guardada={c.modalidadCobro ?? 'por_tag'} />
      <FormCobranza
        key={config.dataUpdatedAt}
        guardado={{ diaInicioPeriodo: c.diaInicioPeriodo, diasParaPagar: c.diasParaPagar, mesesGracia: c.mesesGracia, diasAviso: c.diasAviso }}
        periodoEnCurso={c.periodoEnCurso}
      />
      {/* Spec 021 (D-1): debajo de Cobranza; sus ejemplos usan el periodo y los días para pagar guardados. */}
      <AvisosWhatsapp
        key={`avisos-${config.dataUpdatedAt}`}
        guardado={{ recordatoriosActivos: c.recordatoriosActivos, recordatoriosHora: c.recordatoriosHora, avisoVenceDias: c.avisoVenceDias, avisoPlazoActivo: c.avisoPlazoActivo, avisoPlazoDias: c.avisoPlazoDias }}
        disponible={c.recordatoriosDisponibles}
        contexto={{ periodoEnCurso: c.periodoEnCurso, diaInicioPeriodo: c.diaInicioPeriodo, diasParaPagar: c.diasParaPagar, privada: c.nombre }}
      />
    </Box>
  )
}
