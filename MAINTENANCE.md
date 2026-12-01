# Maintenance

## Architecture

The Manifest V3 extension loads `utils.js`, `template.js`, `exporter.js`, `ui.js`, and `content.js` in that order. There is no build step. The runtime exposes `window.ChatGPTSingleHtmlExporter` within the content-script context.

`exporter.js` discovers message units, loads history, waits for visible media, snapshots content, embeds readable images, and constructs a timeline. `template.js` renders output formats. `ui.js` manages export controls and answer selection.

## Troubleshooting

Inspect an affected export before changing selectors. The HTML metadata includes a runtime version and an `export-diagnostics` JSON block.

- Compare raw, cleaned, and final image counts to locate losses.
- Inspect message previews: speaker labels alone indicate incorrect container selection.
- Inspect timeline coordinates and image ownership when ordering is wrong.
- Reverse flex layouts use negative native scroll positions; use normalized coordinates.
- Repeated snapshots must not replace richer media with unloaded placeholders.
- Check exported source attributes for fixed heights and positioning when images overlap.
- Confirm actual page structure before introducing new selectors.

Tests exercise logic with simulated DOM objects. Passing tests do not establish live-site compatibility or visual fidelity. Validate a real long conversation and a selected answer with images before release.

## Release checks

Run the test suite, syntax-check all JavaScript files, verify manifest resources, inspect public files for personal data and credentials, and inspect the ZIP file list. Keep exported conversations out of the repository and release package.
