document.querySelectorAll('[data-search-reopen]').forEach(el => el.removeAttribute('hidden'));
document.querySelectorAll('button[data-diagram-open]').forEach(el => el.removeAttribute('hidden'));
document.addEventListener('click', async e => {
  const action = e.target.closest('[data-diagram-open]');
  if (!action || e.button !== 0 || e.ctrlKey || e.metaKey || e.altKey || e.shiftKey) return;
  e.preventDefault();
  try {
    const { openDiagram } = await import('../../scripts/diagramReader');
    await openDiagram(action);
  } catch {
    if (action instanceof HTMLAnchorElement) location.assign(action.href);
  }
});
