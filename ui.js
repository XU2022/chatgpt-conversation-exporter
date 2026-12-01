(function () {
  "use strict";

  const root = window.ChatGPTSingleHtmlExporter || {};
  const t = (key, values) => root.i18n.t(key, values);
  function refreshLanguage(ui) {
    ui.panel.lang = root.i18n.getLanguage() === "zh" ? "zh-CN" : root.i18n.getLanguage();
    ui.button.title = t("Export ChatGPT conversation");
    ui.button.setAttribute("aria-label", ui.button.title);
    ui.scope.textContent = t("Manually select messages to export");
    ui.reset.textContent = t("Automatically export entire conversation");
    ui.scope.setAttribute("aria-pressed", String(ui.mode === "manual"));
    ui.reset.setAttribute("aria-pressed", String(ui.mode === "auto"));
    ui.includeText.textContent = t("Click messages to select or deselect · {count} selected", { count: ui.selected.size });
    ui.menu.querySelectorAll("[data-format]").forEach((item) => {
      item.querySelector("small").textContent = t(formats.find((format) => format.id === item.dataset.format).description);
    });
    if (ui.statusKey) setStatus(ui, ui.statusKey, ui.status.dataset.tone, ui.statusValues);
  }
  const formats = [
    { id: "html", label: "HTML", description: "Offline document with images and layout" },
    { id: "markdown", label: "Markdown", description: "Editable and portable text" },
    { id: "json", label: "JSON", description: "Structured conversation backup" },
    { id: "txt", label: "TXT", description: "Plain text for broad compatibility" }
  ];

  function createUi() {
    if (document.getElementById("cgpt-html-exporter")) return null;
    const panel = document.createElement("div");
    panel.id = "cgpt-html-exporter";
    const button = document.createElement("button");
    button.type = "button";
    button.className = "cgpt-html-exporter__button";
    button.setAttribute("aria-label", "Export ChatGPT conversation");
    button.title = "Export ChatGPT conversation";
    button.textContent = "⇩";

    const menu = document.createElement("div");
    menu.className = "cgpt-html-exporter__menu";
    menu.hidden = true;
    const language = document.createElement("select");
    language.setAttribute("aria-label", "Language / 语言 / 言語");
    language.className = "cgpt-html-exporter__language";
    [["en", "English"], ["zh", "简体中文"], ["ja", "日本語"]].forEach(([value, text]) => {
      const option = document.createElement("option");
      option.value = value;
      option.textContent = text;
      language.appendChild(option);
    });
    language.value = root.i18n.getLanguage();
    menu.appendChild(language);
    const scope = document.createElement("button");
    scope.type = "button";
    scope.className = "cgpt-html-exporter__item";
    scope.dataset.action = "manual";
    scope.textContent = "Export selected answer…";
    const includeLabel = document.createElement("div");
    includeLabel.className = "cgpt-html-exporter__item";
    const includeText = document.createElement("span");
    includeLabel.append(includeText);
    const reset = document.createElement("button");
    reset.type = "button";
    reset.className = "cgpt-html-exporter__item";
    reset.dataset.action = "auto";
    reset.textContent = "Cancel selection / Export entire conversation";
    menu.append(reset, scope, includeLabel);
    formats.forEach((format) => {
      const item = document.createElement("button");
      item.type = "button";
      item.className = "cgpt-html-exporter__item";
      item.dataset.format = format.id;
      item.innerHTML = `<span>${format.label}</span><small>${format.description}</small>`;
      menu.appendChild(item);
    });

    const status = document.createElement("div");
    status.className = "cgpt-html-exporter__status";
    status.hidden = true;
    panel.append(button, menu, status);
    document.documentElement.appendChild(panel);
    const ui = { panel, button, menu, status, scope, includeText, reset, language, selected: new Set(), mode: "auto", busy: false };
    refreshLanguage(ui);
    language.addEventListener("change", () => {
      root.i18n.setLanguage(language.value);
      refreshLanguage(ui);
    });
    return ui;
  }

  function setBusy(ui, busy) {
    ui.busy = busy;
    ui.button.disabled = busy;
    ui.language.disabled = busy;
    ui.menu.querySelectorAll("button").forEach((item) => { item.disabled = busy; });
    ui.button.textContent = busy ? "..." : "⇩";
  }

  function setStatus(ui, message, tone, values) {
    ui.statusKey = message;
    ui.statusValues = values;
    ui.status.hidden = false;
    ui.status.textContent = t(message, values);
    ui.status.dataset.tone = tone || "neutral";
  }

  async function handleExport(ui, format) {
    ui.menu.hidden = true;
    setBusy(ui, true);
    setStatus(ui, "Reading conversation and preparing {format}...", "neutral", { format: format.toUpperCase() });
    try {
      let selectedNodes;
      if (ui.mode === "manual") {
        const nodes = root.exporter.findMessageNodes(document);
        selectedNodes = getSelectedNodes(ui.selected, nodes);
      }
      const result = await root.exporter.exportCurrentConversation({
        format,
        selectedNodes,
        onScanProgress(progress) {
          setStatus(ui, "Scanning... {messages} messages, {images} images", "neutral", { messages: progress.messageCount, images: progress.pageMediaCount || 0 });
        },
        onProgress(progress) {
          setStatus(ui, "Processing... {current}/{total}", "neutral", progress);
        }
      });
      const stats = result.conversation.stats;
      setStatus(ui, "Downloaded {format}: {messages} messages, {images} images, {failed} failed", stats.failedImageCount ? "warning" : "success", { format: format.toUpperCase(), messages: stats.messageCount, images: stats.imageCount, failed: stats.failedImageCount });
    } catch (error) {
      setStatus(ui, error.message || "Export failed.", "error");
    } finally {
      setBusy(ui, false);
    }
  }

  function init() {
    const ui = createUi();
    if (!ui) return;
    ui.button.addEventListener("click", (event) => {
      event.stopPropagation();
      ui.menu.hidden = !ui.menu.hidden;
    });
    ui.menu.addEventListener("click", (event) => {
      const action = event.target.closest("[data-action]");
      if (action) {
        changeMode(ui, action.dataset.action);
        return;
      }
      const item = event.target.closest("[data-format]");
      if (item) handleExport(ui, item.dataset.format);
    });
    document.addEventListener("click", (event) => {
      if (ui.mode !== "manual" || ui.busy || ui.panel.contains(event.target)) return;
      const answer = root.exporter.findMessageNodes(document).find((node) =>
        node.contains(event.target));
      if (!answer) return;
      event.preventDefault();
      event.stopImmediatePropagation();
      if (ui.selected.has(answer)) {
        ui.selected.delete(answer);
        answer.removeAttribute("data-cgpt-export-selected");
      } else {
        ui.selected.add(answer);
        answer.setAttribute("data-cgpt-export-selected", "true");
      }
      refreshLanguage(ui);
      ui.menu.hidden = true;
      setStatus(ui, "Manual selection: {count} selected. Keep clicking messages, then open the menu to choose a format.", "neutral", { count: ui.selected.size });
    }, true);
    document.addEventListener("keydown", (event) => {
      if (event.key !== "Escape" || ui.busy) return;
      changeMode(ui, "auto");
      ui.menu.hidden = true;
      ui.status.hidden = true;
    });
    document.addEventListener("click", (event) => {
      if (!ui.panel.contains(event.target)) ui.menu.hidden = true;
    });
  }

  function getSelectedNodes(selected, nodes) {
    if (!selected.size) throw new Error("Select one or more messages before choosing an export format.");
    const ordered = nodes.filter((node) => selected.has(node));
    if (ordered.length !== selected.size) throw new Error("Some selected messages are no longer on the page. Select them again before exporting.");
    return ordered;
  }

  function changeMode(ui, mode) {
    ui.selected.forEach((node) => node.removeAttribute("data-cgpt-export-selected"));
    ui.selected.clear();
    ui.mode = mode;
    ui.statusKey = null;
    ui.status.hidden = true;
    refreshLanguage(ui);
  }

  root.ui = { createUi, handleExport, init, setBusy, setStatus, getSelectedNodes, changeMode };
  window.ChatGPTSingleHtmlExporter = root;
}());
