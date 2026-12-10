import { expect, test } from '@playwright/test'

/**
 * ASISTENTE DE REGISTRO (Onboarding v2) — recorrido público.
 *
 * Cubre lo que se puede probar SIN Supabase (ver playwright.config.ts): los
 * pasos del asistente son 100% cliente hasta el envío final, así que aquí se
 * verifica el recorrido completo de pantallas en /registro/cuenta — avance,
 * validación, atrás, resumen y recuperación del borrador. El envío final (crea
 * la cuenta) pertenece a la mitad autenticada documentada en
 * docs/PRUEBAS-E2E.md.
 *
 * El registro general son DOS pantallas: «Crea tu cuenta» (nombre, correo,
 * contraseña y teléfono juntos) y «Revisa y confirma». Antes eran seis, una
 * pregunta por pantalla, con la ubicación como paso propio; se juntaron para
 * que registrarse no fueran doce toques. La ubicación ya no se pide aquí.
 */

test.describe('Asistente de registro (general)', () => {
  test('recorre la cuenta hasta el resumen, con validación y atrás', async ({ page }) => {
    const respuesta = await page.goto('/registro/cuenta')
    expect(respuesta?.status()).toBe(200)

    // Paso 1: toda la cuenta en una pantalla, con progreso visible.
    // El total es EXACTO a propósito: si alguien añade o quita un paso, esta
    // línea se pone roja. Así apareció que `ubicacion` se había añadido sin
    // tocar esta prueba, y el recorrido llevaba días sin cubrir un paso entero.
    await expect(page.getByRole('heading', { name: /crea tu cuenta/i })).toBeVisible()
    await expect(page.getByText(/paso 1 de 2/i)).toBeVisible()

    const continuar = page.getByRole('button', { name: /continuar/i })
    // Con filter: el route-announcer de Next también tiene role=alert y
    // rompería el modo estricto.
    const aviso = (texto: RegExp) => page.getByRole('alert').filter({ hasText: texto })

    // Avanzar sin datos → error comprensible, no un submit mudo. La pantalla
    // tiene cuatro campos y avisa de UNO a la vez, en el orden en que se leen:
    // cada «Continuar» de aquí abajo comprueba el siguiente.
    await continuar.click()
    await expect(aviso(/nombre/i)).toBeVisible()
    await page.locator('#nombre').fill('María Prueba')

    // Correo: validación propia (no el globo nativo del navegador).
    await page.locator('#email').fill('esto-no-es-un-correo')
    await continuar.click()
    await expect(aviso(/correo/i)).toBeVisible()
    await page.locator('#email').fill('maria@example.com')

    // Contraseña: mínimo 6 caracteres.
    await page.locator('#password').fill('123')
    await continuar.click()
    await expect(aviso(/contraseña/i)).toBeVisible()
    await page.locator('#password').fill('secreta123')

    // Teléfono.
    await continuar.click()
    await expect(aviso(/teléfono/i)).toBeVisible()
    await page.locator('#telefono').fill('809-555-0000')

    // Con todo en orden, avanza. Y nada de esto sacó a nadie de la pantalla:
    // hasta aquí seguía siendo el paso 1.
    await expect(page.getByText(/paso 1 de 2/i)).toBeVisible()
    await continuar.click()

    // Paso 2: resumen con los datos reales y consentimientos.
    await expect(page.getByRole('heading', { name: /revisa y confirma/i })).toBeVisible()
    await expect(page.getByText(/paso 2 de 2/i)).toBeVisible()
    await expect(page.locator('dl')).toContainText('María Prueba')
    await expect(page.locator('dl')).toContainText('maria@example.com')
    await expect(page.locator('dl')).toContainText('809-555-0000')
    await expect(page.locator('input[name="terminos"]')).toBeVisible()
    await expect(page.getByRole('button', { name: /crear mi cuenta/i })).toBeVisible()

    // Atrás vuelve a la cuenta, con lo escrito en su sitio.
    await page.getByRole('button', { name: /atrás/i }).click()
    await expect(page.getByRole('heading', { name: /crea tu cuenta/i })).toBeVisible()
    await expect(page.locator('#nombre')).toHaveValue('María Prueba')
    await expect(page.locator('#email')).toHaveValue('maria@example.com')
    await expect(page.locator('#telefono')).toHaveValue('809-555-0000')

    // Y volver a avanzar no pide nada otra vez: la contraseña también seguía
    // ahí (en memoria), así que un solo «Continuar» devuelve al resumen.
    await continuar.click()
    await expect(page.getByRole('heading', { name: /revisa y confirma/i })).toBeVisible()
    await expect(page.locator('dl')).toContainText('809-555-0000')
  })

  test('el borrador sobrevive a una recarga (sin la contraseña)', async ({ page }) => {
    const leerBorrador = () =>
      page.evaluate(() => window.sessionStorage.getItem('mg-reg-v2:general:general'))

    await page.goto('/registro/cuenta')
    await page.locator('#nombre').fill('Pedro Prueba')
    await page.locator('#email').fill('pedro@example.com')
    await page.locator('#password').fill('secreta123')
    await page.locator('#telefono').fill('809-555-1111')

    // El borrador se guarda al escribir, sin pulsar nada. Se espera a que esté
    // completo antes de recargar: recargar antes probaría una carrera, no el
    // borrador.
    await expect.poll(leerBorrador).toContain('809-555-1111')

    await page.reload()

    // Lo escrito se recuperó; la contraseña jamás se persiste.
    await expect(page.getByRole('heading', { name: /crea tu cuenta/i })).toBeVisible()
    await expect(page.locator('#nombre')).toHaveValue('Pedro Prueba')
    await expect(page.locator('#email')).toHaveValue('pedro@example.com')
    await expect(page.locator('#telefono')).toHaveValue('809-555-1111')
    await expect(page.locator('#password')).toHaveValue('')

    const borrador = await leerBorrador()
    expect(borrador).not.toBeNull()
    expect(borrador).not.toContain('secreta')
    expect(borrador).not.toContain('password')
  })
})
