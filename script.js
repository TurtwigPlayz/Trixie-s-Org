const ponyGrid = document.getElementById("ponyGrid");
const searchInput = document.getElementById("searchInput");
const filterButtons = document.querySelectorAll(".filter-btn");
const emptyState = document.getElementById("emptyState");
const ponyModal = document.getElementById("ponyModal");
const modalContent = document.getElementById("modalContent");
const modalClose = document.getElementById("modalClose");
const historyBody = document.getElementById("historyBody");
const historyControls = document.querySelector(".history-controls");
const leaderboardBody = document.getElementById("leaderboardBody");

let ponies = [];
let necklaces = [];
let currentStatusFilter = "all";
let currentSeasonFilter = "all";

function normalize(value) {
  return String(value ?? "").toLowerCase().trim();
}

function escapeHTML(value) {
  return String(value ?? "")
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&#039;");
}

function safeStatusClass(value) {
  return normalize(value).replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");
}

function safeGlow(value) {
  const color = String(value ?? "").trim();
  if (/^#[0-9a-f]{3,8}$/i.test(color)) return color;
  if (/^rgba?\([0-9.,%\s]+\)$/i.test(color)) return color;
  return "rgba(184,148,255,.18)";
}

function safeAssetPath(value) {
  const path = String(value ?? "").trim();
  if (/^assets\/[A-Za-z0-9 _().'\-]+\.(png|jpe?g|webp)$/i.test(path)) return path;
  return "";
}

function renderStats() {
  const statValues = document.querySelectorAll(".hero-stats strong");
  const seasonNumbers = ponies
    .flatMap(pony => (pony.seasons || []).map(run => Number(run.season)))
    .filter(Number.isFinite);
  const uniquePlayers = new Set(
    ponies.flatMap(pony => (pony.seasons || []).map(run => run.player)).filter(Boolean)
  ).size;

  if (statValues[0]) statValues[0].textContent = ponies.length;
  if (statValues[1]) statValues[1].textContent = seasonNumbers.length ? Math.max(...seasonNumbers) : 0;
  if (statValues[2]) statValues[2].textContent = uniquePlayers;
}

function ponySearchText(pony) {
  return normalize([
    pony.name,
    pony.shortName,
    pony.class,
    pony.status,
    pony.active?.name,
    pony.active?.description,
    pony.passive?.name,
    pony.passive?.description,
    ...(pony.seasons || []).flatMap(run => [run.player, run.placement, `season ${run.season}`])
  ].join(" "));
}

function renderPonies() {
  const query = normalize(searchInput?.value);

  const visiblePonies = ponies.filter(pony => {
    const statusMatch = currentStatusFilter === "all" || normalize(pony.status) === currentStatusFilter;
    const searchMatch = !query || ponySearchText(pony).includes(query);
    return statusMatch && searchMatch;
  });

  ponyGrid.innerHTML = visiblePonies.map(pony => {
    const seasons = pony.seasons || [];
    const latestRun = seasons.at(-1);
    const image = safeAssetPath(pony.image);

    return `
      <article class="pony-card" style="--card-glow:${safeGlow(pony.glow)}">
        <div class="pony-art">
          <span class="status-chip ${safeStatusClass(pony.status)}">${escapeHTML(pony.status)}</span>
          ${image ? `<img src="${escapeHTML(image)}" alt="${escapeHTML(pony.name)}" loading="lazy" />` : ""}
        </div>
        <div class="pony-card-body">
          <h3>${escapeHTML(pony.name)}</h3>
          <div class="pony-meta">
            <span class="meta-pill">${escapeHTML(pony.class)}</span>
            <span class="meta-pill">${seasons.length} Seasons</span>
          </div>

          <div class="mini-ability">
            <span>Active Ability</span>
            <strong>${escapeHTML(pony.active?.name)}</strong>
          </div>
          <div class="mini-ability">
            <span>Passive Ability</span>
            <strong>${escapeHTML(pony.passive?.name)}</strong>
          </div>

          <div class="card-footer">
            <div class="latest-run">
              ${latestRun
                ? `Latest: <strong>S${escapeHTML(latestRun.season)} · ${escapeHTML(latestRun.player)}</strong><br />${escapeHTML(latestRun.placement)}`
                : "No recorded seasons"}
            </div>
            <button class="view-btn" data-pony="${escapeHTML(pony.id)}">Full Details</button>
          </div>
        </div>
      </article>
    `;
  }).join("");

  updatePonyGridScroll();

  emptyState.hidden = visiblePonies.length !== 0;

  document.querySelectorAll(".view-btn").forEach(button => {
    button.addEventListener("click", () => openPonyModal(button.dataset.pony));
  });
}

function openPonyModal(id) {
  const pony = ponies.find(item => item.id === id);
  if (!pony) return;

  const image = safeAssetPath(pony.image);
  const seasons = pony.seasons || [];
  const extra = pony.active?.extra
    ? `<span class="detail-chip">Extra: ${escapeHTML(pony.active.extra)}</span>`
    : "";

  modalContent.innerHTML = `
    <div class="modal-scroll">
      <section class="modal-hero" style="--modal-glow:${safeGlow(pony.glow)}">
        ${image ? `<img src="${escapeHTML(image)}" alt="${escapeHTML(pony.name)}" />` : ""}
        <div>
          <span class="status-chip ${safeStatusClass(pony.status)}" style="position:static;display:inline-flex;">${escapeHTML(pony.status)}</span>
          <h2>${escapeHTML(pony.name)}</h2>
          <p class="modal-subtitle">${escapeHTML(pony.class)} - ${seasons.length} Seasons - ${getAveragePlacement(seasons)} Avg. Placement</p>
        </div>
      </section>

      <div class="modal-body">
        <div class="ability-stack">
          <article class="ability-panel active">
            <span class="ability-label">Active Ability</span>
            <h3>${escapeHTML(pony.active?.name)}</h3>
            <p>${escapeHTML(pony.active?.description)}</p>
            <div class="ability-detail-row">
              <span class="detail-chip">AT: ${escapeHTML(pony.active?.activation)}</span>
              <span class="detail-chip">UT: ${escapeHTML(pony.active?.useTiming)}</span>
              <span class="detail-chip">US: ${escapeHTML(pony.active?.uses)}</span>
              <span class="detail-chip">RL: ${escapeHTML(pony.active?.reload)}</span>
              ${extra}
            </div>
          </article>

          <article class="ability-panel passive">
            <span class="ability-label">Passive Ability</span>
            <h3>${escapeHTML(pony.passive?.name)}</h3>
            <p>${escapeHTML(pony.passive?.description)}</p>
          </article>
        </div>

        <section class="modal-history">
          <h3>Past Players & Placements</h3>
          <div class="run-list">
            ${seasons.map(run => `
              <div class="run-row">
                <span>Season ${escapeHTML(run.season)}</span>
                <strong>${escapeHTML(run.player)}</strong>
                <strong>${escapeHTML(run.placement)}</strong>
              </div>
            `).join("") || "<p>No recorded seasons.</p>"}
          </div>
        </section>
      </div>
    </div>
  `;

  ponyModal.showModal();
  document.body.style.overflow = "hidden";
}

function closeModal() {
  if (ponyModal.open) ponyModal.close();
  document.body.style.overflow = "";
}

function placementValue(placement) {
  if (normalize(placement) === "still in") return null;

  const values = String(placement ?? "")
    .match(/\d+(?:\.\d+)?/g)
    ?.map(Number)
    .filter(Number.isFinite) || [];

  if (!values.length) return null;
  return values.reduce((sum, value) => sum + value, 0) / values.length;
}

function formatAverage(value) {
  return Number.isInteger(value) ? value.toFixed(1) : value.toFixed(2).replace(/0$/, "");
}

function getAveragePlacement(seasons) {
  const completed = (seasons || [])
    .map(run => placementValue(run.placement))
    .filter(value => value !== null);

  if (!completed.length) return "N/A";
  const average = completed.reduce((sum, value) => sum + value, 0) / completed.length;
  return formatAverage(average);
}

function renderLeaderboard() {
  const rankings = ponies
    .map(pony => {
      const completedRuns = (pony.seasons || [])
        .map(run => ({ ...run, value: placementValue(run.placement) }))
        .filter(run => run.value !== null);

      if (!completedRuns.length) return null;

      const average =
        completedRuns.reduce((sum, run) => sum + run.value, 0) /
        completedRuns.length;

      const bestRun = completedRuns.reduce((best, run) =>
        run.value < best.value ? run : best
      );

      return {
        pony,
        completedRuns,
        average,
        best: bestRun.value,
        bestPlacement: bestRun.placement
      };
    })
    .filter(Boolean)
    .sort(
      (a, b) =>
        a.average - b.average ||
        a.best - b.best ||
        a.pony.name.localeCompare(b.pony.name)
    );

  let previousAverage = null;
  let currentRank = 0;

  leaderboardBody.innerHTML = rankings
    .map((entry, index) => {
      // Traditional competition ranking:
      // 1, 1, 3, 4, 5, 5, 7...
      if (
        previousAverage === null ||
        Math.abs(entry.average - previousAverage) > 0.000001
      ) {
        currentRank = index + 1;
        previousAverage = entry.average;
      }

      const image = safeAssetPath(entry.pony.image);

      return `
        <tr>
          <td>
            <span class="rank-badge">#${currentRank}</span>
          </td>

          <td>
            <div class="pony-table-cell">
              ${
                image
                  ? `<img src="${escapeHTML(image)}" alt="" />`
                  : ""
              }
              <span>${escapeHTML(entry.pony.shortName)}</span>
            </div>
          </td>

          <td>${entry.completedRuns.length}</td>

          <td>
            <strong>${formatAverage(entry.average)}</strong>
          </td>

          <td>${escapeHTML(entry.bestPlacement)}</td>
        </tr>
      `;
    })
    .join("");

  updateLeaderboardScroll();
}

function buildSeasonFilters() {
  const seasons = [...new Set(
    ponies.flatMap(pony => (pony.seasons || []).map(run => Number(run.season))).filter(Number.isFinite)
  )].sort((a, b) => a - b);

  historyControls.innerHTML = [
    `<button class="season-btn ${currentSeasonFilter === "all" ? "active" : ""}" data-season="all">All Seasons</button>`,
    ...seasons.map(season => `
      <button class="season-btn ${String(season) === currentSeasonFilter ? "active" : ""}" data-season="${season}">Season ${season}</button>
    `)
  ].join("");
}

function renderHistory() {
  const rows = ponies
    .flatMap(pony =>
      (pony.seasons || []).map(run => ({
        ...run,
        pony,
        placementNumber: placementValue(run.placement)
      }))
    )
    .filter(run => currentSeasonFilter === "all" || String(run.season) === currentSeasonFilter)
    .sort((a, b) => {
      if (a.season !== b.season) return a.season - b.season;
      if (a.placementNumber === null && b.placementNumber !== null) return -1;
      if (a.placementNumber !== null && b.placementNumber === null) return 1;
      if (a.placementNumber === null && b.placementNumber === null) {
        return a.pony.name.localeCompare(b.pony.name);
      }
      return a.placementNumber - b.placementNumber || a.pony.name.localeCompare(b.pony.name);
    });

  historyBody.innerHTML = rows.map(run => {
    const image = safeAssetPath(run.pony.image);
    return `
      <tr>
        <td>
          <div class="pony-table-cell">
            ${image ? `<img src="${escapeHTML(image)}" alt="" />` : ""}
            <span>${escapeHTML(run.pony.shortName)}</span>
          </div>
        </td>
        <td>Season ${escapeHTML(run.season)}</td>
        <td>${escapeHTML(run.player)}</td>
        <td class="${normalize(run.placement) === "still in" ? "placement-live" : ""}">${escapeHTML(run.placement)}</td>
      </tr>
    `;
  }).join("");
}

async function loadPonies() {
  try {
    const response = await fetch(`ponies.json?v=${Date.now()}`, { cache: "no-store" });
    if (!response.ok) throw new Error(`HTTP ${response.status}`);

    const data = await response.json();
    if (!Array.isArray(data)) throw new Error("ponies.json must contain an array");

    ponies = data;
    renderStats();
    buildSeasonFilters();
    renderPonies();
    renderLeaderboard();
    renderHistory();
  } catch (error) {
    console.error("Could not load pony database:", error);
    ponyGrid.innerHTML = "";
    emptyState.hidden = false;
    emptyState.textContent = "The pony database could not be loaded. Please try refreshing the page.";
  }
}

searchInput.addEventListener("input", renderPonies);

filterButtons.forEach(button => {
  button.addEventListener("click", () => {
    filterButtons.forEach(btn => btn.classList.remove("active"));
    button.classList.add("active");
    currentStatusFilter = normalize(button.dataset.filter);
    renderPonies();
  });
});

historyControls.addEventListener("click", event => {
  const button = event.target.closest(".season-btn");
  if (!button) return;

  currentSeasonFilter = button.dataset.season;
  buildSeasonFilters();
  renderHistory();
});

modalClose.addEventListener("click", closeModal);

ponyModal.addEventListener("click", event => {
  if (event.target === ponyModal) closeModal();
});

document.addEventListener("keydown", event => {
  if (event.key === "Escape" && ponyModal.open) closeModal();
});

function updatePonyGridScroll() {
  const grid = document.getElementById("ponyGrid");
  if (!grid) return;

  const cards = [...grid.querySelectorAll(".pony-card")];

  // On phones, use normal page scrolling instead.
  const isMobile = window.matchMedia("(max-width: 620px)").matches;

  if (isMobile || cards.length <= 12) {
    grid.classList.remove("scrollable");
    grid.style.maxHeight = "";
    grid.scrollTop = 0;
    return;
  }

  const previousScrollTop = grid.scrollTop;

  // Clear old sizing before measuring.
  grid.classList.remove("scrollable");
  grid.style.maxHeight = "";

  const twelfthCard = cards[11];

  // Because the grid is position: relative,
  // offsetTop is stable and relative to the grid.
  const visibleHeight =
    twelfthCard.offsetTop +
    twelfthCard.offsetHeight;

  grid.style.maxHeight = `${Math.ceil(visibleHeight)}px`;
  grid.classList.add("scrollable");

  requestAnimationFrame(() => {
    grid.scrollTop = previousScrollTop;
  });
}

async function loadNecklaces() {
  const necklaceGrid = document.getElementById("necklaceGrid");

  try {
    const response = await fetch(`necklaces.json?v=${Date.now()}`, {
      cache: "no-store"
    });

    if (!response.ok) {
      throw new Error(`Necklace database request failed (${response.status})`);
    }

    necklaces = await response.json();

    renderNecklaces();
  } catch (error) {
    console.error(error);

    necklaceGrid.innerHTML = `
      <p class="empty-state">
        The necklace archive could not be loaded.
      </p>
    `;
  }
}

function renderNecklaces() {
  const necklaceGrid = document.getElementById("necklaceGrid");

  necklaceGrid.innerHTML = necklaces.map(necklace => `
    <article class="necklace-card rarity-${necklace.rarity.toLowerCase()}">

      <div class="necklace-art">
        <span class="necklace-rarity">
          ${necklace.rarity}
        </span>

        <img
          src="${necklace.image}"
          alt="${necklace.name}"
          loading="lazy"
        />
      </div>

      <div class="necklace-card-body">
        <p class="necklace-type">MAGICAL NECKLACE</p>

        <h3>${necklace.name}</h3>

        <p class="necklace-description">
          ${necklace.description}
        </p>
      </div>

    </article>
  `).join("");
}

function updateLeaderboardScroll() {
  const wrapper = document.querySelector(".leaderboard-table-wrap");
  const table = document.querySelector(".leaderboard-table");

  if (!wrapper || !table) return;

  const rows = [...table.querySelectorAll("tbody tr")];

  // 20 or fewer = show the whole leaderboard
  if (rows.length <= 20) {
    wrapper.classList.remove("scrollable");
    wrapper.style.maxHeight = "";
    return;
  }

  const header = table.querySelector("thead");

  const wrapperTop = wrapper.getBoundingClientRect().top;
  const twentiethRowBottom = rows[19].getBoundingClientRect().bottom;

  const visibleHeight = twentiethRowBottom - wrapperTop;

  wrapper.style.maxHeight = `${visibleHeight}px`;
  wrapper.classList.add("scrollable");
}

let ponyGridResizeTimer;

window.addEventListener("resize", () => {
  clearTimeout(ponyGridResizeTimer);

  ponyGridResizeTimer = setTimeout(() => {
    updatePonyGridScroll();
  }, 150);
});

const heroSidekicks = [
  {
    name: "Slapshot",
    image: "assets/Slapshot.png",
    weight: 50,
    className: "slapshot"
  },
  {
    name: "Root Repair",
    image: "assets/RootRepair.png",
    weight: 35,
    className: "Root-Repair"
  },
    {
    name: "Sae Less",
    image: "assets/SaeLess.png",
    weight: 15,
    className: "Sae-Less"
  }
];

function pickWeightedRandom(options) {
  const totalWeight = options.reduce(
    (total, option) => total + option.weight,
    0
  );

  let random = Math.random() * totalWeight;

  for (const option of options) {
    random -= option.weight;

    if (random < 0) {
      return option;
    }
  }

  return options[options.length - 1];
}

function setRandomHeroSidekick() {
  const image = document.getElementById("heroSidekick");
  if (!image) return;

  const chosen = pickWeightedRandom(heroSidekicks);

  image.src = chosen.image;
  image.alt = chosen.name;
  image.className = `hero-sidekick ${chosen.className}`;
}


setRandomHeroSidekick();

loadPonies();
loadNecklaces();
