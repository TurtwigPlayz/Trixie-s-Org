const form = document.getElementById("ponyForm");
const message = document.getElementById("formMessage");
const submitButton = document.getElementById("submitButton");
const submitHeading = document.getElementById("submitHeading");
const submitDescription = document.getElementById("submitDescription");
const adminTitle = document.getElementById("adminTitle");
const modeBadge = document.getElementById("modeBadge");
const managementNote = document.getElementById("managementNote");

const passwordInput = document.getElementById("adminPassword");
const nameInput = document.getElementById("ponyName");
const shortNameInput = document.getElementById("shortName");
const idPreview = document.getElementById("ponyIdPreview");
const imageInput = document.getElementById("ponyImage");
const imageHelp = document.getElementById("imageHelp");
const imagePreviewWrap = document.getElementById("imagePreviewWrap");
const imagePreview = document.getElementById("imagePreview");
const glowInput = document.getElementById("ponyGlow");
const glowTextInput = document.getElementById("ponyGlowText");
const seasonRows = document.getElementById("seasonRows");
const seasonTemplate = document.getElementById("seasonRowTemplate");
const addSeasonButton = document.getElementById("addSeason");

const existingPonySelect = document.getElementById("existingPonySelect");
const loadPonyButton = document.getElementById("loadPonyButton");
const newPonyButton = document.getElementById("newPonyButton");
const deletePonyButton = document.getElementById("deletePonyButton");

let defaultSeason = 1;
let adminPonies = [];
let mode = "add";
let editingPonyId = null;
let previewObjectUrl = null;

function slugify(value) {
  return String(value || "")
    .normalize("NFKD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 80);
}

function setMessage(text, type = "") {
  message.textContent = text;
  message.className = `form-message ${type}`.trim();
}

function apiUrl() {
  return String(window.ORG_ADMIN_CONFIG?.apiUrl || "").replace(/\/$/, "");
}

function ensureBackendConfigured() {
  const url = apiUrl();
  if (!url || url.includes("PASTE_YOUR_CLOUDFLARE_WORKER_URL_HERE")) {
    setMessage("The admin backend has not been configured yet. Set your Worker URL in admin-config.js first.", "error");
    return false;
  }
  return true;
}

function addSeasonRow(values = {}) {
  const row = seasonTemplate.content.firstElementChild.cloneNode(true);
  row.querySelector(".season-number").value = values.season ?? defaultSeason;
  row.querySelector(".season-player").value = values.player ?? "";
  row.querySelector(".season-placement").value = values.placement ?? "";

  row.querySelector(".remove-season").addEventListener("click", () => {
    if (seasonRows.children.length === 1) {
      setMessage("A pony needs at least one season record.", "error");
      return;
    }
    row.remove();
  });

  seasonRows.appendChild(row);
}

async function loadPonyDatabase() {
  try {
    const response = await fetch(`ponies.json?v=${Date.now()}`, { cache: "no-store" });
    if (!response.ok) throw new Error(`Database request failed (${response.status}).`);
    const ponies = await response.json();
    if (!Array.isArray(ponies)) throw new Error("ponies.json is not an array.");

    adminPonies = ponies;
    const seasons = ponies
      .flatMap(pony => (pony.seasons || []).map(run => Number(run.season)))
      .filter(Number.isFinite);
    if (seasons.length) defaultSeason = Math.max(...seasons);

    refreshPonySelector();
  } catch (error) {
    existingPonySelect.innerHTML = `<option value="">Could not load pony database</option>`;
    managementNote.textContent = "The existing pony list could not be loaded. Adding a new pony may still work, but edit/delete requires the database to load.";
    console.error(error);
  }
}

function refreshPonySelector(selectedId = existingPonySelect.value) {
  const sorted = [...adminPonies].sort((a, b) => String(a.name || "").localeCompare(String(b.name || "")));
  existingPonySelect.innerHTML = `<option value="">— Select a pony —</option>` + sorted.map(pony =>
    `<option value="${escapeAttribute(pony.id)}">${escapeHtml(pony.name)} — ${escapeHtml(pony.status || "")}</option>`
  ).join("");

  if (selectedId && adminPonies.some(pony => pony.id === selectedId)) {
    existingPonySelect.value = selectedId;
  }
  updateManagementButtons();
}

function updateManagementButtons() {
  const hasSelection = Boolean(existingPonySelect.value);
  loadPonyButton.disabled = !hasSelection;
  deletePonyButton.disabled = !hasSelection;
}

function fileToPayload(file) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      const result = String(reader.result || "");
      const comma = result.indexOf(",");
      if (comma === -1) return reject(new Error("Could not read image."));
      resolve({
        name: file.name,
        type: file.type,
        size: file.size,
        base64: result.slice(comma + 1)
      });
    };
    reader.onerror = () => reject(new Error("Could not read image."));
    reader.readAsDataURL(file);
  });
}

