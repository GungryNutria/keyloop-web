import SellIcon from '@mui/icons-material/Sell'
import Box from '@mui/material/Box'
import { useQuery } from '@tanstack/react-query'
import { useBajoMd, useBajoSm } from '../../lib/medidas'
import { claves, consultas, titularActivo, useAPagar, useYo } from '../api'
import { Encabezado, ErrorDeBloque, Esqueleto, Hueso, soloLector, Subtitulo, Tarjeta, Vacio } from '../piezas'
import { primerNombre } from '../textos'
import { ofertaDeInicio } from '../pagos/pago'
import { ComoPagar, LoQueDebes, TarjetaCasa, TarjetaTag } from './piezasInicio'

// Inicio (maquetas 12, 13 y 20 a 22). Lo que debes y los TAGs se cargan y fallan por separado: si falla el adeudo, los TAGs siguen.
// xs: una columna. sm: total y desglose lado a lado, TAGs en 2 columnas. md: lo que debes a la izquierda (380 px, fija) y TAGs en 2.

export function useAdeudo() {
  return useQuery({ queryKey: claves.adeudo, queryFn: consultas.adeudo })
}

export function useInicio() {
  return useQuery({ queryKey: claves.inicio, queryFn: consultas.inicio })
}

export function Inicio() {
  const yo = useYo().data
  const inicio = useInicio()
  const adeudo = useAdeudo()
  const bajoSm = useBajoSm()
  const bajoMd = useBajoMd()
  const variante = bajoSm ? 'xs' : bajoMd ? 'sm' : 'md'
  const t = yo ? titularActivo(yo) : null
  const tags = inicio.data?.tags ?? []
  const conceptos = adeudo.data?.conceptos ?? []
  const casa = conceptos.find((c) => c.tipo === 'cuota_unidad')
  // Spec 020 F2 (frame 01): con el pago en línea en la privada, el botón con el monto de la vista previa de la API.
  const enLinea = inicio.data?.privada.pagosEnLinea === true
  const aPagar = useAPagar(enLinea)
  const oferta = enLinea ? ofertaDeInicio(aPagar) : inicio.isPending ? ({ tipo: 'esperando' } as const) : null

  const saludo = (
    <Encabezado
      titulo={inicio.data ? `Hola, ${primerNombre(inicio.data.nombre)}` : t ? `Hola, ${primerNombre(t.nombre)}` : 'Hola'}
      apoyo={t ? [t.privada.nombre, t.unidad ? `Unidad ${t.unidad}` : null].filter(Boolean).join(' · ') : undefined}
    />
  )

  const bloqueAdeudo = adeudo.isPending ? (
    <Esqueleto>
      <Tarjeta sx={{ borderLeft: 4, borderLeftColor: 'hairline' }}>
        <Box sx={{ p: 4, display: 'grid', gap: 2.5 }}>
          <Hueso ancho="45%" /><Hueso ancho="60%" alto={32} /><Hueso ancho="90%" alto={44} /><Hueso ancho="100%" /><Hueso ancho="100%" />
        </Box>
      </Tarjeta>
    </Esqueleto>
  ) : adeudo.isError ? (
    <ErrorDeBloque error={adeudo.error} texto="No pudimos cargar lo que debes. Revisa tu conexión y reintenta." onReintentar={() => void adeudo.refetch()} />
  ) : (
    <LoQueDebes adeudo={adeudo.data} tags={tags} variante={variante} pagar={<ComoPagar oferta={oferta} debe={adeudo.data.totalCentavos > 0} />} />
  )

  const bloqueTags = inicio.isPending ? (
    <Esqueleto>
      <Box sx={{ display: 'grid', gap: 2, gridTemplateColumns: { xs: '1fr', sm: 'repeat(2, minmax(0,1fr))' } }}>
        {[55, 50, 58, 52].map((w) => (
          <Tarjeta key={w}><Box sx={{ p: 3, display: 'grid', gap: 1.5 }}><Hueso ancho={`${w}%`} alto={20} /><Hueso ancho="60%" /><Hueso ancho="85%" /></Box></Tarjeta>
        ))}
      </Box>
    </Esqueleto>
  ) : inicio.isError ? (
    <ErrorDeBloque error={inicio.error} texto="No pudimos cargar tus TAGs. Revisa tu conexión y reintenta." onReintentar={() => void inicio.refetch()} />
  ) : tags.length === 0 ? (
    <Vacio icono={<SellIcon aria-hidden="true" />} titulo="Aún no tienes TAGs" texto="Para obtener uno, acércate a la caja." />
  ) : (
    <Box component="ul" aria-label="Tus TAGs" sx={{ m: 0, p: 0, display: 'grid', gap: 2, gridTemplateColumns: { xs: '1fr', sm: 'repeat(2, minmax(0,1fr))' } }}>
      {tags.map((tag) => <TarjetaTag key={tag.id} tag={tag} concepto={conceptos.find((c) => c.tipo === 'mensual' && c.tagId === tag.id)} />)}
    </Box>
  )

  const columnaTags = (
    <Box sx={{ display: 'grid', gap: 2, alignContent: 'start', minWidth: 0 }}>
      {casa && <TarjetaCasa concepto={casa} />}
      <Box sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', mt: casa ? 2 : 0 }}>
        <Subtitulo>Tus TAGs</Subtitulo>
        {inicio.data && <Box component="span" sx={{ fontSize: 14, color: 'text.secondary' }}>{tags.length}<Box component="span" sx={soloLector}> TAGs</Box></Box>}
      </Box>
      {bloqueTags}
    </Box>
  )

  return (
    <>
      {saludo}
      {variante === 'md' ? (
        <Box sx={{ display: 'grid', gridTemplateColumns: '380px minmax(0,1fr)', gap: 6, alignItems: 'start' }}>
          {bloqueAdeudo}
          {columnaTags}
        </Box>
      ) : (
        <>
          {bloqueAdeudo}
          {columnaTags}
        </>
      )}
    </>
  )
}
