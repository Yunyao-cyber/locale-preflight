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
    ? `${characters.toLocaleString()} characters · ${lines.toLocaleString()} lines`
    : "No file loaded";
}

async function readLocaleFile(file, side) {
  if (!file) return;
  if (file.size > MAX_FILE_SIZE) {
    showError("This MVP accepts files up to 2 MB.");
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
    elements.issueList.innerHTML =
      '<div class="issue-empty">No issues match this filter.</div>';
    return;
  }

  elements.issueList.innerHTML = filtered
    .map(
      (issue) => `
        <article class="issue-row">
          <span class="issue-severity ${issue.severity}">${issue.severity}</span>
          <code class="issue-key">${escapeHtml(issue.key)}</code>
          <div class="issue-message">
            <strong>${escapeHtml(issue.title)}</strong>
            <span>${escapeHtml(issue.detail)}</span>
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
      throw new Error("Load both a source locale and a target locale first.");
    }
    if (
      elements.sourceInput.value.length > MAX_PASTED_SIZE ||
      elements.targetInput.value.length > MAX_PASTED_SIZE
    ) {
      throw new Error("Each locale input is limited to 2 million characters in this MVP.");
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
      state.result.score >= 90 ? "This build looks healthy." : "Review before release.";
    elements.scoreValue.textContent = state.result.score;
    elements.scoreLabel.textContent = state.result.grade;
    elements.scoreMessage.textContent = state.result.scoreMessage;
    elements.scoreRing.style.background = `radial-gradient(circle at center, #0b100d 61%, transparent 62%), conic-gradient(${scoreColor(state.result.score)} ${state.result.score * 3.6}deg, #27312a 0deg)`;
    elements.missingCount.textContent = state.result.counts.missing;
    elements.placeholderCount.textContent = state.result.counts.placeholders;
    elements.emptyCount.textContent = state.result.counts.empty;
    elements.otherCount.textContent = state.result.counts.other;
    elements.issueSummary.textContent = `${state.result.issues.length} issue${
      state.result.issues.length === 1 ? "" : "s"
    } · ${state.result.summary.coverage}% key coverage`;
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
  showToast("Markdown report copied");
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
  showToast("JSON report downloaded");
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
