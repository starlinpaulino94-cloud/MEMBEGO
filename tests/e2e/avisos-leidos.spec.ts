import { test, expect } from '@playwright/test'
import { cerrarPrisma, entrarComo, prismaDeArnes, SESION_LOCAL_DISPONIBLE } from './supply-v2-sesion'

/**
 * LA CAMPANA DEL CLIENTE (tarjeta 8.2): abrir «Tus avisos» los da por leídos y el número desaparece. Antes no había
 * ninguna forma de bajarlo desde la web: en producción ningún aviso nuevo quedaba leído.
 */
const BASE = process.env.E2E_BASE_URL ?? 'http://localhost:3210'

test.describe('Avisos del cliente', () => {
  test.beforeEach(async ({}, testInfo) => {
    test.skip(!SESION_LOCAL_DISPONIBLE, 'requiere SUPABASE_JWT_SECRET, DATABASE_URL y NEXT_PUBLIC_SUPABASE_URL para firmar sesiones')
    test.skip(testInfo.project.name !== 'escritorio', 'el recorrido completo corre una vez, en escritorio')
  })
  test.afterAll(async () => {
    await cerrarPrisma()
  })

  test('al abrir sus avisos, quedan leídos y la campana deja de contarlos', async ({ page, context }) => {
    const usuario = await entrarComo(context, 'cliente', BASE)
    const db = prismaDeArnes()
    const aviso = await db.notificacion.create({
      data: { userId: usuario.id, tipo: 'SISTEMA', titulo: 'Aviso de prueba de la campana', mensaje: 'Para comprobar que se marca como leído.' },
    })

    await page.goto('/cliente/inicio')
    await expect(page.getByTestId('campana-sin-leer')).toBeVisible()

    await page.getByTestId('campana-avisos').click()
    await expect(page.getByTestId(`aviso-${aviso.id}`)).toBeVisible()
    await expect(page.getByTestId('campana-sin-leer')).toHaveCount(0)
    await expect.poll(async () => (await db.notificacion.findUnique({ where: { id: aviso.id } }))?.leida).toBe(true)

    await db.notificacion.delete({ where: { id: aviso.id } })
  })
})
