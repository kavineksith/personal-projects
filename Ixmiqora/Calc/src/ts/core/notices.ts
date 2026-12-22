// src/ts/core/notices.ts
// Third-party software inventory — the single source of truth
// rendered by Settings → About and mirrored in THIRD_PARTY_NOTICES.md.
//
// Kept-in-sync guarantees (enforced by tests/app/notices.test.ts):
//   1. Every runtime library in vendor/ appears in the "shipped" group with an
//      exact version, SPDX id, https URL and license file name.
//   2. Build tools are listed as NOT shipped.
//   3. The stack switch from v1.x is stated honestly (React/Next/Prisma are
//      gone; jQuery/SASS/Bootstrap Icons/sql.js are in).

export interface ThirdPartyEntry {
  name: string;
  version: string;
  license: string;
  url: string;
  note: string;
  /** vendored file (relative to the project root) that proves the license. */
  licenseFile?: string;
}

export interface ThirdPartyGroup {
  id: string;
  label: string;
  description: string;
  shipped: boolean;
  entries: ThirdPartyEntry[];
}

export const APP_NAME = "Ixmiqora";
export const APP_VERSION = "2.3.5";

/** Ixmiqora's own license. */
export const IXMIQORA_LICENSE = {
  name: "MIT License",
  spdx: "MIT",
  url: "https://opensource.org/license/mit",
  copyrightLine: "Copyright (c) 2026 Kavin Eksith",
  summary:
    "Ixmiqora is free software, released under the MIT License. You may use, copy, modify and redistribute it, provided the copyright notice is preserved.",
  fullText: `MIT License

Copyright (c) 2026 Kavin Eksith

Permission is hereby granted, free of charge, to any person obtaining a copy
of this software and associated documentation files (the "Software"), to deal
in the Software without restriction, including without limitation the rights
to use, copy, modify, merge, publish, distribute, sublicense, and/or sell
copies of the Software, and to permit persons to whom the Software is
furnished to do so, subject to the following conditions:

The above copyright notice and this permission notice shall be included in all
copies or substantial portions of the Software.

THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR
IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY,
FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE
AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER
LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM,
OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE
SOFTWARE.`,
} as const;

export const NOTICES_DISCLAIMER =
  "Ixmiqora bundles the open-source components listed below from its offline vendor folder. " +
  "They are provided by their respective projects under their own licenses. Ixmiqora's authors do " +
  "not own, endorse, guarantee or warrant any of them — for questions, bugs, " +
  "security issues or license texts, contact the upstream projects via the " +
  "linked websites. The complete inventory, including the full legal text and " +
  "the list of components that do NOT ship, is in THIRD_PARTY_NOTICES.md.";

/** Components users often ask about that are NOT part of Ixmiqora v2.0. */
export const NOT_USED_LIST: { name: string; instead: string }[] = [
  { name: "Electron", instead: "A static PWA — your browser is the runtime" },
  { name: "React / React DOM", instead: "jQuery 3 (vendored) — no virtual DOM" },
  { name: "Next.js / any Node.js server", instead: "Fully static files + a service worker" },
  { name: "Prisma ORM", instead: "sql.js (SQLite compiled to WebAssembly, client-side)" },
  { name: "Zod", instead: "A custom schema-validating layer (src/ts/core/validation.ts)" },
  { name: "Tailwind CSS", instead: "Custom SASS compiled by Dart Sass" },
  { name: "Radix UI / shadcn", instead: "Hand-built accessible components in jQuery" },
  { name: "Lucide icons", instead: "Bootstrap Icons (vendored with its font files)" },
  { name: "sonner", instead: "Ixmiqora's own toast system (animate.css transitions)" },
  { name: "Google Fonts / webfont CDNs", instead: "Your operating system's font stack" },
  { name: "Google Analytics / any tracker", instead: "Nothing — zero telemetry by design" },
];

