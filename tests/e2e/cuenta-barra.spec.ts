import { test, expect } from '@playwright/test'
import { asegurarUsuario, cerrarPrisma, entrarComo, prismaDeArnes, SESION_LOCAL_DISPONIBLE } from './supply-v2-sesion'
import { empresaCatalogo, type EmpresaCatalogo } from './catalogo-arnes'

/**
 * LA CUENTA EN LA CABECERA · el avatar se ve claro y el correo no se ve.
 *
 * Lo que tiene que pasar, mirándolo en pantalla: la cabecera no enseña el correo (ni el botón ni el panel del menú), el panel
 * dice el nombre y el rol, y «Mi cuenta» es el único sitio donde el correo aparece, con el nombre editable.
 */

const BASE = process.env.E2E_BASE_URL ?? 'http://localhost:3210'
const sufijo = Date.now().toString(36)
const CORREO = 'e2e.tarjeta.admin@membego.test'
const NOMBRE = 'Cajera Tarjeta E2E'

test.describe('Cuenta de usuario · cabecera sin correo y «Mi cuenta»', () => {
  test.describe.configure({ mode: 'serial' })
  test.beforeEach(async ({}, testInfo) => {
    test.skip(!SESION_LOCAL_DISPONIBLE, 'requiere sesiones firmadas localmente')
    test.skip(testInfo.project.name !== 'escritorio', 'el recorrido corre una vez, en escritorio')
  })
  test.afterAll(async () => {
    await prismaDeArnes().user.updateMany({ where: { email: CORREO }, data: { name: NOMBRE } })
    await cerrarPrisma()
  })

  let e: EmpresaCatalogo

  test('la cabecera y el menú de perfil dicen quién eres, sin el correo', async ({ browser }) => {
    test.setTimeout(180_000)
    e = await empresaCatalogo(sufijo, 'cuenta', { capacidad: false })
    await asegurarUsuario('tarjetaAdmin', e.id)
    const ctx = await browser.newContext({ viewport: { width: 1536, height: 800 } })
    const p = await ctx.newPage()
    await entrarComo(ctx, 'tarjetaAdmin', BASE, e.id)
    await p.goto('/admin/dashboard')

    const cabecera = p.locator('header').first()
    const cuenta = cabecera.getByRole('button', { name: 'Tu cuenta' })
    await expect(cuenta).toBeVisible({ timeout: 30_000 })
    await expect(cabecera).not.toContainText('@')
    await expect(cabecera).not.toContainText('Cajera Tarjeta')

    await cuenta.click()
    const menu = p.getByRole('menu')
    await expect(menu).toBeVisible()
    await expect(menu).toContainText(NOMBRE)
    await expect(menu).toContainText('Administrador')
    await expect(menu).toContainText('Mi cuenta')
    await expect(menu).not.toContainText('@')
    await p.screenshot({ path: process.env.CAPTURAS_DIR ? `${process.env.CAPTURAS_DIR}/cuenta-menu.png` : 'test-results/cuenta-menu.png', clip: { x: 0, y: 0, width: 1536, height: 360 } })
    await ctx.close()
  })

  test('«Mi cuenta» es el único sitio donde se ve el correo, y el nombre se puede cambiar', async ({ browser }) => {
    test.setTimeout(120_000)
    const ctx = await browser.newContext({ viewport: { width: 1536, height: 800 } })
    const p = await ctx.newPage()
    await entrarComo(ctx, 'tarjetaAdmin', BASE, e.id)
    await p.goto('/admin/dashboard')
    await p.getByRole('button', { name: 'Tu cuenta' }).first().click()
    await p.getByRole('menuitem', { name: 'Mi cuenta' }).click()
    await expect(p).toHaveURL(/\/cuenta$/, { timeout: 30_000 })
    await expect(p.getByTestId('cuenta-correo')).toHaveText(CORREO)
    await expect(p.getByTestId('cuenta-nombre')).toHaveText(NOMBRE)

    await p.getByRole('button', { name: 'Cambiar' }).first().click()
    await p.getByLabel('Tu nombre').fill('Nombre Nuevo E2E')
    await p.getByRole('button', { name: 'Guardar' }).click()
    await expect(p.getByTestId('cuenta-nombre')).toHaveText('Nombre Nuevo E2E', { timeout: 20_000 })
    await p.screenshot({ path: process.env.CAPTURAS_DIR ? `${process.env.CAPTURAS_DIR}/cuenta-pagina.png` : 'test-results/cuenta-pagina.png' })
    await ctx.close()
  })

  test('sin sesión, /cuenta manda al acceso', async ({ browser }) => {
    const ctx = await browser.newContext()
    const p = await ctx.newPage()
    await p.goto(`${BASE}/cuenta`)
    await expect(p).toHaveURL(/\/login/)
    await ctx.close()
  })
})
