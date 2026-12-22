---
title: Forms
description: The Nyxvirali UI Framework forms system — fields, floating labels, checks and switches, validation states, password toggle and file upload.
---

The forms system styles native controls with the framework's semantic
tokens and adds three optional JavaScript behaviors: **validation**,
**password toggle** and **file upload**.

## Basic structure

Wrap each control in `xvrlui-field` with a `xvrlui-label`, the control, and
`xvrlui-help` hint text:

```html demo flow
<form class="xvrlui-form" style="max-width: 24rem" onsubmit="return false">
  <div class="xvrlui-field">
    <label class="xvrlui-label" for="ke-name"
      >Full name
      <span class="xvrlui-required" aria-hidden="true">*</span></label
    >
    <input
      class="xvrlui-input"
      id="ke-name"
      placeholder="Your name"
      autocomplete="name"
      required
    />
    <small class="xvrlui-help">Enter your preferred display name.</small>
  </div>
  <div class="xvrlui-field">
    <label class="xvrlui-label" for="ke-role">Role</label>
    <select class="xvrlui-select" id="ke-role">
      <option value="">Choose a role</option>
      <option>Developer</option>
      <option>Designer</option>
      <option>QA Engineer</option>
    </select>
  </div>
  <div class="xvrlui-field">
    <label class="xvrlui-label" for="ke-message">Message</label>
    <textarea
      class="xvrlui-textarea"
      id="ke-message"
      placeholder="Tell us a little more…"
    ></textarea>
  </div>
</form>
```

## Validation states

Add `xvrlui-field--error` to the field, `aria-invalid` to the control and
`xvrlui-error-message` for the explanation:

```html demo flow
<div class="xvrlui-field xvrlui-field--error" style="max-width: 24rem">
  <label class="xvrlui-label" for="ke-email">Email address</label>
  <input
    class="xvrlui-input"
    id="ke-email"
    type="email"
    aria-invalid="true"
    aria-describedby="ke-email-error"
    placeholder="you@example.com"
  />
  <small class="xvrlui-error-message" id="ke-email-error"
    >Please enter a valid email address.</small
  >
</div>
```

With the runtime, `data-xvrlui-validate` on the form validates on submit,
toggles the error classes and writes into `data-xvrlui-error-message`
placeholders:

```html
<form class="xvrlui-form" data-xvrlui-validate novalidate>
  <div class="xvrlui-field">
    <label class="xvrlui-label" for="ke-v-email">Email</label>
    <input class="xvrlui-input" id="ke-v-email" type="email" required />
    <p class="xvrlui-error-message" data-xvrlui-error-message hidden></p>
  </div>
  <button class="xvrlui-btn xvrlui-btn--primary" type="submit">Validate</button>
</form>
```

## Floating labels

```html demo
<div class="xvrlui-floating-field" style="max-width: 22rem">
  <input class="xvrlui-input" id="ke-company" placeholder=" " />
  <label class="xvrlui-floating-label" for="ke-company"
    >Company (optional)</label
  >
</div>
```

## Checks, radios and switches

```html demo flow
<fieldset class="xvrlui-fieldset xvrlui-stack" style="max-width: 22rem">
  <legend class="xvrlui-legend">Areas of interest</legend>
  <div class="xvrlui-check-group xvrlui-check-group--inline">
    <label class="xvrlui-check"
      ><input type="checkbox" name="interest" value="design" checked />
      Design</label
    >
    <label class="xvrlui-check"
      ><input type="checkbox" name="interest" value="development" />
      Development</label
    >
  </div>
  <div class="xvrlui-radio-group xvrlui-radio-group--inline">
    <label class="xvrlui-radio"
      ><input type="radio" name="contact" value="email" checked /> Email</label
    >
    <label class="xvrlui-radio"
      ><input type="radio" name="contact" value="phone" /> Phone</label
    >
  </div>
  <label class="xvrlui-switch">
    <input type="checkbox" name="updates" />
    <span class="xvrlui-switch__track" aria-hidden="true"></span>
    <span>Send me product updates</span>
  </label>
</fieldset>
```

## Range slider

```html demo
<div class="xvrlui-field" style="max-width: 22rem">
  <label class="xvrlui-label" for="ke-range">Experience level</label>
  <input
    class="xvrlui-range"
    id="ke-range"
    type="range"
    min="0"
    max="10"
    value="5"
  />
  <div class="xvrlui-range-meta">
    <span>Beginner</span><span>Advanced</span>
  </div>
</div>
```

## File upload

```html demo flow
<div class="xvrlui-file" style="max-width: 22rem">
  <span class="xvrlui-label">Attach a file</span>
  <input
    class="xvrlui-file__input"
    id="ke-attachment"
    type="file"
    data-xvrlui-file-input
    data-xvrlui-dropzone="#ke-attachment-drop"
    data-xvrlui-file-list="#ke-attachment-list"
    aria-describedby="ke-file-help"
  />
  <label class="xvrlui-file__trigger" for="ke-attachment">Choose file</label>
  <div class="xvrlui-file__dropzone" id="ke-attachment-drop" data-xvrlui-file-dropzone>
    <strong>Drop your file here</strong>
  </div>
  <ul class="xvrlui-file__list" id="ke-attachment-list" aria-label="Selected files"></ul>
  <small class="xvrlui-help" id="ke-file-help"
    >Choose a document from your device.</small
  >
</div>
```

With the runtime, the file controller upgrades this into a drop zone that
renders the selected or dropped files as a list of names and human-readable
sizes. There is no upload progress — the controller is display-only (no
FileReader, preview or network upload exists).

`data-xvrlui-dropzone` and `data-xvrlui-file-list` accept the target element's
id in either form — `#id` (as above) or bare `id` (`data-xvrlui-dropzone="ke-attachment-drop"`).
When the attributes are absent, the controller falls back to the closest
`.xvrlui-file` ancestor and looks up the drop zone / list inside it.

**Validation notes:** the native `accept` attribute is a **file-picker hint
only** — browsers never apply it to drag-and-drop. The framework does not
validate types or sizes by default; you can opt into lightweight client-side
guards on the input:

- `data-xvrlui-file-accept=".png,.jpg,image/*"` — comma list of extensions
  or MIME types (applied to picked *and* dropped files);
- `data-xvrlui-file-max-size="5242880"` — maximum size in bytes.

Files rejected by these guards are skipped and reported in the list. These
are UX affordances only — always validate uploads on the server.

## Password toggle

```html demo
<div class="xvrlui-field" style="max-width: 22rem">
  <label class="xvrlui-label" for="ke-password">Password</label>
  <div class="xvrlui-input-group">
    <input
      class="xvrlui-input"
      id="ke-password"
      type="password"
      minlength="8"
    />
    <button
      class="xvrlui-btn"
      type="button"
      data-xvrlui-password-toggle="ke-password"
    >
      Show
    </button>
  </div>
</div>
```

`xvrlui-input-group` joins a control with buttons or `xvrlui-input-addon`
segments; `xvrlui-form-actions` (with `--end` / `--between` variants) aligns
the submit row.

## Accessibility notes

- Labels bind via `for`/`id`; required fields use `xvrlui-required` marks
  _and_ the native `required` attribute.
- Error messages connect through `aria-describedby`; the validation
  controller sets `aria-invalid` automatically.
- Switches expose a real checkbox input — semantics stay native.
- Form markup follows the WCAG 2.2 A/AA patterns (labels, describedby
  wiring, native semantics); verify with axe-core in your own environment.
