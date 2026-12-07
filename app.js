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
const serviceOrigin = 'https://ksjves.com';
const deploymentPage = location.protocol === 'file:' ? './deployments/index.html' : './deployments/';

const launcher = document.querySelector('#launcher');
const launcherButton = document.querySelector('#launcher-button');
const panel = document.querySelector('#app-panel');
const list = document.querySelector('#app-list');
const arrGroup = document.querySelector('#arr-group');
const arrList = document.querySelector('#arr-list');
const time = document.querySelector('#time');
const date = document.querySelector('#date');
const dateFormat = new Intl.DateTimeFormat(undefined, {
  weekday: 'long', month: 'long', day: 'numeric',
});
const timeFormat = new Intl.DateTimeFormat(undefined, {
  hour: '2-digit', minute: '2-digit', hourCycle: 'h23',
});
let links = {};
let pinned = false;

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

function serviceHref(id) {
  return httpUrl(links[id]) || `${serviceOrigin}/${id}`;
}

function appRow([id, name, description, color]) {
  const row = document.createElement('li');
  const control = document.createElement('a');
  control.className = 'app';
  control.style.setProperty('--app-color', color);
  control.innerHTML = `<span class="app__icon"><svg><use href="#${id}"/></svg></span>
    <span class="app__copy"><strong>${name}</strong><small>${description}</small></span>
    <span class="app__action" aria-hidden="true"><svg><use href="#${id === 'deployments' ? 'chevron' : 'external'}"/></svg></span>`;
  control.href = id === 'deployments' ? deploymentPage : serviceHref(id);
  if (id !== 'deployments') {
    control.dataset.service = id;
    control.target = '_blank';
    control.rel = 'noopener noreferrer';
  }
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

launcher.addEventListener('pointerenter', (event) => {
  if (event.pointerType === 'mouse') setLauncher(true);
});
launcher.addEventListener('pointerleave', (event) => {
  if (event.pointerType === 'mouse' && !pinned && !launcher.contains(document.activeElement)) {
    setLauncher(false);
  }
});
launcher.addEventListener('focusout', (event) => {
  if (!pinned && !launcher.contains(event.relatedTarget) && !launcher.matches(':hover')) {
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
document.addEventListener('pointerdown', (event) => {
  if (!launcher.contains(event.target)) closeLauncher();
});
document.addEventListener('keydown', (event) => {
  if (event.key === 'Escape' && launcherButton.getAttribute('aria-expanded') === 'true') {
    closeLauncher(launcher.contains(document.activeElement));
  }
});

renderApps();
tick();

dashboardConfig.then((config) => {
  links = config?.links ?? {};
  document.querySelectorAll('#app-list a[data-service]').forEach((link) => {
    link.href = serviceHref(link.dataset.service);
  });
});
