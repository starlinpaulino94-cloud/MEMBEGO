/** Sesión, redirección y cuentas de Supabase simuladas para ejercer las acciones de compra contra la base real. */
export async function getUser() {
  return globalThis.__sesionDePrueba ?? null
}

export function redirect(url) {
  throw Object.assign(new Error('NEXT_REDIRECT'), { redirigeA: url })
}

export function createAdminClient() {
  return {
    auth: {
      admin: {
        async updateUserById(supabaseId, cambios) {
          globalThis.__cambiosDeContexto.push({ supabaseId, ...cambios.app_metadata })
          return { data: {}, error: null }
        },
      },
    },
  }
}

export async function headers() {
  return new Headers()
}

export async function cookies() {
  return { get: () => undefined, set() {}, delete() {} }
}
