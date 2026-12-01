(function () {
  "use strict";
  const root = window.ChatGPTSingleHtmlExporter || {};
  const rows = [
    ["Automatically export entire conversation", "自动导出整个对话", "会話全体を自動エクスポート"],
    ["Manually select messages to export", "手动选择消息导出", "メッセージを手動選択してエクスポート"],
    ["Click messages to select or deselect · {count} selected", "点击消息选择或取消 · 已选 {count} 条", "クリックして選択・解除 · {count} 件選択中"],
    ["Select one or more messages before choosing an export format.", "请先选择一条或多条消息，再选择导出格式。", "メッセージを選択してから形式を選んでください。"],
    ["Some selected messages are no longer on the page. Select them again before exporting.", "部分所选消息已离开页面，请重新选择后导出。", "選択したメッセージの一部がページから外れました。選び直してください。"],
    ["Manual selection: {count} selected. Keep clicking messages, then open the menu to choose a format.", "手动选择：已选 {count} 条。可继续点击消息，再打开菜单选择格式。", "手動選択：{count} 件。続けて選択し、メニューから形式を選んでください。"],
    ["Export ChatGPT conversation", "导出 ChatGPT 对话", "ChatGPT の会話をエクスポート"],
    ["Export selected answer…", "导出指定回答…", "回答を選んでエクスポート…"],
    ["Select another answer…", "重新选择回答…", "別の回答を選択…"],
    ["Include corresponding question (already loaded)", "包含对应提问（需已加载）", "対応する質問を含める（読み込み済み）"],
    ["Cancel selection / Export entire conversation", "取消选择 / 导出整个对话", "選択解除 / 会話全体をエクスポート"],
    ["Offline document with images and layout", "离线网页，保留图片和布局", "画像とレイアウトを保持するオフライン文書"],
    ["Editable and portable text", "适合编辑和迁移", "編集や移行に適したテキスト"],
    ["Structured conversation backup", "结构化对话备份", "構造化された会話バックアップ"],
    ["Plain text for broad compatibility", "纯文本，兼容性好", "互換性の高いプレーンテキスト"],
    ["Click an assistant answer to export. Press Escape to cancel.", "点击要导出的回答；按 Esc 取消。", "エクスポートする回答をクリックしてください。Esc でキャンセルします。"],
    ["Entire-conversation export selected.", "已切换为导出整个对话。", "会話全体のエクスポートに切り替えました。"],
    ["The selected answer is no longer available. Select it again.", "所选回答已失效，请重新选择。", "選択した回答が見つかりません。選び直してください。"],
    ["The corresponding question is not loaded. Scroll to it and select again, or disable this option.", "对应提问尚未加载，请滚动到提问附近重新选择，或取消勾选。", "対応する質問が未読み込みです。質問までスクロールして選び直すか、この設定を解除してください。"],
    ["Export failed.", "导出失败。", "エクスポートに失敗しました。"],
    ["Could not confirm that history reached the top and stabilized. No incomplete backup was exported.", "无法确认历史记录已回到顶部并加载稳定，未导出不完整备份。", "履歴の先頭と読み込みの安定を確認できませんでした。不完全なバックアップは出力していません。"],
    ["Visible images have not finished loading. Wait for them and retry. No backup was exported.", "可见图片尚未加载完成，请等待后重试。未导出备份。", "表示中の画像が読み込み中です。完了後に再試行してください。バックアップは出力していません。"],
    ["The scroll position changed after history loaded. Retry; no truncated backup was exported.", "历史加载后滚动位置发生变化，请重试。未导出截断备份。", "履歴読み込み後にスクロール位置が変わりました。再試行してください。不完全なバックアップは出力していません。"],
    ["Scanning timed out before the conversation end was confirmed. No incomplete backup was exported.", "扫描超时，尚未确认对话结尾。未导出不完整备份。", "会話の末尾を確認する前にタイムアウトしました。不完全なバックアップは出力していません。"],
    ["No ChatGPT messages found on the current page.", "当前页面未找到 ChatGPT 消息。", "現在のページに ChatGPT のメッセージが見つかりません。"],
    ["The selected answer is no longer on the page. Select it again.", "所选回答已离开页面，请重新选择。", "選択した回答がページから外れました。選び直してください。"],
    ["Images in the selection have not finished loading. Try again shortly.", "所选内容中的图片尚未加载完成，请稍后重试。", "選択範囲の画像が読み込み中です。しばらくして再試行してください。"],
    ["Reading conversation and preparing {format}...", "正在读取对话并准备 {format}…", "会話を読み込み、{format} を準備中…"],
    ["Scanning... {messages} messages, {images} images", "扫描中… {messages} 条消息，{images} 张图片", "スキャン中… メッセージ {messages} 件、画像 {images} 枚"],
    ["Processing... {current}/{total}", "处理中… {current}/{total}", "処理中… {current}/{total}"],
    ["Downloaded {format}: {messages} messages, {images} images, {failed} failed", "已下载 {format}：{messages} 条消息，{images} 张图片，{failed} 张失败", "{format} をダウンロードしました：メッセージ {messages} 件、画像 {images} 枚、失敗 {failed} 件"]
  ];
  let language = "en";
  try { const saved = window.localStorage.getItem("cgpt-exporter-language"); if (["en", "zh", "ja"].includes(saved)) language = saved; } catch (_) { /* Storage may be blocked. */ }
  function setLanguage(value) {
    language = ["en", "zh", "ja"].includes(value) ? value : "en";
    try { window.localStorage.setItem("cgpt-exporter-language", language); } catch (_) { /* Keep the in-memory preference. */ }
  }
  function t(key, values) {
    const row = rows.find((entry) => entry[0] === key);
    const text = row ? row[{ en: 0, zh: 1, ja: 2 }[language]] : key;
    return text.replace(/\{(\w+)\}/g, (match, name) => values && values[name] !== undefined ? String(values[name]) : match);
  }
  root.i18n = { t, setLanguage, getLanguage: () => language, rows };
  window.ChatGPTSingleHtmlExporter = root;
}());
