const primaryServices = [
  ['nas', 'NAS', 'Network storage', '#62b4ff'],
  ['jellyfin', 'Jellyfin', 'Media library', '#bca3ff'],
];
const arrServices = [
  ['radarr', 'Radarr', 'Movies', '#ffd67c'],
  ['sonarr', 'Sonarr', 'TV series', '#81def2'],
  ['qbittorrent', 'qBittorrent', 'Downloads', '#8bd5ff'],
  ['jellyseerr', 'Jellyseerr', 'Media requests', '#c5b5ff'],
];
const otherServices = [
  ['prowlarr', 'Prowlarr', 'Indexers', '#ffbc93'],
  ['stalwart', 'Stalwart', 'Mail server', '#aabaff'],
  ['deployments', 'Deployments', 'Manage services', '#85e4cf'],
];
const services = [...primaryServices, ...arrServices, ...otherServices];
const serviceOrigin = 'https://ksjves.com';
const storageKey = 'myhomelab:service-links';
const launcher = document.querySelector('#launcher');
const launcherButton = document.querySelector('#launcher-button');
const panel = document.querySelector('#app-panel');
const list = document.querySelector('#app-list');
const arrGroup = document.querySelector('#arr-group');
const arrList = document.querySelector('#arr-list');
const dialog = document.querySelector('#settings-dialog');
const form = document.querySelector('#settings-form');
const fields = document.querySelector('#settings-fields');
const formError = document.querySelector('#form-error');
const time = document.querySelector('#time');
const date = document.querySelector('#date');
const dateFormat = new Intl.DateTimeFormat(undefined, {
  weekday: 'long', month: 'long', day: 'numeric',
});
const timeFormat = new Intl.DateTimeFormat(undefined, {
  hour: '2-digit', minute: '2-digit', hourCycle: 'h23',
});
let links = readLinks();
let pinned = false;
let previousFocus;

function tick() {
  const now = new Date();
  time.textContent = timeFormat.format(now);
  time.dateTime = now.toISOString();
  date.textContent = dateFormat.format(now);
  date.dateTime = [
    now.getFullYear(), String(now.getMonth() + 1).padStart(2, '0'),
    String(now.getDate()).padStart(2, '0'),
  ].join('-');
  window.setTimeout(tick, 60000 - now.getTime() % 60000);
}

function readLinks() {
  try {
    return JSON.parse(localStorage.getItem(storageKey)) ?? {};
  } catch {
    return {};
  }
}

function serviceUrl(value) {
  if (!value) return '';
  try {
    const url = new URL(value);
    if (['http:', 'https:'].includes(url.protocol) && !url.username && !url.password) {
      return url.href;
    }
  } catch {
    return '';
  }
  return '';
}

function appRow([id, name, description, color]) {
  const row = document.createElement('li');
  const control = document.createElement('a');
  control.className = 'app';
  control.style.setProperty('--app-color', color);
  control.innerHTML = `<span class="app__icon"><svg><use href="#${id}"/></svg></span>
    <span class="app__copy"><strong>${name}</strong><small>${description}</small></span>
    <span class="app__action" aria-hidden="true"><svg><use href="#external"/></svg></span>`;
  control.href = serviceUrl(links[id]) || `${serviceOrigin}/${id}`;
  control.target = '_blank';
  control.rel = 'noopener noreferrer';
  row.append(control);
  return row;
}

function renderApps() {
  arrList.replaceChildren(...arrServices.map(appRow));
  list.replaceChildren(...primaryServices.map(appRow), arrGroup, ...otherServices.map(appRow));
}

function setLauncher(open) {
  launcher.classList.toggle('is-open', open);
  launcherButton.setAttribute('aria-expanded', String(open));
  panel.inert = !open;
}

function closeLauncher(focusToggle = false) {
  pinned = false;
  if (focusToggle) launcherButton.focus();
  setLauncher(false);
}

function openSettings() {
  previousFocus = document.activeElement;
  formError.textContent = '';
  fields.replaceChildren(...services.map(([id, name]) => {
    const label = document.createElement('label');
    label.textContent = name;
    const input = document.createElement('input');
    input.type = 'url';
    input.name = id;
    input.value = serviceUrl(links[id]);
    input.placeholder = `${serviceOrigin}/${id}`;
    input.autocomplete = 'off';
    input.spellcheck = false;
    label.append(input);
    return label;
  }));
  dialog.showModal();
}

launcher.addEventListener('pointerenter', (event) => {
  if (event.pointerType === 'mouse' && !dialog.open) setLauncher(true);
});
launcher.addEventListener('pointerleave', (event) => {
  if (event.pointerType === 'mouse' && !pinned && !launcher.contains(document.activeElement)) {
    setLauncher(false);
  }
});
launcher.addEventListener('focusout', (event) => {
  if (!pinned && !launcher.contains(event.relatedTarget) && !launcher.matches(':hover') && !dialog.open) {
    setLauncher(false);
  }
});
launcherButton.addEventListener('click', () => {
  const wasOpen = launcherButton.getAttribute('aria-expanded') === 'true';
  if (pinned || (wasOpen && !launcher.matches(':hover'))) {
    closeLauncher();
  } else {
    pinned = true;
    setLauncher(true);
  }
});
document.querySelector('#launcher-close').addEventListener('click', () => closeLauncher(true));
document.querySelector('#settings-button').addEventListener('click', () => openSettings());
document.querySelector('#panel-settings').addEventListener('click', () => openSettings());
document.querySelector('#cancel-settings').addEventListener('click', () => dialog.close());
document.addEventListener('pointerdown', (event) => {
  if (!dialog.open && !launcher.contains(event.target)) closeLauncher();
});
document.addEventListener('keydown', (event) => {
  if (event.key === 'Escape' && !dialog.open && launcherButton.getAttribute('aria-expanded') === 'true') {
    closeLauncher(launcher.contains(document.activeElement));
  }
});
dialog.addEventListener('close', () => {
  if (previousFocus?.isConnected) {
    previousFocus.focus();
  } else {
    launcherButton.focus();
  }
  if (!pinned && !launcher.contains(document.activeElement) && !launcher.matches(':hover')) {
    setLauncher(false);
  }
});
form.addEventListener('input', () => { formError.textContent = ''; });
form.addEventListener('submit', (event) => {
  event.preventDefault();
  const nextLinks = {};
  for (const [id, name] of services) {
    const input = form.elements.namedItem(id);
    const value = input.value.trim();
    if (!value) continue;
    const url = serviceUrl(value);
    if (!url) {
      formError.textContent = `Enter an HTTP or HTTPS link for ${name}, without login credentials.`;
      input.focus();
      return;
    }
    nextLinks[id] = url;
  }
  try {
    localStorage.setItem(storageKey, JSON.stringify(nextLinks));
  } catch {
    formError.textContent = 'This browser could not save your links.';
    return;
  }
  links = nextLinks;
  renderApps();
  dialog.close();
});

renderApps();
tick();
