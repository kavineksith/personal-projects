// Standalone PurgeCSS config (for consumers running `npx purgecss` directly).
// KEEP THE SAFELIST IN SYNC with nyxvirali.config.mjs — that file drives
// `scripts/purge-css.mjs` (the in-repo pipeline), while this one is the
// standalone entry point. Both must keep:
//   - responsive utilities (`xvrl-sm-*` … `xvrl-2xl-*`), which appear in
//     markup but are also composed by the runtime;
//   - interaction/logical-state variants (`hover:`, `focus:`, …), which a
//     content scan alone can never see.
module.exports = {
  content: ["./demo/**/*.{html,js}", "./js/*.js", "./tests/fixtures/*.html"],
  defaultExtractor: (content) => content.match(/[A-Za-z0-9_:/@.%+-]+/g) || [],
  safelist: {
    standard: [
      /^xvrl-(?:is-|has-)/, /^(?:is|has)-/,
      /^xvrl-(?:toast|modal|offcanvas|dropdown|combobox|tabs|navbar|carousel|tree|accordion|spinner|skeleton|placeholder)(?:__|--|-)/,
      /^xvrl-visually-hidden$/,
      /^xvrl-(?:sm|md|lg|xl|2xl)-/,
      /^(?:hover|focus|active|rtl|ltr|motion-reduce|print):/,
    ],
  },
};
