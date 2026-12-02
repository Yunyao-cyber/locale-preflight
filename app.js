import {
  analyzeLocales,
  buildMarkdownReport,
  detectLocaleFromFilename,
  SAMPLE_LOCALES
} from "./scanner.js";

const elements = {
  sourceFile: document.querySelector("#sourceFile"),
  targetFile: document.querySelector("#targetFile"),
  sourceInput: document.querySelector("#sourceInput"),
  targetInput: document.querySelector("#targetInput"),
  targetLocaleSelect: document.querySelector("#targetLocaleSelect"),
  sourceMeta: document.querySelector("#sourceMeta"),
  targetMeta: document.querySelector("#targetMeta"),
  sourcePanelTitle: document.querySelector("#sourcePanelTitle"),
  targetPanelTitle: document.querySelector("#targetPanelTitle"),
  runButton: document.querySelector("#runButton"),
  sampleButton: document.querySelector("#sampleButton"),
  heroSampleButton: document.querySelector("#heroSampleButton"),
  clearButton: document.querySelector("#clearButton"),
  errorBanner: document.querySelector("#errorBanner"),
  results: document.querySelector("#results"),
  resultTitle: document.querySelector("#resultTitle"),
  scoreRing: document.querySelector("#scoreRing"),
  scoreValue: document.querySelector("#scoreValue"),
  scoreLabel: document.querySelector("#scoreLabel"),
  scoreMessage: document.querySelector("#scoreMessage"),
  missingCount: document.querySelector("#missingCount"),
  placeholderCount: document.querySelector("#placeholderCount"),
  emptyCount: document.querySelector("#emptyCount"),
  otherCount: document.querySelector("#otherCount"),
  issueSummary: document.querySelector("#issueSummary"),
  issueList: document.querySelector("#issueList"),
  filterGroup: document.querySelector("#filterGroup"),
  copyReportButton: document.querySelector("#copyReportButton"),
  downloadButton: document.querySelector("#downloadButton"),
  toast: document.querySelector("#toast")
};

const state = {
  sourceName: "source.json",
  targetName: "target.json",
  result: null,
  generatedAt: "",
  filter: "all"
};

const MAX_FILE_SIZE = 2 * 1024 * 1024;
const MAX_PASTED_SIZE = 2 * 1024 * 1024;
const IS_ZH = document.documentElement.lang.toLowerCase().startsWith("zh");
const UI = IS_ZH
  ? {
      characters: (count, lines) => `${count} 个字符 · ${lines} 行`,
      noFile: "未加载文件",
      fileTooLarge: "当前版本最多支持 2 MB 的文件。",
      bothLocalesRequired: "请先加载源语言和目标语言文件。",
      inputTooLarge: "当前版本中，每个语言文件最多支持 200 万个字符。",
      healthy: "这次构建看起来很健康。",
      review: "发布前需要复核。",
      noIssues: "未发现受支持的本地化问题。发布前仍建议做最后一次界面检查。",
      issuesFound: (count) =>
        `发现 ${count} 个问题。发布前请先处理错误。`,
      issueSummary: (count, coverage) =>
        `${count} 个问题 · 键覆盖率 ${coverage}%`,
      noFilteredIssues: "没有符合当前筛选条件的问题。",
      reportCopied: "Markdown 报告已复制。",
      reportDownloaded: "JSON 报告已下载。"
    }
  : {
      characters: (count, lines) => `${count} characters · ${lines} lines`,
      noFile: "No file loaded",
      fileTooLarge: "This MVP accepts files up to 2 MB.",
      bothLocalesRequired: "Load both a source locale and a target locale first.",
      inputTooLarge:
        "Each locale input is limited to 2 million characters in this MVP.",
      healthy: "This build looks healthy.",
      review: "Review before release.",
      noIssues:
        "No supported localization issues were found. Run a final visual QA before release.",
      issuesFound: (count) =>
        `${count} issue${count === 1 ? "" : "s"} found. Review errors before release.`,
      issueSummary: (count, coverage) =>
        `${count} issue${count === 1 ? "" : "s"} · ${coverage}% key coverage`,
      noFilteredIssues: "No issues match this filter.",
      reportCopied: "Markdown report copied",
      reportDownloaded: "JSON report downloaded"
    };

const GRADE_LABELS = {
  "Ready to ship": "可以发布",
  "Review recommended": "建议复核",
  "Needs attention": "需要处理",
  "High release risk": "发布风险较高"
};

const ISSUE_LABELS = {
  missing_key: "缺少翻译",
  missing_plural: "缺少复数形式",
  extra_key: "多余翻译",
  empty_value: "空翻译",
  placeholder_mismatch: "占位符不一致",
  tag_mismatch: "HTML 标签不一致",
  identical_value: "疑似未翻译",
  long_value: "文案可能过长"
};

function localizedIssueTitle(issue) {
  return IS_ZH ? ISSUE_LABELS[issue.type] || issue.title : issue.title;
}

