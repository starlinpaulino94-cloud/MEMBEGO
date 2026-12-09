'use client'

import { useMemo, useSyncExternalStore } from 'react'
import Link from 'next/link'
import { Gift, ArrowRight, Sparkles, Star } from 'lucide-react'
import { Button } from '@/components/ui/button'

const emptySubscribe = () => () => {}

interface ConfettiCelebrationProps {
  /** Nombre del beneficio desbloqueado (si lo hay). */
  beneficio?: string | null
  /** Ruta del botón principal. */
  href: string
  ctaLabel?: string
  /** true = el beneficio es el regalo de bienvenida por registrarse (texto propio). */
  porRegistro?: boolean
}

// Tokens del tema (sin colores sueltos): el confeti toma la paleta de la empresa.
const COLORES = [
  'var(--color-primary)',
  'var(--color-success)',
  'var(--color-warning)',
  'var(--color-info)',
  'var(--color-destructive)',
  'var(--color-accent)',
]

/**
 * Celebración a pantalla completa tras registrarse: tarjeta que entra con
 * rebote sobre un fondo festivo, regalo que salta y se abre, explosión de
 * confeti desde el regalo + lluvia continua, destellos, anillos que laten y un
 * botón con brillo. Todo en CSS (sin dependencias, compatible con CSP) y con
 * `prefers-reduced-motion`: sin movimiento, solo el mensaje y el botón.
 */