export const THIRD_PARTY_GROUPS: ThirdPartyGroup[] = [
  {
    id: "app",
    label: "Runtime libraries (vendored, offline)",
    description:
      "Served from Ixmiqora's vendor/ folder — the app makes zero network requests. " +
      "Their code executes on your machine when you use the calculator.",
    shipped: true,
    entries: [
      {
        name: "jQuery",
        version: "3.7.1",
        license: "MIT",
        url: "https://jquery.com",
        note: "DOM traversal, events and the UI layer",
        licenseFile: "vendor/jquery/LICENSE.txt",
      },
      {
        name: "Bootstrap Icons",
        version: "1.13.2",
        license: "MIT",
        url: "https://icons.getbootstrap.com",
        note: "Icon set (WOFF2/WOFF fonts shipped locally)",
        licenseFile: "vendor/bootstrap-icons/LICENSE",
      },
      {
        name: "sql.js",
        version: "1.17.0",
        license: "MIT",
        url: "https://sql.js.org",
        note: "SQLite compiled to WebAssembly — the local database engine",
        licenseFile: "vendor/sql.js/LICENSE",
      },
      {
        name: "SQLite (inside sql.js)",
        version: "3.x (WASM build)",
        license: "Public Domain",
        url: "https://www.sqlite.org",
        note: "The embedded relational database (public domain)",
      },
      {
        name: "animate.css",
        version: "4.1.1",
        license: "MIT",
        url: "https://animate.style",
        note: "Entrance/exit animations for panels, dialogs and toasts",
        licenseFile: "vendor/animate-css/LICENSE",
      },
      {
        name: "anime.js",
        version: "3.2.2",
        license: "MIT",
        url: "https://animejs.com",
        note: "Result-pop and keypad transition animations",
        licenseFile: "vendor/anime-js/LICENSE.md",
      },
      {
        name: "decimal.js",
        version: "10.6.0",
        license: "MIT",
        url: "https://github.com/MikeMcl/decimal.js",
        note: "Arbitrary-precision arithmetic (compiled into the app bundle)",
        licenseFile: "vendor/decimal-js/LICENSE.md",
      },
    ],
  },
  {
    id: "build",
    label: "Build, test & development tools (NOT shipped)",
    description:
      "Used to compile and verify Ixmiqora. None of these are present in the " +
      "published app or execute on your machine at runtime.",
    shipped: false,
    entries: [
      {
        name: "TypeScript",
        version: "5.x",
        license: "Apache-2.0",
        url: "https://www.typescriptlang.org",
        note: "Type checking for engine + app sources (erased at build)",
      },
      {
        name: "esbuild",
        version: "0.28.x",
        license: "MIT",
        url: "https://esbuild.github.io",
        note: "JavaScript/TypeScript bundler + minifier",
      },
      {
        name: "Dart Sass (npm sass)",
        version: "1.x",
        license: "MIT",
        url: "https://sass-lang.com",
        note: "SASS → CSS compiler (styles are compiled away at build time)",
      },
      {
        name: "Vitest",
        version: "5.x",
        license: "MIT",
        url: "https://vitest.dev",
        note: "Unit/regression test runner",
      },
      {
        name: "@types/jquery",
        version: "3.5.x",
        license: "MIT",
        url: "https://github.com/DefinitelyTyped/DefinitelyTyped",
        note: "TypeScript types for jQuery — compile-time only",
      },
    ],
  },
];

/** Browser/platform components the app relies on at runtime (user's machine). */
export const SYSTEM_COMPONENTS = [
  { name: "Your web browser", detail: "any modern browser renders the UI and runs the PWA — no server involved" },
  { name: "WebAssembly", detail: "executes the sql.js/SQLite database engine fully client-side" },
  { name: "IndexedDB", detail: "persists the SQLite database file on your device (localStorage as fallback)" },
  { name: "Cache Storage + service worker", detail: "make the app installable and usable offline" },
  { name: "Your operating system's fonts", detail: "the UI uses the system font stack; no fonts are fetched" },
] as const;

/** Project documents linked from Settings → About. */
export const PROJECT_DOCS: { label: string; file: string; description: string }[] = [
  { label: "Third-Party Notices", file: "THIRD_PARTY_NOTICES.md", description: "Bundled libraries, licenses and upstream links" },
  { label: "Accessibility", file: "ACCESSIBILITY.md", description: "Accessibility implementation notes" },
  { label: "Security", file: "SECURITY.md", description: "Technical security information" },
  { label: "License (MIT)", file: "LICENSE", description: "Project license" },
];
