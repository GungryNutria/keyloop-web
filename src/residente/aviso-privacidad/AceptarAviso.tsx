import Box from '@mui/material/Box'
import Button from '@mui/material/Button'
import Checkbox from '@mui/material/Checkbox'
import FormControlLabel from '@mui/material/FormControlLabel'
import { useMutation, useQueryClient } from '@tanstack/react-query'
import { useState } from 'react'
import { Navigate, useNavigate } from 'react-router-dom'
import { ErrorDeApi } from '../../api/errores'
import { useBajoMd } from '../../lib/medidas'
import { acceso, claves, olvidarCelular, type Yo } from '../api'
import { DialogoEliminar, useSalir } from '../Perfil'
import { Encabezado, Subtitulo } from '../piezas'
import { BarraResidente, destinoDe } from '../Shell'
import { AvisoDesactualizado, esAvisoDesactualizado } from './AvisoDesactualizado'
import { VersionDelAviso } from './PaginaAvisoPrivacidad'
import { TextoAviso } from './TextoAviso'
import { textoVigente } from './texto'
import { AVISO_VIGENTE } from './versiones'

// Re-aceptación del aviso (spec 023, R-4 y R-6, maqueta 04): la cuenta que nunca lo aceptó o que tiene una versión anterior. Sin
// navegación, como Elegir titular. md: el texto a la izquierda (720 px) y la tarjeta de 340 px fija al hacer scroll. Bajo md: el texto
// en el flujo de la página y las acciones en una barra pegada abajo (sticky, como la navegación inferior: no tapa el final del texto). «Eliminar mi cuenta» (agregado del Chief) usa el diálogo de Perfil:
// la API lo permite sin aceptar (B-6).

export function AceptarAviso({ yo }: { yo: Yo }) {
  const navegar = useNavigate()
  const clientes = useQueryClient()
  const bajoMd = useBajoMd()
  const salir = useSalir()
  const [acepta, setAcepta] = useState(false)
  const [eliminando, setEliminando] = useState(false)
  const aceptar = useMutation({
    mutationFn: () => acceso.aceptarAviso({ version: AVISO_VIGENTE.version, sha256: AVISO_VIGENTE.sha256 }),
    onSuccess: (nuevo) => {
      clientes.removeQueries({ queryKey: claves.todo })
      clientes.setQueryData(claves.yo, nuevo)
      navegar(destinoDe(nuevo), { replace: true })
    },
  })
  const saliendo = useMutation({ mutationFn: acceso.salir, onSettled: salir })

  if (yo.avisoPrivacidad.aceptado) return <Navigate to={destinoDe(yo)} replace />

  // La API ya pide otra versión que esta web no trae: aceptar daría 409. Se avisa sin esperar al error.
  const desactualizado = yo.avisoPrivacidad.vigente !== AVISO_VIGENTE.version || esAvisoDesactualizado(aceptar.error)
  const otroError = aceptar.isError && !esAvisoDesactualizado(aceptar.error)
    ? (aceptar.error instanceof ErrorDeApi ? aceptar.error.message : 'Algo salió mal. Reintenta.')
    : null

  const casilla = (
    <FormControlLabel
      sx={{ m: 0, alignItems: 'flex-start', gap: 1, '& .MuiFormControlLabel-label': { fontWeight: 600, pt: '9px', lineHeight: 1.4 } }}
      control={<Checkbox checked={acepta} onChange={(e) => setAcepta(e.target.checked)} disabled={desactualizado} />}
      label="He leído y acepto el aviso de privacidad"
    />
  )
  const continuar = (
    <Button variant="contained" size="large" fullWidth={!bajoMd} disabled={!acepta} loading={aceptar.isPending} onClick={() => aceptar.mutate()} sx={bajoMd ? { flex: 1, minHeight: 48 } : { minHeight: 48 }}>
      Continuar
    </Button>
  )
  const botonSalir = <Button onClick={() => saliendo.mutate()} loading={saliendo.isPending} sx={{ minHeight: 44, px: 2 }}>Salir</Button>
  const eliminar = (
    <Button onClick={() => setEliminando(true)} sx={{ minHeight: 44, px: 2, fontSize: 13, fontWeight: 400, color: 'text.secondary', textDecoration: 'underline', textUnderlineOffset: '2px' }}>
      Eliminar mi cuenta
    </Button>
  )
  const error = otroError && <Box role="alert" sx={{ color: 'error.main', fontSize: 14 }}>{otroError}</Box>

  return (
    <Box sx={{ minHeight: '100dvh', display: 'flex', flexDirection: 'column' }}>
      <BarraResidente yo={null} navegacion={false} />
      <Box
        component="main"
        sx={{
          flex: 1, width: '100%', maxWidth: 1132, mx: 'auto', p: { xs: 4, sm: 6 }, pb: bajoMd ? 6 : 12,
          display: 'grid', gap: 6, gridTemplateColumns: bajoMd ? '1fr' : 'minmax(0, 720px) 340px', alignItems: 'start', justifyContent: 'center',
        }}
      >
        <Box sx={{ display: 'grid', gap: 3, minWidth: 0 }}>
          <Encabezado titulo="Aviso de privacidad" apoyo="Para seguir usando el portal, lee y acepta el aviso vigente." />
          {bajoMd && <VersionDelAviso aviso={AVISO_VIGENTE} prefijo="Versión" publicada="" />}
          <TextoAviso texto={textoVigente} />
        </Box>
        {!bajoMd && (
          <Box component="section" aria-labelledby="para-continuar" sx={{ position: 'sticky', top: 24, bgcolor: 'background.paper', border: 1, borderColor: 'hairline', borderRadius: 1.5, p: 4, display: 'grid', gap: 3 }}>
            <Box id="para-continuar"><Subtitulo>Para continuar</Subtitulo></Box>
            <VersionDelAviso aviso={AVISO_VIGENTE} prefijo="Versión" publicada="" />
            {desactualizado ? <AvisoDesactualizado /> : <>{casilla}{error}{continuar}</>}
            <Box sx={{ display: 'flex', justifyContent: 'center', alignItems: 'center', gap: 2 }}>
              {botonSalir}
              <Box component="span" aria-hidden="true" sx={{ color: 'hairline' }}>·</Box>
              {eliminar}
            </Box>
          </Box>
        )}
      </Box>
      {bajoMd && (
        <Box
          component="section"
          aria-label="Para continuar"
          sx={{ position: 'sticky', bottom: 0, zIndex: 3, bgcolor: 'background.paper', borderTop: 1, borderColor: 'hairline', boxShadow: '0 -4px 12px rgba(22,28,38,.08)', px: 4, pt: 3, pb: 4, display: 'grid', gap: 2 }}
        >
          {desactualizado ? <AvisoDesactualizado /> : <>{casilla}{error}</>}
          <Box sx={{ display: 'flex', alignItems: 'center', gap: 1 }}>
            {botonSalir}
            {eliminar}
            {!desactualizado && continuar}
          </Box>
        </Box>
      )}
      {eliminando && <DialogoEliminar onCerrar={() => setEliminando(false)} alEliminar={() => { olvidarCelular(); salir() }} />}
    </Box>
  )
}
