const assert = require("assert");
const fs = require("fs");
const path = require("path");
const vm = require("vm");

const root = path.resolve(__dirname, "..");

function loadScripts(files) {
  const context = {
    window: {},
    console,
    Blob: global.Blob,
    URL: {
      createObjectURL: () => "blob:test",
      revokeObjectURL: () => {}
    },
    setTimeout,
    clearTimeout
  };
  context.window.window = context.window;
  vm.createContext(context);

  for (const file of files) {
    const code = fs.readFileSync(path.join(root, file), "utf8");
    vm.runInContext(code, context, { filename: file });
  }

  return context.window.ChatGPTSingleHtmlExporter;
}

const app = loadScripts(["utils.js", "template.js", "exporter.js"]);

test("selected export snapshots only chosen nodes in supplied order", async () => {
  const makeNode = (text) => ({ isConnected: true, querySelectorAll() { return []; },
    cloneNode() { return { textContent: text, querySelectorAll() { return []; } }; } });
  const result = await app.exporter.snapshotSelectedNodes([makeNode("question"), makeNode("answer")]);
  assert.strictEqual(result.length, 2);
  assert.strictEqual(result[0].node.textContent, "question");
  assert.strictEqual(result[1].node.textContent, "answer");
  assert.strictEqual(result[1].order, 2);
  await assert.rejects(app.exporter.snapshotSelectedNodes([{ isConnected: false }]), /Select it again/);
});

test("image-only assistant message IDs are merged with user units in DOM order", () => {
  const user = {
    getAttribute(name) { return name === "data-chatgpt-search-unit-key" ? "fallback-turn-0:0:user" : null; },
    querySelector() { return null; }, contains() { return false; }
  };
  const assistant = {
    getAttribute(name) { return name === "data-chatgpt-search-message-ids" ? "generated-reply-id" : null; },
    querySelector(selector) { return selector === '[data-testid="generated-image-gallery"]' ? {} : null; },
    contains() { return false; }
  };
  const doc = { querySelectorAll(selector) {
    return selector === '[data-chatgpt-search-unit-key], [data-chatgpt-search-message-ids]' ? [user, assistant] : [];
  } };
  const nodes = app.exporter.findMessageNodes(doc);
  assert.strictEqual(nodes.length, 2);
  assert.strictEqual(nodes[0], user);
  assert.strictEqual(nodes[1], assistant);
  assert.strictEqual(app.exporter.getMessageRole(assistant), "assistant");
});

test("virtualized search units capture bodies and attachments without speaker headings", () => {
  const makeUnit = (role, text) => ({
    textContent: text,
    getAttribute(name) { return name === "data-chatgpt-search-unit-key" ? `fallback-turn-2:0:${role}` : null; },
    contains(other) { return other === this; },
    querySelector() { return null; }
  });
  const user = makeUnit("user", "Example description and attachment");
  const assistant = makeUnit("assistant", "Example image and description");
  const doc = { querySelectorAll(selector) { return selector === "[data-chatgpt-search-unit-key], [data-chatgpt-search-message-ids]" ? [user, assistant] : []; } };
  const nodes = app.exporter.findMessageNodes(doc);
  assert.strictEqual(nodes.length, 2);
  assert.strictEqual(nodes[0], user);
  assert.strictEqual(nodes[1], assistant);
  assert.strictEqual(app.exporter.getMessageRole(user), "user");
  assert.strictEqual(app.exporter.getMessageRole(assistant), "assistant");
});

test("role markers expand to message contents instead of exporting speaker labels", () => {
  const label = {
    textContent: "\u4f60\u8bf4\uff1a",
    getAttribute(name) { return name === "data-message-author-role" ? "user" : null; },
    querySelector() { return null; }
  };
  const turn = {
    tagName: "DIV", textContent: "\u4f60\u8bf4\uff1aExample description",
    getAttribute() { return null; },
    querySelector(selector) { return selector === "[data-message-author-role]" ? label : null; }
  };
  label.parentElement = turn;
  const doc = { querySelectorAll(selector) { return selector === "article" ? [] : [label]; } };
  const nodes = app.exporter.findMessageNodes(doc);
  assert.strictEqual(nodes.length, 1);
  assert.strictEqual(nodes[0], turn);
});

