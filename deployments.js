const deploymentTitle = document.querySelector('#deployment-title');
const deploymentDescription = document.querySelector('#deployment-description');
const deploymentStatus = document.querySelector('#deployment-status');
const deploymentList = document.querySelector('#deployment-list');

dashboardConfig.then((config) => {
  if (!config) {
    deploymentStatus.textContent = 'Deployment information is currently unavailable.';
    return;
  }
  deploymentTitle.textContent = config.title || 'Deployments';
  document.title = `${deploymentTitle.textContent} · My Homelab`;
  deploymentDescription.textContent = config.description || '';
  const items = Array.isArray(config.deployments) ? config.deployments : [];
  if (!items.length) {
    deploymentStatus.textContent = 'No deployments have been added yet.';
    return;
  }
  deploymentList.replaceChildren(...items.map(({ name, description, url }) => {
    const item = document.createElement('li');
    item.className = 'deployment-card';
    const heading = document.createElement('h2');
    const address = httpUrl(url);
    if (address) {
      const link = document.createElement('a');
      link.href = address;
      link.textContent = name;
      heading.append(link);
    } else {
      heading.textContent = name;
    }
    item.append(heading);
    if (description) {
      const text = document.createElement('p');
      text.textContent = description;
      item.append(text);
    }
    return item;
  }));
  deploymentList.hidden = false;
  deploymentStatus.hidden = true;
});
