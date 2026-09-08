# JBALB Sibu Workspace Portal

A static portal for the JBALB Sibu Contract Section. It lists Google Drive workspaces and files through the existing Google Apps Script Web App API.

## Architecture

```text
GitHub Pages (HTML, CSS, JavaScript)
              |
              v
Google Apps Script Web App (JSON API)
              |
              v
Google Drive (workspaces and files)
```

## Features

- Automatically discovers workspaces and folders from Google Drive.
- Opens Google Workspace resources and other Drive files directly.
- Responsive JBALB-branded interface.
- Five-minute browser cache for quicker repeat navigation, including after reopening the browser.
- Two-minute shared Apps Script cache to reduce repeated Google Drive reads for concurrent users.
- A fixed, automatically rotating “Recently Added” panel with links to the five newest Drive files.
- GitHub Pages deployment workflow with HTML and JavaScript validation.

## Folder structure

```text
.
├── .github/workflows/pages.yml    GitHub Pages workflow
├── images/jbalb-logo.jpg          JBALB logo and favicon source
├── index.html                     Portal home page
├── folder.html                    Workspace browser
├── 404.html                       GitHub Pages fallback page
├── style.css                      Portal styles
├── script.js                      Frontend behavior
├── config.js                      Production configuration
└── apps-script-backend.gs         Apps Script source reference
```

## Installation and local running

No build step or package installation is required. Serve this folder with any static web server, then open the local address in a browser. For example, with Python installed:

```bash
python -m http.server 8000
```

Open `http://localhost:8000`. The Google Apps Script deployment must remain publicly accessible to the portal.

## Deploying to GitHub Pages

1. Create a GitHub repository and push the `main` branch.
2. In **Settings → Pages**, set the source to **GitHub Actions**.
3. Push to `main`; the workflow validates the site and deploys it.
4. Open the Pages URL shown in the workflow’s deployment summary.

## Google Apps Script API integration

The endpoint is configured in `config.js`. The frontend expects a JSON response with a `portal` object and a `workspaces` array. Keep the current Web App deployment settings: execute as the owner and allow access for anyone who needs to use the portal.

`apps-script-backend.gs` is the source reference for the deployed Apps Script project. Updating it requires deploying a new Web App version in Apps Script. The home response now includes a `recentFiles` array (up to five newest files); deploy the updated backend for the Recently Added panel to populate.

## Managing content

### Add a workspace

Create a folder under the configured parent Drive folder (`JBALB Sibu Workspace Portal`). The API discovers it automatically on the next request.

### Add Google Sheets or other resources

Add the file to the appropriate workspace folder in Drive. The API detects Google Sheets and standard file types and the portal displays an appropriate link. Cached folder lists refresh automatically within a few minutes.

### Update the portal

Update the frontend files, test locally, and push to `main`. The GitHub Actions workflow will validate and redeploy the site. Update `CONFIG.VERSION`, `CHANGELOG.md`, and `RELEASE_NOTES.md` together for a new release.

## Troubleshooting

| Issue | Check |
| --- | --- |
| No workspaces load | Confirm `CONFIG.API_URL` and the Apps Script deployment access settings. |
| A workspace is missing | Confirm its Drive folder is directly inside the configured parent folder. |
| A file cannot open | Confirm the viewer has Drive access to that file. |
| Deployment fails | Read the GitHub Actions validation log and correct the reported file or markup issue. |

## Version history

See [CHANGELOG.md](CHANGELOG.md). The current production release is **v1.0.1**.

## Future improvements

- API health monitoring.
- Search for large workspace collections.
- Cache invalidation tied to Drive content changes.
