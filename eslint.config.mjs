/**
 * ESLint flat configuration for the CLASH Foundry VTT system.
 *
 * Focuses on catching undeclared runtime references (`no-undef`) across browser
 * modules, build scripts, and tests without imposing formatting churn.
 */

const BROWSER_GLOBALS = {
  console: "readonly",
  document: "readonly",
  window: "readonly",
  setTimeout: "readonly",
  clearTimeout: "readonly",
  Event: "readonly",
  HTMLElement: "readonly"
};

const FOUNDRY_GLOBALS = {
  Actor: "readonly",
  ChatMessage: "readonly",
  Combat: "readonly",
  Combatant: "readonly",
  CONFIG: "readonly",
  CONST: "readonly",
  Handlebars: "readonly",
  Hooks: "readonly",
  Item: "readonly",
  Macro: "readonly",
  canvas: "readonly",
  foundry: "readonly",
  fromUuid: "readonly",
  fromUuidSync: "readonly",
  game: "readonly",
  ui: "readonly"
};

const NODE_GLOBALS = {
  console: "readonly",
  process: "readonly",
  setTimeout: "readonly",
  clearTimeout: "readonly",
  structuredClone: "readonly",
  URL: "readonly"
};

export default [
  {
    ignores: ["node_modules/**", "packs/**", ".packs-tmp/**", "dist/**"]
  },
  {
    files: ["module/**/*.mjs"],
    languageOptions: {
      ecmaVersion: "latest",
      sourceType: "module",
      globals: {
        ...BROWSER_GLOBALS,
        ...FOUNDRY_GLOBALS
      }
    },
    rules: {
      "no-undef": "error"
    }
  },
  {
    files: ["scripts/**/*.mjs", "tests/**/*.mjs", "eslint.config.mjs"],
    languageOptions: {
      ecmaVersion: "latest",
      sourceType: "module",
      globals: NODE_GLOBALS
    },
    rules: {
      "no-undef": "error"
    }
  },
  {
    files: ["tests/initiative-flow.test.mjs"],
    languageOptions: {
      globals: {
        game: "readonly",
        foundry: "readonly"
      }
    }
  }
];
