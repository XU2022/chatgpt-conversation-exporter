(function () {
  "use strict";

  const root = window.ChatGPTSingleHtmlExporter || {};

  const removalSelectors = [
    "[aria-hidden=\"true\"]",
    "[data-testid*=\"copy\"]",
    "[data-testid*=\"feedback\"]",
    "[data-testid*=\"share\"]",
    "svg"
  ];

  function normalizeRole(role) {
    return role === "user" || role === "assistant" ? role : null;
  }

  function getMessageRole(node) {
    const unitKey = node.getAttribute("data-chatgpt-search-unit-key") || "";
    const unitRole = unitKey.match(/:(user|assistant)$/);
    if (unitRole) return unitRole[1];
    const conversationRole = normalizeRole(node.getAttribute("data-conversation-role"));
    if (conversationRole) return conversationRole;
    if (node.getAttribute("data-chatgpt-search-message-ids") &&
        node.querySelector('[data-testid="generated-image-gallery"]') &&
        !node.querySelector('[data-user-message-bubble="true"]')) return "assistant";
    const directRole = normalizeRole(node.getAttribute("data-message-author-role"));
    if (directRole) {
      return directRole;
    }

    const alternateRole = normalizeRole(
      node.getAttribute("data-turn") ||
      node.getAttribute("data-turn-role") ||
      node.getAttribute("data-role")
    );
    if (alternateRole) {
      return alternateRole;
    }

    const roleNode = node.querySelector("[data-message-author-role]");
    if (roleNode) {
      return normalizeRole(roleNode.getAttribute("data-message-author-role"));
    }

    const text = normalizeText(node.textContent);
    if (/^\u4f60\u8bf4\uff1a/.test(text)) {
      return "user";
    }
    if (/^ChatGPT \u8bf4\uff1a/.test(text)) {
      return "assistant";
    }

    return null;
  }

  function findMessageNodes(doc) {
    const documentRef = doc || document;
    // The current virtualized layout exposes a content unit containing both
    // the message body and attachments. Speaker headings are separate nodes.
    const contentUnits = Array.from(documentRef.querySelectorAll(
      '[data-chatgpt-search-unit-key], [data-chatgpt-search-message-ids]'
    )).filter((node) => (node.getAttribute("data-chatgpt-search-unit-key") ||
      node.getAttribute("data-chatgpt-search-message-ids")) && getMessageRole(node));
    if (contentUnits.length) {
      return contentUnits.filter((node) => !contentUnits.some(
        (other) => other !== node && typeof other.contains === "function" && other.contains(node)
      ));
    }
    function resolveTurns(nodes) {
      const result = [];
      for (let node of nodes) {
        const role = getMessageRole(node);
        if (!role) continue;
        const labelOnly = (element) => /^(\u4f60\u8bf4\uff1a|ChatGPT \u8bf4\uff1a)$/.test(normalizeText(element.textContent)) &&
          !element.querySelector("img, canvas, video");
        while (labelOnly(node) && node.parentElement) {
          const parent = node.parentElement;
          // Do not cross into a wrapper containing both speakers.
          const text = normalizeText(parent.textContent);
          if (/\u4f60\u8bf4\uff1a/.test(text) && /ChatGPT \u8bf4\uff1a/.test(text)) break;
          if (parent.tagName === "MAIN" || parent.tagName === "BODY") break;
          node = parent;
        }
        if (!labelOnly(node) && !result.includes(node)) result.push(node);
      }
      return result;
    }
    const articleNodes = Array.from(documentRef.querySelectorAll("article"))
      .filter((node) => getMessageRole(node));

    if (articleNodes.length > 0) {
      const resolved = resolveTurns(articleNodes);
      if (resolved.length) return resolved;
    }

    const roleNodes = Array.from(documentRef.querySelectorAll(
      "[data-message-author-role], [data-turn], [data-turn-role], [data-role]"
    )).filter((node) => getMessageRole(node));
    if (roleNodes.length > 0) {
      const resolved = resolveTurns(roleNodes);
      if (resolved.length) return resolved;
    }

    // Recent ChatGPT layouts identify each turn with a conversation-turn
    // test id while putting the role on a sibling/ancestor attribute.
    const turnNodes = Array.from(documentRef.querySelectorAll(
      "[data-testid^=\"conversation-turn-\"], [data-testid^=\"conversation-turn\"]"
    )).filter((node) => getMessageRole(node));
    if (turnNodes.length > 0) {
      const resolved = resolveTurns(turnNodes);
      if (resolved.length) return resolved;
    }

    // Custom GPT pages currently expose turns as presentation nodes with a
    // visible speaker label instead of message data attributes. Keep only the
    // smallest matching nodes so the main conversation wrapper is excluded.
    const labeledNodes = Array.from(documentRef.querySelectorAll(
      "main [role=\"presentation\"], [role=\"main\"] [role=\"presentation\"], main *, [role=\"main\"] *"
    )).filter((node) => {
      if (!getMessageRole(node)) {
        return false;
      }
      const text = normalizeText(node.textContent);
      const contentText = text.replace(/^(\u4f60\u8bf4\uff1a|ChatGPT \u8bf4\uff1a)/, "").trim();
      const hasContent = contentText.length > 0 || node.querySelector("img, canvas, video");
      return hasContent;
    });
    return labeledNodes.filter((node) => !labeledNodes.some(
      (other) => other !== node && node.contains(other)
    ));
  }

  function wait(ms) {
    return new Promise((resolve) => setTimeout(resolve, ms));
  }

  function normalizeText(text) {
    return String(text || "").replace(/\s+/g, " ").trim();
  }

  function getNodePageTop(node, scrollContainer) {
    if (!node || typeof node.getBoundingClientRect !== "function") {
      return Number.MAX_SAFE_INTEGER;
    }

    const rect = node.getBoundingClientRect();
    if (scrollContainer && typeof scrollContainer.getBoundingClientRect === "function") {
      const containerRect = scrollContainer.getBoundingClientRect();
      return Math.round((getScanScrollTop(scrollContainer) + rect.top - containerRect.top) * 1000) / 1000;
    }

    const scrollTop = window.scrollY || document.documentElement.scrollTop || document.body.scrollTop || 0;

    return Math.round((rect.top + scrollTop) * 1000) / 1000;
  }

  function isReverseScroll(element) {
    return typeof window.getComputedStyle === "function" &&
      window.getComputedStyle(element).flexDirection === "column-reverse";
  }

  function getScanScrollTop(element) {
    return isReverseScroll(element)
      ? Math.max(0, element.scrollHeight - element.clientHeight + element.scrollTop)
      : element.scrollTop;
  }

  function setScanScrollTop(element, value) {
    const range = Math.max(0, element.scrollHeight - element.clientHeight);
    element.scrollTop = isReverseScroll(element) ? Math.min(value, range) - range : value;
  }

  async function prepareScanTop(doc, container, options) {
    const config = options || {};
    const pause = config.pauseMs || 700;
    const stableMs = config.topStableMs || 5000;
    let signature = "";
    let stableSince = Date.now();
    for (let attempt = 0; attempt < (config.topMaxPasses || 120); attempt += 1) {
      // Move in viewport-sized steps so lazy history observers see each region.
      const position = getScanScrollTop(container);
      setScanScrollTop(container, Math.max(0, position - Math.max(200, container.clientHeight * 0.8)));
      await wait(pause);
      const current = `${container.scrollHeight}|${findMessageNodes(doc).map(createMessageKey).join(";")}`;
      const busy = container.querySelector && container.querySelector('[aria-busy="true"], [role="progressbar"]');
      if (getScanScrollTop(container) > 1 || current !== signature || busy) {
        stableSince = Date.now();
      }
      signature = current;
      if (getScanScrollTop(container) <= 1 && !busy && Date.now() - stableSince >= stableMs) return;
    }
    throw new Error("Could not confirm that history reached the top and stabilized. No incomplete backup was exported.");
  }

  function createMessageKey(node) {
    const identityNode = typeof node.querySelector === "function"
      ? node.querySelector("[data-chatgpt-search-message-ids]") : null;
    const identity = node.getAttribute("data-chatgpt-search-message-ids") ||
      (identityNode && identityNode.getAttribute("data-chatgpt-search-message-ids"));
    if (identity) return `${getMessageRole(node)}|${identity}`;
    const role = getMessageRole(node) || "unknown";
    const text = normalizeText(node.textContent).slice(0, 500);
    const imageSources = Array.from(node.querySelectorAll("img"))
      .map(getResolvedImageSource)
      .filter(Boolean)
      .join(",");

    return `${role}|${text}|${imageSources}`;
  }

  function isExportablePageImage(image) {
    const className = image.getAttribute("class") || "";
    const alt = image.getAttribute("alt") || "";
    const src = getResolvedImageSource(image);
    const rect = typeof image.getBoundingClientRect === "function"
      ? image.getBoundingClientRect()
      : { width: 0, height: 0 };
    const renderedWidth = rect.width || 0;
    const renderedHeight = rect.height || 0;
    const naturalWidth = image.naturalWidth || 0;
    const naturalHeight = image.naturalHeight || 0;
    const renderedArea = renderedWidth * renderedHeight;
    const naturalArea = naturalWidth * naturalHeight;

    if (/h-7|w-auto|opacity-50|avatar|icon|rounded-full/i.test(className)) {
      return false;
    }

    if (/\u4e2a\u4eba\u8d44\u6599\u56fe\u7247|profile picture|avatar/i.test(alt) || /public_content\/enc/i.test(src)) {
      return false;
    }

    if (/\u5df2\u7f16\u8f91\u7684\u56fe\u7247/.test(alt) && renderedWidth <= 96 && renderedHeight <= 96) {
      return false;
    }

    return renderedArea >= 30000 || naturalArea >= 250000;
  }

  function sanitizePageMediaImage(image) {
    ["class", "style", "width", "height", "loading", "decoding", "sizes", "srcset"].forEach((name) => {
      image.removeAttribute(name);
    });
    image.setAttribute("class", "chatgpt-exported-page-media-image");
  }

  function snapshotVisiblePageMedia(doc, snapshots, scrollContainer) {
    const documentRef = doc || document;
    const images = Array.from(documentRef.querySelectorAll("img"));
    const scanState = snapshots.scanState || { nextTieBreaker: 1 };
    snapshots.scanState = scanState;

    for (const image of images) {
      if (!isExportablePageImage(image)) {
        continue;
      }

      const src = getResolvedImageSource(image);
      if (!src || snapshots.has(src)) {
        continue;
      }

      const clone = image.cloneNode(true);
      clone.setAttribute("src", src);
      sanitizePageMediaImage(clone);
      snapshots.set(src, {
        node: clone,
        order: getNodePageTop(image, scrollContainer),
        tieBreaker: scanState.nextTieBreaker
      });
      scanState.nextTieBreaker += 1;
    }

    return snapshots.size;
  }

  function snapshotVisibleMessages(doc, snapshots, scrollContainer) {
    const nodes = findMessageNodes(doc);
    const scanState = snapshots.scanState || { nextTieBreaker: 1 };
    snapshots.scanState = scanState;

    for (const node of nodes) {
      const key = createMessageKey(node);
      if (!key) {
        continue;
      }
      const previous = snapshots.get(key);
      const sources = Array.from(node.querySelectorAll("img")).map(getResolvedImageSource).filter(Boolean);
      if (previous) {
        const oldSources = Array.from(previous.node.querySelectorAll("img")).map(getResolvedImageSource).filter(Boolean);
        // Never replace a complete snapshot with a virtualized placeholder.
        if (sources.length <= oldSources.length) continue;
      }

      const clone = node.cloneNode(true);
      copyResolvedImageSources(node, clone);
      snapshots.set(key, {
        node: clone,
        order: previous ? previous.order : getNodePageTop(node, scrollContainer),
        tieBreaker: previous ? previous.tieBreaker : scanState.nextTieBreaker
      });
      if (!previous) scanState.nextTieBreaker += 1;
    }

    return snapshots.size;
  }

  async function waitForVisibleMedia(doc, container, timeoutMs) {
    const started = Date.now();
    let stable = 0;
    let lastSignature = "";
    while (Date.now() - started < timeoutMs) {
      const bounds = container.getBoundingClientRect();
      const nodes = findMessageNodes(doc).filter((node) => {
        const rect = node.getBoundingClientRect();
        return rect.bottom > bounds.top && rect.top < bounds.bottom;
      });
      let pending = false;
      const signature = nodes.map((node) => {
        const images = Array.from(node.querySelectorAll("img"));
        if (node.querySelector('[data-testid="generated-image-gallery"]') && images.length === 0) pending = true;
        if (images.some((img) => !getResolvedImageSource(img) || !img.complete || !img.naturalWidth)) pending = true;
        return images.map(getResolvedImageSource).join(";");
      }).join("|");
      stable = !pending && signature === lastSignature ? stable + 1 : 0;
      lastSignature = signature;
      if (stable >= 4) return;
      await wait(300);
    }
    throw new Error("Visible images have not finished loading. Wait for them and retry. No backup was exported.");
  }

  function findScrollContainer(doc) {
    const documentRef = doc || document;
    const thread = typeof documentRef.querySelector === "function"
      ? documentRef.querySelector("main .thread-scroll-container, [role='main'] .thread-scroll-container") : null;
    if (thread) return thread;
    const messageNodes = findMessageNodes(documentRef);
    const candidates = [];
    const seen = new Set();
    const addCandidate = (element) => {
      if (element && !seen.has(element)) {
        seen.add(element);
        candidates.push(element);
      }
    };

    addCandidate(documentRef.scrollingElement);
    addCandidate(documentRef.documentElement);
    addCandidate(documentRef.body);

    // Prefer scrollable ancestors of actual messages. The sidebar can have a
    // larger scroll range than the conversation, so page-wide height alone is
    // not a reliable signal after the ChatGPT layout changed.
    for (const node of messageNodes) {
      let ancestor = node.parentElement;
      while (ancestor) {
        addCandidate(ancestor);
        ancestor = ancestor.parentElement;
      }
    }

    let best = documentRef.scrollingElement || documentRef.documentElement;
    let bestScore = -1;

    for (const element of candidates) {
      if (!element) {
        continue;
      }

      const scrollableDistance = element.scrollHeight - element.clientHeight;
      if (typeof window.getComputedStyle === "function" &&
          element !== documentRef.scrollingElement &&
          !/auto|scroll|overlay/.test(window.getComputedStyle(element).overflowY)) {
        continue;
      }
      if (scrollableDistance <= 0) {
        continue;
      }

      const containingMessages = messageNodes.filter((node) => element === node || element.contains(node));
      const messageCount = containingMessages.length;
      const averageDepth = messageCount > 0
        ? containingMessages.reduce((total, node) => {
          let depth = 0;
          let current = node;
          while (current && current !== element) {
            current = current.parentElement;
            depth += 1;
          }
          return total + depth;
        }, 0) / messageCount
        : Number.MAX_SAFE_INTEGER;
      // Message coverage is primary; among containers covering the same
      // messages, prefer the closest scrollable ancestor over body/html.
      const score = messageCount > 0
        ? (messageCount * 1000000000) - (averageDepth * 1000000) + Math.min(scrollableDistance, 1000000)
        : scrollableDistance;
      if (score > bestScore) {
        best = element;
        bestScore = score;
      }
    }

    return best;
  }

  async function collectMessageSnapshotsByScrolling(options) {
    const config = options || {};
    const documentRef = config.document || document;
    const scrollContainer = config.scrollContainer || findScrollContainer(documentRef);
    const snapshots = new Map();
    const pageMediaSnapshots = config.pageMediaSnapshots || new Map();
    const scanState = config.scanState || { nextTieBreaker: 1 };
    snapshots.scanState = scanState;
    pageMediaSnapshots.scanState = scanState;
    const originalScrollTop = scrollContainer.scrollTop || 0;
    const pauseMs = config.pauseMs || 700;
    const maxPasses = config.maxPasses || 240;
    const maxDurationMs = config.maxDurationMs || 180000;
    const startedAt = Date.now();
    let stablePasses = 0;
    let previousSize = -1;

    // Loading older turns can prepend content and move scrollTop back down.
    // Reapply the top position until both height and mounted turns stabilize.
    try {
      await prepareScanTop(documentRef, scrollContainer, config);
    } catch (error) {
      scrollContainer.scrollTop = originalScrollTop;
      throw error;
    }

    for (let pass = 0; pass < maxPasses; pass += 1) {
      try {
        await waitForVisibleMedia(documentRef, scrollContainer, config.mediaTimeoutMs || 12000);
        // Image hydration can expand history and shift the scroll anchor after
        // the initial top check. Re-establish the top before the first capture.
        if (pass === 0 && getScanScrollTop(scrollContainer) > 1) {
          await prepareScanTop(documentRef, scrollContainer, config);
          await waitForVisibleMedia(documentRef, scrollContainer, config.mediaTimeoutMs || 12000);
          if (getScanScrollTop(scrollContainer) > 1) throw new Error("The scroll position changed after history loaded. Retry; no truncated backup was exported.");
        }
      } catch (error) {
        scrollContainer.scrollTop = originalScrollTop;
        throw error;
      }
      const currentSize = snapshotVisibleMessages(documentRef, snapshots, scrollContainer);
      const pageMediaCount = snapshotVisiblePageMedia(documentRef, pageMediaSnapshots, scrollContainer);

      if (typeof config.onScanProgress === "function") {
        config.onScanProgress({
          pass: pass + 1,
          messageCount: currentSize,
          pageMediaCount,
          scrollTop: scrollContainer.scrollTop,
          scrollHeight: scrollContainer.scrollHeight
        });
      }

      const atBottom = Math.ceil(getScanScrollTop(scrollContainer) + scrollContainer.clientHeight) >= scrollContainer.scrollHeight;
      if (currentSize === previousSize) {
        stablePasses += 1;
      } else {
        stablePasses = 0;
      }

      if (atBottom && stablePasses >= 2) {
        break;
      }

      previousSize = currentSize;
      const currentScrollTop = getScanScrollTop(scrollContainer);
      const nextScrollTop = Math.min(
        currentScrollTop + Math.max(400, Math.floor(scrollContainer.clientHeight * 0.75)),
        Math.max(0, scrollContainer.scrollHeight - scrollContainer.clientHeight)
      );
      setScanScrollTop(scrollContainer, nextScrollTop);
      if (nextScrollTop <= currentScrollTop && stablePasses >= 2) {
        break;
      }
      if (Date.now() - startedAt >= maxDurationMs) {
        scrollContainer.scrollTop = originalScrollTop;
        throw new Error("Scanning timed out before the conversation end was confirmed. No incomplete backup was exported.");
      }
      await wait(pauseMs);
    }

    snapshotVisibleMessages(documentRef, snapshots, scrollContainer);
    snapshotVisiblePageMedia(documentRef, pageMediaSnapshots, scrollContainer);
    scrollContainer.scrollTop = originalScrollTop;

    return Array.from(snapshots.values());
  }

  function cleanupClone(clone) {
    clone.querySelectorAll("button, [role=\"button\"]").forEach((node) => {
      removeOrUnwrapNoiseNode(node);
    });

    for (const selector of removalSelectors) {
      clone.querySelectorAll(selector).forEach((node) => {
        removeOrUnwrapNoiseNode(node);
      });
    }

    clone.querySelectorAll("a[href]").forEach((anchor) => {
      anchor.setAttribute("target", "_blank");
      anchor.setAttribute("rel", "noopener noreferrer");
    });

    clone.querySelectorAll("script, style, noscript").forEach((node) => node.remove());
    // Source gallery heights/transforms are viewport layout, not export layout.
    [clone, ...Array.from(clone.querySelectorAll("*"))].forEach((node) => {
      node.removeAttribute("style");
      node.removeAttribute("class");
      if (node.tagName === "IMG") {
        node.removeAttribute("width");
        node.removeAttribute("height");
      }
    });
  }

  function shouldPreserveNodeContents(node) {
    return Boolean(node.querySelector("img, picture, video, canvas"));
  }

  function removeOrUnwrapNoiseNode(node) {
    if (shouldPreserveNodeContents(node)) {
      node.replaceWith(...Array.from(node.childNodes));
      return;
    }

    node.remove();
  }

  function getMediaDiagnostics(node) {
    const images = Array.from(node.querySelectorAll("img"));
    const mediaSourceSample = images.slice(0, 20).map((image) => ({
      alt: image.getAttribute("alt") || "",
      className: image.getAttribute("class") || "",
      srcPrefix: getResolvedImageSource(image).slice(0, 140)
    }));

    return {
      imgCount: images.length,
      pictureCount: node.querySelectorAll("picture").length,
      canvasCount: node.querySelectorAll("canvas").length,
      videoCount: node.querySelectorAll("video").length,
      buttonCount: node.querySelectorAll("button, [role=\"button\"]").length,
      mediaButtonCount: Array.from(node.querySelectorAll("button, [role=\"button\"]"))
        .filter(shouldPreserveNodeContents).length,
      backgroundImageCount: Array.from(node.querySelectorAll("[style]"))
        .filter((element) => /background-image\s*:/i.test(element.getAttribute("style") || "")).length,
      mediaSourceSample
    };
  }

  function getResolvedImageSource(image) {
    const currentSrc = image.currentSrc || "";
    const directSrc = image.src || image.getAttribute("src") || "";
    const srcset = image.getAttribute("srcset") || "";

    if (currentSrc) {
      return currentSrc;
    }

    if (directSrc) {
      return directSrc;
    }

    if (srcset) {
      const firstCandidate = srcset.split(",")[0].trim().split(/\s+/)[0];
      return firstCandidate || "";
    }

    return "";
  }

  function copyResolvedImageSources(originalNode, cloneNode) {
    const originalImages = Array.from(originalNode.querySelectorAll("img"));
    const cloneImages = Array.from(cloneNode.querySelectorAll("img"));

    cloneImages.forEach((cloneImage, index) => {
      const originalImage = originalImages[index];
      if (!originalImage) {
        return;
      }

      const resolvedSrc = getResolvedImageSource(originalImage);
      if (!resolvedSrc) {
        return;
      }

      cloneImage.setAttribute("src", resolvedSrc);
      cloneImage.removeAttribute("srcset");
      cloneImage.removeAttribute("sizes");
    });
  }

  async function embedImages(clone) {
    const utils = root.utils;
    const imageResults = [];
    const images = Array.from(clone.querySelectorAll("img"));

    for (const image of images) {
      const originalSrc = image.currentSrc || image.getAttribute("src") || "";
      const record = {
        originalSrc,
        embedded: false,
        mimeType: null
      };

      if (!originalSrc || originalSrc.startsWith("data:")) {
        record.embedded = Boolean(originalSrc);
        if (originalSrc.startsWith("data:")) {
          record.mimeType = originalSrc.slice(5, originalSrc.indexOf(";"));
        }
        imageResults.push(record);
        continue;
      }

      try {
        const converted = await utils.imageToBase64(originalSrc);
        image.setAttribute("src", converted.dataUrl);
        image.removeAttribute("srcset");
        image.removeAttribute("sizes");
        record.embedded = true;
        record.mimeType = converted.mimeType;
      } catch (error) {
        const warning = document.createElement("div");
        warning.className = "image-warning";
        warning.textContent = "[Image could not be embedded. Original src retained.]";
        image.before(warning);
      }

      imageResults.push(record);
    }

    return imageResults;
  }

  async function parseMessage(node, index) {
    const role = getMessageRole(node);
    if (!role) {
      return null;
    }

    const clone = node.cloneNode(true);
    copyResolvedImageSources(node, clone);
    const rawDiagnostics = getMediaDiagnostics(clone);
    cleanupClone(clone);
    const cleanDiagnostics = getMediaDiagnostics(clone);
    const images = await embedImages(clone);
    const finalDiagnostics = getMediaDiagnostics(clone);

    return {
      index,
      role,
      html: clone.innerHTML.trim(),
      text: clone.textContent.trim(),
      images,
      diagnostics: {
        raw: rawDiagnostics,
        clean: cleanDiagnostics,
        final: finalDiagnostics
      }
    };
  }

  async function parsePageMedia(image, index) {
    const clone = image.cloneNode(true);
    sanitizePageMediaImage(clone);
    const originalSrc = clone.getAttribute("src") || "";
    const record = {
      originalSrc,
      embedded: false,
      mimeType: null
    };

    try {
      if (originalSrc.startsWith("data:")) {
        record.embedded = true;
        record.mimeType = originalSrc.slice(5, originalSrc.indexOf(";"));
      } else {
        const converted = await root.utils.imageToBase64(originalSrc);
        clone.setAttribute("src", converted.dataUrl);
        clone.removeAttribute("srcset");
        clone.removeAttribute("sizes");
        record.embedded = true;
        record.mimeType = converted.mimeType;
      }
    } catch (error) {
      const warning = document.createElement("div");
      warning.className = "image-warning";
      warning.textContent = "[Page media could not be embedded. Original src retained.]";
      clone.before(warning);
    }

    return {
      index,
      html: clone.outerHTML,
      alt: clone.getAttribute("alt") || "",
      images: [record]
    };
  }

  async function buildConversation(options) {
    const config = options || {};
    const documentRef = config.document || document;
    const locationRef = config.location || window.location;
    const pageMediaSnapshots = new Map();
    const nodes = config.selectedNodes
      ? await snapshotSelectedNodes(config.selectedNodes)
      : config.skipScrollScan
      ? findMessageNodes(documentRef).map((node, index) => ({ node, order: index + 1 }))
      : await collectMessageSnapshotsByScrolling({
        document: documentRef,
        pageMediaSnapshots,
        onScanProgress: config.onScanProgress
      });
    const messages = [];

    for (const record of nodes) {
      const parsed = await parseMessage(record.node, messages.length + 1);
      if (parsed) {
        parsed.captureOrder = record.order;
        parsed.tieBreaker = record.tieBreaker;
        messages.push(parsed);
        if (typeof config.onProgress === "function") {
          config.onProgress({
            current: messages.length,
            total: nodes.length
          });
        }
      }
    }

    const messageImageSources = new Set();
    messages.forEach((message) => {
      message.images.forEach((image) => {
        if (image.originalSrc) {
          messageImageSources.add(image.originalSrc);
        }
      });
    });

    const pageMediaNodes = Array.from(pageMediaSnapshots.entries())
      .filter(([src]) => !messageImageSources.has(src))
      .map(([, record]) => record);
    const pageMedia = [];

    for (const record of pageMediaNodes) {
      const parsed = await parsePageMedia(record.node, pageMedia.length + 1);
      parsed.captureOrder = record.order;
      parsed.tieBreaker = record.tieBreaker;
      pageMedia.push(parsed);
    }

    const timeline = messages.map((message) => ({
      type: "message",
      item: message,
      captureOrder: message.captureOrder,
      tieBreaker: message.tieBreaker || 0
    })).concat(pageMedia.map((item) => ({
      type: "pageMedia",
      item,
      captureOrder: item.captureOrder,
      tieBreaker: item.tieBreaker || 0
    }))).sort((a, b) => (a.captureOrder - b.captureOrder) || (a.tieBreaker - b.tieBreaker));

    const imageCount = messages.reduce((sum, message) => sum + message.images.length, 0) +
      pageMedia.reduce((sum, item) => sum + item.images.length, 0);
    const failedImageCount = messages.reduce(
      (sum, message) => sum + message.images.filter((image) => !image.embedded).length,
      0
    ) + pageMedia.reduce((sum, item) => sum + item.images.filter((image) => !image.embedded).length, 0);
    const diagnostics = {
      totals: {
        rawImgCount: messages.reduce((sum, message) => sum + message.diagnostics.raw.imgCount, 0),
        cleanImgCount: messages.reduce((sum, message) => sum + message.diagnostics.clean.imgCount, 0),
        finalImgCount: messages.reduce((sum, message) => sum + message.diagnostics.final.imgCount, 0),
        rawMediaButtonCount: messages.reduce((sum, message) => sum + message.diagnostics.raw.mediaButtonCount, 0),
        rawBackgroundImageCount: messages.reduce((sum, message) => sum + message.diagnostics.raw.backgroundImageCount, 0),
        pageMediaCandidateCount: pageMediaSnapshots.size,
        pageMediaExportedCount: pageMedia.length
      },
      messages: messages.map((message) => ({
        index: message.index,
        role: message.role,
        textPreview: message.text.slice(0, 120),
        raw: message.diagnostics.raw,
        clean: message.diagnostics.clean,
        final: message.diagnostics.final
      })),
      pageMedia: pageMedia.map((item) => ({
        index: item.index,
        captureOrder: item.captureOrder,
        alt: item.alt,
        originalSrcPrefix: item.images[0].originalSrc.slice(0, 140),
        embedded: item.images[0].embedded,
        mimeType: item.images[0].mimeType
      })),
      timeline: timeline.map((entry) => ({
        type: entry.type,
        index: entry.item.index,
        captureOrder: entry.captureOrder,
        tieBreaker: entry.tieBreaker
      }))
    };

    return {
      title: root.utils.getConversationTitle(documentRef),
      source: "ChatGPT",
      exporterVersion: root.version || "unknown",
      url: String(locationRef.href || ""),
      exportedAt: new Date().toISOString(),
      stats: {
        messageCount: messages.length,
        imageCount,
        failedImageCount
      },
      diagnostics,
      pageMedia,
      timeline,
      messages
    };
  }

  async function exportCurrentConversation(options) {
    const config = options || {};
    const format = config.format || "html";
    const conversation = await buildConversation(config);

    if (conversation.messages.length === 0) {
      throw new Error("No ChatGPT messages found on the current page.");
    }

    const rendered = root.template.renderDocument(conversation, format);
    const filename = root.utils.buildFilename(conversation.title + (config.selectedNodes ? "_selected-answer" : ""), new Date(), rendered.extension);

    root.utils.downloadFile(filename, rendered.content, rendered.mimeType);

    return {
      conversation,
      filename,
      content: rendered.content,
      format
    };
  }

  async function snapshotSelectedNodes(nodes) {
    if (!nodes.length || nodes.some((node) => !node.isConnected)) {
      throw new Error("The selected answer is no longer on the page. Select it again.");
    }
    const start = Date.now();
    while (true) {
      const pending = nodes.some((node) => Array.from(node.querySelectorAll("img"))
        .some((img) => !getResolvedImageSource(img) || !img.complete || !img.naturalWidth));
      if (!pending) break;
      if (Date.now() - start > 12000) throw new Error("Images in the selection have not finished loading. Try again shortly.");
      await wait(300);
    }
    return nodes.map((node, index) => {
      if (!node.isConnected) throw new Error("The selected answer is no longer on the page. Select it again.");
      const clone = node.cloneNode(true);
      copyResolvedImageSources(node, clone);
      return { node: clone, order: index + 1, tieBreaker: index + 1 };
    });
  }

  root.exporter = {
    buildConversation,
    snapshotSelectedNodes,
    collectMessageSnapshotsByScrolling,
    cleanupClone,
    copyResolvedImageSources,
    createMessageKey,
    embedImages,
    exportCurrentConversation,
    findMessageNodes,
    findScrollContainer,
    getMediaDiagnostics,
    getMessageRole,
    getNodePageTop,
    getResolvedImageSource,
    isExportablePageImage,
    normalizeRole,
    parseMessage,
    parsePageMedia,
    removeOrUnwrapNoiseNode,
    sanitizePageMediaImage,
    snapshotVisiblePageMedia,
    snapshotVisibleMessages,
    prepareScanTop,
    shouldPreserveNodeContents
  };

  window.ChatGPTSingleHtmlExporter = root;
}());
