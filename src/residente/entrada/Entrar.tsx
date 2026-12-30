import ChatIcon from '@mui/icons-material/Chat'
import StorefrontIcon from '@mui/icons-material/Storefront'
import Box from '@mui/material/Box'
import Button from '@mui/material/Button'
import InputAdornment from '@mui/material/InputAdornment'
import Typography from '@mui/material/Typography'
import { useMutation, useQueryClient } from '@tanstack/react-query'
import { useEffect, useId, useState, type FormEvent } from 'react'
import { useLocation, useNavigate } from 'react-router-dom'
import { ErrorDeApi } from '../../api/errores'
import { Campo } from '../../componentes/Campo'
import { capturarTelefono } from '../../lib/captura'
import { useCaptura } from '../../lib/useCaptura'
import { colores, fuentes } from '../../tema/tokens'
import { acceso, celularRecordado, claves, sesionAbierta, type SesionResidente } from '../api'
import { destinoDe } from '../Shell'
import { DocumentoDesactualizado, esDocumentoDesactualizado } from '../aviso-privacidad/AvisoDesactualizado'
import { AlertaDeLimite, CampoContrasena, ReglasDeContrasena, useLimiteDeIntentos } from '../contrasena'
import { Alerta, ErrorEnLinea } from '../piezas'
import { cuentaRegresiva, errorDeCampo, esLimiteDeIntentos, estadoDelCodigo, mensajeDe, normalizarCelular, reglasDeContrasena, type EstadoDelCodigo } from '../textos'
import { CampoCodigo } from './CampoCodigo'
import { CasillasDeLaCuenta, obligatoriasMarcadas, SIN_MARCAR } from './CasillasDeLaCuenta'
import { CrearCuenta } from './CrearCuenta'
import { MarcoEntrada } from './MarcoEntrada'
import { PasoContrasenaCaja } from './PasoContrasenaCaja'
import { CelularFijo, Titulo } from './piezasEntrada'

// Entrada del residente (maquetas 01 a 10; Q1 sin captcha, Q4 conserva la contraseña). Celular → contraseña, o → código por WhatsApp
// (primera vez y "Olvidé mi contraseña") → crear contraseña. El navegador recuerda solo el celular.
// Spec 031: la API decide el camino. Sin código, la primera vez es `crear` y quien olvidó su contraseña va a la caja
// (`recuperacion: 'caja'`); sin `recuperacion`, sigue «Olvidé mi contraseña» con código.

type Proposito = 'activar' | 'recuperar'
type Paso =
  | { paso: 'celular'; noRegistrado: boolean }
  | { paso: 'contrasena' }
  /** Spec 031: los dos pasos sin código por WhatsApp. */
  | { paso: 'contrasenaCaja'; yaExiste: boolean }
  | { paso: 'crearCuenta' }
  /** `pedidoEn` reinicia la cuenta regresiva de "Reenviar" con cada código pedido (o con cada espera que marque la API). */
  | { paso: 'codigo'; proposito: Proposito; enmascarado: string; reenviarEn: number; pedidoEn: number; estado: EstadoDelCodigo | null }
  | { paso: 'crear'; proposito: Proposito; verificacion: string }

/** Segundos que faltan para poder reenviar: `segundos` contados desde `desdeEl` (cuando se pidió el código o marcó la espera). */
function useCuentaRegresiva(segundos: number, desdeEl: number) {
  const [ahora, setAhora] = useState(() => Date.now())
  const restante = Math.max(0, segundos - (ahora - desdeEl) / 1000)
  useEffect(() => {
    if (restante <= 0) return
    const t = setInterval(() => setAhora(Date.now()), 1000)
    return () => clearInterval(t)
  }, [restante])
  return restante
}

