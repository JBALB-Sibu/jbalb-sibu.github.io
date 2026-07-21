# JBALB Sibu Workspace Portal v1.0.0

## Initial production release

Version 1.0.0 delivers the JBALB Sibu Workspace Portal as a production-ready static site. It provides a responsive, branded entry point to Drive-based workspaces and resources, with live content supplied by the existing Google Apps Script Web App.

## Highlights

- Dynamic workspace and file discovery from Google Drive.
- Direct Google Apps Script API integration.
- GitHub Pages deployment automation with validation before release.
- Production metadata, favicon support, custom 404 page, and release documentation.
- A short-lived browser cache to make repeat navigation faster without changing the API contract.

## Architecture

GitHub Pages hosts the HTML, CSS, JavaScript, and image assets. The frontend reads JSON from the deployed Google Apps Script Web App, which retrieves the current workspace structure from Google Drive.

## Deployment

Push the `main` branch to GitHub and enable GitHub Pages using **GitHub Actions** as the source. The included workflow validates the production files and deploys the site automatically.

## Future roadmap

- Add automated API availability monitoring.
- Add cache invalidation when workspace content changes.
- Consider a lightweight search experience for very large workspaces.
