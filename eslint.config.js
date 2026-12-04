import pluginVue from "eslint-plugin-vue";
import js from "@eslint/js";
import {
  defineConfigWithVueTs,
  vueTsConfigs,
} from "@vue/eslint-config-typescript";
import prettier from "@vue/eslint-config-prettier";

export default defineConfigWithVueTs(
  { files: ["**/*.{vue,js,jsx,cjs,mjs,ts,tsx,cts,mts}"] },
  { ignores: ["**/dist/**", "**/dist-ssr/**", "**/coverage/**"] },
  pluginVue.configs["flat/essential"],
  js.configs.recommended,
  vueTsConfigs.base,
  vueTsConfigs.eslintRecommended,
  {
    files: ["**/*.{ts,cts,mts,tsx,vue}"],
    rules: {
      "no-unused-vars": "off",
      "no-undef": "off",
      "@typescript-eslint/no-unused-vars": "warn",
    },
  },
  {
    files: ["**/*.cjs", "tailwind.config.js"],
    languageOptions: { sourceType: "commonjs" },
  },
  prettier,
);
