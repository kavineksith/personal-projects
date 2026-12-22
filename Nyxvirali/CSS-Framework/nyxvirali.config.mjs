/**
 * Content sources for `npm run build:jit`.
 * Add every template/source directory that can contain Nyxvirali class names.
 * Runtime-generated class names should be included in safelist below.
 */
export default {
  content: ["./demo", "./js", "./tests/fixtures", "./scss/nyxvirali.jit.scss"],
  extensions: [".html", ".htm", ".js", ".mjs", ".ts", ".jsx", ".tsx", ".vue", ".svelte", ".php", ".md", ".mdx"],
  ignore: ["node_modules", ".git", "dist", "coverage", ".next", "build"],
  // Literal classes assembled dynamically at runtime belong here. Regex safelists
  // are supported by the PurgeCSS path, while JIT compilation uses exact names.
  jitSafelist: [],
  safelist: [
    /^xvrl-(?:is-|has-)/, /^(?:is|has)-/,
    /^xvrl-(?:toast|modal|offcanvas|dropdown|combobox|tabs|navbar|carousel|tree|accordion|spinner|skeleton|placeholder)(?:__|--|-)/,
    /^xvrl-visually-hidden$/,
    /^xvrl-(?:sm|md|lg|xl|2xl)-/,
    /^(?:hover|focus|active|rtl|ltr|motion-reduce|print):/,
  ],
};
