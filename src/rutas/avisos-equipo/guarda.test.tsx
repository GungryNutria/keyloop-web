// @vitest-environment jsdom
import { act, cleanup, render, screen } from '@testing-library/react'
import { useRef } from 'react'
import { afterEach, expect, it, vi } from 'vitest'
import { useGuardaDelFoco } from './guarda'

function Pantalla({ aviso, onTecla }: { aviso: boolean; onTecla: (tecla: string) => void }) {
  const region = useRef<HTMLDivElement>(null)
  useGuardaDelFoco(region)
  return (
    <div onKeyDown={(e) => onTecla(e.key)}>
      <button>Confirmar</button>
      <div ref={region}>{aviso && <button>Entendido</button>}</div>
    </div>
  )
}
const oprimir = (key: string) => {
  const e = new KeyboardEvent('keydown', { key, bubbles: true, cancelable: true })
  act(() => { document.activeElement!.dispatchEvent(e) })
  return e
}
afterEach(cleanup)

it.each(['Tab', 'a'])('si el aviso se fue con el foco dentro, un «%s» en ese instante pasa y el Enter que sigue no llega a la pantalla', (tecla) => {
  // El navegador todavía no avisa: se queda antes del cuadro en que se revisaría.
  vi.stubGlobal('requestAnimationFrame', () => 0)
  const onTecla = vi.fn()
  const { rerender } = render(<Pantalla aviso onTecla={onTecla} />)
  act(() => { screen.getByText('Confirmar').focus() })
  act(() => { screen.getByText('Entendido').focus() })
  rerender(<Pantalla aviso={false} onTecla={onTecla} />)

  expect(oprimir(tecla).defaultPrevented).toBe(false)
  act(() => { screen.getByText('Confirmar').focus() })
  expect(oprimir('Enter').defaultPrevented).toBe(true)
  expect(onTecla.mock.calls.flat()).not.toContain('Enter')
  vi.unstubAllGlobals()
})
