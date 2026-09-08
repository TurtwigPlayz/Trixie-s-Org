const form = document.getElementById("ponyForm");
const message = document.getElementById("formMessage");
const submitButton = document.getElementById("submitButton");
const nameInput = document.getElementById("ponyName");
const shortNameInput = document.getElementById("shortName");
const idPreview = document.getElementById("ponyIdPreview");
const imageInput = document.getElementById("ponyImage");
const imagePreviewWrap = document.getElementById("imagePreviewWrap");
const imagePreview = document.getElementById("imagePreview");
const glowInput = document.getElementById("ponyGlow");
const glowTextInput = document.getElementById("ponyGlowText");
const seasonRows = document.getElementById("seasonRows");
const seasonTemplate = document.getElementById("seasonRowTemplate");
const addSeasonButton = document.getElementById("addSeason");

let defaultSeason = 1;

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

async function detectCurrentSeason() {
  try {
    const response = await fetch(`ponies.json?v=${Date.now()}`, { cache: "no-store" });
    if (!response.ok) return;
    const ponies = await response.json();
    const seasons = ponies.flatMap(pony => (pony.seasons || []).map(run => Number(run.season))).filter(Number.isFinite);
    if (seasons.length) defaultSeason = Math.max(...seasons);
  } catch {
    // The form still works with the default of Season 1.
  }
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

nameInput.addEventListener("input", () => {
  idPreview.value = slugify(nameInput.value);
  if (!shortNameInput.dataset.edited) shortNameInput.value = nameInput.value;
});

shortNameInput.addEventListener("input", () => {
  shortNameInput.dataset.edited = "true";
});

glowInput.addEventListener("input", () => {
  glowTextInput.value = glowInput.value;
});

glowTextInput.addEventListener("input", () => {
  if (/^#[0-9a-f]{6}$/i.test(glowTextInput.value)) glowInput.value = glowTextInput.value;
});

imageInput.addEventListener("change", () => {
  const file = imageInput.files?.[0];
  if (!file) {
    imagePreviewWrap.hidden = true;
    imagePreview.removeAttribute("src");
    return;
  }

  if (file.size > 4 * 1024 * 1024) {
    imageInput.value = "";
    imagePreviewWrap.hidden = true;
    setMessage("That image is larger than 4 MB.", "error");
    return;
  }

  const url = URL.createObjectURL(file);
  imagePreview.src = url;
  imagePreview.onload = () => URL.revokeObjectURL(url);
  imagePreviewWrap.hidden = false;
});

addSeasonButton.addEventListener("click", () => addSeasonRow({ season: defaultSeason }));

form.addEventListener("submit", async event => {
  event.preventDefault();
  setMessage("");

  const apiUrl = String(window.ORG_ADMIN_CONFIG?.apiUrl || "").replace(/\/$/, "");
  if (!apiUrl || apiUrl.includes("PASTE_YOUR_CLOUDFLARE_WORKER_URL_HERE")) {
    setMessage("The admin backend has not been configured yet. Set your Worker URL in admin-config.js first.", "error");
    return;
  }

  if (!form.reportValidity()) return;

  const file = imageInput.files?.[0];
  if (!file) {
    setMessage("Choose a pony image first.", "error");
    return;
  }

  if (file.size > 4 * 1024 * 1024) {
    setMessage("The pony image must be 4 MB or smaller.", "error");
    return;
  }

  submitButton.disabled = true;
  submitButton.textContent = "Publishing…";

  try {
    const image = await fileToPayload(file);
    const ponyName = nameInput.value.trim();

    const payload = {
      pony: {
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
      },
      image
    };

    const response = await fetch(`${apiUrl}/add-pony`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "X-Admin-Password": document.getElementById("adminPassword").value
      },
      body: JSON.stringify(payload)
    });

    const result = await response.json().catch(() => ({}));
    if (!response.ok) {
      throw new Error(result.message || `Request failed (${response.status}).`);
    }

    setMessage(`${result.ponyName || ponyName} was added successfully. GitHub Pages should update after the new commit deploys.`, "success");

    const password = document.getElementById("adminPassword").value;
    form.reset();
    document.getElementById("adminPassword").value = password;
    glowInput.value = "#b894ff";
    glowTextInput.value = "#b894ff";
    idPreview.value = "";
    shortNameInput.dataset.edited = "";
    seasonRows.innerHTML = "";
    addSeasonRow({ season: defaultSeason });
    imagePreviewWrap.hidden = true;
    imagePreview.removeAttribute("src");
  } catch (error) {
    setMessage(error.message || "The pony could not be added.", "error");
  } finally {
    submitButton.disabled = false;
    submitButton.textContent = "Add Pony to Archive";
  }
});

(async function init() {
  await detectCurrentSeason();
  addSeasonRow({ season: defaultSeason });
})();
