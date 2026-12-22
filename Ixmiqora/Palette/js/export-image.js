export async function exportPaletteAsPNG(element, filename = 'palette.png', toast) {
  const report = msg => { if (typeof toast === 'function') toast(msg); else { console.warn('PNG export:', msg); alert(msg); } };
  if (typeof html2canvas === 'undefined') {
    report('PNG export is unavailable — the vendored html2canvas library is missing or was blocked. Try reloading; if it persists, the install is broken.');
    return;
  }
  if (!element) { console.warn('exportPaletteAsPNG: no target element'); return; }
  let canvas;
  try {
    // useCORS removed (no <img> in the target is ever cross-origin under the CSP), allowTaint:false
    canvas = await html2canvas(element, {
      backgroundColor: getComputedStyle(document.documentElement).getPropertyValue('--c-bg').trim() || '#0f172a',
      scale: 2, allowTaint: false, logging: false
    });
  } catch (e) { console.error('PNG export failed', e); report('PNG export failed: ' + (e?.message || e)); return; }
  canvas.toBlob(blob => {
    if (!blob) { report('PNG export failed: the canvas could not be converted (possibly a cross-origin image).'); return; }
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url; a.download = filename; a.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }, 'image/png');
}
