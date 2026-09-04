const ponyGrid = document.getElementById("ponyGrid");
const searchInput = document.getElementById("searchInput");
const filterButtons = document.querySelectorAll(".filter-btn");
const emptyState = document.getElementById("emptyState");
const ponyModal = document.getElementById("ponyModal");
const modalContent = document.getElementById("modalContent");
const modalClose = document.getElementById("modalClose");
const historyBody = document.getElementById("historyBody");
const seasonButtons = document.querySelectorAll(".season-btn");
const leaderboardBody = document.getElementById("leaderboardBody");

let currentStatusFilter = "all";
let currentSeasonFilter = "all";

function normalize(value) {
  return String(value).toLowerCase().trim();
}

function renderStats() {
  const statValues = document.querySelectorAll(".hero-stats strong");
  const seasonNumbers = ponies.flatMap(pony => pony.seasons.map(run => Number(run.season))).filter(Number.isFinite);
  const uniquePlayers = new Set(ponies.flatMap(pony => pony.seasons.map(run => run.player))).size;

  if (statValues[0]) statValues[0].textContent = ponies.length;
  if (statValues[1] && seasonNumbers.length) statValues[1].textContent = Math.max(...seasonNumbers);
  if (statValues[2]) statValues[2].textContent = uniquePlayers;
}

function ponySearchText(pony) {
  return normalize([
    pony.name,
    pony.active.name,
    pony.active.description,
    pony.passive.name,
    pony.passive.description,
    ...pony.seasons.flatMap(run => [run.player, run.placement, `season ${run.season}`])
  ].join(" "));
}

function renderPonies() {
  const query = normalize(searchInput.value);

  const visiblePonies = ponies.filter(pony => {
    const statusMatch = currentStatusFilter === "all" || normalize(pony.status) === currentStatusFilter;
    const searchMatch = !query || ponySearchText(pony).includes(query);
    return statusMatch && searchMatch;
  });

  ponyGrid.innerHTML = visiblePonies.map(pony => {
    const latestRun = pony.seasons.at(-1);

    return `
      <article class="pony-card" style="--card-glow:${pony.glow}">
        <div class="pony-art">
          <span class="status-chip ${normalize(pony.status)}">${pony.status}</span>
          <img src="${pony.image}" alt="${pony.name}" loading="lazy" />
        </div>
        <div class="pony-card-body">
          <h3>${pony.name}</h3>
          <div class="pony-meta">
            <span class="meta-pill">${pony.class}</span>
            <span class="meta-pill">${pony.seasons.length} Seasons</span>
          </div>

          <div class="mini-ability">
            <span>Active Ability</span>
            <strong>${pony.active.name}</strong>
          </div>
          <div class="mini-ability">
            <span>Passive Ability</span>
            <strong>${pony.passive.name}</strong>
          </div>

          <div class="card-footer">
            <div class="latest-run">
              Latest: <strong>S${latestRun.season} · ${latestRun.player}</strong><br />${latestRun.placement}
            </div>
            <button class="view-btn" data-pony="${pony.id}">Full Details</button>
          </div>
        </div>
      </article>
    `;
  }).join("");

  emptyState.hidden = visiblePonies.length !== 0;

  document.querySelectorAll(".view-btn").forEach(button => {
    button.addEventListener("click", () => openPonyModal(button.dataset.pony));
  });
}

function openPonyModal(id) {
  const pony = ponies.find(item => item.id === id);
  if (!pony) return;

  const extra = pony.active.extra
    ? `<span class="detail-chip">Extra: ${pony.active.extra}</span>`
    : "";

  modalContent.innerHTML = `
    <div class="modal-scroll">
      <section class="modal-hero" style="--modal-glow:${pony.glow}">
        <img src="${pony.image}" alt="${pony.name}" />
        <div>
          <span class="status-chip ${normalize(pony.status)}" style="position:static;display:inline-flex;">${pony.status}</span>
          <h2>${pony.name}</h2>
          <p class="modal-subtitle">${pony.class} - ${pony.seasons.length} Seasons - ${getAveragePlacement(pony.seasons)}  Avg. Placement</p>
        </div>
      </section>

      <div class="modal-body">
        <div class="ability-stack">
          <article class="ability-panel active">
            <span class="ability-label">Active Ability</span>
            <h3>${pony.active.name}</h3>
            <p>${pony.active.description}</p>
            <div class="ability-detail-row">
              <span class="detail-chip">AT: ${pony.active.activation}</span>
              <span class="detail-chip">UT: ${pony.active.useTiming}</span>
              <span class="detail-chip">US: ${pony.active.uses}</span>
              <span class="detail-chip">RL: ${pony.active.reload}</span>
              ${extra}
            </div>
          </article>

          <article class="ability-panel passive">
            <span class="ability-label">Passive Ability</span>
            <h3>${pony.passive.name}</h3>
            <p>${pony.passive.description}</p>
          </article>
        </div>

        <section class="modal-history">
          <h3>Past Players & Placements</h3>
          <div class="run-list">
            ${pony.seasons.map(run => `
              <div class="run-row">
                <span>Season ${run.season}</span>
                <strong>${run.player}</strong>
                <strong>${run.placement}</strong>
              </div>
            `).join("")}
          </div>
        </section>
      </div>
    </div>
  `;

  ponyModal.showModal();
  document.body.style.overflow = "hidden";
}

