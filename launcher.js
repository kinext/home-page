const launcher = document.querySelector('#launcher');
const launcherButton = document.querySelector('#launcher-button');
const panel = document.querySelector('#app-panel');
const time = document.querySelector('#time');
const date = document.querySelector('#date');
const dateFormat = new Intl.DateTimeFormat(undefined, {
  weekday: 'long', month: 'long', day: 'numeric',
});
const timeFormat = new Intl.DateTimeFormat(undefined, {
  hour: '2-digit', minute: '2-digit', hourCycle: 'h23',
});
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

tick();
launcher.classList.add('is-ready');
setLauncher(false);

if (location.protocol === 'file:') {
  document.querySelector('#deployments-link').href = './deployments/index.html';
}

if (typeof dashboardConfig !== 'undefined' && typeof httpUrl === 'function') {
  dashboardConfig.then((config) => {
    document.querySelectorAll('#app-list a[data-service]').forEach((link) => {
      const override = httpUrl(config?.links?.[link.dataset.service]);
      if (override) link.href = override;
    });
  });
}