export function EntrarResidente() {
  const navegar = useNavigate()
  const clientes = useQueryClient()
  const vencida = Boolean((useLocation().state as { vencida?: boolean } | null)?.vencida)
  const [celular, setCelular] = useState(celularRecordado)
  const [paso, setPaso] = useState<Paso>({ paso: 'celular', noRegistrado: false })
  const { noCabe, alEscribir } = useCaptura(capturarTelefono, celular, (v) => {
    setCelular(v)
    if (paso.paso === 'celular' && paso.noRegistrado) setPaso({ paso: 'celular', noRegistrado: false })
  })
  const [contrasena, setContrasena] = useState('')
  const [casillas, setCasillas] = useState(SIN_MARCAR)
  const [codigo, setCodigo] = useState('')
  const [errorCelular, setErrorCelular] = useState<string | null>(null)

  const alEntrar = (s: SesionResidente) => {
    sesionAbierta(celular)
    clientes.removeQueries({ queryKey: claves.todo })
    clientes.setQueryData(claves.yo, { celular: s.celular, titulares: s.titulares, titularActivoId: s.titularActivoId, avisoPrivacidad: s.avisoPrivacidad, terminos: s.terminos })
    navegar(destinoDe(s), { replace: true })
  }

  const limiteDelCelular = useLimiteDeIntentos()
  const consultar = useMutation({
    mutationFn: (c: string) => acceso.celular(c),
    onError: limiteDelCelular.alFallar,
    onSuccess: (r) => {
      if (r.siguiente === 'contrasena') setPaso(r.recuperacion === 'caja' ? { paso: 'contrasenaCaja', yaExiste: false } : { paso: 'contrasena' })
      else if (r.siguiente === 'crear') setPaso({ paso: 'crearCuenta' })
      else if (r.siguiente === 'codigo') setPaso({ paso: 'codigo', proposito: 'activar', enmascarado: r.celularEnmascarado ?? '', reenviarEn: r.reenviarEnSegundos ?? 60, pedidoEn: Date.now(), estado: null })
      else setPaso({ paso: 'celular', noRegistrado: true })
    },
  })
  const pedirCodigo = useMutation({
    mutationFn: (proposito: Proposito) => acceso.codigo(celular, proposito).then((r) => ({ r, proposito })),
    onSuccess: ({ r, proposito }) => {
      setCodigo('')
      setPaso({ paso: 'codigo', proposito, enmascarado: r.celularEnmascarado, reenviarEn: r.reenviarEnSegundos, pedidoEn: Date.now(), estado: null })
    },
    onError: (e, proposito) => {
      const estado = estadoDelCodigo(e)
      if (estado.tipo === 'espera') {
        // La espera entre códigos: el código anterior sigue sirviendo (salvo que ya estuviera agotado); solo se cuenta el tiempo.
        setPaso((p) => p.paso === 'codigo'
          ? { ...p, reenviarEn: estado.segundos, pedidoEn: Date.now(), estado: p.estado?.tipo === 'sinCodigo' ? p.estado : null }
          : { paso: 'codigo', proposito, enmascarado: '', reenviarEn: estado.segundos, pedidoEn: Date.now(), estado: null })
        return
      }
      setPaso((p) => (p.paso === 'codigo' ? { ...p, estado } : { paso: 'codigo', proposito, enmascarado: '', reenviarEn: 0, pedidoEn: Date.now(), estado }))
    },
  })
  // `gcTime: 0`: la mutación retiene la contraseña en su función; fuera de la caché al salir de la pantalla.
  const entrar = useMutation({ mutationFn: () => acceso.entrar(celular, contrasena), gcTime: 0, onSuccess: alEntrar })
  const verificar = useMutation({
    mutationFn: ({ proposito, c }: { proposito: Proposito; c: string }) => acceso.verificar(celular, proposito, c).then((r) => ({ ...r, proposito })),
    onSuccess: (r) => {
      setContrasena('')
      setPaso({ paso: 'crear', proposito: r.proposito, verificacion: r.verificacion })
    },
    onError: (e) => setPaso((p) => (p.paso === 'codigo' ? { ...p, estado: estadoDelCodigo(e) } : p)),
  })
  const crear = useMutation({
    mutationFn: (p: { proposito: Proposito; verificacion: string }) => acceso.crearContrasena(celular, p.proposito, p.verificacion, contrasena, casillas.whatsapp),
    gcTime: 0,
    onSuccess: alEntrar,
  })

  const volverACelular = () => {
    setContrasena('')
    setCodigo('')
    entrar.reset()
    setPaso({ paso: 'celular', noRegistrado: false })
  }

  if (paso.paso === 'celular') {
    const enviar = (e: FormEvent) => {
      e.preventDefault()
      const n = normalizarCelular(celular)
      if (!n) {
        setErrorCelular('Escribe tu celular a 10 dígitos.')
        return
      }
      setErrorCelular(null)
      setCelular(n)
      limiteDelCelular.quitar()
      consultar.mutate(n)
    }
    const error = errorCelular ?? errorDeCampo(consultar.error, 'celular') ?? null
    return (
      <MarcoEntrada>
        {vencida && (
          <Alerta tipo="info" titulo="Tu sesión venció.">Por seguridad, la sesión se cierra con el tiempo. Entra de nuevo.</Alerta>
        )}
        <Box component="form" noValidate onSubmit={enviar} sx={{ display: 'grid', gap: 4 }}>
          <Titulo apoyo="Usa el celular que registraste en la caja de tu privada.">Entrar</Titulo>
          <Campo
            etiqueta="Celular"
            type="tel"
            inputMode="tel"
            autoComplete="tel-national"
            autoFocus
            value={celular}
            onChange={(e) => alEscribir(e.target)}
            error={Boolean(error) || noCabe || paso.noRegistrado}
            helperText={noCabe ? 'Lo pegado no es un celular de 10 dígitos.' : error ?? '10 dígitos'}
            slotProps={{ input: { startAdornment: <InputAdornment position="start" sx={{ fontFamily: fuentes.mono, color: 'text.secondary' }}>+52</InputAdornment> } }}
          />
          {paso.noRegistrado && (
            <Box role="alert" sx={{ display: 'flex', gap: 2.5, alignItems: 'flex-start', border: `1px solid ${colores.error}`, borderLeft: `4px solid ${colores.error}`, bgcolor: 'background.paper', borderRadius: 1.5, p: 3 }}>
              <StorefrontIcon aria-hidden="true" sx={{ fontSize: 20, color: 'error.main', mt: '1px' }} />
              <Box>
                <Box component="strong" sx={{ display: 'block' }}>Tu celular no está registrado. Pídelo en la caja.</Box>
                En la caja de tu privada lo dan de alta en tu ficha; después vuelve aquí.
              </Box>
            </Box>
          )}
          {limiteDelCelular.limite && <AlertaDeLimite limite={limiteDelCelular.limite} />}
          {consultar.isError && !errorDeCampo(consultar.error, 'celular') && !esLimiteDeIntentos(consultar.error) && <ErrorEnLinea>{mensajeDe(consultar.error)}</ErrorEnLinea>}
          <Button type="submit" variant="contained" size="large" fullWidth loading={consultar.isPending}>Continuar</Button>
        </Box>
      </MarcoEntrada>
    )
  }

  if (paso.paso === 'contrasena') {
    const frenado = entrar.error instanceof ErrorDeApi && entrar.error.estado === 429
    return (
      <MarcoEntrada>
        <Box
          component="form"
          noValidate
          onSubmit={(e: FormEvent) => {
            e.preventDefault()
            if (contrasena) entrar.mutate()
          }}
          sx={{ display: 'grid', gap: 4 }}
        >
          <Titulo>Escribe tu contraseña</Titulo>
          <CelularFijo celular={celular} onCambiar={volverACelular} />
          <CampoContrasena
            valor={contrasena}
            onCambio={(v) => {
              setContrasena(v)
              if (entrar.isError && !frenado) entrar.reset()
            }}
            autoComplete="current-password"
            autoFocus
            error={entrar.isError ? (frenado ? undefined : `${mensajeDe(entrar.error)} Revísala o usa «Olvidé mi contraseña».`) : undefined}
          />
          {frenado && <Alerta tipo="error" titulo={mensajeDe(entrar.error)} />}
          <Button type="submit" variant="contained" size="large" fullWidth loading={entrar.isPending} disabled={frenado}>Entrar</Button>
          <Button onClick={() => pedirCodigo.mutate('recuperar')} loading={pedirCodigo.isPending} sx={{ justifySelf: 'start', px: 0, minHeight: 44 }}>
            Olvidé mi contraseña
          </Button>
        </Box>
      </MarcoEntrada>
    )
  }

  if (paso.paso === 'contrasenaCaja') {
    return <MarcoEntrada><PasoContrasenaCaja celular={celular} yaExiste={paso.yaExiste} onCambiar={volverACelular} onEntrar={alEntrar} /></MarcoEntrada>
  }

  if (paso.paso === 'crearCuenta') {
    return (
      <MarcoEntrada>
        <CrearCuenta
          celular={celular}
          onCambiar={volverACelular}
          onEntrar={alEntrar}
          onYaExiste={() => setPaso({ paso: 'contrasenaCaja', yaExiste: true })}
          onNoRegistrado={() => setPaso({ paso: 'celular', noRegistrado: true })}
        />
      </MarcoEntrada>
    )
  }

  if (paso.paso === 'codigo') {
    return (
      <MarcoEntrada>
        <PasoCodigo
          paso={paso}
          celular={celular}
          codigo={codigo}
          onCodigo={(c) => {
            setCodigo(c)
            if (paso.estado?.tipo === 'incorrecto') setPaso({ ...paso, estado: null })
          }}
          verificando={verificar.isPending}
          pidiendo={pedirCodigo.isPending}
          onVerificar={(c) => verificar.mutate({ proposito: paso.proposito, c })}
          onReenviar={() => pedirCodigo.mutate(paso.proposito)}
          onVolver={volverACelular}
        />
      </MarcoEntrada>
    )
  }

  const reglas = reglasDeContrasena(contrasena)
  const recuperar = paso.proposito === 'recuperar'
  const desactualizado = esDocumentoDesactualizado(crear.error)
  const listo = reglas.largo && reglas.numero && (recuperar || obligatoriasMarcadas(casillas))
  const errCrear = crear.isError && !desactualizado ? errorDeCampo(crear.error, 'contrasena') ?? mensajeDe(crear.error) : undefined
  return (
    <MarcoEntrada>
      <Box
        component="form"
        noValidate
        onSubmit={(e: FormEvent) => {
          e.preventDefault()
          if (listo && !desactualizado) crear.mutate(paso)
        }}
        sx={{ display: 'grid', gap: 4 }}
      >
        <Titulo apoyo={recuperar ? undefined : 'Con ella entrarás la próxima vez. El código por WhatsApp solo se pide para activar o recuperar.'}>
          {recuperar ? 'Nueva contraseña' : 'Crea tu contraseña'}
        </Titulo>
        <CampoContrasena valor={contrasena} onCambio={setContrasena} autoComplete="new-password" autoFocus error={errCrear} />
        <ReglasDeContrasena contrasena={contrasena} />
        {!recuperar && <CasillasDeLaCuenta valor={casillas} onCambio={setCasillas} />}
        {desactualizado ? (
          <DocumentoDesactualizado error={crear.error} />
        ) : (
          <Button type="submit" variant="contained" size="large" fullWidth loading={crear.isPending} disabled={!listo}>
            {recuperar ? 'Guardar contraseña y entrar' : 'Crear contraseña y entrar'}
          </Button>
        )}
      </Box>
    </MarcoEntrada>
  )
}


