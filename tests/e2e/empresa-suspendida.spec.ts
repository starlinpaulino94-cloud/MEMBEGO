import { test, expect } from '@playwright/test'
import { cerrarPrisma, entrarComo, prismaDeArnes, SESION_LOCAL_DISPONIBLE } from './supply-v2-sesion'
import { empresaCatalogo } from './catalogo-arnes'

/**
 * EMPRESA SUSPENDIDA (tarjeta 5.3): su personal pierde el panel y el escáner en el siguiente clic, ve por qué, y los
 * recupera al reactivarla. Lo de las ventas nuevas, contra PostgreSQL: `tests/postgres/empresa-suspendida.db.test.ts`.
 */
const BASE = process.env.E2E_BASE_URL ?? 'http://localhost:3210'
const sufijo = Date.now().toString(36)

test.describe('Empresa suspendida', () => {
  test.describe.configure({ mode: 'serial' })
  test.beforeEach(async ({}, testInfo) => {
    test.skip(!SESION_LOCAL_DISPONIBLE, 'requiere SUPABASE_JWT_SECRET, DATABASE_URL y NEXT_PUBLIC_SUPABASE_URL para firmar sesiones')
    test.skip(testInfo.project.name !== 'escritorio', 'el recorrido completo corre una vez, en escritorio')
  })
  test.afterAll(async () => {
    await cerrarPrisma()
  })

  let companyId = ''
  const activar = (isActive: boolean) => prismaDeArnes().company.update({ where: { id: companyId }, data: { isActive } })

  test('prepara: una empresa activa', async () => {
    companyId = (await empresaCatalogo(sufijo, 'suspension', { capacidad: true })).id
  })

  test('el administrador pierde el panel al suspenderla y lo recupera al reactivarla', async ({ page, context }) => {
    await entrarComo(context, 'suspensionAdmin', BASE, companyId)
    await page.goto('/admin/dashboard')
    await expect(page).toHaveURL(/\/admin\/dashboard/)

    await activar(false)
    await page.goto('/admin/dashboard')
    await expect(page).toHaveURL(/\/empresa-suspendida/)
    await expect(page.getByRole('heading', { name: 'Esta empresa está suspendida' })).toBeVisible()
    // Una pantalla de dentro, directa: tampoco.
    await page.goto('/admin/clientes')
    await expect(page).toHaveURL(/\/empresa-suspendida/)
    // Ni la pantalla de entrada lo deja en bucle.
    await page.goto('/login')
    await expect(page).toHaveURL(/\/empresa-suspendida/)

    await activar(true)
    await page.goto('/empresa-suspendida')
    await expect(page).toHaveURL(/\/admin\/dashboard/)
  })

  test('el empleado pierde el escáner', async ({ page, context }) => {
    await entrarComo(context, 'suspensionEmpleado', BASE, companyId)
    await page.goto('/empleado/scanner')
    await expect(page).toHaveURL(/\/empleado\/scanner/)

    await activar(false)
    await page.goto('/empleado/scanner')
    await expect(page).toHaveURL(/\/empresa-suspendida/)
    await page.goto('/empleado/caja')
    await expect(page).toHaveURL(/\/empresa-suspendida/)
    await activar(true)
  })
})