function collectSeasons() {
  return [...seasonRows.querySelectorAll(".season-edit-row")].map(row => ({
    season: Number(row.querySelector(".season-number").value),
    player: row.querySelector(".season-player").value.trim(),
    placement: row.querySelector(".season-placement").value.trim()
  }));
}

function collectPonyData() {
  const ponyName = nameInput.value.trim();
  return {
    name: ponyName,
    shortName: shortNameInput.value.trim() || ponyName,
    status: document.getElementById("ponyStatus").value,
    glow: glowTextInput.value.trim(),
    class: document.getElementById("ponyClass").value.trim(),
    active: {
      name: document.getElementById("activeName").value.trim(),
      description: document.getElementById("activeDescription").value.trim(),
      activation: document.getElementById("activeActivation").value.trim(),
      useTiming: document.getElementById("activeUseTiming").value.trim(),
      uses: Number(document.getElementById("activeUses").value),
      reload: Number(document.getElementById("activeReload").value),
      extra: document.getElementById("activeExtra").value.trim()
    },
    passive: {
      name: document.getElementById("passiveName").value.trim(),
      description: document.getElementById("passiveDescription").value.trim()
    },
    seasons: collectSeasons()
  };
}

function setMode(nextMode, pony = null) {
  mode = nextMode;
  editingPonyId = nextMode === "edit" ? pony?.id || null : null;

  if (mode === "edit") {
    adminTitle.textContent = `Edit ${pony.name}`;
    modeBadge.textContent = "EDITING EXISTING PONY";
    modeBadge.classList.add("editing");
    submitHeading.textContent = "Ready to save changes?";
    submitDescription.textContent = "The Worker will update this pony in ponies.json. A new image is optional; leave the image field empty to keep the current one.";
    submitButton.textContent = "Save Pony Changes";
    imageInput.required = false;
    imageHelp.textContent = "Optional while editing. Leave blank to keep the current image. PNG, JPG, or WebP, maximum 4 MB.";
    managementNote.textContent = `${pony.name} is loaded for editing. The pony ID will remain ${pony.id}.`;
  } else {
    adminTitle.textContent = "Add a Pony";
    modeBadge.textContent = "ADDING NEW PONY";
    modeBadge.classList.remove("editing");
    submitHeading.textContent = "Ready to publish?";
    submitDescription.textContent = "The Worker will add the image and pony data directly to the GitHub repository. GitHub Pages will then redeploy.";
    submitButton.textContent = "Add Pony to Archive";
    imageInput.required = true;
    imageHelp.textContent = "Required for new ponies. PNG, JPG, or WebP. Maximum 4 MB.";
    managementNote.textContent = "Add New Pony mode is active. Select an existing pony above if you want to edit or delete one instead.";
  }
}

function resetPonyFields() {
  const password = passwordInput.value;
  form.reset();
  passwordInput.value = password;
  shortNameInput.dataset.edited = "";
  idPreview.value = "";
  glowInput.value = "#b894ff";
  glowTextInput.value = "#b894ff";
  seasonRows.innerHTML = "";
  addSeasonRow({ season: defaultSeason });
  clearImagePreview();
}

function startAddMode() {
  resetPonyFields();
  existingPonySelect.value = "";
  updateManagementButtons();
  setMode("add");
  setMessage("");
  nameInput.focus();
}

function loadSelectedPonyForEditing() {
  const id = existingPonySelect.value;
  const pony = adminPonies.find(item => item.id === id);
  if (!pony) {
    setMessage("Choose a pony to edit first.", "error");
    return;
  }

  populateFormFromPony(pony);
  setMode("edit", pony);
  setMessage(`${pony.name} loaded. Make your changes and click Save Pony Changes.`, "success");
  window.scrollTo({ top: 0, behavior: "smooth" });
}

