import js from '@eslint/js';
import globals from 'globals';

export default [
  { ignores: ['dist/'] },
  js.configs.recommended,
  {
    files: ['**/*.js'],
    languageOptions: {
      ecmaVersion: 'latest',
      sourceType: 'module',
      globals: globals.browser,
    },
  },
  {
    // Vercel Functions and build code run on Node.js
    files: ['api/**/*.js', 'lib/**/*.js'],
    languageOptions: {
      globals: globals.node,
    },
  },
];
