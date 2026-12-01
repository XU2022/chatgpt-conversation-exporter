(function () {
  "use strict";

  const root = window.ChatGPTSingleHtmlExporter || {};
  root.version = "0.4.0-multilingual";

  function pad2(value) {
    return String(value).padStart(2, "0");
  }

  function formatDateForFilename(date) {
    const year = date.getFullYear();
    const month = pad2(date.getMonth() + 1);
    const day = pad2(date.getDate());
    return `${year}-${month}-${day}`;
  }

  function sanitizeFilename(name) {
    const cleaned = String(name || "chatgpt_conversation")
      .trim()
      .replace(/[\\/:*?"<>|]/g, "_")
      .replace(/\s+/g, "_")
      .replace(/_+/g, "_")
      .replace(/^_+|_+$/g, "");

    return (cleaned || "chatgpt_conversation").slice(0, 80);
  }

  function buildFilename(title, date, extension) {
    const safeExtension = String(extension || "html").replace(/[^a-z0-9]/gi, "").toLowerCase() || "html";
    return `${formatDateForFilename(date)}_${sanitizeFilename(title)}_chatgpt_backup.${safeExtension}`;
  }

  function escapeHtml(value) {
    return String(value == null ? "" : value)
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;")
      .replace(/'/g, "&#39;");
  }

  function getConversationTitle(doc) {
    const documentRef = doc || document;
    const title = documentRef.title || "";
    const cleaned = title
      .replace(/\s*[-|]\s*ChatGPT\s*$/i, "")
      .replace(/^ChatGPT\s*[-|]\s*/i, "")
      .trim();

    return cleaned || "ChatGPT Conversation";
  }

  function imageToBase64(src) {
    return fetch(src, { credentials: "include" })
      .then((response) => {
        if (!response.ok) {
          throw new Error(`Image request failed: ${response.status}`);
        }
        return response.blob();
      })
      .then((blob) => new Promise((resolve, reject) => {
        const reader = new FileReader();
        reader.onloadend = () => resolve({
          dataUrl: reader.result,
          mimeType: blob.type || null
        });
        reader.onerror = () => reject(reader.error || new Error("FileReader failed"));
        reader.readAsDataURL(blob);
      }));
  }

  function downloadFile(filename, content, mimeType) {
    const blob = new Blob([content], { type: mimeType || "text/plain;charset=utf-8" });
    const objectUrl = URL.createObjectURL(blob);

    if (typeof chrome !== "undefined" && chrome.downloads && chrome.downloads.download) {
      chrome.downloads.download({ url: objectUrl, filename, saveAs: false }, () => {
        setTimeout(() => URL.revokeObjectURL(objectUrl), 30000);
      });
      return;
    }

    const anchor = document.createElement("a");
    anchor.href = objectUrl;
    anchor.download = filename;
    anchor.style.display = "none";
    document.body.appendChild(anchor);
    anchor.click();
    anchor.remove();
    setTimeout(() => URL.revokeObjectURL(objectUrl), 30000);
  }

  function downloadHtml(filename, html) {
    return downloadFile(filename, html, "text/html;charset=utf-8");
  }

  root.utils = {
    buildFilename,
    downloadFile,
    downloadHtml,
    escapeHtml,
    formatDateForFilename,
    getConversationTitle,
    imageToBase64,
    sanitizeFilename
  };

  window.ChatGPTSingleHtmlExporter = root;
}());
