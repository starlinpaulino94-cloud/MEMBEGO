import { expect, type Locator, type Page } from '@playwright/test'
import { conDisenoNuevo, montoEnPantalla } from './ficha-arnes'

/**
 * Lo que hace la empresa en su panel, en los dos diseños. Cada función hace lo MISMO con los botones que tenga la pantalla:
 * el diseño de siempre lleva los formularios dentro de la ficha; el nuevo abre una pantalla para cada uno.
 */

const PASOS = {
  aceptar: { viejo: 'Aceptar pedido', nuevo: /^Aceptar, pedido /, queda: ['En preparación', 'Preparando'] },
  listo: { viejo: 'Marcar listo', nuevo: /^Marcar listo, pedido /, queda: ['Listo para recoger', 'Listo para recoger'] },
} as const

/** Acepta el pedido o lo marca listo desde su ficha, y espera a que la ficha enseñe el estado nuevo. */
export async function pasoDelPedido(p: Page, paso: keyof typeof PASOS): Promise<void> {
  const nuevo = await conDisenoNuevo(p)
  const { viejo, nuevo: nombre, queda } = PASOS[paso]
  await p.getByRole('button', { name: nuevo ? nombre : viejo }).first().click()
  // En el nuevo, el estado es el sello junto al título: «Preparando» no puede salir de otro sitio.
  await expect(p.getByRole('main').getByText(nuevo ? queda[1] : queda[0], { exact: nuevo }).first()).toBeVisible({ timeout: 20_000 })
}

/** El formulario de la ficha; en el diseño nuevo, detrás de su enlace en «Acciones del pedido». */
async function formularioDelPedido(p: Page, viejo: string, enlace: string): Promise<Locator> {
  if (!(await conDisenoNuevo(p))) return p.getByRole('form', { name: viejo })
  await p.getByRole('link', { name: enlace, exact: true }).click()
  await expect(p).toHaveURL(/\?ver=/)
  return p.getByRole('main').locator('form')
}

export async function registrarPagoDelPedido(p: Page, { monto, referencia }: { monto: string; referencia: string }): Promise<void> {
  const nuevo = await conDisenoNuevo(p)
  const pago = await formularioDelPedido(p, 'Registrar el pago del pedido', 'Registrar el pago')
  await pago.getByLabel('Método').selectOption({ label: 'Transferencia' })
  await pago.getByLabel(nuevo ? /^Monto en/ : /^Monto cobrado/).fill(monto)
  await pago.getByLabel('Referencia').fill(referencia)
  await pago.getByRole('button', { name: 'Registrar pago' }).click()
  await expect(p.getByText(referencia).first()).toBeVisible({ timeout: 20_000 })
}

/** Ajusta el monto: primero comprueba que sin motivo no se guarda. */
export async function ajustarElMonto(p: Page, { ajuste, motivo, queda }: { ajuste: string; motivo: string; queda: string }): Promise<void> {
  const total = await montoEnPantalla(p, queda)
  const form = await formularioDelPedido(p, 'Ajustar el monto del pedido', 'Ajustar el monto')
  await form.getByLabel(/^Ajuste/).fill(ajuste)
  await form.getByRole('button', { name: 'Guardar ajuste' }).click()
  await expect(p.getByText(total, { exact: true })).toHaveCount(0)
  await form.getByLabel('Motivo').fill(motivo)
  await form.getByRole('button', { name: 'Guardar ajuste' }).click()
  await expect(p.getByText(total, { exact: true }).first()).toBeVisible({ timeout: 20_000 })
  await expect(p.getByText(`Ajuste (${motivo})`).first()).toBeVisible()
}

export async function cancelarComoEmpresa(p: Page, motivo: string): Promise<void> {
  const nuevo = await conDisenoNuevo(p)
  const form = await formularioDelPedido(p, 'Cancelar el pedido', 'Cancelar el pedido')
  await form.getByLabel(/^Motivo/).fill(motivo)
  await form.getByRole('button', { name: nuevo ? 'Sí, cancelar el pedido' : 'Cancelar pedido' }).click()
  await expect(p.getByText(nuevo ? new RegExp(`^Cancelado .*Motivo: ${motivo}`) : /Pedido cancelado/).first()).toBeVisible({ timeout: 20_000 })
}

export async function reembolsarElPedido(p: Page, motivo: string): Promise<void> {
  const nuevo = await conDisenoNuevo(p)
  const form = await formularioDelPedido(p, 'Reembolsar el pedido', 'Reembolsar')
  await form.getByLabel('Motivo').fill(motivo)
  await form.getByLabel('Devolver lo vendido al inventario').check()
  await form.getByRole('button', { name: 'Reembolsar' }).click()
  await expect(p.getByText(nuevo ? new RegExp(`^Reembolsado .*Motivo: ${motivo}`) : /Pedido reembolsado/).first()).toBeVisible({ timeout: 20_000 })
}

/** Abre una sección de la ficha de un producto y la devuelve. El diseño de siempre las tiene todas a la vista; el nuevo, en pestañas. */
export async function seccionDelProducto(p: Page, itemId: string, seccion: 'inventario' | 'promociones' | 'pedidos' | 'marketplace' | 'historial'): Promise<Locator> {
  if (!(await conDisenoNuevo(p))) return p.locator(`#${seccion}`)
  const ver = { inventario: 'inventario', promociones: 'ofertas', pedidos: 'ventas', marketplace: '', historial: 'historial' }[seccion]
  await p.goto(`/admin/catalogo/${itemId}${ver ? `?ver=${ver}` : ''}`)
  return p.getByRole('main')
}

/** El botón que publica un producto o lo pausa, en su ficha: el nuevo dice además de qué producto habla. */
export const botonDeEstado = (p: Page, accion: 'Publicar' | 'Pausar' | 'Reanudar'): Locator => p.getByRole('button', { name: new RegExp(`^${accion}(: |$)`) })
