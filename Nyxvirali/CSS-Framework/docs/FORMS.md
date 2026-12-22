---
title: Forms
description: Text inputs, selects, textareas, checks, radios, file inputs, input groups and floating labels — plus validation states that meet contrast requirements in both themes.
---

The forms layer styles every native control with the same token system as
the components. Controls are 100% native elements — the framework never
replaces `<input>` with divs, so autofill, password managers, mobile
keyboards and screen readers all keep working.

## Basic structure

Wrap each control in `xvrl-form-group` with a `xvrl-label`, the control, and
optional `xvrl-hint` help text:

```html demo flow
<form class="xvrl-stack" style="max-width: 24rem" onsubmit="return false">
  <div class="xvrl-form-group">
    <label class="xvrl-label" for="nx-name">Full name</label>
    <input class="xvrl-input" id="nx-name" placeholder="Ada Lovelace" />
    <span class="xvrl-hint">As it appears on the badge.</span>
  </div>
  <div class="xvrl-form-group">
    <label class="xvrl-label" for="nx-role">Role</label>
    <select class="xvrl-select" id="nx-role">
      <option>Engineer</option>
      <option>Designer</option>
      <option>Manager</option>
    </select>
  </div>
  <div class="xvrl-form-group">
    <label class="xvrl-label" for="nx-notes">Notes</label>
    <textarea
      class="xvrl-textarea"
      id="nx-notes"
      placeholder="Anything else?"
    ></textarea>
  </div>
  <button class="xvrl-btn" type="submit">Submit</button>
</form>
```

## Validation states

Add `is-invalid` (or `is-valid`) to the control and pair it with
`xvrl-invalid-feedback` text. Wire the semantics with `aria-invalid` and
`aria-describedby` so screen readers announce the error:

```html demo flow
<form style="max-width: 24rem" onsubmit="return false">
  <div class="xvrl-form-group">
    <label class="xvrl-label" for="nx-email">Email</label>
    <input
      class="xvrl-input is-invalid"
      id="nx-email"
      type="email"
      value="not-an-email"
      aria-invalid="true"
      aria-describedby="nx-email-error"
    />
    <span class="xvrl-invalid-feedback" id="nx-email-error"
      >Enter a valid email address.</span
    >
  </div>
</form>
```

For whole-form validation feedback, add `xvrl-was-validated` to the `<form>`
and mark every control with `is-valid`/`is-invalid` — the pattern mirrors
Bootstrap's validated form, with `xvrl-form-text` available for neutral
sub-text.

## Input groups

Attach addons and buttons to inputs with `xvrl-input-group`:

```html demo
<div class="xvrl-input-group" style="max-width: 22rem">
  <span class="xvrl-input-group__addon" dir="ltr">https://</span>
  <input class="xvrl-input" placeholder="example.com" aria-label="Domain" />
  <button class="xvrl-btn" type="button">Check</button>
</div>
```

Sizes: `xvrl-input-group--sm` / `--lg` (and matching `xvrl-input--sm` / `--lg`).

## Floating labels

A label that floats up when the control has content — pair a `xvrl-floating`
wrapper, an input with `placeholder=" "` and the label:

```html demo
<div class="xvrl-floating" style="max-width: 22rem">
  <input class="xvrl-input" id="nx-float" placeholder=" " />
  <label class="xvrl-label" for="nx-float">Floating label</label>
</div>
```

## Checks, radios and files

```html demo flow
<div class="xvrl-stack" style="max-width: 22rem">
  <label class="xvrl-cluster" style="justify-content: flex-start"
    ><input type="checkbox" class="xvrl-check" checked /> Subscribe to the
    newsletter</label
  >
  <label class="xvrl-cluster" style="justify-content: flex-start"
    ><input type="radio" class="xvrl-radio" name="nx-radio" checked />
    One</label
  >
  <label class="xvrl-cluster" style="justify-content: flex-start"
    ><input type="radio" class="xvrl-radio" name="nx-radio" /> Two</label
  >
  <input type="file" class="xvrl-file" aria-label="Attachment" />
</div>
```

## Accessibility notes

- Every control has a visible `<label class="xvrl-label">` bound with `for`/`id`.
- Help text uses `xvrl-hint` and is referenced via `aria-describedby`.
- Error text uses `xvrl-invalid-feedback` with `aria-live`-friendly placement.
- Focus rings use the `--xvrl-focus` token — ≥ 3:1 contrast in both themes.
- Control heights hit the 44px touch-target guidance on mobile viewports.

See the [JavaScript page](JAVASCRIPT.md) for the optional form enhancements
(datepicker, combobox) and the [plugins](GETTING-STARTED.md) page for the
forms plugin package.
