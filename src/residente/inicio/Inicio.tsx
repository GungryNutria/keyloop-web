import SellIcon from '@mui/icons-material/Sell'
import Box from '@mui/material/Box'
import { useQuery } from '@tanstack/react-query'
import { useCallback, useState, type ReactNode } from 'react'
import { useBajoMd, useBajoSm } from '../../lib/medidas'
import { claves, consultas, titularActivo, useYo } from '../api'
import { Encabezado, ErrorDeBloque, Esqueleto, Hueso, soloLector, Subtitulo, Tarjeta, Vacio } from '../piezas'
import { primerNombre } from '../textos'
import { useOfertaDeInicio } from '../pagos/ofertaInicio'
import { ComoPagar, LoQueDebes, TarjetaCasa, TarjetaTag } from './piezasInicio'

// Inicio (maquetas 12, 13 y 20 a 22). Lo que debes y los TAGs se cargan y fallan por separado: si falla el adeudo, los TAGs siguen.
// xs: una columna. sm: total y desglose lado a lado, TAGs en 2 columnas. md: lo que debes a la izquierda (380 px, fija) y TAGs en 2;
// las dos columnas empiezan con su título y lo que debes mide, por lo menos, lo que la primera fila de TAGs.

export function useAdeudo() {
  return useQuery({ queryKey: claves.adeudo, queryFn: consultas.adeudo })
}

export function useInicio() {
  return useQuery({ queryKey: claves.inicio, queryFn: consultas.inicio })
}

/**
 * El alto de la primera tarjeta de TAGs (o de «Aún no tienes TAGs»): su fila. Con CSS no se puede: en una misma cuadrícula, un adeudo con desglose
 * estiraría los TAGs. `ref` va en lo que la contiene.
 */
function useAltoDeLaPrimera(): [(n: HTMLElement | null) => (() => void) | undefined, number] {
  const [alto, setAlto] = useState(0)
  const ref = useCallback((n: HTMLElement | null) => {
    const primera = n?.firstElementChild
    if (!primera) return
    const medir = () => setAlto(primera.getBoundingClientRect().height)
    medir()
    const o = typeof ResizeObserver === 'undefined' ? null : new ResizeObserver(medir)
    o?.observe(primera)
    return () => { o?.disconnect(); setAlto(0) }
  }, [])
  return [ref, alto]
}

const TituloDeColumna = ({ children, cuantos }: { children: ReactNode; cuantos?: ReactNode }) => (
  <Box sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
    <Subtitulo>{children}</Subtitulo>
    {cuantos}
  </Box>
)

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
  const oferta = useOfertaDeInicio(inicio)
  const [primera, alto] = useAltoDeLaPrimera()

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
    <Box ref={primera}><Vacio icono={<SellIcon aria-hidden="true" />} titulo="Aún no tienes TAGs" texto="Para obtener uno, acércate a la caja." /></Box>
  ) : (
    <Box component="ul" key={tags[0]!.id} ref={primera} aria-label="Tus TAGs" sx={{ m: 0, p: 0, display: 'grid', gap: 2, gridTemplateColumns: { xs: '1fr', sm: 'repeat(2, minmax(0,1fr))' } }}>
      {tags.map((tag) => <TarjetaTag key={tag.id} tag={tag} concepto={conceptos.find((c) => c.tipo === 'mensual' && c.tagId === tag.id)} />)}
    </Box>
  )

  const columnaTags = (
    <Box sx={{ display: 'grid', gap: 2, alignContent: 'start', minWidth: 0 }}>
      {casa && variante !== 'md' && <Box sx={{ mb: 2 }}><TarjetaCasa concepto={casa} /></Box>}
      <TituloDeColumna cuantos={inicio.data && <Box component="span" sx={{ fontSize: 14, color: 'text.secondary' }}>{tags.length}<Box component="span" sx={soloLector}> TAGs</Box></Box>}>Tus TAGs</TituloDeColumna>
      {bloqueTags}
    </Box>
  )

  return (
    <>
      {saludo}
      {variante === 'md' ? (
        <Box sx={{ display: 'grid', gridTemplateColumns: '380px minmax(0,1fr)', gap: 6, alignItems: 'start' }}>
          <Box sx={{ display: 'grid', gap: 2, minWidth: 0, position: 'sticky', top: 16 }}>
            <Box component="section" aria-label="Lo que debes" sx={{ display: 'grid', gap: 2, minWidth: 0 }}>
              <TituloDeColumna>Lo que debes hoy</TituloDeColumna>
              <Box sx={{ display: 'grid', gridTemplateColumns: 'minmax(0, 1fr)', minHeight: alto }}>{bloqueAdeudo}</Box>
            </Box>
            {/* La cuota de la casa, junto a lo que se debe: así los TAGs empiezan a la altura del adeudo. */}
            {casa && <TarjetaCasa concepto={casa} />}
          </Box>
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
