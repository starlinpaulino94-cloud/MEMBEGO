/**
 * ¿UNA FOTO TIENE EL FONDO BLANCO O TRANSPARENTE? Puro: recibe los píxeles de la foto reducida a un cuadrado y contesta con el color
 * suave que va detrás, o `null` si es una foto normal.
 *
 * La demo pinta esas fotos completas, con margen, sobre un color elegido a mano para cada una. Aquí el color sale del propio
 * producto: su tono, muy claro. Uno sin tono (negro, gris, blanco) lleva el gris azulado de la demo.
 */

/** El lado del cuadrado al que se reduce la foto para mirarla. */
export const LADO_MUESTRA = 32

/** Qué parte del borde tiene que ser fondo. No es todo: muchos productos tocan un lado de la foto. */
const BORDE_MINIMO = 0.7
const BLANCO = 242
const NEUTRO = '#E3E7EF'

const esFondo = (r: number, g: number, b: number, a: number) => a < 32 || (Math.min(r, g, b) >= BLANCO && Math.max(r, g, b) - Math.min(r, g, b) <= 8)

const canal = (n: number) => Math.round(n * 255).toString(16).padStart(2, '0').toUpperCase()

/** El color de la demo para un tono: 45 % de saturación y 89 % de luz. */
function claro(tono: number): string {
  const [s, l] = [0.45, 0.89]
  const f = (n: number) => {
    const k = (n + tono / 30) % 12
    return l - s * Math.min(l, 1 - l) * Math.max(-1, Math.min(k - 3, 9 - k, 1))
  }
  return `#${canal(f(0))}${canal(f(8))}${canal(f(4))}`
}

export function fondoDeFoto(rgba: ArrayLike<number>, lado = LADO_MUESTRA): string | null {
  const fondo = (x: number, y: number) => {
    const i = (y * lado + x) * 4
    return esFondo(rgba[i]!, rgba[i + 1]!, rgba[i + 2]!, rgba[i + 3]!)
  }
  const u = lado - 1
  let borde = 0
  for (let i = 0; i < u; i++) borde += Number(fondo(i, 0)) + Number(fondo(u, i)) + Number(fondo(u - i, u)) + Number(fondo(0, u - i))
  if (borde / (u * 4) < BORDE_MINIMO) return null
  // Las dos esquinas de arriba, siempre: una pared clara o un cielo rara vez llenan las dos y casi todo el borde.
  if (!fondo(0, 0) || !fondo(u, 0)) return null

  // El tono del producto: la media de los tonos, donde pesa más el color más vivo.
  let x = 0
  let y = 0
  let peso = 0
  let pixeles = 0
  for (let i = 0; i < lado * lado * 4; i += 4) {
    const [r, g, b, a] = [rgba[i]!, rgba[i + 1]!, rgba[i + 2]!, rgba[i + 3]!]
    if (esFondo(r, g, b, a)) continue
    const max = Math.max(r, g, b)
    const croma = max - Math.min(r, g, b)
    pixeles++
    if (croma === 0) continue
    const tono = (max === r ? ((g - b) / croma + 6) % 6 : max === g ? (b - r) / croma + 2 : (r - g) / croma + 4) * (Math.PI / 3)
    x += Math.cos(tono) * croma
    y += Math.sin(tono) * croma
    peso += croma
  }
  if (pixeles === 0 || peso / pixeles < 14) return NEUTRO
  return claro(((Math.atan2(y, x) * 180) / Math.PI + 360) % 360)
}
