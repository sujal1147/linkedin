const DEFAULT_PROXY_URL = "https://linkedin-agent.sujalvarshney9.workers.dev";

const STORAGE_KEYS = {
  proxyUrl: "sujal_li_proxy_url",
  apiKey: "sujal_li_api_key",
  model: "sujal_li_model",
  profile: "sujal_li_profile",
  calendar: "sujal_li_calendar",
};

const state = {
  lastOriginalPost: "",
  lastOriginalComment: "",
  lastOriginalReply: "",
};

const $ = (id) => document.getElementById(id);

function showToast(msg) {
  const el = $("toast");
  el.textContent = msg;
  el.classList.remove("hidden");
  clearTimeout(showToast._timer);
  showToast._timer = setTimeout(() => el.classList.add("hidden"), 2400);
}

function getProxyUrl() {
  return (localStorage.getItem(STORAGE_KEYS.proxyUrl) || DEFAULT_PROXY_URL).trim();
}

function getApiKey() {
  return localStorage.getItem(STORAGE_KEYS.apiKey) || "";
}

const DEPRECATED_MODELS = new Set([
  "gemini-2.5-flash",
  "gemini-2.5-pro",
  "gemini-2.0-flash",
]);

function getModel() {
  const saved = localStorage.getItem(STORAGE_KEYS.model);
  if (saved && !DEPRECATED_MODELS.has(saved)) return saved;
  return "gemini-flash-latest";
}

function getProfile() {
  const raw = localStorage.getItem(STORAGE_KEYS.profile);
  return raw ? JSON.parse(raw) : structuredClone(window.DEFAULT_WRITING_PROFILE);
}

function saveProfile(profile) {
  localStorage.setItem(STORAGE_KEYS.profile, JSON.stringify(profile, null, 2));
  renderProfile();
}

function getCalendar() {
  const raw = localStorage.getItem(STORAGE_KEYS.calendar);
  return raw ? JSON.parse(raw) : structuredClone(window.DEFAULT_CALENDAR);
}

function saveCalendar(items) {
  localStorage.setItem(STORAGE_KEYS.calendar, JSON.stringify(items, null, 2));
  renderCalendar();
}

function updateKeyBadge() {
  const badge = $("key-status");
  if (getProxyUrl() || getApiKey()) {
    badge.textContent = getModel();
    badge.className = "badge badge-ok";
  } else {
    badge.textContent = "Connect";
    badge.className = "badge badge-warn";
  }
}

