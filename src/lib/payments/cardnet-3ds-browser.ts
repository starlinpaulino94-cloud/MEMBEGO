/**
 * Utilidades de navegador para `Purchase3DS` (CardNET v1.9 cap. 8).
 * Compartidas entre el pago con tarjeta nueva (`PagoTokenCardnet`) y el pago
 * con tarjeta guardada (`PagoCardnetGuardada`).
 */

/** Recolecta los datos del navegador exigidos por `Purchase3DS` (v1.9 §8.3). */
export function recolectarDeviceData() {
  if (typeof window === 'undefined') return null
  return {
    BrowserUserAgent: navigator.userAgent || 'Mozilla/5.0',
    BrowserLanguage: navigator.language || 'es',
    BrowserColorDepth: String(window.screen?.colorDepth ?? 24),
    BrowserScreenHeight: String(window.screen?.height ?? 1080),
    BrowserScreenWidth: String(window.screen?.width ?? 1920),
    BrowserTZ: String(new Date().getTimezoneOffset()),
    BrowserJavaEnabled: typeof navigator.javaEnabled === 'function' ? navigator.javaEnabled() : false,
    BrowserJavascriptEnabled: true,
    DeviceChannel: 'BRW' as const,
  }
}

/** Redirige la ventana completa al reto 3DS del banco (v1.9 §8.5 · §8.7: nunca en iframe). */
export function redirigirAReto3DS(challengeUrl: string, challengeToken: string) {
  const form = document.createElement('form')
  form.method = 'POST'
  form.action = challengeUrl
  form.style.display = 'none'
  const input = document.createElement('input')
  input.type = 'hidden'
  input.name = 'browserChallengeToken'
  input.value = challengeToken
  form.appendChild(input)
  document.body.appendChild(form)
  form.submit()
}
