import Box from '@mui/material/Box'
import Button from '@mui/material/Button'
import FormControlLabel from '@mui/material/FormControlLabel'
import MenuItem from '@mui/material/MenuItem'
import Radio from '@mui/material/Radio'
import RadioGroup from '@mui/material/RadioGroup'
import Table from '@mui/material/Table'
import TableBody from '@mui/material/TableBody'
import TableCell from '@mui/material/TableCell'
import TableHead from '@mui/material/TableHead'
import TableRow from '@mui/material/TableRow'
import Typography from '@mui/material/Typography'
import { useMutation, useQueryClient } from '@tanstack/react-query'
import { useState } from 'react'
import { api } from '../../api/cliente'
import { Campo } from '../../componentes/Campo'
import { CampoMonto } from '../../componentes/CampoMonto'
import { Cargando, ErrorConReintento } from '../../componentes/Estados'
import { Panel, PanelConfirmar } from '../../componentes/Panel'
import { formatoMoneda } from '../../lib/formato'
import { exigir } from '../../sesion/sesion'
import { mensajeDe, useDescuentos, type Descuento } from './datos'

const APLICA: Record<Descuento['aplicaA'], string> = {
  mensualidades: 'Mensualidades y ciclos',
  nuevo_tag: 'Extra: nuevo TAG',
  reposicion: 'Extra: reposición',
  porta_tag: 'Extra: porta tag',
}

const valorTexto = (d: Pick<Descuento, 'tipo' | 'valor'>) => (d.tipo === 'monto' ? formatoMoneda(d.valor) : `${d.valor / 100} %`)

// Captura B15. El valor de un monto va en centavos; el de un porcentaje, en puntos base.
export function Descuentos({ privada }: { privada: string }) {
  const lista = useDescuentos()
  const clientes = useQueryClient()
  const [nombre, setNombre] = useState('')
  const [tipo, setTipo] = useState<'monto' | 'porcentaje'>('monto')
  const [monto, setMonto] = useState<number | null>(null)
  const [pct, setPct] = useState('')
  const [aplicaA, setAplicaA] = useState<Descuento['aplicaA']>('mensualidades')
  const [apagar, setApagar] = useState<Descuento | null>(null)

  const valor = tipo === 'monto' ? monto : pct !== '' && Number(pct) > 0 && Number(pct) <= 100 ? Math.round(Number(pct) * 100) : null
  const refrescar = () => void clientes.invalidateQueries({ queryKey: ['descuentos'] })

  const crear = useMutation({
    mutationFn: () => exigir(api.POST('/api/v1/descuentos', { body: { nombre: nombre.trim(), tipo, valor: valor!, aplicaA } })),
    onSuccess: () => { refrescar(); setNombre(''); setMonto(null); setPct('') },
  })
  const desactivar = useMutation({
    mutationFn: (d: Descuento) => exigir(api.PATCH('/api/v1/descuentos/{id}', { params: { path: { id: d.id } }, body: { activo: false } })),
    onSuccess: () => { refrescar(); setApagar(null) },
  })

  if (lista.isPending) return <Cargando />
  if (lista.isError) return <ErrorConReintento error={lista.error} onReintentar={() => void lista.refetch()} />

  return (
    <Box sx={{ display: 'grid', gridTemplateColumns: { xs: '1fr', md: 'minmax(0, 1.5fr) minmax(0, 1fr)' }, gap: 4, alignItems: 'start' }}>
      <Box sx={{ display: 'grid', gap: 4 }}>
        <Panel titulo="Descuentos de catálogo">
          {lista.data.length === 0 ? (
            <Typography color="text.secondary">Esta privada no tiene descuentos. Crea el primero a la derecha.</Typography>
          ) : (
            <Table aria-label="Descuentos de catálogo">
              <TableHead>
                <TableRow>
                  <TableCell>Nombre</TableCell>
                  <TableCell>Tipo y valor</TableCell>
                  <TableCell>Se aplica a</TableCell>
                  <TableCell>Estado</TableCell>
                </TableRow>
              </TableHead>
              <TableBody>
                {lista.data.map((d) => (
                  <TableRow key={d.id}>
                    <TableCell>{d.nombre}</TableCell>
                    <TableCell>{valorTexto(d)}</TableCell>
                    <TableCell>{APLICA[d.aplicaA]}</TableCell>
                    <TableCell>
                      {d.activo ? 'Activo' : 'Inactivo'}
                      {d.activo && (
                        <Button variant="text" size="small" sx={{ ml: 2, height: 28 }} onClick={() => setApagar(d)} aria-label={`Desactivar ${d.nombre}`}>
                          Desactivar
                        </Button>
                      )}
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          )}
          <Typography variant="body2" color="text.secondary" sx={{ mt: 2 }}>
            Los descuentos desactivados no aparecen en el cobro. Los tickets que los usaron no cambian.
          </Typography>
        </Panel>
        {apagar && (
          <PanelConfirmar
            titulo={`Desactivar el descuento ${apagar.nombre}`}
            nota={`Dejará de aparecer en el cobro de ${privada}. Los tickets que ya lo usaron conservan su descuento.`}
            textoConfirmar="Desactivar"
            cargando={desactivar.isPending}
            error={mensajeDe(desactivar.error)}
            onConfirmar={() => desactivar.mutate(apagar)}
            onVolver={() => setApagar(null)}
          />
        )}
      </Box>

      <Panel titulo="Nuevo descuento">
        <Box component="form" noValidate onSubmit={(e) => { e.preventDefault(); if (nombre.trim() && valor !== null) crear.mutate() }} sx={{ display: 'grid', gap: 3 }}>
          <Campo etiqueta="Nombre" value={nombre} onChange={(e) => setNombre(e.target.value)} />
          <RadioGroup row aria-label="Tipo" value={tipo} onChange={(e) => setTipo(e.target.value as 'monto' | 'porcentaje')}>
            <FormControlLabel value="monto" control={<Radio />} label="Monto" />
            <FormControlLabel value="porcentaje" control={<Radio />} label="Porcentaje" />
          </RadioGroup>
          {tipo === 'monto' ? (
            <CampoMonto etiqueta="Valor" valor={monto} onCambio={setMonto} />
          ) : (
            <Campo
              etiqueta="Valor (%)"
              type="number"
              value={pct}
              onChange={(e) => setPct(e.target.value)}
              error={pct !== '' && valor === null}
              helperText={pct !== '' && valor === null ? 'Escribe un porcentaje mayor que 0 y hasta 100.' : undefined}
            />
          )}
          <Campo etiqueta="Se aplica a" select value={aplicaA} onChange={(e) => setAplicaA(e.target.value as Descuento['aplicaA'])}>
            {Object.entries(APLICA).map(([k, v]) => (
              <MenuItem key={k} value={k}>{v}</MenuItem>
            ))}
          </Campo>
          {mensajeDe(crear.error) && <Typography role="alert" color="error">{mensajeDe(crear.error)}</Typography>}
          <Button type="submit" variant="contained" disabled={!nombre.trim() || valor === null || crear.isPending}>
            Crear
          </Button>
        </Box>
      </Panel>
    </Box>
  )
}
