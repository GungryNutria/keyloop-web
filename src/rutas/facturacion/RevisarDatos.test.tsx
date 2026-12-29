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
  it('el RFC se recorta a 13 y se marca al completarse, no antes', () => {
    abrir()
    escribir('RFC', 'eema8013')
    expect(campo('RFC').value).toBe('EEMA8013')
    expect(screen.queryByRole('alert')).toBeNull()
    escribir('RFC', 'eema-801301-ab1 extra')
    expect(campo('RFC').value).toBe('EEMA801301AB1')
    expect(screen.getByRole('alert')).toHaveProperty('textContent', 'RFC con formato inválido.')
    escribir('RFC', 'EEMA800101AB1')
    expect(screen.queryByRole('alert')).toBeNull()
    expect(screen.getByText('RFC de persona')).toBeTruthy()
  })

  it('incompleto se marca al salir del campo', () => {
    abrir()
    escribir('RFC', 'EEMA80')
    fireEvent.blur(campo('RFC'))
    expect(screen.getByRole('alert')).toHaveProperty('textContent', 'El RFC lleva 13 letras y números, o 12 si es empresa.')
  })

  it('el código postal: solo 5 números, teclado numérico, y se marca al salir', () => {
    abrir()
    expect(campo('Código postal').getAttribute('inputmode')).toBe('numeric')
    escribir('Código postal', 'C.P. 640009')
    expect(campo('Código postal').value).toBe('64000')
    escribir('Código postal', '640')
    expect(screen.queryByRole('alert')).toBeNull()
    fireEvent.blur(campo('Código postal'))
    expect(screen.getByRole('alert')).toHaveProperty('textContent', 'Escribe los 5 números.')
  })

  it('lo leído de la constancia pasa por el mismo saneado', () => {
    abrir({ ...VACIO, rfc: 'tde-200101-ab2', codigoPostal: ' 64000 ' })
    expect(campo('RFC').value).toBe('TDE200101AB2')
    expect(campo('Código postal').value).toBe('64000')
    expect(screen.getByText('RFC de empresa')).toBeTruthy()
  })
})