function PasoCodigo({ paso, celular, codigo, onCodigo, verificando, pidiendo, onVerificar, onReenviar, onVolver }: {
  paso: Extract<Paso, { paso: 'codigo' }>
  celular: string
  codigo: string
  onCodigo: (c: string) => void
  verificando: boolean
  pidiendo: boolean
  onVerificar: (c: string) => void
  onReenviar: () => void
  onVolver: () => void
}) {
  const idError = useId()
  const { estado } = paso
  const recuperar = paso.proposito === 'recuperar'
  const sinCodigo = estado?.tipo === 'sinCodigo'
  const limite = estado?.tipo === 'limite' ? estado : null
  return (
    <Box
      component="form"
      noValidate
      onSubmit={(e: FormEvent) => {
        e.preventDefault()
        if (codigo.length === 6) onVerificar(codigo)
      }}
      sx={{ display: 'grid', gap: 4 }}
    >
      <Titulo apoyo={recuperar || estado ? undefined : 'Es tu primera vez aquí. Para proteger tu cuenta, confirma que este celular es tuyo.'}>
        {recuperar ? 'Recupera tu contraseña' : 'Activa tu cuenta'}
      </Titulo>
      {recuperar && <CelularFijo celular={celular} onCambiar={onVolver} />}
      {sinCodigo && <Alerta tipo="error" titulo={estado.mensaje}>Este código ya no sirve.</Alerta>}
      {!sinCodigo && paso.enmascarado && (
        <Box sx={{ display: 'flex', gap: 2.5, alignItems: 'flex-start', fontSize: 14, color: 'text.secondary' }}>
          <ChatIcon aria-hidden="true" sx={{ fontSize: 20, color: '#1B5E34', mt: '1px' }} />
          <span>
            Te enviamos un código de 6 dígitos por <strong>WhatsApp</strong> al <Box component="span" sx={{ fontFamily: fuentes.mono }}>{paso.enmascarado}</Box>. Vence en 10 min.
          </span>
        </Box>
      )}
      <CampoCodigo
        valor={codigo}
        onCambio={onCodigo}
        alCompletar={onVerificar}
        error={estado?.tipo === 'incorrecto'}
        deshabilitado={sinCodigo || Boolean(limite)}
        idError={estado?.tipo === 'incorrecto' ? idError : undefined}
      />
      {estado?.tipo === 'incorrecto' && <ErrorEnLinea id={idError}>{estado.mensaje}</ErrorEnLinea>}
      {estado?.tipo === 'error' && <Alerta tipo="error" titulo={estado.mensaje} />}
      {limite ? (
        <Alerta tipo="info" titulo={limite.mensaje}>{limite.hora ? `Podrás pedir otro a las ${limite.hora}.` : null}</Alerta>
      ) : sinCodigo ? (
        <Reenviar key={paso.pedidoEn} segundos={paso.reenviarEn} desdeEl={paso.pedidoEn} onReenviar={onReenviar} pidiendo={pidiendo} principal />
      ) : (
        <>
          <Reenviar key={paso.pedidoEn} segundos={paso.reenviarEn} desdeEl={paso.pedidoEn} onReenviar={onReenviar} pidiendo={pidiendo} />
          <Button type="submit" variant="contained" size="large" fullWidth loading={verificando} disabled={codigo.length < 6}>Continuar</Button>
          {!recuperar && (
            <Typography sx={{ fontSize: 13, color: 'text.secondary' }}>
              ¿No te llegó? Revisa que este celular tenga WhatsApp. Si ya no usas este número, pide el cambio en la caja.
            </Typography>
          )}
        </>
      )}
      {(sinCodigo || limite) && <Button onClick={onVolver} sx={{ justifySelf: 'start', px: 0, minHeight: 44 }}>Volver a Entrar</Button>}
    </Box>
  )
}

/** "Reenviar código" (o "Pedir código nuevo", el principal cuando el código ya no sirve) con la cuenta regresiva de la espera. */
function Reenviar({ segundos, desdeEl, onReenviar, pidiendo, principal = false }: { segundos: number; desdeEl: number; onReenviar: () => void; pidiendo: boolean; principal?: boolean }) {
  const restante = useCuentaRegresiva(segundos, desdeEl)
  const espera = restante > 0
  const texto = principal ? 'Pedir código nuevo' : 'Reenviar código'
  const etiqueta = espera ? `${texto} en ${cuentaRegresiva(restante)}` : texto
  if (principal) return <Button variant="contained" size="large" fullWidth onClick={onReenviar} disabled={espera} loading={pidiendo}>{etiqueta}</Button>
  return (
    <Box>
      <Button onClick={onReenviar} disabled={espera} loading={pidiendo} sx={{ px: espera ? 4 : 0, minHeight: 44 }}>{etiqueta}</Button>
    </Box>
  )
}
