(function () {
  "use strict";

  const root = window.ChatGPTSingleHtmlExporter || {};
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
    const scope = document.createElement("button");
    scope.type = "button";
    scope.className = "cgpt-html-exporter__item";
    scope.dataset.action = "select";
    scope.textContent = "Export selected answer…";
    const includeLabel = document.createElement("label");
    includeLabel.className = "cgpt-html-exporter__item";
    const includeQuestion = document.createElement("input");
    includeQuestion.type = "checkbox";
    includeLabel.append(includeQuestion, "Include corresponding question (already loaded)");
    const reset = document.createElement("button");
    reset.type = "button";
    reset.className = "cgpt-html-exporter__item";
    reset.dataset.action = "reset";
    reset.textContent = "Cancel selection / Export entire conversation";
    menu.append(scope, includeLabel, reset);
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
    return { panel, button, menu, status, scope, includeQuestion, selected: null, selecting: false };
  }

  function setBusy(ui, busy) {
    ui.button.disabled = busy;
    ui.menu.querySelectorAll("button").forEach((item) => { item.disabled = busy; });
    ui.button.textContent = busy ? "..." : "⇩";
  }

  function setStatus(ui, message, tone) {
    ui.status.hidden = false;
    ui.status.textContent = message;
    ui.status.dataset.tone = tone || "neutral";
  }

  async function handleExport(ui, format) {
    ui.menu.hidden = true;
    setBusy(ui, true);
    setStatus(ui, `Reading conversation and preparing ${format.toUpperCase()}...`, "neutral");
    try {
      let selectedNodes;
      if (ui.selected) {
        const nodes = root.exporter.findMessageNodes(document);
        const index = nodes.indexOf(ui.selected);
        if (index < 0) throw new Error("The selected answer is no longer available. Select it again.");
        selectedNodes = [ui.selected];
        if (ui.includeQuestion.checked) {
          let question;
          for (let i = index - 1; i >= 0; i -= 1) {
            if (root.exporter.getMessageRole(nodes[i]) === "user") { question = nodes[i]; break; }
          }
          if (!question) throw new Error("The corresponding question is not loaded. Scroll to it and select again, or disable this option.");
          selectedNodes.unshift(question);
        }
      }
      const result = await root.exporter.exportCurrentConversation({
        format,
        selectedNodes,
        onScanProgress(progress) {
          setStatus(ui, `Scanning... ${progress.messageCount} messages, ${progress.pageMediaCount || 0} images`, "neutral");
        },
        onProgress(progress) {
          setStatus(ui, `Processing... ${progress.current}/${progress.total}`, "neutral");
        }
      });
      const stats = result.conversation.stats;
      setStatus(ui, `Downloaded ${format.toUpperCase()}: ${stats.messageCount} messages, ${stats.imageCount} images, ${stats.failedImageCount} failed`, stats.failedImageCount ? "warning" : "success");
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
        if (ui.selected) ui.selected.removeAttribute("data-cgpt-export-selected");
        ui.selected = null;
        ui.selecting = action.dataset.action === "select";
        ui.scope.textContent = "Export selected answer…";
        ui.menu.hidden = true;
        setStatus(ui, ui.selecting ? "Click an assistant answer to export. Press Escape to cancel." : "Entire-conversation export selected.", "neutral");
        return;
      }
      const item = event.target.closest("[data-format]");
      if (item) handleExport(ui, item.dataset.format);
    });
    document.addEventListener("click", (event) => {
      if (!ui.selecting || ui.panel.contains(event.target)) return;
      const answer = root.exporter.findMessageNodes(document).find((node) =>
        root.exporter.getMessageRole(node) === "assistant" && node.contains(event.target));
      if (!answer) return;
      event.preventDefault();
      event.stopImmediatePropagation();
      ui.selected = answer;
      ui.selecting = false;
      answer.setAttribute("data-cgpt-export-selected", "true");
      ui.scope.textContent = "Select another answer…";
      ui.status.hidden = true;
      ui.menu.hidden = false;
    }, true);
    document.addEventListener("keydown", (event) => {
      if (event.key !== "Escape") return;
      ui.selecting = false;
      if (ui.selected) ui.selected.removeAttribute("data-cgpt-export-selected");
      ui.selected = null;
      ui.scope.textContent = "Export selected answer…";
      ui.menu.hidden = true;
      ui.status.hidden = true;
    });
    document.addEventListener("click", (event) => {
      if (!ui.panel.contains(event.target)) ui.menu.hidden = true;
    });
  }

  root.ui = { createUi, handleExport, init, setBusy, setStatus };
  window.ChatGPTSingleHtmlExporter = root;
}());
