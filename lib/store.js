import { DEFAULTS, SOURCES } from './sources.js';

export async function load(...keys) {
  const all = await chrome.storage.local.get(keys.length ? keys : ['settings', 'items', 'marks', 'state']);
  return {
    settings: { ...structuredClone(DEFAULTS), ...(all.settings || {}) },
    items: all.items || {},
    marks: all.marks || {},
    state: { sources: {}, lastRun: 0, lastOpened: 0, prevOpened: 0, firstDone: false, running: 0, ...(all.state || {}) }
  };
}
export const save = patch => chrome.storage.local.set(patch);

// One at a time, because several sources report progress at once.
let queue = Promise.resolve();
export const patchState = patch => (queue = queue.then(async () => {
  const { state } = await chrome.storage.local.get('state');
  await save({ state: { sources: {}, ...(state || {}), ...patch } });
}));
export const allSources = settings => [...SOURCES, ...settings.mySources.map(s => ({ trust: 'page', mine: true, ...s }))];
export const activeSources = settings => allSources(settings).filter(s => !settings.off.includes(s.id));
