// @vitest-environment jsdom
import { ThemeProvider } from '@mui/material/styles'
import { cleanup, render, screen } from '@testing-library/react'
import { afterEach, describe, expect, it } from 'vitest'
import { tema } from '../../tema/tema'
import { TextoAviso } from './TextoAviso'
import { textoVigente } from './texto'

afterEach(cleanup)

const pintar = (texto: string) => render(<ThemeProvider theme={tema}><TextoAviso texto={texto} /></ThemeProvider>)

// Spec 023 (AC-18): el Markdown se pinta como elementos de React; el HTML crudo y los <script> se ven como texto, sin inyectar nada.
describe('TextoAviso', () => {
  it('<script> y HTML crudo se muestran como texto, sin elementos inyectados', () => {
    const { container } = pintar('# Hola <img src=x onerror="alert(1)">\n\n<script>alert(1)</script>\n\nUn <b>párrafo</b> con <a href="javascript:alert(1)">liga</a>.\n')
    expect(container.querySelector('script, img, b, iframe')).toBeNull()
    expect(container.querySelectorAll('a')).toHaveLength(0)
    expect(container.querySelectorAll('[onerror]')).toHaveLength(0)
    expect(screen.getByText('<script>alert(1)</script>')).toBeTruthy()
    expect(screen.getByRole('heading', { level: 2 }).textContent).toBe('Hola <img src=x onerror="alert(1)">')
    expect(container.textContent).toContain('Un <b>párrafo</b> con <a href="javascript:alert(1)">liga</a>.')
  })

  it('una liga javascript: en Markdown queda como texto, sin <a>', () => {
    const { container } = pintar('[clic](javascript:alert(1))')
    expect(container.querySelector('a')).toBeNull()
  })

  it('los encabezados bajan un nivel (el h1 es de la pantalla); ligas externas en otra pestaña con noopener', () => {
    pintar('# Título\n\n## Sección\n\n### Sub\n\nVe [el sitio](https://ejemplo.com) o [escribe](mailto:a@ejemplo.com).\n\n- **uno**\n- dos\n')
    expect(screen.queryByRole('heading', { level: 1 })).toBeNull()
    expect(screen.getByRole('heading', { level: 2, name: 'Título' })).toBeTruthy()
    expect(screen.getByRole('heading', { level: 3, name: 'Sección' })).toBeTruthy()
    expect(screen.getByRole('heading', { level: 4, name: 'Sub' })).toBeTruthy()
    const externa = screen.getByRole('link', { name: 'el sitio' })
    expect(externa.getAttribute('target')).toBe('_blank')
    expect(externa.getAttribute('rel')).toContain('noopener')
    expect(screen.getByRole('link', { name: 'escribe' }).getAttribute('target')).toBeNull()
    expect(screen.getAllByRole('listitem')).toHaveLength(2)
    expect(screen.getByText('uno').tagName).toBe('STRONG')
  })

  it('el texto vigente pinta sus secciones, el correo como mailto y ya no trae la marca de borrador', () => {
    const { container } = pintar(textoVigente)
    expect(screen.getByRole('heading', { level: 2, name: 'AVISO DE PRIVACIDAD INTEGRAL' })).toBeTruthy()
    expect(screen.getByRole('heading', { level: 3, name: 'DERECHOS ARCO' })).toBeTruthy()
    const correos = screen.getAllByRole('link', { name: 'administracion@inovachain.com' })
    expect(correos.map((a) => a.getAttribute('href'))).toEqual(['mailto:administracion@inovachain.com', 'mailto:administracion@inovachain.com'])
    expect(container.querySelector('blockquote')).toBeNull()
  })

  it('pinta el número escrito, no uno contado desde 1', () => {
    render(<TextoAviso texto={'3. Tres\n5. Cinco'} />)
    expect(screen.getAllByRole('listitem').map((x) => [(x as HTMLLIElement).value, x.textContent])).toEqual([[3, 'Tres'], [5, 'Cinco']])
  })
})
