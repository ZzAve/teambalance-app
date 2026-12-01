import js from '@eslint/js'
import tseslint from 'typescript-eslint'
import reactHooks from 'eslint-plugin-react-hooks'
import boundaries from 'eslint-plugin-boundaries'
import globals from 'globals'
import i18next from 'eslint-plugin-i18next'

// Design-token bans (#338, #387); applied to every file. Spread into each no-restricted-syntax list,
// because a later config block replaces the rule's options instead of adding to them.
const tokenSyntaxRules = [
  {
    selector: String.raw`Literal[value=/\btext-\[\d/]`,
    message: 'Arbitrary text size — use the type scale (text-caption/small/body/lead/title/page) from app/src/app/styles/global.css instead.',
  },
  {
    selector: String.raw`TemplateElement[value.raw=/\btext-\[\d/]`,
    message: 'Arbitrary text size — use the type scale (text-caption/small/body/lead/title/page) from app/src/app/styles/global.css instead.',
  },
  {
    selector: String.raw`Literal[value=/\brounded-\[\d/]`,
    message: 'Arbitrary radius — use rounded-sm/md/lg (8/12/16, design-tokens/tokens.css) instead.',
  },
  {
    selector: String.raw`TemplateElement[value.raw=/\brounded-\[\d/]`,
    message: 'Arbitrary radius — use rounded-sm/md/lg (8/12/16, design-tokens/tokens.css) instead.',
  },
  {
    selector: String.raw`Literal[value=/^(?!.*\bbg-gold\b).*\btext-gold-dark\b/]`,
    message: 'text-gold-dark without a bg-gold tint — use text-gold-ink on a bare surface (--color-gold-ink, app/src/app/styles/global.css).',
  },
  {
    selector: String.raw`TemplateElement[value.raw=/^(?!.*\bbg-gold\b).*\btext-gold-dark\b/]`,
    message: 'text-gold-dark without a bg-gold tint — use text-gold-ink on a bare surface (--color-gold-ink, app/src/app/styles/global.css).',
  },
]

export default tseslint.config(
  { ignores: ['dist', 'storybook-static', '.tsbuild', 'src/shared/api/generated'] },
  {
    extends: [js.configs.recommended, ...tseslint.configs.recommended],
    files: ['**/*.{ts,tsx}'],
    languageOptions: {
      globals: globals.browser,
    },
    plugins: {
      'react-hooks': reactHooks,
      boundaries,
    },
    settings: {
      'boundaries/elements': [
        { type: 'app', pattern: 'src/app/*' },
        { type: 'pages', pattern: 'src/pages/*' },
        { type: 'widgets', pattern: 'src/widgets/*' },
        { type: 'features', pattern: 'src/features/*' },
        { type: 'entities', pattern: 'src/entities/*' },
        { type: 'shared', pattern: 'src/shared/*' },
      ],
    },
    rules: {
      ...reactHooks.configs.recommended.rules,
      'no-restricted-syntax': ['error', ...tokenSyntaxRules],
      'boundaries/dependencies': [
        'error',
        {
          default: 'disallow',
          rules: [
            { from: { type: 'app' }, allow: [{ to: { type: 'app' } }, { to: { type: 'pages' } }, { to: { type: 'widgets' } }, { to: { type: 'features' } }, { to: { type: 'entities' } }, { to: { type: 'shared' } }] },
            { from: { type: 'pages' }, allow: [{ to: { type: 'pages' } }, { to: { type: 'widgets' } }, { to: { type: 'features' } }, { to: { type: 'entities' } }, { to: { type: 'shared' } }] },
            { from: { type: 'widgets' }, allow: [{ to: { type: 'widgets' } }, { to: { type: 'features' } }, { to: { type: 'entities' } }, { to: { type: 'shared' } }] },
            { from: { type: 'features' }, allow: [{ to: { type: 'features' } }, { to: { type: 'entities' } }, { to: { type: 'shared' } }] },
            { from: { type: 'entities' }, allow: [{ to: { type: 'entities' } }, { to: { type: 'shared' } }] },
            { from: { type: 'shared' }, allow: [{ to: { type: 'shared' } }] },
          ],
        },
      ],
    },
  },
  {
    files: ['src/**/*.tsx'],
    ignores: ['**/*.stories.tsx', '**/*.test.tsx'],
    plugins: { i18next },
    rules: {
      'no-restricted-syntax': [
        'error',
        ...tokenSyntaxRules,
        {
          selector: String.raw`JSXAttribute[name.name=/^(aria-label|alt|title)$/] > Literal[value=/[A-Za-z]/][value!='TeamBalance']`,
          message: 'Hard-coded aria-label/alt/title — use t() with a key in en.json and nl.json (app/CLAUDE.md, ADR-0043).',
        },
      ],
      'i18next/no-literal-string': [
        'error',
        {
          mode: 'jsx-text-only',
          words: { exclude: ['^[^A-Za-z]+$', '^Team$', '^Balance$'] },
        },
      ],
    },
  },
)