function populateFormFromPony(pony) {
  nameInput.value = pony.name || "";
  shortNameInput.value = pony.shortName || pony.name || "";
  shortNameInput.dataset.edited = "true";
  idPreview.value = pony.id || "";
  document.getElementById("ponyStatus").value = pony.status || "Active";
  document.getElementById("ponyClass").value = pony.class || "";

  const glow = String(pony.glow || "#b894ff");
  glowTextInput.value = glow;
  glowInput.value = colorToHex(glow) || "#b894ff";

  document.getElementById("activeName").value = pony.active?.name || "";
  document.getElementById("activeDescription").value = pony.active?.description || "";
  document.getElementById("activeActivation").value = pony.active?.activation || "";
  document.getElementById("activeUseTiming").value = pony.active?.useTiming || "";
  document.getElementById("activeUses").value = pony.active?.uses ?? "";
  document.getElementById("activeReload").value = pony.active?.reload ?? "";
  document.getElementById("activeExtra").value = pony.active?.extra || "";

  document.getElementById("passiveName").value = pony.passive?.name || "";
  document.getElementById("passiveDescription").value = pony.passive?.description || "";

  seasonRows.innerHTML = "";
  const runs = Array.isArray(pony.seasons) && pony.seasons.length ? pony.seasons : [{ season: defaultSeason }];
  runs.forEach(run => addSeasonRow(run));

  imageInput.value = "";
  showExistingImage(pony.image);
}

async function deleteSelectedPony() {
  const id = existingPonySelect.value;
  const pony = adminPonies.find(item => item.id === id);
  if (!pony) {
    setMessage("Choose a pony to delete first.", "error");
    return;
  }

  if (!ensureBackendConfigured()) return;
  if (!passwordInput.value) {
    setMessage("Enter the admin password before deleting a pony.", "error");
    passwordInput.focus();
    return;
  }

  const typedName = window.prompt(`DELETE ${pony.name}?\n\nThis removes the pony from ponies.json and deletes its image from the repository. This cannot be undone from the admin page.\n\nType the pony's name exactly to confirm:`);
  if (typedName === null) return;
  if (typedName.trim() !== pony.name) {
    setMessage("Delete canceled: the pony name did not match exactly.", "error");
    return;
  }

  deletePonyButton.disabled = true;
  deletePonyButton.textContent = "Deleting…";
  setMessage("");

  try {
    const response = await fetch(`${apiUrl()}/delete-pony`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "X-Admin-Password": passwordInput.value
      },
      body: JSON.stringify({ id: pony.id })
    });

    const result = await response.json().catch(() => ({}));
    if (!response.ok) throw new Error(result.message || `Request failed (${response.status}).`);

    adminPonies = adminPonies.filter(item => item.id !== pony.id);
    refreshPonySelector("");
    startAddMode();
    setMessage(`${pony.name} was deleted successfully.${result.warning || ""} GitHub Pages will update after the new commit deploys.`, "success");
  } catch (error) {
    setMessage(error.message || "The pony could not be deleted.", "error");
  } finally {
    deletePonyButton.textContent = "Delete Selected";
    updateManagementButtons();
  }
}

function showExistingImage(path) {
  clearImagePreview();
  if (!path) return;
  imagePreview.src = `${path}?v=${Date.now()}`;
  imagePreviewWrap.hidden = false;
}

function clearImagePreview() {
  if (previewObjectUrl) {
    URL.revokeObjectURL(previewObjectUrl);
    previewObjectUrl = null;
  }
  imagePreviewWrap.hidden = true;
  imagePreview.removeAttribute("src");
}

