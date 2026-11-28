import { updateInitiative } from './combat.js';

export function chatEventHandler() {
  // Delegated on document so it covers the chat log, its popout and chat notifications.
  document.addEventListener('click', (event) => {
    const target = event.target.closest('.initiative-tracker-add');
    if (target) _onAddToInitiativeTracker(event, target);
  });
}

function _onAddToInitiativeTracker(event, target) {
  event.stopPropagation();
  event.preventDefault();

  const dataset = target.dataset;

  updateInitiative(dataset.actor, dataset.raise);
}