function localizedIssueDetail(issue) {
  if (!IS_ZH) return issue.detail;
  const sourcePlaceholders = issue.sourcePlaceholders?.join(", ") || "无";
  const targetPlaceholders = issue.targetPlaceholders?.join(", ") || "无";
  if (issue.type === "placeholder_mismatch") {
    return `源文件使用 ${sourcePlaceholders}；目标文件使用 ${targetPlaceholders}。`;
  }
  if (issue.type === "tag_mismatch") {
    if (issue.detail.includes("Source contains unmatched")) {
      return "源文件包含未配对或嵌套错误的 HTML 标签。";
    }
    if (issue.detail.includes("Target contains unmatched")) {
      return "目标文件包含未配对或嵌套错误的 HTML 标签。";
    }
    return "目标使用了不同但结构完整的 HTML 标签，请确认这一改动是否有意。";
  }
  if (issue.type === "missing_key") {
    return "源文件包含这个键，但目标文件没有。";
  }
  if (issue.type === "missing_plural") {
    if (issue.occurrences) {
      return `有 ${issue.occurrences} 个翻译键缺少 ${issue.categories?.join("、") || "部分"} 复数类别，其他形式仍可能安全回退。`;
    }
    return issue.severity === "error"
      ? "缺少该语言所需的兜底复数形式。"
      : "缺少该语言的一个复数类别，其他类别仍可能安全回退。";
  }
  if (issue.type === "extra_key") {
    return "目标文件包含源文件中不存在的键。";
  }
  if (issue.type === "empty_value") {
    return "目标翻译为空。";
  }
  if (issue.type === "identical_value") {
    return `源文件和目标文件都是“${issue.source}”。`;
  }
  if (issue.type === "long_value") {
    return `目标文案 ${String(issue.target).length} 个字符，源文案 ${String(issue.source).length} 个字符，增加 ${issue.lengthIncreasePercent}%，存在较高排版风险。`;
  }
  return issue.detail;
}

function showToast(message) {
  elements.toast.textContent = message;
  elements.toast.classList.add("show");
  clearTimeout(showToast.timer);
  showToast.timer = setTimeout(() => elements.toast.classList.remove("show"), 2200);
}

function showError(message = "") {
  elements.errorBanner.hidden = !message;
  elements.errorBanner.textContent = message;
}

function updateMeta(side) {
  const isSource = side === "source";
  const input = isSource ? elements.sourceInput : elements.targetInput;
  const meta = isSource ? elements.sourceMeta : elements.targetMeta;
  const title = isSource ? elements.sourcePanelTitle : elements.targetPanelTitle;
  const name = isSource ? state.sourceName : state.targetName;
  const characters = input.value.length;
  const lines = input.value ? input.value.split(/\r?\n/).length : 0;
  title.textContent = name;
  meta.textContent = characters
    ? UI.characters(characters.toLocaleString(), lines.toLocaleString())
    : UI.noFile;
}

async function readLocaleFile(file, side) {
  if (!file) return;
  if (file.size > MAX_FILE_SIZE) {
    showError(UI.fileTooLarge);
    return;
  }
  const text = await file.text();
  if (side === "source") {
    state.sourceName = file.name;
    elements.sourceInput.value = text;
  } else {
    state.targetName = file.name;
    elements.targetInput.value = text;
  }
  showError("");
  updateMeta(side);
}

function loadSample() {
  state.sourceName = "en.json";
  state.targetName = "zh-CN.json";
  elements.targetLocaleSelect.value = "auto";
  elements.sourceInput.value = JSON.stringify(SAMPLE_LOCALES.source, null, 2);
  elements.targetInput.value = JSON.stringify(SAMPLE_LOCALES.target, null, 2);
  updateMeta("source");
  updateMeta("target");
  showError("");
  runCheck({ scroll: false });
}

function clearWorkspace() {
  elements.sourceInput.value = "";
  elements.targetInput.value = "";
  state.sourceName = "source.json";
  state.targetName = "target.json";
  state.result = null;
  elements.results.hidden = true;
  showError("");
  updateMeta("source");
  updateMeta("target");
  elements.sourceInput.focus();
}

function scoreColor(score) {
  if (score >= 90) return "#b9f66b";
  if (score >= 75) return "#e4d66f";
  if (score >= 50) return "#f2c56d";
  return "#ff8c7c";
}

function renderIssues() {
  if (!state.result) return;
  const filtered = state.result.issues.filter(
    (issue) => state.filter === "all" || issue.severity === state.filter
  );

  if (!filtered.length) {
    elements.issueList.innerHTML = `<div class="issue-empty">${UI.noFilteredIssues}</div>`;
    return;
  }

  elements.issueList.innerHTML = filtered
    .map(
      (issue) => `
        <article class="issue-row">
          <span class="issue-severity ${issue.severity}">${
            IS_ZH
              ? issue.severity === "error"
                ? "错误"
                : "警告"
              : issue.severity
          }</span>
          <code class="issue-key">${escapeHtml(issue.key)}</code>
          <div class="issue-message">
            <strong>${escapeHtml(localizedIssueTitle(issue))}</strong>
            <span>${escapeHtml(localizedIssueDetail(issue))}</span>
          </div>
        </article>
      `
    )
    .join("");
}

