// Dobles de las dependencias de las rutas web de tarjeta guardada
// (`/api/pagos/cardnet-token/guardar` y `/pendiente`).
//
// Lo que NO se dobla a propósito: `@/lib/payments/cardnet-customer-guardado` y
// `cardnet-tokens-core`. Son la lógica que quita la etiqueta de cuenta al
// CustomerId, y es justo lo que estas pruebas tienen que ejercer de verdad.
const escenario = () => globalThis.__cardnetWebTarjeta

export async function getUser() {
  return escenario().usuario
}

export async function paymentLimiter() {
  return true
}

export async function paymentSessionLimiter() {
  return true
}

export function getClientIdentifier() {
  return '203.0.113.7'
}

export async function conEmpresa(_companyId, trabajo) {
  const s = escenario()
  const cliente = s.cliente
  return trabajo({
    cliente: {
      findFirst: async () => cliente,
      findUnique: async () => cliente,
    },
    tarjetaTokenizada: {
      findMany: async () => s.guardadasEnBd ?? [],
    },
  })
}

export function cardnetTokensConfigurado() {
  return true
}

export async function puedeCobrarToken() {
  return true
}

/**
 * CardNET solo conoce el id PELADO. Si llega con la etiqueta de cuenta
 * (`<huella>:<id>`) responde como responde el proveedor real ante un id que
 * no existe: sin email y sin perfiles.
 */
export async function consultarClienteCardnet(customerId) {
  const s = escenario()
  s.consultas.push(customerId)
  if (customerId !== s.customerIdEnCardnet) {
    return { email: null, perfiles: [], captureUrl: null, uniqueId: null, denegado: false }
  }
  return {
    email: s.cliente.email,
    perfiles: s.perfiles,
    captureUrl: null,
    uniqueId: null,
    denegado: false,
  }
}

export async function activarPerfilCardnet(input) {
  const s = escenario()
  if (typeof s.onActivar === 'function') return s.onActivar(input)
  s.activaciones = s.activaciones ?? []
  s.activaciones.push(input)
  // Simula que el perfil pendiente queda habilitado tras la activación.
  s.perfiles = s.perfiles.map((p) => (p.token === input.token ? { ...p, habilitado: true } : p))
  return { ok: true, status: 200, errores: [], crudo: {} }
}

export async function guardarTarjeta(datos) {
  escenario().guardadas.push(datos)
  return { id: 'tarjeta-guardada-qa' }
}

export async function eliminarTarjeta() {
  return { ok: true }
}

export function logErrorBd(_scope, error) {
  escenario().errores.push(error)
}
