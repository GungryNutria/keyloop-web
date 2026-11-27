import { createContext, useContext, useEffect, useMemo, useRef, type ReactNode } from 'react'

// Una pantalla con trabajo sin guardar (el cobro en curso, un alta) lo declara aquí. Quien necesita
// saberlo, como el cambio de privada (FX-27), lo consulta antes de descartarlo.
// La frase va completa, p. ej. "El cobro en curso se descarta: María Ejemplo, 2 TAGs, $360.00 sin confirmar."

interface Registro {
  frase: () => string | null
  declarar: (frase: string | null) => void
}

const Contexto = createContext<Registro>({ frase: () => null, declarar: () => undefined })

export function DatosSinGuardarProvider({ children }: { children: ReactNode }) {
  const actual = useRef<string | null>(null)
  const valor = useMemo<Registro>(
    () => ({ frase: () => actual.current, declarar: (f) => void (actual.current = f) }),
    [],
  )
  return <Contexto.Provider value={valor}>{children}</Contexto.Provider>
}

/** Lo que se descartaría ahora mismo, o `null` si no hay nada sin guardar. */
export const useFraseSinGuardar = () => useContext(Contexto).frase

/** Para pantallas: mientras `frase` no sea null, hay trabajo sin guardar. Se limpia al salir. */
export function useDeclararSinGuardar(frase: string | null) {
  const { declarar } = useContext(Contexto)
  useEffect(() => {
    declarar(frase)
    return () => declarar(null)
  }, [declarar, frase])
}
