// @ts-check
import js from '@eslint/js';
import prettier from 'eslint-config-prettier';
import reactHooks from 'eslint-plugin-react-hooks';
import reactRefresh from 'eslint-plugin-react-refresh';
import globals from 'globals';
import tseslint from 'typescript-eslint';

export default tseslint.config(
  {
    ignores: [
      '**/dist/**',
      '**/node_modules/**',
      '**/coverage/**',
      '**/prisma/migrations/**',
      'apps/api/src/generated/**',
      'apps/agregador/src/generated/**',
      'packages/compartido/src/generated/**',
    ],
  },

  js.configs.recommended,
  ...tseslint.configs.strictTypeChecked,
  {
    languageOptions: {
      parserOptions: {
        projectService: { allowDefaultProject: ['eslint.config.js'] },
        tsconfigRootDir: import.meta.dirname,
      },
    },
    rules: {
      '@typescript-eslint/no-explicit-any': 'error',
      '@typescript-eslint/no-unused-vars': [
        'error',
        { argsIgnorePattern: '^_', varsIgnorePattern: '^_' },
      ],
      '@typescript-eslint/consistent-type-imports': 'error',
      '@typescript-eslint/restrict-template-expressions': ['error', { allowNumber: true }],
      'no-console': ['warn', { allow: ['log', 'warn', 'error'] }],
    },
  },

  // Backend y servicios Node
  {
    files: ['apps/api/**/*.ts', 'apps/agregador/**/*.ts'],
    languageOptions: { globals: globals.node },
  },
  {
    // Prisma solo se usa desde *.service.ts (regla de CLAUDE.md).
    files: ['apps/api/src/**/*.ts'],
    // index.ts solo lo importa para desconectar al apagar.
    ignores: [
      'apps/api/src/**/*.service.ts',
      'apps/api/src/lib/prisma.ts',
      'apps/api/src/index.ts',
    ],
    rules: {
      'no-restricted-imports': [
        'error',
        {
          patterns: [
            {
              // Los enums se importan de @convoca/compartido.
              group: ['@prisma/client', '**/lib/prisma*', '**/generated/prisma*'],
              // `import type` si se permite (p. ej. el tipo RolUsuario en middleware):
              // un tipo no puede consultar la base.
              allowTypeImports: true,
              message: 'Prisma solo puede usarse dentro de *.service.ts',
            },
          ],
        },
      ],
    },
  },
  {
    // Los tests usan supertest y asserts sobre JSON sin tipar.
    files: ['apps/api/test/**/*.ts'],
    rules: {
      '@typescript-eslint/no-unsafe-member-access': 'off',
      '@typescript-eslint/no-unsafe-assignment': 'off',
      '@typescript-eslint/no-unsafe-argument': 'off',
    },
  },

  // Frontend
  {
    files: ['apps/web/**/*.{ts,tsx}'],
    languageOptions: { globals: globals.browser },
    plugins: { 'react-hooks': reactHooks, 'react-refresh': reactRefresh },
    rules: {
      ...reactHooks.configs.recommended.rules,
      'react-refresh/only-export-components': ['warn', { allowConstantExport: true }],
      // Ningun token (ni nada de la sesion) va al almacenamiento del navegador.
      'no-restricted-globals': [
        'error',
        { name: 'localStorage', message: 'Prohibido en la web: los tokens van en memoria.' },
        { name: 'sessionStorage', message: 'Prohibido en la web: los tokens van en memoria.' },
      ],
    },
  },

  { files: ['**/*.js'], ...tseslint.configs.disableTypeChecked },
  prettier,
);