export function ConfettiCelebration({
  beneficio,
  href,
  ctaLabel = 'Ver mi beneficio',
  porRegistro = false,
}: ConfettiCelebrationProps) {
  // Solo se anima en el cliente (evita mismatch de hidratación).
  const mounted = useSyncExternalStore(emptySubscribe, () => true, () => false)

  // Lluvia: posición/retraso deterministas por índice.
  const lluvia = useMemo(
    () =>
      Array.from({ length: 70 }, (_, i) => ({
        left: (i * 37) % 100,
        delay: (i % 14) * 0.22,
        dur: 2.8 + ((i * 7) % 20) / 10,
        color: COLORES[i % COLORES.length],
        w: 6 + (i % 4) * 2,
        rot: (i * 47) % 360,
        redondo: i % 5 === 0,
      })),
    []
  )

  // Explosión radial desde el regalo: 28 piezas en abanico.
  const explosion = useMemo(
    () =>
      Array.from({ length: 28 }, (_, i) => {
        const ang = (i / 28) * Math.PI * 2
        const dist = 120 + ((i * 29) % 90)
        return {
          x: Math.round(Math.cos(ang) * dist),
          y: Math.round(Math.sin(ang) * dist) - 40,
          color: COLORES[i % COLORES.length],
          size: 6 + (i % 3) * 3,
          delay: 0.35 + (i % 4) * 0.04,
        }
      }),
    []
  )

  // Destellos fijos alrededor de la tarjeta.
  const destellos = [
    { top: '6%', left: '8%', d: 0 },
    { top: '14%', left: '88%', d: 0.4 },
    { top: '58%', left: '4%', d: 0.8 },
    { top: '70%', left: '92%', d: 0.2 },
    { top: '90%', left: '20%', d: 0.6 },
  ]

  return (
    <div className="relative flex min-h-screen flex-col items-center justify-center overflow-hidden bg-gradient-to-b from-primary/25 via-primary/10 to-card px-4 py-8 text-center">
      <style>{`
        @keyframes mg-llueve { 0% { transform: translateY(-10vh) rotate(0deg); opacity: 1 } 100% { transform: translateY(110vh) rotate(720deg); opacity: .9 } }
        @keyframes mg-entra { 0% { transform: scale(.7) translateY(40px); opacity: 0 } 60% { transform: scale(1.04) translateY(-6px); opacity: 1 } 100% { transform: scale(1) translateY(0); opacity: 1 } }
        @keyframes mg-salta { 0%,100% { transform: translateY(0) rotate(-4deg) } 50% { transform: translateY(-14px) rotate(4deg) } }
        @keyframes mg-tapa { 0%,35% { transform: translateY(0) rotate(0) } 55% { transform: translateY(-14px) rotate(-14deg) } 100% { transform: translateY(0) rotate(0) } }
        @keyframes mg-explota { 0% { transform: translate(0,0) scale(.3) rotate(0); opacity: 0 } 15% { opacity: 1 } 100% { transform: translate(var(--x), var(--y)) scale(1) rotate(540deg); opacity: 0 } }
        @keyframes mg-anillo { 0% { transform: scale(.8); opacity: .55 } 100% { transform: scale(2.1); opacity: 0 } }
        @keyframes mg-destello { 0%,100% { transform: scale(.4) rotate(0); opacity: 0 } 50% { transform: scale(1) rotate(45deg); opacity: 1 } }
        @keyframes mg-brillo { 0% { transform: translateX(-130%) skewX(-20deg) } 60%,100% { transform: translateX(260%) skewX(-20deg) } }
        @keyframes mg-late { 0%,100% { transform: scale(1) } 50% { transform: scale(1.035) } }
        @keyframes mg-sube { 0% { transform: translateY(14px); opacity: 0 } 100% { transform: translateY(0); opacity: 1 } }
        .mg-tarjeta { animation: mg-entra .7s cubic-bezier(.16,1,.3,1) both }
        .mg-regalo { animation: mg-salta 1.6s ease-in-out .7s infinite }
        .mg-tapa { animation: mg-tapa 2.4s ease-in-out .9s infinite; transform-origin: 20% 100% }
        .mg-anillo { animation: mg-anillo 2.2s ease-out infinite }
        .mg-cta { animation: mg-late 1.8s ease-in-out 1.2s infinite }
        .mg-brillo { animation: mg-brillo 2.6s ease-in-out 1.4s infinite }
        .mg-sube-1 { animation: mg-sube .5s ease-out .5s both }
        .mg-sube-2 { animation: mg-sube .5s ease-out .75s both }
        .mg-sube-3 { animation: mg-sube .5s ease-out 1s both }
        /* Sin animación para quien pidió menos movimiento: el mensaje queda igual. */
        @media (prefers-reduced-motion: reduce) {
          .mg-capa-movimiento { display: none }
          .mg-tarjeta, .mg-regalo, .mg-tapa, .mg-anillo, .mg-cta, .mg-brillo,
          .mg-sube-1, .mg-sube-2, .mg-sube-3 { animation: none !important }
        }
      `}</style>

      {mounted && (
        <>
          {/* Lluvia de confeti continua */}
          <div className="mg-capa-movimiento pointer-events-none absolute inset-0 overflow-hidden" aria-hidden>
            {lluvia.map((p, i) => (
              <span
                key={i}
                className="absolute -top-6 block"
                style={{
                  left: `${p.left}%`,
                  width: p.w,
                  height: p.redondo ? p.w : p.w * 1.6,
                  borderRadius: p.redondo ? '9999px' : '2px',
                  backgroundColor: p.color,
                  transform: `rotate(${p.rot}deg)`,
                  animation: `mg-llueve ${p.dur}s linear ${p.delay}s infinite`,
                }}
              />
            ))}
          </div>

          {/* Destellos */}
          <div className="mg-capa-movimiento pointer-events-none absolute inset-0" aria-hidden>
            {destellos.map((d, i) => (
              <Sparkles
                key={i}
                className="absolute h-6 w-6 text-warning"
                style={{ top: d.top, left: d.left, animation: `mg-destello 1.8s ease-in-out ${d.d}s infinite` }}
              />
            ))}
          </div>
        </>
      )}

      <div className="mg-tarjeta relative z-10 w-full max-w-sm overflow-hidden rounded-2xl border border-primary/20 bg-card shadow-glow">
        {/* Cabecera festiva con el regalo */}
        <div className="relative flex h-52 items-center justify-center overflow-hidden bg-gradient-to-br from-primary via-primary/80 to-accent">
          {mounted && (
            <>
              <span className="mg-capa-movimiento mg-anillo absolute h-28 w-28 rounded-full border-4 border-primary-foreground/50" aria-hidden />
              <span
                className="mg-capa-movimiento mg-anillo absolute h-28 w-28 rounded-full border-4 border-primary-foreground/40"
                style={{ animationDelay: '1.1s' }}
                aria-hidden
              />
              {/* Explosión radial desde el regalo */}
              <div className="mg-capa-movimiento pointer-events-none absolute left-1/2 top-1/2" aria-hidden>
                {explosion.map((p, i) => (
                  <span
                    key={i}
                    className="absolute block rounded-lg"
                    style={
                      {
                        width: p.size,
                        height: p.size * 1.5,
                        backgroundColor: p.color,
                        '--x': `${p.x}px`,
                        '--y': `${p.y}px`,
                        animation: `mg-explota 1.5s ease-out ${p.delay}s both`,
                      } as React.CSSProperties
                    }
                  />
                ))}
              </div>
            </>
          )}
          <div className="mg-regalo relative flex h-24 w-24 items-center justify-center rounded-2xl bg-card shadow-lg">
            <Gift className="mg-tapa h-14 w-14 text-primary" />
            <Star className="absolute -right-2 -top-2 h-7 w-7 fill-warning text-warning" aria-hidden />
          </div>
        </div>

        <div className="space-y-4 p-6">
          <div className="mg-sube-1">
            <h1 className="text-3xl font-extrabold tracking-tight text-foreground">¡Felicidades!</h1>
            <p className="mt-1 text-base text-muted-foreground">Ya formas parte de MembeGo.</p>
          </div>

          {beneficio && (
            <div className="mg-sube-2 rounded-2xl border border-success/30 bg-success/10 p-4">
              <p className="text-xs font-semibold uppercase tracking-wide text-success">
                {porRegistro ? 'Por registrarte obtuviste' : 'Has desbloqueado'}
              </p>
              <p className="mt-1 text-2xl font-extrabold text-foreground">{beneficio}</p>
            </div>
          )}

          <div className="mg-sube-3">
            <Button asChild size="lg" className="mg-cta relative w-full overflow-hidden">
              <Link href={href}>
                <span className="mg-brillo pointer-events-none absolute inset-y-0 left-0 w-1/3 bg-primary-foreground/30" aria-hidden />
                <span className="relative inline-flex items-center gap-2">
                  {ctaLabel} <ArrowRight className="h-5 w-5" />
                </span>
              </Link>
            </Button>
          </div>
        </div>
      </div>
    </div>
  )
}