test("prepareScanTop returns to top again when older history shifts the anchor", async () => {
  let position = 1500;
  let expanded = false;
  const container = {
    clientHeight: 500, scrollHeight: 2000,
    get scrollTop() { return position; },
    set scrollTop(value) {
      position = value;
      if (value === 0 && !expanded) {
        expanded = true;
        this.scrollHeight += 1000;
        position = 1000;
      }
    },
    querySelector() { return null; }
  };
  await app.exporter.prepareScanTop({ querySelectorAll() { return []; } }, container,
    { pauseMs: 1, topStableMs: 5, topMaxPasses: 50 });
  assert.strictEqual(expanded, true);
  assert.strictEqual(position, 0);
});

test("late images upgrade existing snapshots without losing order or richer media", () => {
  const makeImage = () => ({ currentSrc: "data:image/png;base64,test", getAttribute() { return this.currentSrc; }, setAttribute() {}, removeAttribute() {} });
  const node = {
    images: [], textContent: "hello",
    getAttribute(name) { return name === "data-message-author-role" ? "assistant" : name === "data-chatgpt-search-message-ids" ? "stable-id" : null; },
    querySelector() { return null; },
    querySelectorAll() { return this.images; },
    getBoundingClientRect() { return { top: 10 }; },
    cloneNode() { return { querySelectorAll: () => this.images.slice() }; }
  };
  // Capture image arrays by value, just like a real DOM clone.
  node.cloneNode = function () { const images = this.images.slice(); return { querySelectorAll: () => images }; };
  const doc = { querySelectorAll() { return [node]; } };
  const container = { scrollTop: 0, getBoundingClientRect() { return { top: 0 }; } };
  const snapshots = new Map();
  app.exporter.snapshotVisibleMessages(doc, snapshots, container);
  const first = [...snapshots.values()][0];
  node.images = [makeImage()];
  app.exporter.snapshotVisibleMessages(doc, snapshots, container);
  const upgraded = [...snapshots.values()][0];
  assert.strictEqual(snapshots.size, 1);
  assert.strictEqual(upgraded.node.querySelectorAll("img").length, 1);
  assert.strictEqual(upgraded.tieBreaker, first.tieBreaker);
  assert.strictEqual(upgraded.order, first.order);
  node.images = [];
  app.exporter.snapshotVisibleMessages(doc, snapshots, container);
  assert.strictEqual([...snapshots.values()][0].node.querySelectorAll("img").length, 1);
});

function test(name, fn) {
  Promise.resolve()
    .then(fn)
    .then(() => {
      console.log(`PASS ${name}`);
    })
    .catch((error) => {
      console.error(`FAIL ${name}`);
      console.error(error);
      process.exitCode = 1;
    });
}

