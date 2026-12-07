# My Homelab

A static home page for NAS, Jellyfin, Radarr, Sonarr, qBittorrent, Jellyseerr, Prowlarr, Stalwart, and Deployments.

- Open `index.html` locally or serve this directory with any static host.
- Hover at the left edge or select **Apps** to open the launcher. Expand **Arr** to see Radarr, Sonarr, qBittorrent, and Jellyseerr.
- The service links default to their paths on `https://ksjves.com`. **Deployments** opens a page on the dashboard.
- The clock uses your device's time zone and a 24-hour display.
- For GitHub Pages, publish the root of your default branch under **Settings → Pages**.

## Homecloud deployment

Use the Python runtime with port `3002`, build command `python3 -m pip install -r requirements.txt`, and start command `python3 server.py`. Homecloud supplies `PORT`.

Set these deployment environment variables before redeploying from `main`.

| Variable | Value |
| --- | --- |
| `HOMELAB_ADMIN_USER` | The username you choose for the dashboard admin |
| `HOMELAB_ADMIN_PASSWORD` | A unique, strong password you choose |
| `HOMELAB_DATA_DIR` | A writable persistent directory on the deployment host, outside the checked-out repository |

Open [the admin area](https://ksjves.com/admin/) over HTTPS to edit the Deployments title, description, cards, and launcher links. Your changes apply to all visitors. Clear a launcher field to restore its default path. Deployments are visible publicly when saved.

The admin area is disabled until both credential variables are set. GitHub Pages can display the public dashboard and read the public configuration from Homecloud. Sign in and save changes through the Homecloud-hosted site.

Wallpaper: [Matterhorn, Switzerland](https://www.pexels.com/photo/landscape-photography-of-mountain-with-snow-52710/), credited to Pixabay on Pexels, used under the [Pexels License](https://www.pexels.com/license/).
