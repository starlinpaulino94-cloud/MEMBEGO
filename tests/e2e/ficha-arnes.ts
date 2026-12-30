import { expect, type Locator, type Page } from '@playwright/test'

/** ¿Esta página se está viendo con el diseño nuevo? Los recorridos valen para los dos: apagado (el de siempre) y encendido. */
export const conDisenoNuevo = async (p: Page): Promise<boolean> => (await p.locator('[data-rediseno]').count()) > 0

const formulario = (p: Page): Locator => p.getByRole('form', { name: /Agregar al carrito|Reservar este servicio/ })

/** El precio que la ficha promete a esta persona. En el diseño nuevo va arriba y sin decimales; en el de siempre, en el formulario. */
export async function esperarPrecioDeCompra(p: Page, monto: string) {
  await expect(formulario(p)).toBeVisible()
  // Dentro de <main>: mientras llega la página, Next la arma en un contenedor oculto aparte.
  if (await conDisenoNuevo(p)) await expect(p.getByRole('main').locator('.des-precio')).toHaveText(monto.replace(/\.00$/, ''))
  else await expect(formulario(p).getByTestId('compra-precio')).toContainText(monto)
}

/**
 * Pone `cantidad` unidades desde la ficha: un producto se agrega; un servicio se «reserva», que lo agrega y lleva a pagar.
 * La ficha nueva no pregunta la cantidad (la demo la cambia en el carrito): se agrega una unidad cada vez.
 */
export async function comprarDesdeLaFicha(p: Page, cantidad: string) {
  const form = formulario(p)
  await expect(form).toBeVisible()
  const nuevo = await conDisenoNuevo(p)
  const reservar = form.getByRole('button', { name: /^Reservar/ })
  if ((await reservar.count()) > 0) {
    if (!nuevo) await form.getByLabel('Cantidad').fill(cantidad)
    else expect(cantidad, 'la ficha nueva reserva de uno en uno').toBe('1')
    await reservar.click()
    await expect(p).toHaveURL(/\/cliente\/carrito\/pagar\//)
    return
  }
  const agregar = form.getByRole('button', { name: 'Agregar al carrito' })
  if (!nuevo) await form.getByLabel('Cantidad').fill(cantidad)
  const contador = p.locator('[data-testid=carrito-contador]:visible')
  const antes = (await contador.count()) > 0 ? Number(await contador.innerText()) : 0
  for (let i = 1; i <= (nuevo ? Number(cantidad) : 1); i++) {
    await agregar.click()
    await expect(contador).toHaveText(String(antes + (nuevo ? i : Number(cantidad))))
    await expect(agregar).toBeEnabled()
  }
  await expect(p.getByText('Agregado al carrito.').first()).toBeVisible()
}