test("sanitizeFilename removes illegal characters and limits length", () => {
  const unsafe = ' A/B:C*D?E"F<G>H|I '.repeat(10);
  const result = app.utils.sanitizeFilename(unsafe);
  assert(!/[\\/:*?"<>|]/.test(result));
  assert(result.length <= 80);
  assert(result.startsWith("A_B_C_D_E_F_G_H_I"));
});

test("buildFilename includes date, title, and backup suffix", () => {
  const result = app.utils.buildFilename("Test Chat", new Date("2026-07-09T10:20:30Z"));
  assert.strictEqual(result, "2026-07-09_Test_Chat_chatgpt_backup.html");
  assert.strictEqual(
    app.utils.buildFilename("Test Chat", new Date("2026-07-09T10:20:30Z"), "md"),
    "2026-07-09_Test_Chat_chatgpt_backup.md"
  );
});

test("renderDocument selects all supported export formats", () => {
  const conversation = {
    title: "Format test",
    source: "ChatGPT",
    url: "https://chatgpt.com/c/test",
    exportedAt: "2026-07-09T12:00:00.000Z",
    stats: { messageCount: 1, imageCount: 0, failedImageCount: 0 },
    messages: [{ index: 1, role: "user", html: "<p>Hello</p>", text: "Hello", images: [] }],
    timeline: [{ type: "message", item: { index: 1, role: "user", html: "<p>Hello</p>", text: "Hello", images: [] } }]
  };

  assert.strictEqual(app.template.renderDocument(conversation, "html").extension, "html");
  assert.strictEqual(app.template.renderDocument(conversation, "markdown").extension, "md");
  assert.strictEqual(app.template.renderDocument(conversation, "json").extension, "json");
  assert.strictEqual(app.template.renderDocument(conversation, "txt").extension, "txt");
  assert(app.template.renderDocument(conversation, "markdown").content.includes("Hello"));
  assert(JSON.parse(app.template.renderDocument(conversation, "json").content).messages.length === 1);
  assert(app.template.renderDocument(conversation, "txt").content.includes("[User]"));
});

test("escapeHtml prevents metadata markup injection", () => {
  assert.strictEqual(
    app.utils.escapeHtml('<script>alert("x")</script>'),
    "&lt;script&gt;alert(&quot;x&quot;)&lt;/script&gt;"
  );
});

test("renderHtmlDocument creates a complete single html document", () => {
  const html = app.template.renderHtmlDocument({
    title: "Title <unsafe>",
    source: "ChatGPT",
    exporterVersion: "test",
    url: "https://chatgpt.com/c/test",
    exportedAt: "2026-07-09T12:00:00.000Z",
    stats: { messageCount: 1, imageCount: 0, failedImageCount: 0 },
    diagnostics: {
      totals: { rawImgCount: 2, cleanImgCount: 1 },
      messages: [{ index: 1, role: "assistant", raw: { imgCount: 2 }, clean: { imgCount: 1 } }]
    },
    messages: [
      {
        index: 1,
        role: "assistant",
        html: "<p>Hello</p>",
        text: "Hello",
        images: []
      }
    ]
  });

  assert(html.startsWith("<!doctype html>"));
  assert(html.includes("<title>Title &lt;unsafe&gt;</title>"));
  assert(html.includes('<section class="message assistant"'));
  assert(html.includes("<p>Hello</p>"));
  assert(html.includes('id="export-diagnostics"'));
  const diagnostics = JSON.parse(html.match(/<script type="application\/json" id="export-diagnostics">\n([\s\S]*?)\n    <\/script>/)[1]);
  assert.strictEqual(diagnostics.totals.rawImgCount, 2);
});

test("renderHtmlDocument follows timeline order for page media", () => {
  const firstMessage = {
    index: 1,
    role: "user",
    html: "<p>first prompt</p>",
    text: "first prompt",
    images: []
  };
  const secondMessage = {
    index: 2,
    role: "user",
    html: "<p>second prompt</p>",
    text: "second prompt",
    images: []
  };
  const pageMedia = {
    index: 1,
    html: "<img alt=\"generated\" src=\"data:image/png;base64,abc\">",
    alt: "generated",
    images: []
  };
  const html = app.template.renderHtmlDocument({
    title: "Timeline",
    source: "ChatGPT",
    exporterVersion: "test",
    url: "https://chatgpt.com/c/test",
    exportedAt: "2026-07-09T12:00:00.000Z",
    stats: { messageCount: 2, imageCount: 1, failedImageCount: 0 },
    diagnostics: {},
    messages: [firstMessage, secondMessage],
    pageMedia: [pageMedia],
    timeline: [
      { type: "message", item: firstMessage },
      { type: "pageMedia", item: pageMedia },
      { type: "message", item: secondMessage }
    ]
  });

  assert(html.indexOf("first prompt") < html.indexOf("Page media"));
  assert(html.indexOf("Page media") < html.indexOf("second prompt"));
});

test("normalizeRole accepts only user and assistant", () => {
  assert.strictEqual(app.exporter.normalizeRole("user"), "user");
  assert.strictEqual(app.exporter.normalizeRole("assistant"), "assistant");
  assert.strictEqual(app.exporter.normalizeRole("tool"), null);
  assert.strictEqual(app.exporter.normalizeRole(null), null);
});

test("findMessageNodes prefers article wrapper when media is outside role node", () => {
  const roleNode = {
    name: "role-node",
    getAttribute(name) {
      return name === "data-message-author-role" ? "assistant" : null;
    },
    querySelector() {
      return null;
    }
  };
  const articleNode = {
    name: "article-node",
    getAttribute() {
      return null;
    },
    querySelector(selector) {
      return selector === "[data-message-author-role]" ? roleNode : null;
    }
  };
  const doc = {
    querySelectorAll(selector) {
      if (selector === "article") {
        return [articleNode];
      }
      if (selector === "[data-message-author-role]") {
        return [roleNode];
      }
      return [];
    }
  };

  const result = app.exporter.findMessageNodes(doc);
  assert.strictEqual(result.length, 1);
  assert.strictEqual(result[0].name, "article-node");
  assert.strictEqual(app.exporter.getMessageRole(articleNode), "assistant");
});

test("copyResolvedImageSources preserves live currentSrc before cloning breaks it", () => {
  const originalImage = {
    currentSrc: "https://images.example/full-size.png",
    getAttribute(name) {
      return name === "src" ? "https://images.example/placeholder.png" : null;
    }
  };
  const cloneImage = {
    attributes: { src: "https://images.example/placeholder.png", srcset: "small.png 1x, full-size.png 2x" },
    setAttribute(name, value) {
      this.attributes[name] = value;
    },
    removeAttribute(name) {
      delete this.attributes[name];
    }
  };
  const originalNode = {
    querySelectorAll(selector) {
      return selector === "img" ? [originalImage] : [];
    }
  };
  const cloneNode = {
    querySelectorAll(selector) {
      return selector === "img" ? [cloneImage] : [];
    }
  };

  app.exporter.copyResolvedImageSources(originalNode, cloneNode);

  assert.strictEqual(cloneImage.attributes.src, "https://images.example/full-size.png");
  assert.strictEqual(cloneImage.attributes.srcset, undefined);
});

test("createMessageKey keeps duplicate detection stable across repeated scans", () => {
  const node = {
    getAttribute(name) {
      return name === "data-message-author-role" ? "assistant" : null;
    },
    textContent: "  Same answer\nwith   spacing  ",
    querySelectorAll(selector) {
      if (selector !== "img") {
        return [];
      }
      return [
        {
          currentSrc: "https://images.example/a.png",
          src: "",
          getAttribute() {
            return null;
          }
        }
      ];
    }
  };

  assert.strictEqual(
    app.exporter.createMessageKey(node),
    "assistant|Same answer with spacing|https://images.example/a.png"
  );
});

test("shouldPreserveNodeContents keeps interactive wrappers that contain media", () => {
  const mediaButton = {
    querySelector(selector) {
      return selector === "img, picture, video, canvas" ? { tagName: "IMG" } : null;
    }
  };
  const copyButton = {
    querySelector() {
      return null;
    }
  };

  assert.strictEqual(app.exporter.shouldPreserveNodeContents(mediaButton), true);
  assert.strictEqual(app.exporter.shouldPreserveNodeContents(copyButton), false);
});

test("cleanupClone routes removable selectors through media-preserving removal", () => {
  const exporterCode = fs.readFileSync(path.join(root, "exporter.js"), "utf8");
  assert(
    exporterCode.includes("clone.querySelectorAll(selector).forEach((node) => {") &&
      exporterCode.includes("removeOrUnwrapNoiseNode(node);"),
    "removal selector loop must preserve media instead of unconditional node.remove()"
  );
});

test("isExportablePageImage keeps large page media and rejects tiny UI images", () => {
  const largeImage = {
    naturalWidth: 1536,
    naturalHeight: 864,
    getBoundingClientRect() {
      return { width: 512, height: 288 };
    },
    getAttribute(name) {
      if (name === "class") return "rounded-lg object-cover";
      if (name === "alt") return "generated image";
      return "";
    }
  };
  const tinyThumb = {
    naturalWidth: 512,
    naturalHeight: 512,
    getBoundingClientRect() {
      return { width: 28, height: 28 };
    },
    getAttribute(name) {
      if (name === "class") return "h-7 w-auto rounded-sm opacity-50";
      if (name === "alt") return "\u5df2\u7f16\u8f91\u7684\u56fe\u7247";
      return "";
    }
  };

  assert.strictEqual(app.exporter.isExportablePageImage(largeImage), true);
  assert.strictEqual(app.exporter.isExportablePageImage(tinyThumb), false);
});

test("isExportablePageImage rejects profile avatars even when image is large", () => {
  const avatar = {
    naturalWidth: 1024,
    naturalHeight: 1024,
    getBoundingClientRect() {
      return { width: 256, height: 256 };
    },
    getAttribute(name) {
      if (name === "alt") return "\u4e2a\u4eba\u8d44\u6599\u56fe\u7247";
      if (name === "src") return "https://chatgpt.com/backend-api/estuary/public_content/enc/avatar";
      if (name === "class") return "rounded-full";
      return "";
    }
  };

  assert.strictEqual(app.exporter.isExportablePageImage(avatar), false);
});

test("getNodePageTop uses scroll container coordinates instead of window scroll", () => {
  const node = {
    getBoundingClientRect() {
      return { top: 50 };
    }
  };
  const scrollContainer = {
    scrollTop: 1000,
    getBoundingClientRect() {
      return { top: 10 };
    }
  };

  assert.strictEqual(app.exporter.getNodePageTop(node, scrollContainer), 1040);
});

test("findScrollContainer prefers the scrollable ancestor containing messages", () => {
  const conversation = {
    scrollHeight: 1800,
    clientHeight: 800,
    parentElement: null,
    contains(node) {
      return node === message;
    }
  };
  const sidebar = {
    scrollHeight: 3000,
    clientHeight: 800,
    parentElement: null,
    contains() {
      return false;
    }
  };
  const message = {
    parentElement: conversation,
    getAttribute(name) {
      return name === "data-message-author-role" ? "user" : null;
    },
    querySelector() {
      return null;
    }
  };
  const documentRef = {
    scrollingElement: sidebar,
    documentElement: sidebar,
    body: sidebar,
    querySelectorAll(selector) {
      if (selector === "article") return [message];
      if (selector === "[data-message-author-role]") return [message];
      return [];
    }
  };

  assert.strictEqual(app.exporter.findScrollContainer(documentRef), conversation);
});

test("findMessageNodes supports conversation-turn role attributes", () => {
  const turn = {
    getAttribute(name) {
      return name === "data-testid" ? "conversation-turn-abc" : name === "data-turn" ? "assistant" : null;
    },
    querySelector() {
      return null;
    }
  };
  const documentRef = {
    querySelectorAll(selector) {
      if (selector === "article") return [];
      if (selector.includes("[data-turn]")) return [turn];
      if (selector.includes("conversation-turn")) return [turn];
      return [];
    }
  };

  const nodes = app.exporter.findMessageNodes(documentRef);
  assert.strictEqual(nodes.length, 1);
  assert.strictEqual(nodes[0].getAttribute("data-testid"), "conversation-turn-abc");
});

test("findMessageNodes supports custom GPT presentation turns", () => {
  const userTurn = {
    textContent: "\u4f60\u8bf4\uff1aExample edit request",
    getAttribute() { return null; },
    contains(node) { return node === userTurn; },
    querySelector() { return null; }
  };
  const assistantTurn = {
    textContent: "ChatGPT \u8bf4\uff1a\u7f16\u8f91",
    getAttribute() { return null; },
    contains(node) { return node === assistantTurn; },
    querySelector() { return null; }
  };
  const wrapper = {
    textContent: "\u4f60\u8bf4\uff1aExample edit request ChatGPT \u8bf4\uff1a\u7f16\u8f91",
    getAttribute() { return null; },
    contains(node) { return node === userTurn || node === assistantTurn; },
    querySelector() { return null; }
  };
  const documentRef = {
    querySelectorAll(selector) {
      if (selector === "article") return [];
      if (selector.includes("[data-turn]")) return [];
      if (selector.includes("conversation-turn")) return [];
      return [wrapper, userTurn, assistantTurn];
    }
  };

  const nodes = app.exporter.findMessageNodes(documentRef);
  assert.strictEqual(nodes.length, 2);
  assert.strictEqual(nodes[0].textContent, "\u4f60\u8bf4\uff1aExample edit request");
  assert.strictEqual(nodes[1].textContent, "ChatGPT \u8bf4\uff1a\u7f16\u8f91");
});

test("sanitizePageMediaImage removes layout classes and fixed dimensions", () => {
  const image = {
    attrs: {
      class: "absolute h-7 w-auto object-cover",
      style: "width: 28px; height: 28px;",
      width: "28",
      height: "28",
      loading: "lazy",
      decoding: "async"
    },
    removeAttribute(name) {
      delete this.attrs[name];
    },
    setAttribute(name, value) {
      this.attrs[name] = value;
    },
    getAttribute(name) {
      return this.attrs[name] || "";
    }
  };

  app.exporter.sanitizePageMediaImage(image);

  assert.strictEqual(image.attrs.class, "chatgpt-exported-page-media-image");
  assert.strictEqual(image.attrs.style, undefined);
  assert.strictEqual(image.attrs.width, undefined);
  assert.strictEqual(image.attrs.height, undefined);
});