function escapeHtml(value) {
  return String(value)
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&#039;");
}

function runCheck({ scroll = true } = {}) {
  try {
    showError("");
    if (!elements.sourceInput.value.trim() || !elements.targetInput.value.trim()) {
      throw new Error(UI.bothLocalesRequired);
    }
    if (
      elements.sourceInput.value.length > MAX_PASTED_SIZE ||
      elements.targetInput.value.length > MAX_PASTED_SIZE
    ) {
      throw new Error(UI.inputTooLarge);
    }
    state.result = analyzeLocales(
      elements.sourceInput.value,
      elements.targetInput.value,
      {
        targetLocale:
          elements.targetLocaleSelect.value === "auto"
            ? detectLocaleFromFilename(state.targetName)
            : elements.targetLocaleSelect.value
      }
    );
    state.generatedAt = new Date().toISOString();
    elements.results.hidden = false;
    elements.resultTitle.textContent =
      state.result.score >= 90 ? UI.healthy : UI.review;
    elements.scoreValue.textContent = state.result.score;
    elements.scoreLabel.textContent = IS_ZH
      ? GRADE_LABELS[state.result.grade] || state.result.grade
      : state.result.grade;
    elements.scoreMessage.textContent =
      state.result.issues.length === 0
        ? UI.noIssues
        : UI.issuesFound(state.result.issues.length);
    elements.scoreRing.style.background = `radial-gradient(circle at center, #0b100d 61%, transparent 62%), conic-gradient(${scoreColor(state.result.score)} ${state.result.score * 3.6}deg, #27312a 0deg)`;
    elements.missingCount.textContent = state.result.counts.missing;
    elements.placeholderCount.textContent = state.result.counts.placeholders;
    elements.emptyCount.textContent = state.result.counts.empty;
    elements.otherCount.textContent = state.result.counts.other;
    elements.issueSummary.textContent = UI.issueSummary(
      state.result.issues.length,
      state.result.summary.coverage
    );
    renderIssues();
    if (scroll) {
      elements.results.scrollIntoView({ behavior: "smooth", block: "start" });
    }
  } catch (error) {
    state.result = null;
    elements.results.hidden = true;
    showError(error.message);
  }
}

async function copyReport() {
  if (!state.result) return;
  const report = buildMarkdownReport({
    sourceName: state.sourceName,
    targetName: state.targetName,
    result: state.result,
    generatedAt: state.generatedAt
  });
  try {
    await navigator.clipboard.writeText(report);
  } catch {
    const textarea = document.createElement("textarea");
    textarea.value = report;
    document.body.append(textarea);
    textarea.select();
    document.execCommand("copy");
    textarea.remove();
  }
  showToast(UI.reportCopied);
}

function downloadReport() {
  if (!state.result) return;
  const payload = {
    product: "Locale Preflight",
    source: state.sourceName,
    target: state.targetName,
    generatedAt: state.generatedAt,
    result: state.result
  };
  const blob = new Blob([JSON.stringify(payload, null, 2)], {
    type: "application/json"
  });
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = "locale-preflight-report.json";
  link.click();
  URL.revokeObjectURL(url);
  showToast(UI.reportDownloaded);
}

function bindDropZone(panel) {
  panel.addEventListener("dragover", (event) => {
    event.preventDefault();
    panel.classList.add("dragover");
  });
  panel.addEventListener("dragleave", () => panel.classList.remove("dragover"));
  panel.addEventListener("drop", (event) => {
    event.preventDefault();
    panel.classList.remove("dragover");
    const file = event.dataTransfer.files[0];
    readLocaleFile(file, panel.dataset.dropTarget);
  });
}

elements.sourceFile.addEventListener("change", (event) =>
  readLocaleFile(event.target.files[0], "source")
);
elements.targetFile.addEventListener("change", (event) =>
  readLocaleFile(event.target.files[0], "target")
);
elements.sourceInput.addEventListener("input", () => updateMeta("source"));
elements.targetInput.addEventListener("input", () => updateMeta("target"));
elements.runButton.addEventListener("click", () => runCheck());
elements.sampleButton.addEventListener("click", loadSample);
elements.heroSampleButton.addEventListener("click", () => {
  document.querySelector("#checker").scrollIntoView({ behavior: "smooth" });
  loadSample();
});
elements.clearButton.addEventListener("click", clearWorkspace);
elements.copyReportButton.addEventListener("click", copyReport);
elements.downloadButton.addEventListener("click", downloadReport);
elements.filterGroup.addEventListener("click", (event) => {
  const button = event.target.closest("[data-filter]");
  if (!button) return;
  state.filter = button.dataset.filter;
  for (const item of elements.filterGroup.querySelectorAll("[data-filter]")) {
    item.classList.toggle("active", item === button);
  }
  renderIssues();
});

for (const panel of document.querySelectorAll("[data-drop-target]")) {
  bindDropZone(panel);
}

updateMeta("source");
updateMeta("target");

if (new URLSearchParams(window.location.search).get("demo") === "1") {
  loadSample();
}
