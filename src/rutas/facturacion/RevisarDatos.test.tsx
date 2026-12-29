// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import { afterEach, describe, expect, it } from 'vitest'
import type { CatalogoFiscal, DatosFiscales } from './datos'
import { RevisarDatos } from './RevisarDatos'

// RFC y código postal con tope y revisados en el momento. RFC inventados.
const CATALOGO: CatalogoFiscal = {
  regimenes: [{ clave: '601', nombre: 'Personas morales', fisica: false, moral: true }, { clave: '612', nombre: 'Actividades', fisica: true, moral: false }],
  usos: [{ clave: 'G03', nombre: 'Gastos en general', regimenes: ['601', '612'] }],
}
const VACIO: DatosFiscales = { rfc: '', razonSocial: '', regimenFiscal: '', codigoPostal: '', usoCfdi: '', correo: '' }
const abrir = (inicial = VACIO) => render(<RevisarDatos idForma="f" catalogo={CATALOGO} inicial={inicial} regimenesLeidos={[]} origen="mano" error={null} onGuardar={() => {}} />)
const campo = (nombre: string) => screen.getByLabelText(nombre) as HTMLInputElement
const escribir = (nombre: string, valor: string) => fireEvent.change(campo(nombre), { target: { value: valor } })
afterEach(cleanup)

describe('RevisarDatos: RFC y código postal', () => {
  // El aviso queda ligado al campo: lo anuncia el lector de pantalla.
  const marcado = (nombre: string, texto: string) => {
    const c = campo(nombre)
    expect(c.getAttribute('aria-invalid')).toBe('true')
    const ayuda = document.getElementById(c.getAttribute('aria-describedby') ?? '')
    expect(ayuda?.textContent).toBe(texto)
    expect(ayuda?.getAttribute('role')).toBe('alert')
  }

  it('el RFC se marca al completarse, no antes; lo pegado que no cabe no se corta', () => {
    abrir()
    escribir('RFC', 'eema8013')
    expect(campo('RFC').value).toBe('EEMA8013')
    expect(screen.queryByRole('alert')).toBeNull()
    expect(campo('RFC').getAttribute('aria-invalid')).toBe('false')
    escribir('RFC', 'eema-801301-ab1 extra')
    expect(campo('RFC').value).toBe('EEMA8013')
    marcado('RFC', 'Lo pegado tiene más de 13 letras y números.')
    escribir('RFC', 'eema-801301-ab1')
    expect(campo('RFC').value).toBe('EEMA801301AB1')
    marcado('RFC', 'RFC con formato inválido.')
    escribir('RFC', 'EEMA800101AB1')
    expect(screen.queryByRole('alert')).toBeNull()
    expect(screen.getByText('RFC de persona')).toBeTruthy()
  })

  it('incompleto se marca al salir del campo', () => {
    abrir()
    escribir('RFC', 'EEMA80')
    fireEvent.blur(campo('RFC'))
    marcado('RFC', 'El RFC lleva 13 letras y números, o 12 si es empresa.')
  })

  it('el código postal: solo 5 números, teclado numérico, y se marca al salir', () => {
    abrir()
    expect(campo('Código postal').getAttribute('inputmode')).toBe('numeric')
    escribir('Código postal', 'Calle 5 #123, CP 64000')
    expect(campo('Código postal').value).toBe('')
    marcado('Código postal', 'Lo pegado tiene más de 5 números.')
    escribir('Código postal', 'C.P. 64000')
    expect(campo('Código postal').value).toBe('64000')
    expect(screen.queryByRole('alert')).toBeNull()
    escribir('Código postal', '640')
    expect(screen.queryByRole('alert')).toBeNull()
    fireEvent.blur(campo('Código postal'))
    marcado('Código postal', 'Escribe los 5 números.')
  })

  it('un valor de antes que pasa del tope sale marcado por su formato y se puede borrar', () => {
    abrir({ ...VACIO, rfc: 'EEMA800101AB1XY', codigoPostal: '64000123' })
    marcado('RFC', 'El RFC lleva 13 letras y números, o 12 si es empresa.')
    marcado('Código postal', 'Escribe los 5 números.')
    escribir('RFC', 'EEMA800101AB1X')
    expect(campo('RFC').value).toBe('EEMA800101AB1X')
    marcado('RFC', 'El RFC lleva 13 letras y números, o 12 si es empresa.')
    escribir('Código postal', '6400012')
    expect(campo('Código postal').value).toBe('6400012')
    marcado('Código postal', 'Escribe los 5 números.')
    expect(screen.queryByText(/Lo pegado/)).toBeNull()
  })

  it('lo leído de la constancia pasa por el mismo saneado', () => {
    abrir({ ...VACIO, rfc: 'tde-200101-ab2', codigoPostal: ' 64000 ' })
    expect(campo('RFC').value).toBe('TDE200101AB2')
    expect(campo('Código postal').value).toBe('64000')
    expect(screen.getByText('RFC de empresa')).toBeTruthy()
  })
})
