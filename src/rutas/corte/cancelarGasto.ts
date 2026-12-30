import { useQueryClient } from '@tanstack/react-query'
import { api } from '../../api/cliente'
import { useAccionDirecta } from '../../lib/accionDirecta'
import { exigir } from '../../sesion/sesion'
import { refrescarTrasAplicar } from '../solicitudes/datos'
import { claveGastos } from './datos'
import type { Gasto } from './gastos'

type Estado = 'pendiente' | 'aprobada'

/**
 * Spec 035: la cancelación de un administrador se aplica al enviarla. El resultado sale del `estado` de la respuesta, nunca del rol; si la
 * respuesta se pierde, de volver a leer los gastos del día.
 */
export function useCancelarGastoDirecto(g: Gasto, dia: string, privadaId: string | undefined, alTerminar: (estado: Estado) => void) {
  const clientes = useQueryClient()
  const refrescar = () => refrescarTrasAplicar(clientes)
  const accion = useAccionDirecta<string, Estado>({
    yaHecha: ['GASTO_NO_CANCELABLE'],
    enviar: async (motivo) => (await exigir(api.POST('/api/v1/gastos/{id}/solicitar-cancelacion', { params: { path: { id: g.id } }, body: { motivo } }))).estado,
    releer: async (headers) => {
      const lista = await exigir(api.GET('/api/v1/gastos', { params: { query: { dia } }, headers }))
      clientes.setQueryData([...claveGastos, dia, privadaId], lista)
      return lista.items.find((x) => x.id === g.id)?.estado === 'cancelado' ? 'aprobada' : null
    },
    alTerminar: (estado) => { refrescar(); alTerminar(estado) },
  })
  return { ...accion, refrescar }
}
