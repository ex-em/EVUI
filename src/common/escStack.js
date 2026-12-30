// Shared stack for Escape key handlers so only the topmost overlay handles Esc.
// Windows keep their own z-index ordering; this stack only checks whether a
// message/notification/messageBox is open above them.
const entries = [];

const onKeydown = (event) => {
  if (event.code !== 'Escape' && event.keyCode !== 27) return;

  const topEntry = [...entries]
    .reverse()
    .find((entry) => !entry.isActive || entry.isActive());

  if (topEntry) {
    topEntry.onEscape(event);
  }
};

export const registerEscEntry = (entry) => {
  if (entries.length === 0) {
    document.addEventListener('keydown', onKeydown);
  }
  entries.push(entry);
};

export const unregisterEscEntry = (entry) => {
  const index = entries.indexOf(entry);
  if (index > -1) {
    entries.splice(index, 1);
  }
  if (entries.length === 0) {
    document.removeEventListener('keydown', onKeydown);
  }
};

export const hasActiveEscEntry = () =>
  entries.some((entry) => !entry.isActive || entry.isActive());
