/**
 * La cuenta de usuario en la cabecera: avatar claro y el correo fuera de la vista.
 *
 * El correo ya no se enseña ni en el botón ni en el panel del menú de perfil: quien lo quiera ver o cambiar va a «Mi cuenta».
 * Estas guardas leen la fuente, porque lo que importa es que nadie lo vuelva a pintar «solo por un momento».
 */
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { ROUTE_PROTECTION } from '../src/types'

const leer = (ruta: string) => readFileSync(ruta, 'utf8')
const sinComentarios = (s: string) => s.replace(/\/\*[\s\S]*?\*\//g, '').replace(/\{\/\*[\s\S]*?\*\/\}/g, '').replace(/(^|[^:])\/\/[^\n]*/g, '$1')

test('el menú de perfil no dibuja el correo: solo lo usa para la inicial del avatar', () => {
  const menu = sinComentarios(leer('src/components/layout/MenuUsuario.tsx'))
  const usos = menu.match(/userEmail/g) ?? []
  // Una en la firma de las props (tipo), una en la desestructuración y una en la inicial: ninguna dentro de un `{...}` de texto.
  assert.ok(!/>\s*\{\s*userEmail\s*\}\s*</.test(menu), 'el correo no se pinta como texto')
  assert.ok(!/title=\{userEmail\}/.test(menu), 'ni como tooltip')
  assert.ok(usos.length >= 2 && /\(nombre \?\? userEmail\)\[0\]/.test(menu), 'solo sirve para la inicial cuando no hay nombre')
})

test('«Mi cuenta» está en el menú, para todos: el cliente a su perfil y el personal a /cuenta', () => {
  const menu = leer('src/components/layout/MenuUsuario.tsx')
  assert.match(menu, /role === 'CLIENTE' \? '\/cliente\/perfil' : '\/cuenta'/)
  assert.match(menu, /Mi cuenta/)
})

test('/cuenta exige sesión para cualquier rol y es de la persona que la abre', () => {
  const regla = ROUTE_PROTECTION.find((r) => r.prefix === '/cuenta')
  assert.ok(regla, '/cuenta está en la protección de rutas')
  for (const rol of ['SUPERADMIN', 'ADMINISTRADOR', 'CAJERO', 'RECEPCION', 'EMPLEADO', 'VENDEDOR', 'CLIENTE'] as const) {
    assert.ok(regla.roles.includes(rol), rol)
  }
  const accion = leer('src/modules/auth/cuentaActions.ts')
  assert.match(accion, /where: \{ id: user\.metadata\.dbUserId \}/, 'el id sale de la sesión, no del formulario')
  assert.doesNotMatch(accion, /formData\.get\('(id|userId|email)'\)/)
  const pagina = leer('src/app/cuenta/page.tsx')
  assert.match(pagina, /requireUser\(\)/)
  assert.match(pagina, /redirect\('\/cliente\/perfil'\)/, 'el cliente tiene su propio perfil')
})

test('los tres paneles le pasan el nombre al menú (y no el correo como identidad)', () => {
  for (const f of ['src/app/(admin)/layout.tsx', 'src/app/(empleado)/layout.tsx', 'src/app/(superadmin)/layout.tsx']) {
    assert.match(leer(f), /userName(?:=\{|: )await nombreDeMiCuenta\(user\.metadata\.dbUserId\)/, f)
  }
})