function closeModal() {
  ponyModal.close();
  document.body.style.overflow = "";
}

function placementValue(placement) {
  if (normalize(placement) === "still in") return null;

  // Handles standard placements like "9th" as well as split/tied
  // placements like "13th/12th" by averaging the listed positions.
  const values = String(placement)
    .match(/\d+(?:\.\d+)?/g)
    ?.map(Number)
    .filter(Number.isFinite) || [];

  if (!values.length) return null;
  return values.reduce((sum, value) => sum + value, 0) / values.length;
}

function formatAverage(value) {
  return Number.isInteger(value) ? value.toFixed(1) : value.toFixed(2).replace(/0$/, "");
}

function ordinal(value) {
  if (!Number.isInteger(value)) return `${value}`;
  const mod100 = value % 100;
  if (mod100 >= 11 && mod100 <= 13) return `${value}th`;
  switch (value % 10) {
    case 1: return `${value}st`;
    case 2: return `${value}nd`;
    case 3: return `${value}rd`;
    default: return `${value}th`;
  }
}

function renderLeaderboard() {
  const rankings = ponies
    .map(pony => {
      const completedRuns = pony.seasons
        .map(run => ({ ...run, value: placementValue(run.placement) }))
        .filter(run => run.value !== null);

      if (!completedRuns.length) return null;

      const average = completedRuns.reduce((sum, run) => sum + run.value, 0) / completedRuns.length;
      const bestRun = completedRuns.reduce((best, run) => run.value < best.value ? run : best);

      return { pony, completedRuns, average, best: bestRun.value, bestPlacement: bestRun.placement };
    })
    .filter(Boolean)
    .sort((a, b) => a.average - b.average || a.best - b.best || a.pony.name.localeCompare(b.pony.name));

  leaderboardBody.innerHTML = rankings.map((entry, index) => `
    <tr>
      <td><span class="rank-badge">#${index + 1}</span></td>
      <td>
        <div class="pony-table-cell">
          <img src="${entry.pony.image}" alt="" />
          <span>${entry.pony.shortName}</span>
        </div>
      </td>
      <td>${entry.completedRuns.length}</td>
      <td><strong>${formatAverage(entry.average)}</strong></td>
      <td>${entry.bestPlacement}</td>
    </tr>
  `).join("");
}

function renderHistory() {
  const rows = ponies
    .flatMap(pony =>
      pony.seasons.map(run => ({
        ...run,
        pony,
        placementNumber: placementValue(run.placement)
      }))
    )
    .filter(run =>
      currentSeasonFilter === "all" ||
      String(run.season) === currentSeasonFilter
    )
    .sort((a, b) => {
      // Keep seasons grouped together
      if (a.season !== b.season) {
        return a.season - b.season;
      }

      // Anyone still in the game goes above eliminated players
      if (a.placementNumber === null && b.placementNumber !== null) {
        return -1;
      }

      if (a.placementNumber !== null && b.placementNumber === null) {
        return 1;
      }

      // If both are still in, sort alphabetically
      if (a.placementNumber === null && b.placementNumber === null) {
        return a.pony.name.localeCompare(b.pony.name);
      }

      // Better placement goes higher
      // 1st -> 2nd -> 3rd -> 4th etc.
      return (
        a.placementNumber - b.placementNumber ||
        a.pony.name.localeCompare(b.pony.name)
      );
    });

  historyBody.innerHTML = rows.map(run => `
    <tr>
      <td>
        <div class="pony-table-cell">
          <img src="${run.pony.image}" alt="" />
          <span>${run.pony.shortName}</span>
        </div>
      </td>
      <td>Season ${run.season}</td>
      <td>${run.player}</td>
      <td class="${normalize(run.placement) === "still in" ? "placement-live" : ""}">
        ${run.placement}
      </td>
    </tr>
  `).join("");
}

searchInput.addEventListener("input", renderPonies);

filterButtons.forEach(button => {
  button.addEventListener("click", () => {
    filterButtons.forEach(btn => btn.classList.remove("active"));
    button.classList.add("active");
    currentStatusFilter = button.dataset.filter;
    renderPonies();
  });
});

seasonButtons.forEach(button => {
  button.addEventListener("click", () => {
    seasonButtons.forEach(btn => btn.classList.remove("active"));
    button.classList.add("active");
    currentSeasonFilter = button.dataset.season;
    renderHistory();
  });
});

modalClose.addEventListener("click", closeModal);

ponyModal.addEventListener("click", event => {
  if (event.target === ponyModal) closeModal();
});

document.addEventListener("keydown", event => {
  if (event.key === "Escape" && ponyModal.open) closeModal();
});

function getAveragePlacement(seasons) {
  const completedPlacements = seasons
    .filter(season => season.placement.toLowerCase() !== "still in")
    .map(season => {
      const placements = season.placement.match(/\d+/g);

      if (!placements) return null;

      const numbers = placements.map(Number);
      return numbers.reduce((sum, n) => sum + n, 0) / numbers.length;
    })
    .filter(value => value !== null);

  if (completedPlacements.length === 0) {
    return "N/A";
  }

  const average =
    completedPlacements.reduce((sum, placement) => sum + placement, 0) /
    completedPlacements.length;

  return average.toFixed(1);
}

renderStats();
renderPonies();
renderLeaderboard();
renderHistory();
