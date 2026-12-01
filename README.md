# ChatGPT Conversation Exporter

Version **0.5.0 — Multilingual** · Updated **2026-12-01**

A local Chrome extension that exports a conversation or one selected answer to HTML, Markdown, JSON, or plain text. No account setup, build step, or external service is required. This is an independent project, not affiliated with OpenAI.

## Install or update

1. Extract the extension ZIP into a permanent folder.
2. Open `chrome://extensions` and enable **Developer mode**.
3. Choose **Load unpacked** and select the extracted folder containing `manifest.json`.
4. For updates, replace the extension files, click **Reload**, and refresh the ChatGPT tab.

## Export a conversation

Use the language selector at the top of the export menu to switch between **English**, **简体中文**, and **日本語**. Controls, progress, and known error messages update immediately. The preference is saved locally per site; if browser storage is blocked, it lasts for the current page only. This preference does not translate conversation content, filenames, or exported document metadata.

Open a conversation, click the export button at the bottom right, and choose a format. Keep the tab active while the extension scrolls through the conversation and loads images. Check the result against the original before relying on it as a backup.

## Manually export selected messages

Choose **Manually select messages to export**, then click any questions or answers you want to include. A green outline marks each selected message. Click again to deselect. The menu displays the selection count; choose a format to export messages in their original page order. Press **Escape** or choose **Automatically export entire conversation** to clear the selection and return to automatic mode.

Manual export does not scan history. Keep selected messages loaded until export completes; missing selections cause an explicit error. Its filename retains the `selected-answer` suffix for compatibility.

## Formats and limitations

- **HTML:** offline document with readable images embedded where possible.
- **Markdown:** editable text; embedded images can make the file large.
- **JSON:** structured backup with message content and metadata.
- **TXT:** plain text; images are not preserved as visible media.

The extension reads rendered page content. Website changes, virtualization, delayed loading, expired image URLs, and browser restrictions can cause omissions. Canvas, videos, downloadable attachments, alternative response branches, and hidden gallery items are not guaranteed to be preserved. A successful download does not certify completeness.

## Privacy and permissions

Conversation processing runs locally. The extension does not include analytics, telemetry, or a remote upload service. Image embedding may request the image URLs already referenced by the page. Exported files contain private conversation content, source URLs, and diagnostic metadata: review them before sharing.

The extension runs only on `chatgpt.com` and `chat.openai.com`. The manifest declares download access and access to those sites for export functionality.

## Development

Requires Node.js for tests; the extension itself requires no dependencies or build step.

```sh
node --test tests/*.test.js
node --check exporter.js
node --check ui.js
```

See [CHANGELOG.md](CHANGELOG.md) for release notes and [MAINTENANCE.md](MAINTENANCE.md) for troubleshooting. Distribution license has not yet been selected; no open-source license grant is included in this package.
