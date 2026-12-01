(function () {
  "use strict";

  const root = window.ChatGPTSingleHtmlExporter || {};

  const exportCss = `
body {
  font-family: system-ui, -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif;
  margin: 0;
  line-height: 1.7;
  background: #fafafa;
  color: #222;
}

.container {
  max-width: 920px;
  margin: 40px auto;
  padding: 0 24px 56px;
}

.header {
  margin-bottom: 32px;
  border-bottom: 1px solid #ddd;
  padding-bottom: 20px;
}

.header h1 {
  margin: 0 0 12px;
  font-size: 28px;
  line-height: 1.25;
}

.meta {
  color: #666;
  font-size: 14px;
  word-break: break-word;
}

.message {
  padding: 18px 22px;
  margin: 18px 0;
  border-radius: 8px;
  border: 1px solid #ddd;
  background: #fff;
}

.message.user {
  background: #f2f4f8;
}

.message.assistant {
  background: #ffffff;
}

.role {
  font-weight: 700;
  margin-bottom: 10px;
  color: #333;
}

.content {
  overflow-wrap: anywhere;
}

.content img {
  max-width: 100%;
  height: auto;
  display: block;
  margin: 16px 0;
  border-radius: 8px;
}

.chatgpt-exported-page-media-image {
  width: auto;
  max-width: 100%;
  max-height: none;
  object-fit: contain;
}

pre {
  overflow-x: auto;
  padding: 14px;
  border-radius: 8px;
  background: #111;
  color: #eee;
}

code {
  font-family: ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace;
}

table {
  border-collapse: collapse;
  width: 100%;
  margin: 16px 0;
  display: block;
  overflow-x: auto;
}

th, td {
  border: 1px solid #ccc;
  padding: 8px;
}

blockquote {
  border-left: 4px solid #ccc;
  padding-left: 12px;
  color: #555;
}

a {
  color: #1a73e8;
  word-break: break-all;
}

.image-warning {
  padding: 8px 12px;
  border: 1px solid #e0b400;
  background: #fff8d6;
  color: #6b5300;
  border-radius: 6px;
  margin: 8px 0;
}
`.trim();

  function renderMessage(message) {
    const utils = root.utils;
    const roleLabel = message.role === "user" ? "User" : "Assistant";

    return [
      `<section class="message ${utils.escapeHtml(message.role)}" data-index="${message.index}">`,
      `  <div class="role">${roleLabel}</div>`,
      "  <div class=\"content\">",
      message.html,
      "  </div>",
      "</section>"
    ].join("\n");
  }

  function renderPageMediaItem(item) {
    const utils = root.utils;

    return [
      `<section class="message page-media" data-index="${item.index}">`,
      "  <div class=\"role\">Page media</div>",
      "  <div class=\"content\">",
      `    <div class="meta">Original alt: ${utils.escapeHtml(item.alt || "")}</div>`,
      item.html,
      "  </div>",
      "</section>"
    ].join("\n");
  }

  function serializeDiagnostics(diagnostics) {
    return JSON.stringify(diagnostics || {}, null, 2).replace(/<\/script/gi, "<\\/script");
  }

  function renderHtmlDocument(conversation) {
    const utils = root.utils;
    const stats = conversation.stats;
    const timelineItems = Array.isArray(conversation.timeline) && conversation.timeline.length > 0
      ? conversation.timeline
      : (conversation.messages || []).map((message) => ({ type: "message", item: message }))
        .concat((conversation.pageMedia || []).map((item) => ({ type: "pageMedia", item })));
    const timelineHtml = timelineItems.map((entry) => {
      if (entry.type === "pageMedia") {
        return renderPageMediaItem(entry.item);
      }
      return renderMessage(entry.item);
    }).join("\n\n");
    const diagnosticsJson = serializeDiagnostics(conversation.diagnostics);

    return [
      "<!doctype html>",
      "<html lang=\"zh-CN\">",
      "<head>",
      "  <meta charset=\"utf-8\">",
      "  <meta name=\"viewport\" content=\"width=device-width, initial-scale=1\">",
      `  <title>${utils.escapeHtml(conversation.title)}</title>`,
      "  <style>",
      exportCss,
      "  </style>",
      "</head>",
      "<body>",
      "  <main class=\"container\">",
      "    <header class=\"header\">",
      `      <h1>${utils.escapeHtml(conversation.title)}</h1>`,
      "      <div class=\"meta\">",
      `        <div>Source: ${utils.escapeHtml(conversation.source)}</div>`,
      `        <div>Exporter version: ${utils.escapeHtml(conversation.exporterVersion || root.version || "unknown")}</div>`,
      `        <div>URL: ${utils.escapeHtml(conversation.url)}</div>`,
      `        <div>Exported at: ${utils.escapeHtml(conversation.exportedAt)}</div>`,
      `        <div>Messages: ${stats.messageCount}</div>`,
      `        <div>Images: ${stats.imageCount}</div>`,
      `        <div>Failed images: ${stats.failedImageCount}</div>`,
      "      </div>",
      "    </header>",
      "    <article class=\"conversation\">",
      timelineHtml,
      "    </article>",
      "    <script type=\"application/json\" id=\"export-diagnostics\">",
      diagnosticsJson,
      "    </script>",
      "  </main>",
      "</body>",
      "</html>"
    ].join("\n");
  }

  function inlineMarkdown(node) {
    if (!node) {
      return "";
    }
    if (node.nodeType === 3) {
      return node.nodeValue.replace(/\\/g, "\\\\").replace(/([*_`])/g, "\\$1");
    }
    if (node.nodeType !== 1) {
      return "";
    }

    const content = Array.from(node.childNodes).map(inlineMarkdown).join("");
    const tag = node.tagName.toLowerCase();
    if (tag === "strong" || tag === "b") return `**${content}**`;
    if (tag === "em" || tag === "i") return `*${content}*`;
    if (tag === "code" && node.parentElement && node.parentElement.tagName.toLowerCase() !== "pre") return `\`${content}\``;
    if (tag === "a") return `[${content || node.getAttribute("href") || "link"}](${node.getAttribute("href") || ""})`;
    if (tag === "img") return `![${node.getAttribute("alt") || "image"}](${node.getAttribute("src") || ""})`;
    return content;
  }

  function htmlToMarkdown(html) {
    if (typeof DOMParser === "undefined") {
      return String(html || "").replace(/<[^>]+>/g, "").trim();
    }

    const doc = new DOMParser().parseFromString(`<div>${html || ""}</div>`, "text/html");
    const rootNode = doc.body.firstElementChild;

    function render(node, depth) {
      if (node.nodeType === 3) return node.nodeValue.replace(/[ \t]+/g, " ");
      if (node.nodeType !== 1) return "";
      const tag = node.tagName.toLowerCase();
      if (tag === "pre") {
        const code = node.querySelector("code");
        const language = code && /language-([\w-]+)/.exec(code.className || "");
        const fence = "\x60\x60\x60";
        return "\\n\\n" + fence + (language ? language[1] : "") + "\\n" +
          (code || node).textContent.replace(/\\n+$/g, "") + "\\n" + fence + "\\n\\n";
      }
      if (tag.match(/^h[1-6]$/)) return `\\n\\n${"#".repeat(Number(tag[1]))} ${inlineMarkdown(node).trim()}\\n\\n`;
      if (tag === "p" || tag === "div" || tag === "section" || tag === "blockquote") {
        const prefix = tag === "blockquote" ? "> " : "";
        return `\\n\\n${prefix}${Array.from(node.childNodes).map((child) => render(child, depth)).join("").trim()}\\n\\n`;
      }
      if (tag === "br") return "\\n";
      if (tag === "ul" || tag === "ol") {
        const ordered = tag === "ol";
        return `\\n\\n${Array.from(node.children).map((child, index) => `${ordered ? `${index + 1}.` : "-"} ${render(child, depth + 1).trim()}`).join("\\n")}\\n\\n`;
      }
      if (tag === "li") return Array.from(node.childNodes).map((child) => render(child, depth)).join("");
      if (tag === "table") {
        const rows = Array.from(node.querySelectorAll("tr")).map((row) => Array.from(row.children).map((cell) => inlineMarkdown(cell).trim().replace(/\\|/g, "\\\\|")).join(" | "));
        if (!rows.length) return "";
        const columns = rows[0].split(" | ").length;
        return `\\n\\n| ${rows.join(" |\\n| ")} |\\n| ${Array(columns).fill("---").join(" | ")} |\\n\\n`;
      }
      return Array.from(node.childNodes).map((child) => render(child, depth)).join("");
    }

    return render(rootNode, 0).replace(/\\n{3,}/g, "\\n\\n").replace(/\\n/g, "\n").trim();
  }

  function renderMarkdownDocument(conversation) {
    const lines = [
      `# ${conversation.title}`,
      "",
      `- Source: ${conversation.source}`,
      `- URL: ${conversation.url}`,
      `- Exported at: ${conversation.exportedAt}`,
      `- Messages: ${conversation.stats.messageCount}`,
      `- Images: ${conversation.stats.imageCount}`,
      ""
    ];
    const timeline = conversation.timeline || (conversation.messages || []).map((item) => ({ type: "message", item }));
    timeline.forEach((entry) => {
      if (entry.type === "pageMedia") {
        lines.push("## Page media", "", `![${entry.item.alt || "image"}](${entry.item.images[0].embedded ? entry.item.html.match(/src=\"([^\"]+)/)?.[1] || "" : entry.item.images[0].originalSrc})`, "");
        return;
      }
      const message = entry.item;
      lines.push(`## ${message.role === "user" ? "User" : "Assistant"}`, "", htmlToMarkdown(message.html), "");
    });
    return lines.join("\\n").replace(/\\n{3,}/g, "\\n\\n").replace(/\\n/g, "\n").trim() + "\n";
  }

  function renderTextDocument(conversation) {
    const lines = [`${conversation.title}`, `Source: ${conversation.url}`, `Exported at: ${conversation.exportedAt}`, ""];
    (conversation.timeline || (conversation.messages || []).map((item) => ({ type: "message", item }))).forEach((entry) => {
      if (entry.type === "pageMedia") {
        lines.push("[Page media]", entry.item.alt ? `[${entry.item.alt}]` : "[Image]", "");
        return;
      }
      lines.push(`[${entry.item.role === "user" ? "User" : "Assistant"}]`, entry.item.text || "", "");
    });
    return lines.join("\\n").replace(/\\n/g, "\n").trim() + "\n";
  }

  function renderJsonDocument(conversation) {
    const payload = {
      title: conversation.title,
      source: conversation.source,
      url: conversation.url,
      exportedAt: conversation.exportedAt,
      stats: conversation.stats,
      messages: conversation.messages,
      pageMedia: conversation.pageMedia || [],
      timeline: (conversation.timeline || []).map((entry) => ({
        type: entry.type,
        index: entry.item.index,
        captureOrder: entry.captureOrder,
        tieBreaker: entry.tieBreaker
      }))
    };
    return JSON.stringify(payload, null, 2) + "\n";
  }

  function renderDocument(conversation, format) {
    if (format === "markdown") return { content: renderMarkdownDocument(conversation), extension: "md", mimeType: "text/markdown;charset=utf-8" };
    if (format === "json") return { content: renderJsonDocument(conversation), extension: "json", mimeType: "application/json;charset=utf-8" };
    if (format === "txt") return { content: renderTextDocument(conversation), extension: "txt", mimeType: "text/plain;charset=utf-8" };
    return { content: renderHtmlDocument(conversation), extension: "html", mimeType: "text/html;charset=utf-8" };
  }

  root.template = {
    exportCss,
    renderHtmlDocument,
    renderDocument,
    renderJsonDocument,
    renderMarkdownDocument,
    renderMessage,
    renderPageMediaItem,
    renderTextDocument,
    htmlToMarkdown,
    serializeDiagnostics
  };

  window.ChatGPTSingleHtmlExporter = root;
}());
