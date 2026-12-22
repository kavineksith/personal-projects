export function setupProjectDragDrop(treeEl, onReorder) {
  if (typeof Sortable === 'undefined') { console.warn('SortableJS not loaded — drag & drop disabled'); return null; }
  return new Sortable(treeEl, {
    animation: 150,
    handle: '.drag-handle',
    ghostClass: 'sortable-ghost',
    onEnd: () => {
      const ids = [...treeEl.querySelectorAll('[data-project-id]')].map(el => Number(el.dataset.projectId));
      onReorder(ids);
    }
  });
}
