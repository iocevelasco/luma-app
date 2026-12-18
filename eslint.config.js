// @ts-check
import js from '@eslint/js';
import tseslint from 'typescript-eslint';

/**
 * Config única para todo el monorepo. Los paquetes corren `eslint .` con esta
 * raíz: una sola lista de reglas evita que cada uno derive por su cuenta.
 */
export default tseslint.config(
  {
    ignores: ['**/dist/**', '**/node_modules/**', '**/*.d.ts', '**/coverage/**', '**/public/**'],
  },
  js.configs.recommended,
  ...tseslint.configs.recommended,
  {
    rules: {
      // El `_` por delante marca un parámetro que existe sólo por posición.
      '@typescript-eslint/no-unused-vars': [
        'error',
        { argsIgnorePattern: '^_', varsIgnorePattern: '^_' },
      ],
      '@typescript-eslint/no-explicit-any': 'warn',
    },
  },
  {
    // Cross-browsing (CLAUDE.md): las trampas que voltean una pantalla entera en
    // Safari/iOS y que ni TypeScript ni el build detectan.
    files: ['packages/web/src/**', 'packages/landing/src/**'],
    rules: {
      'no-restricted-globals': [
        'error',
        ...['requestIdleCallback', 'cancelIdleCallback'].map((name) => ({
          name,
          message: `${name} no existe en Safari: \`typeof window.${name} === 'function'\` y un fallback con setTimeout.`,
        })),
      ],
      'no-restricted-syntax': [
        'error',
        {
          selector: "NewExpression[callee.name='Date'] > Literal[value=/^\\d{4}-\\d{2}-\\d{2} /]",
          message: "Safari da Invalid Date con 'YYYY-MM-DD HH:mm': usá ISO 8601 con 'T'.",
        },
      ],
    },
  },
  {
    // Código de shadcn/ui, pegado tal cual del generador. Se deja como viene
    // para que una actualización del upstream sea una copia y no un merge.
    files: ['**/components/ui/**'],
    rules: {
      '@typescript-eslint/ban-ts-comment': 'off',
      '@typescript-eslint/no-unused-vars': 'off',
      '@typescript-eslint/no-explicit-any': 'off',
    },
  },
  {
    files: ['**/*.spec.ts', '**/*.spec.tsx', '**/test/**'],
    rules: {
      '@typescript-eslint/no-explicit-any': 'off',
      'no-constant-binary-expression': 'off',
    },
  },
);
