import { NyxUI } from '../core/nyxui.js';

/** Optional adapter. Call installJQueryAdapter(jQuery) after loading jQuery. */
export function installJQueryAdapter($) {
  if (!$?.fn) throw new TypeError('A jQuery-compatible object is required.');
  if ($.fn.nyxUI) return $;
  $.fn.nyxUI = function nyxuiUI(action = 'init') {
    return this.each(function eachNyxElement() {
      if (action === 'destroy') NyxUI.destroy(this);
      else NyxUI.init(this);
    });
  };
  return $;
}