function colorToHex(value) {
  const text = String(value || "").trim();
  const hex = text.match(/^#([0-9a-f]{6})/i);
  if (hex) return `#${hex[1]}`;

  const rgb = text.match(/^rgba?\(\s*(\d{1,3})\s*,\s*(\d{1,3})\s*,\s*(\d{1,3})/i);
  if (!rgb) return null;
  const channels = rgb.slice(1, 4).map(Number);
  if (channels.some(channel => channel < 0 || channel > 255)) return null;
  return `#${channels.map(channel => channel.toString(16).padStart(2, "0")).join("")}`;
}

function escapeHtml(value) {
  return String(value ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#039;");
}

function escapeAttribute(value) {
  return escapeHtml(value);
}

nameInput.addEventListener("input", () => {
  if (mode === "add") idPreview.value = slugify(nameInput.value);
  if (!shortNameInput.dataset.edited) shortNameInput.value = nameInput.value;
});

shortNameInput.addEventListener("input", () => {
  shortNameInput.dataset.edited = "true";
});

glowInput.addEventListener("input", () => {
  glowTextInput.value = glowInput.value;
});

glowTextInput.addEventListener("input", () => {
  const hex = colorToHex(glowTextInput.value);
  if (hex) glowInput.value = hex;
});

imageInput.addEventListener("change", () => {
  const file = imageInput.files?.[0];
  if (!file) {
    if (mode === "edit") {
      const pony = adminPonies.find(item => item.id === editingPonyId);
      showExistingImage(pony?.image);
    } else {
      clearImagePreview();
    }
    return;
  }

  if (file.size > 4 * 1024 * 1024) {
    imageInput.value = "";
    if (mode === "edit") {
      const pony = adminPonies.find(item => item.id === editingPonyId);
      showExistingImage(pony?.image);
    } else {
      clearImagePreview();
    }
    setMessage("That image is larger than 4 MB.", "error");
    return;
  }

  if (previewObjectUrl) URL.revokeObjectURL(previewObjectUrl);
  previewObjectUrl = URL.createObjectURL(file);
  imagePreview.src = previewObjectUrl;
  imagePreviewWrap.hidden = false;
});

existingPonySelect.addEventListener("change", updateManagementButtons);
loadPonyButton.addEventListener("click", loadSelectedPonyForEditing);
newPonyButton.addEventListener("click", startAddMode);
deletePonyButton.addEventListener("click", deleteSelectedPony);
addSeasonButton.addEventListener("click", () => addSeasonRow({ season: defaultSeason }));

form.addEventListener("submit", async event => {
  event.preventDefault();
  setMessage("");

  if (!ensureBackendConfigured()) return;
  if (!form.reportValidity()) return;

  const file = imageInput.files?.[0];
  if (mode === "add" && !file) {
    setMessage("Choose a pony image first.", "error");
    return;
  }

  if (file && file.size > 4 * 1024 * 1024) {
    setMessage("The pony image must be 4 MB or smaller.", "error");
    return;
  }

  submitButton.disabled = true;
  submitButton.textContent = mode === "edit" ? "Saving…" : "Publishing…";

  try {
    const image = file ? await fileToPayload(file) : null;
    const pony = collectPonyData();
    const endpoint = mode === "edit" ? "/edit-pony" : "/add-pony";
    const payload = mode === "edit"
      ? { id: editingPonyId, pony, ...(image ? { image } : {}) }
      : { pony, image };

    const response = await fetch(`${apiUrl()}${endpoint}`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "X-Admin-Password": passwordInput.value
      },
      body: JSON.stringify(payload)
    });

    const result = await response.json().catch(() => ({}));
    if (!response.ok) throw new Error(result.message || `Request failed (${response.status}).`);

    if (mode === "edit") {
      const index = adminPonies.findIndex(item => item.id === editingPonyId);
      if (index !== -1 && result.pony) adminPonies[index] = result.pony;
      refreshPonySelector(result.id || editingPonyId);
      const updated = adminPonies.find(item => item.id === (result.id || editingPonyId)) || result.pony;
      if (updated) {
        populateFormFromPony(updated);
        setMode("edit", updated);
      }
      setMessage(`${result.ponyName || pony.name} was updated successfully.${result.warning || ""} GitHub Pages should update after the new commit deploys.`, "success");
    } else {
      if (result.pony) adminPonies.push(result.pony);
      refreshPonySelector("");
      startAddMode();
      setMessage(`${result.ponyName || pony.name} was added successfully. GitHub Pages should update after the new commit deploys.`, "success");
    }
  } catch (error) {
    setMessage(error.message || (mode === "edit" ? "The pony could not be updated." : "The pony could not be added."), "error");
  } finally {
    submitButton.disabled = false;
    submitButton.textContent = mode === "edit" ? "Save Pony Changes" : "Add Pony to Archive";
  }
});

(async function init() {
  await loadPonyDatabase();
  addSeasonRow({ season: defaultSeason });
  setMode("add");
})();
