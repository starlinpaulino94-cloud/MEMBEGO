import nextCoreWebVitals from 'eslint-config-next/core-web-vitals'
import nextTypescript from 'eslint-config-next/typescript'

const eslintConfig = [
  ...nextCoreWebVitals,
  ...nextTypescript,
  {
    // Mismo alcance que el preset que registra React y Hooks (excluye .cjs).
    files: ['**/*.{js,jsx,mjs,ts,tsx,mts,cts}'],
    rules: {
      '@typescript-eslint/no-explicit-any': 'off',
      '@typescript-eslint/no-unused-vars': ['warn', { argsIgnorePattern: '^_', varsIgnorePattern: '^_' }],
      'react-hooks/exhaustive-deps': 'warn',
      'react-hooks/set-state-in-effect': 'warn',
      'react/no-unescaped-entities': 'off',
      'jsx-a11y/alt-text': 'off',
      'prefer-const': 'error',
      'no-console': ['warn', { allow: ['warn', 'error'] }],
    },
  },
  {
    // Metro requiere imágenes estáticas; no permite require de módulos de código.
    files: ['apps/client/**/*.{ts,tsx}'],
    rules: { '@typescript-eslint/no-require-imports': ['error', { allow: ['\\.(png|jpe?g|webp|gif|svg)$'] }] },
  },
  {
    // Los scripts de terminal imprimen por diseño: su salida ES el producto.
    // Sin esta excepción, `npm run lint` acumulaba 77 avisos de no-console que
    // no había que corregir nunca, y eso entrena a ignorar la salida del lint.
    files: ['scripts/**/*.{ts,mjs,js}'],
    rules: { 'no-console': 'off' },
  },
  {
    // SERVIDOR: prohibido tragarse un error sin dejar rastro.
    //
    // `.catch(() => {})` ya nos costó caro: una migración sin correr dejó las
    // capacidades apagadas en silencio durante días, porque el código es
    // fail-open a propósito y no había un solo error en el log. Ignorar el
    // fallo sigue siendo válido — lo que no vale es hacerlo a ciegas.
    //
    // Solo aplica al servidor: en la UI, `navigator.share().catch(() => {})`
    // es legítimo (el usuario canceló y no hay nada que registrar).
    files: ['src/modules/**/*.ts', 'src/lib/**/*.ts', 'src/app/**/*.ts'],
    rules: {
      'no-restricted-syntax': [
        'error',
        {
          selector:
            "CallExpression[callee.property.name='catch'] > ArrowFunctionExpression[body.body.length=0]",
          message:
            "No te tragues el error en silencio. Usa .catch(anotarFallo('modulo:operacion')) de @/lib/prisma-errors: el flujo no se rompe, pero queda registrado.",
        },
      ],
    },
  },
  {
    ignores: [
      'node_modules/**',
      '.next/**',
      '.next-qa/**',
      '.next-f7/**',
      '.claude/**',
      'out/**',
      'build/**',
      'next-env.d.ts',
      'prisma/**',
      'src/components/ui/**',
      'src/hooks/use-mobile.ts',
      'supabase/.temp/**',
      // La app de Zapier es un PROYECTO APARTE: corre en la infraestructura de
      // Zapier, no en la nuestra, y su plataforma exige CommonJS. Aplicarle las
      // reglas de este proyecto —que prohíben `require`— la marcaría entera en
      // rojo por cumplir el contrato de otro. Tiene su propio `package.json` y
      // sus propias pruebas; lo que sí se vigila desde aquí es que su contrato
      // no se separe del nuestro (`tests/connect-zapier.test.ts`).
      'integrations/**',
      // El código de la demo del rediseño es MATERIAL DE REFERENCIA: no se
      // ejecuta ni se despliega, y se reemplaza entero con cada paquete nuevo.
      // Corregirlo aquí duraría hasta el paquete siguiente.
      'docs/rediseno/**',
    ],
  },
]

export default eslintConfig