async function loadAvailableModels(forceAutoPick = false) {
  const proxyUrl = getProxyUrl();
  const apiKey = getApiKey();
  if (!proxyUrl && !apiKey) return [];

  const listUrl = proxyUrl
    ? `${proxyUrl.replace(/\/$/, "")}/models`
    : `https://generativelanguage.googleapis.com/v1beta/models?key=${encodeURIComponent(apiKey)}`;

  try {
    const res = await fetch(listUrl);
    const data = await res.json();
    const models = (data.models || [])
      .filter((m) => (m.supportedGenerationMethods || []).includes("generateContent"))
      .map((m) => m.name.replace(/^models\//, ""))
      .filter((name) => name.includes("gemini"));

    if (!models.length) return [];

    const select = $("model-select");
    select.innerHTML = "";
    models.forEach((id) => {
      const opt = document.createElement("option");
      opt.value = id;
      opt.textContent = id;
      select.appendChild(opt);
    });

    const current = getModel();
    let chosen = models.includes(current) && !forceAutoPick ? current : null;
    if (!chosen) {
      chosen =
        models.find((id) => id === "gemini-flash-latest") ||
        models.find((id) => id.includes("flash") && !id.includes("lite") && !id.includes("image")) ||
        models.find((id) => id.includes("flash")) ||
        models[0];
      localStorage.setItem(STORAGE_KEYS.model, chosen);
    }
    select.value = chosen;
    updateKeyBadge();
    return models;
  } catch {
    return [];
  }
}

async function callGemini(prompt, { jsonMode = false, _retried = false } = {}) {
  const proxyUrl = getProxyUrl();
  const apiKey = getApiKey();
  if (!proxyUrl && !apiKey) {
    switchTab("settings");
    throw new Error("Add your Cloudflare Worker URL (or Gemini API key) in Profile first.");
  }

  const model = getModel();
  const url = proxyUrl
    ? proxyUrl
    : `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent?key=${encodeURIComponent(apiKey)}`;

  const body = {
    ...(proxyUrl ? { model } : {}),
    system_instruction: {
      parts: [{ text: window.SUJAL_SYSTEM_INSTRUCTION }],
    },
    contents: [
      {
        role: "user",
        parts: [{ text: prompt }],
      },
    ],
  };

  if (jsonMode) {
    body.generationConfig = { responseMimeType: "application/json" };
  }

  const res = await fetch(url, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });

  const data = await res.json();
  if (!res.ok) {
    const errMsg = data?.error?.message || `HTTP ${res.status}`;
    if (!_retried && (res.status === 404 || /no longer available|not found|deprecated/i.test(errMsg))) {
      const models = await loadAvailableModels(true);
      if (models.length) {
        return callGemini(prompt, { jsonMode, _retried: true });
      }
    }
    throw new Error(`Gemini API error: ${errMsg}`);
  }

  const text = data?.candidates?.[0]?.content?.parts?.[0]?.text || "";
  return text.trim();
}

function switchTab(tabName) {
  document.querySelectorAll(".tab-panel").forEach((p) => p.classList.remove("active"));
  document.querySelectorAll(".nav-btn").forEach((b) => b.classList.remove("active"));
  $(`tab-${tabName}`).classList.add("active");
  document.querySelector(`.nav-btn[data-tab="${tabName}"]`).classList.add("active");
}

function setBusy(btn, busy, label) {
  btn.disabled = busy;
  if (!btn.dataset.origText) btn.dataset.origText = btn.textContent;
  btn.textContent = busy ? label : btn.dataset.origText;
}

function updateCharCount() {
  $("post-char-count").textContent = `${$("post-output").value.length} chars`;
}

function renderProfile() {
  $("profile-preview").textContent = JSON.stringify(getProfile(), null, 2);
}

function renderCalendar() {
  const container = $("calendar-list");
  const items = getCalendar();
  if (!items.length) {
    container.innerHTML = `<p class="muted">No calendar items yet.</p>`;
    return;
  }
  container.innerHTML = "";
  items
    .slice()
    .reverse()
    .forEach((item) => {
      const div = document.createElement("div");
      div.className = "calendar-item";
      const nextStatus =
        item.status === "Draft"
          ? "Approved"
          : item.status === "Approved"
          ? "Scheduled"
          : item.status === "Scheduled"
          ? "Published"
          : null;

      div.innerHTML = `
        <div class="calendar-item-top">
          <strong>${escapeHtml(item.title)}</strong>
          <span class="status-pill">${escapeHtml(item.status)}</span>
        </div>
        <div class="muted">${escapeHtml(item.category)}${item.proposed_date ? " · " + escapeHtml(item.proposed_date) : ""}</div>
        <p style="margin:8px 0; white-space:pre-wrap; font-size:0.88rem;">${escapeHtml(item.content)}</p>
        <div class="actions">
          <button class="btn btn-secondary btn-sm" data-copy-id="${item.id}">Copy</button>
          ${nextStatus ? `<button class="btn btn-outline btn-sm" data-next-id="${item.id}" data-next-status="${nextStatus}">Mark ${nextStatus}</button>` : ""}
          <button class="btn btn-outline btn-sm" data-del-id="${item.id}">Delete</button>
        </div>
      `;
      container.appendChild(div);
    });
}

function escapeHtml(str) {
  return String(str)
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;");
}

async function learnFromFeedback(itemType, originalDraft, editedText) {
  const profile = getProfile();
  const prompt = `Sujal edited or gave feedback on a ${itemType}.
Original:
"""${originalDraft}"""

Sujal's Edit / Sample:
"""${editedText}"""

Current Profile JSON:
${JSON.stringify(profile, null, 2)}

Return ONLY valid JSON matching the exact keys of Current Profile JSON, updating preferences, dislikes, common_corrections, and style fields.`;

  const raw = await callGemini(prompt, { jsonMode: true });
  const updated = JSON.parse(raw);
  updated.samples_learned = (profile.samples_learned || 0) + 1;
  saveProfile(updated);
}

// Event Listeners
$("key-status").addEventListener("click", () => {
  switchTab("settings");
  $("proxy-url-input").focus();
});

document.querySelectorAll(".nav-btn").forEach((btn) => {
  btn.addEventListener("click", () => switchTab(btn.dataset.tab));
});

$("post-output").addEventListener("input", updateCharCount);

$("btn-generate-post").addEventListener("click", async () => {
  const idea = $("post-idea").value.trim();
  if (!idea) return showToast("Enter a post idea first.");
  const btn = $("btn-generate-post");
  setBusy(btn, true, "Writing...");
  try {
    const profile = getProfile();
    const prompt = `Write an original LinkedIn post for Sujal.
Personal Writing Profile: ${JSON.stringify(profile)}
Category: ${$("post-category").value}
Target Audience: ${$("post-audience").value.trim() || "Students, builders, marketers"}
Idea/Notes: """${idea}"""

Use short 1-3 line paragraphs, authentic student voice, no invented numbers/achievements, and 3-5 clean hashtags max at the end. Return ONLY the ready-to-use post.`;

    const draft = await callGemini(prompt);
    state.lastOriginalPost = draft;
    $("post-output").value = draft;
    updateCharCount();
    $("post-output-card").classList.remove("hidden");
  } catch (err) {
    showToast(err.message);
  } finally {
    setBusy(btn, false);
  }
});

$("btn-copy-post").addEventListener("click", async () => {
  await navigator.clipboard.writeText($("post-output").value);
  showToast("Post copied!");
});

$("btn-save-calendar").addEventListener("click", () => {
  const content = $("post-output").value.trim();
  if (!content) return;
  const items = getCalendar();
  items.push({
    id: Math.random().toString(36).slice(2, 8),
    title: ($("post-idea").value.trim() || "Untitled post").slice(0, 60),
    category: $("post-category").value,
    content,
    proposed_date: "",
    proposed_time: "",
    status: "Draft",
  });
  saveCalendar(items);
  showToast("Saved to Calendar as Draft!");
});

$("btn-learn-post-edit").addEventListener("click", async () => {
  const edited = $("post-output").value.trim();
  if (!edited) return;
  const btn = $("btn-learn-post-edit");
  setBusy(btn, true, "Learning...");
  try {
    await learnFromFeedback("post", state.lastOriginalPost || edited, edited);
    showToast("Style updated from your edit!");
  } catch (err) {
    showToast(err.message);
  } finally {
    setBusy(btn, false);
  }
});

$("btn-generate-comment").addEventListener("click", async () => {
  const postText = $("comment-post-text").value.trim();
  if (!postText) return showToast("Paste a LinkedIn post first.");
  const btn = $("btn-generate-comment");
  setBusy(btn, true, "Thinking...");
  try {
    const profile = getProfile();
    const alts = $("comment-alts").checked;
    const prompt = `Write a LinkedIn comment for Sujal on this post.
Personal Writing Profile: ${JSON.stringify(profile)}
Author: ${$("comment-author").value.trim() || "Unknown"}
Relationship: ${$("comment-rel").value.trim() || "Not specified"}
Post: """${postText}"""

Rules: Add an actual thought (no generic praise), keep it short & conversational, don't force a question at the end. ${alts ? "Give 1 best comment + 2 brief alternatives." : "Return ONLY 1 best ready-to-use comment."}`;

    const out = await callGemini(prompt);
    state.lastOriginalComment = out;
    $("comment-output").value = out;
    $("comment-output-card").classList.remove("hidden");
  } catch (err) {
    showToast(err.message);
  } finally {
    setBusy(btn, false);
  }
});

$("btn-copy-comment").addEventListener("click", async () => {
  await navigator.clipboard.writeText($("comment-output").value);
  showToast("Comment copied!");
});

$("btn-learn-comment-edit").addEventListener("click", async () => {
  const edited = $("comment-output").value.trim();
  if (!edited) return;
  const btn = $("btn-learn-comment-edit");
  setBusy(btn, true, "Learning...");
  try {
    await learnFromFeedback("comment", state.lastOriginalComment || edited, edited);
    showToast("Comment style updated!");
  } catch (err) {
    showToast(err.message);
  } finally {
    setBusy(btn, false);
  }
});

$("btn-generate-reply").addEventListener("click", async () => {
  const comment = $("reply-comment-text").value.trim();
  if (!comment) return showToast("Paste their comment first.");
  const btn = $("btn-generate-reply");
  setBusy(btn, true, "Writing...");
  try {
    const profile = getProfile();
    const prompt = `Write a reply from Sujal to a comment on his post.
Personal Writing Profile: ${JSON.stringify(profile)}
Post Context: ${$("reply-post-context").value.trim() || "Not specified"}
Commenter: ${$("reply-commenter").value.trim() || "Unknown"}
Relationship: ${$("reply-rel").value.trim() || "Not specified"}
Comment: """${comment}"""

Rules: Sound like Sujal (not a support bot), match their energy, don't overthank, don't force a question. Return ONLY the reply.`;

    const out = await callGemini(prompt);
    state.lastOriginalReply = out;
    $("reply-output").value = out;
    $("reply-output-card").classList.remove("hidden");
  } catch (err) {
    showToast(err.message);
  } finally {
    setBusy(btn, false);
  }
});

$("btn-copy-reply").addEventListener("click", async () => {
  await navigator.clipboard.writeText($("reply-output").value);
  showToast("Reply copied!");
});

$("btn-learn-reply-edit").addEventListener("click", async () => {
  const edited = $("reply-output").value.trim();
  if (!edited) return;
  const btn = $("btn-learn-reply-edit");
  setBusy(btn, true, "Learning...");
  try {
    await learnFromFeedback("reply", state.lastOriginalReply || edited, edited);
    showToast("Reply style updated!");
  } catch (err) {
    showToast(err.message);
  } finally {
    setBusy(btn, false);
  }
});

$("btn-suggest-topics").addEventListener("click", async () => {
  const btn = $("btn-suggest-topics");
  setBusy(btn, true, "Generating...");
  try {
    const titles = getCalendar().map((i) => i.title);
    const prompt = `Suggest 5 fresh LinkedIn post ideas for Sujal (IIMB BBA DBE student interested in marketing, AI/n8n, business experiments).
Avoid repeating these recent topics: ${titles.join(", ")}
For each idea give: Title, Category, and 1-sentence angle.`;
    const out = await callGemini(prompt);
    const box = $("topics-output");
    box.textContent = out;
    box.classList.remove("hidden");
  } catch (err) {
    showToast(err.message);
  } finally {
    setBusy(btn, false);
  }
});

$("calendar-list").addEventListener("click", async (e) => {
  const copyId = e.target.dataset.copyId;
  const nextId = e.target.dataset.nextId;
  const delId = e.target.dataset.delId;

  if (copyId) {
    const item = getCalendar().find((i) => i.id === copyId);
    if (item) {
      await navigator.clipboard.writeText(item.content);
      showToast("Copied!");
    }
  } else if (nextId) {
    const items = getCalendar();
    const item = items.find((i) => i.id === nextId);
    if (item) {
      item.status = e.target.dataset.nextStatus;
      saveCalendar(items);
      showToast(`Marked ${item.status}`);
    }
  } else if (delId) {
    saveCalendar(getCalendar().filter((i) => i.id !== delId));
    showToast("Deleted.");
  }
});

$("btn-save-settings").addEventListener("click", () => {
  const proxyUrl = $("proxy-url-input").value.trim();
  const key = $("api-key-input").value.trim();
  const model = $("model-select").value;
  if (proxyUrl) localStorage.setItem(STORAGE_KEYS.proxyUrl, proxyUrl);
  else localStorage.removeItem(STORAGE_KEYS.proxyUrl);
  if (key) localStorage.setItem(STORAGE_KEYS.apiKey, key);
  localStorage.setItem(STORAGE_KEYS.model, model);
  updateKeyBadge();
  $("settings-msg").textContent = "Settings saved locally in this browser.";
  showToast("Settings saved!");
});

$("btn-test-key").addEventListener("click", async () => {
  const proxyUrl = $("proxy-url-input").value.trim();
  const key = $("api-key-input").value.trim();
  if (proxyUrl) localStorage.setItem(STORAGE_KEYS.proxyUrl, proxyUrl);
  if (key) localStorage.setItem(STORAGE_KEYS.apiKey, key);
  localStorage.setItem(STORAGE_KEYS.model, $("model-select").value);
  updateKeyBadge();

  const btn = $("btn-test-key");
  setBusy(btn, true, "Testing...");
  try {
    const reply = await callGemini("Reply with only: OK");
    $("settings-msg").textContent = `Connected (${getModel()}): ${reply}`;
    showToast("API key works!");
  } catch (err) {
    $("settings-msg").textContent = err.message;
    showToast("Key test failed");
  } finally {
    setBusy(btn, false);
  }
});

$("btn-learn-sample").addEventListener("click", async () => {
  const text = $("learn-text").value.trim();
  if (!text) return showToast("Paste a writing sample first.");
  const btn = $("btn-learn-sample");
  setBusy(btn, true, "Learning...");
  try {
    await learnFromFeedback($("learn-type").value, text, text);
    $("learn-text").value = "";
    showToast("Learned from sample!");
  } catch (err) {
    showToast(err.message);
  } finally {
    setBusy(btn, false);
  }
});

$("btn-export-data").addEventListener("click", () => {
  const blob = new Blob(
    [JSON.stringify({ profile: getProfile(), calendar: getCalendar() }, null, 2)],
    { type: "application/json" }
  );
  const a = document.createElement("a");
  a.href = URL.createObjectURL(blob);
  a.download = "sujal-linkedin-agent-backup.json";
  a.click();
});

// Init
$("proxy-url-input").value = getProxyUrl();
$("api-key-input").value = getApiKey();
$("model-select").value = getModel();
updateKeyBadge();
renderProfile();
renderCalendar();
loadAvailableModels();
