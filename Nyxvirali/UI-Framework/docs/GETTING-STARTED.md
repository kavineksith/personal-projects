---
title: Getting started
description: Download and use Nyxvirali UI Framework from the local project files.
---

# Getting started

## 1. Download the repository

Download the [personal-projects ZIP archive](https://github.com/kavineksith/personal-projects/archive/refs/heads/main.zip) and extract it. Open the `Nyxvirali/UI-Framework/` directory inside the extracted `personal-projects/` folder.

## 2. Link the included compiled files

Add the local stylesheet to your HTML:

```html
<link rel="stylesheet" href="./dist/css/nyxui.min.css">
```

```html
<script type="module">
  import { NyxUI } from "./src/js/nyxui.js";
  NyxUI.init();
</script>
```

The paths above are relative to the root of this project directory. Keep the original folder structure so CSS, JavaScript, fonts, images, and other local assets resolve correctly.

## 3. Optional source customization

The repository includes both source files and prebuilt outputs. You can use the compiled files immediately. If you edit the source and want to rebuild, use the project scripts and the development tools listed in `package.json`; this is optional and not required for normal use.

Sass entry point: `./src/scss/nyxui`.

## Project structure

```text
Nyxvirali/UI-Framework/
├── src/scss/   Sass source
├── src/js/     local JavaScript modules
├── dist/       compiled CSS and bundled JS
├── assets/     local project assets
├── tests/      automated tests
└── docs/       technical documentation
```

## Local-use notes

- Use the files included in the repository.
- Do not replace local CSS, JavaScript, fonts, or icons with remote URLs.
- Keep the original relative paths intact.
- Open `demo/index.html` to inspect the components when the project contains a demo directory.
