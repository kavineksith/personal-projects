---
title: Forms
description: Form controls, floating labels, input groups, tag inputs, password fields, validation states and the dropzone.
---

The forms layer styles every native control with the framework's tokens.
Nothing replaces `<input>` — autofill, password managers and screen readers
keep working.

## Basic structure

Wrap controls in `field` with a `form-label`:

```html demo flow
<form class="stack" style="max-width: 24rem" onsubmit="return false">
  <div class="field">
    <label class="form-label" for="ve-name">Name</label>
    <input class="form-control" id="ve-name" type="text" placeholder="Jane Doe" required>
  </div>
  <div class="field">
    <label class="form-label" for="ve-email">Email</label>
    <input class="form-control" id="ve-email" type="email" placeholder="jane@example.com">
    <div class="form-text">We'll never share your email.</div>
  </div>
  <div class="field">
    <label class="form-label" for="ve-plan">Plan</label>
    <select class="form-select" id="ve-plan">
      <option value="">Choose…</option><option>Free</option><option>Pro</option><option>Enterprise</option>
    </select>
  </div>
</form>
```

## Floating labels

```html demo
<div class="field" style="max-width: 22rem">
  <div class="form-floating">
    <input class="form-control" id="ve-float" type="text" placeholder=" ">
    <label class="form-label" for="ve-float">Display name</label>
  </div>
</div>
```

## Input groups and tag input

```html demo flow
<div class="field" style="max-width: 24rem">
  <label class="form-label" for="ve-domain">Domain</label>
  <div class="input-group">
    <span class="input-group-text">https://</span>
    <input class="form-control" id="ve-domain" type="text" placeholder="your-domain" aria-label="Your domain">
    <button class="btn btn-secondary" type="button">Check</button>
  </div>
</div>
<div class="field" style="max-width: 24rem">
  <label class="form-label">Tag input</label>
  <div class="tag-input"><input type="text" placeholder="Add tag…" aria-label="Add tag"></div>
</div>
```

## Checks, switches and range

```html demo flow
<div class="stack" style="max-width: 22rem">
  <label class="form-check"><input class="form-check-input" type="checkbox" checked> Subscribe</label>
  <label class="form-check"><input class="form-check-input" type="radio" name="ve-r" checked> Monthly</label>
  <label class="form-check"><input class="form-check-input" type="radio" name="ve-r"> Yearly</label>
  <label class="switch"><input type="checkbox" checked><i></i><span>Auto-renew</span></label>
  <div class="field">
    <label class="form-label" for="ve-range">Range slider</label>
    <input class="form-range" id="ve-range" type="range" min="0" max="100" value="50">
  </div>
</div>
```

## Validation states

```html demo flow
<div class="field" style="max-width: 24rem">
  <label class="form-label" for="ve-coupon">Coupon code</label>
  <input class="form-control is-invalid" id="ve-coupon" type="text" value="NYXVIRALI-2023" aria-invalid="true" aria-describedby="ve-coupon-error">
  <div class="invalid-feedback" id="ve-coupon-error">This coupon has expired.</div>
</div>
```

`is-valid` + `valid-feedback` render the success state; adding
`was-validated` to the form enables Bootstrap-style grouped feedback.

## Password field and dropzone **JS**

```html demo flow
<div class="field password-field" style="max-width: 22rem">
  <label class="form-label" for="ve-pw">Password</label>
  <input class="form-control" id="ve-pw" type="password" placeholder="••••••••">
  <button class="password-toggle" type="button" aria-label="Toggle password">👁</button>
  <div class="password-strength"><div class="bar"></div></div>
</div>
<div class="dropzone" data-nyxdf-dropzone style="max-width: 22rem">
  <input type="file" id="ve-dz" aria-label="Attach files">
  <div class="dz-icon">📁</div>
  <div class="dz-name">Drop file or click to upload</div>
  <div class="dz-info">Max 10MB</div>
  <div class="dz-bar"><i></i></div>
  <div class="dz-thumb"><img alt=""></div>
  <button class="dz-remove" type="button" aria-label="Remove">✕</button>
</div>
```

With the runtime: the password toggle switches visibility and scores
strength into `.password-strength .bar`; the dropzone handles drag-drop,
progress and thumbnail previews.

## Auto-resizing textarea **JS**

```html demo
<div class="field" style="max-width: 22rem">
  <label class="form-label" for="ve-notes">Auto-resizing textarea</label>
  <textarea id="ve-notes" class="form-control form-control-auto-resize" rows="2" placeholder="Keep typing — this grows automatically…"></textarea>
</div>
```
