(() => {
  "use strict";

  const data = window.SUBMARINE_DATA;
  if (!data) throw new Error("Local submarine data is missing.");

  const statDefs = [
    ["surveillance", "探査性能", "Surveillance"],
    ["retrieval", "収集性能", "Retrieval"],
    ["speed", "巡航速度", "Speed"],
    ["range", "航続距離", "Range"],
    ["favor", "運", "Favor"],
  ];
  const slots = [
    ["hull", "艦体", 0],
    ["stern", "艦尾", 1],
    ["bow", "艦首", 2],
    ["bridge", "艦橋", 3],
  ];
  const classCodes = ["S", "U", "W", "C", "Y", "S+", "U+", "W+", "C+", "Y+"];
  const classNames = ["Shark", "Unkiu", "Whale", "Coelacanth", "Syldra"];
  const maxRenderedResults = 300;

  const rankInput = document.querySelector("#rank");
  const capacityOutput = document.querySelector("#capacity");
  const statFilters = document.querySelector("#stat-filters");
  const partSelectors = document.querySelector("#part-selectors");
  const mapSelect = document.querySelector("#map-select");
  const sectorList = document.querySelector("#sector-list");
  const routeSummary = document.querySelector("#route-summary");
  const resultBody = document.querySelector("#results-body");
  const resultTotal = document.querySelector("#result-total");
  const resultCaption = document.querySelector("#result-caption");
  const emptyState = document.querySelector("#empty-state");
  const timeHeader = document.querySelector("#time-header");

  let selectedParts = Object.fromEntries(slots.map(([key]) => [key, new Set(classCodes)]));
  let selectedSectorIds = new Set();
  let currentRoute = null;
  let builds = [];
  let sort = { key: "speed", direction: -1 };

  const partClassIndex = (part) => Math.floor((part.id - 1) / 4);
  const partCode = (part) => classCodes[partClassIndex(part)];
  const codeName = (code) => {
    const modified = code.endsWith("+");
    const baseIndex = classCodes.indexOf(code) % 5;
    return `${classNames[baseIndex]}${modified ? " Modified" : ""}`;
  };

  function createFilters() {
    for (const [key, label, english] of statDefs) {
      const row = document.createElement("div");
      row.className = "stat-row";
      row.innerHTML = `
        <label>${label}<small>${english}</small></label>
        <input type="number" inputmode="numeric" name="${key}-min" aria-label="${label} 最小">
        <input type="number" inputmode="numeric" name="${key}-max" aria-label="${label} 最大">
        <input type="number" inputmode="numeric" name="${key}-exact" aria-label="${label} 完全一致">
      `;
      statFilters.append(row);
    }
  }

  function createPartSelectors() {
    partSelectors.replaceChildren();
    for (const [key, label] of slots) {
      const group = document.createElement("div");
      group.className = "part-group";
      group.innerHTML = `<h3>${label}</h3><div class="part-options"></div>`;
      const options = group.querySelector(".part-options");
      for (const code of classCodes) {
        const button = document.createElement("button");
        button.type = "button";
        button.className = "part-toggle is-active";
        button.dataset.slot = key;
        button.dataset.code = code;
        button.title = codeName(code);
        button.textContent = code;
        button.addEventListener("click", () => {
          if (selectedParts[key].has(code)) selectedParts[key].delete(code);
          else selectedParts[key].add(code);
          button.classList.toggle("is-active", selectedParts[key].has(code));
        });
        options.append(button);
      }
      partSelectors.append(group);
    }
  }

  function rankData() {
    const value = Math.max(1, Math.min(145, Number(rankInput.value) || 1));
    rankInput.value = value;
    return data.ranks.find((row) => row.rank === value) || data.ranks.at(-1);
  }

  function updateCapacity() {
    const rank = rankData();
    capacityOutput.textContent = `装備容量 ${rank.Capacity} · ランク補正込み`;
    renderSectorList();
  }

  function createMaps() {
    const maps = [...new Map(
      data.sectors.filter((sector) => sector.start).map((sector) => [sector.mapId, sector.mapName]),
    )];
    mapSelect.innerHTML = maps.map(([id, name]) => `<option value="${id}">${id}. ${name}</option>`).join("");
  }

  function renderSectorList() {
    if (!mapSelect.value) return;
    const rank = rankData().rank;
    const mapId = Number(mapSelect.value);
    const sectors = data.sectors.filter((sector) => sector.mapId === mapId && !sector.start);
    sectorList.replaceChildren();
    for (const sector of sectors) {
      const button = document.createElement("button");
      const unavailable = sector.rank > rank;
      button.type = "button";
      button.className = `sector-toggle${selectedSectorIds.has(sector.id) ? " is-active" : ""}`;
      button.disabled = unavailable;
      button.dataset.id = sector.id;
      button.innerHTML = `<b>${sector.location || "?"}</b>${sector.destination}<small>Rank ${sector.rank} · 燃料 ${sector.fuel}</small>`;
      button.addEventListener("click", () => {
        if (selectedSectorIds.has(sector.id)) selectedSectorIds.delete(sector.id);
        else if (selectedSectorIds.size < 5) selectedSectorIds.add(sector.id);
        button.classList.toggle("is-active", selectedSectorIds.has(sector.id));
        calculateRoute();
        enumerateBuilds();
      });
      sectorList.append(button);
    }
    selectedSectorIds = new Set(
      [...selectedSectorIds].filter((id) => data.sectors.some((sector) => sector.id === id && sector.mapId === mapId && sector.rank <= rank)),
    );
    calculateRoute();
  }

  const pointDistance = (a, b) =>
    Math.floor(Math.hypot(a.x - b.x, a.y - b.y, a.z - b.z) * 0.035);

  function permutations(items) {
    if (items.length < 2) return [items.slice()];
    const result = [];
    items.forEach((item, index) => {
      const rest = items.slice(0, index).concat(items.slice(index + 1));
      for (const permutation of permutations(rest)) result.push([item, ...permutation]);
    });
    return result;
  }

  function calculateRoute() {
    const mapId = Number(mapSelect.value);
    const selected = data.sectors.filter((sector) => selectedSectorIds.has(sector.id));
    if (!selected.length) {
      currentRoute = null;
      routeSummary.hidden = true;
      timeHeader.hidden = true;
      return;
    }
    const start = data.sectors.find((sector) => sector.mapId === mapId && sector.start);
    let best = null;
    for (const order of permutations(selected)) {
      let distance = order.reduce((sum, sector) => sum + sector.surveyDistance, 0);
      let previous = start;
      for (const sector of order) {
        distance += pointDistance(previous, sector);
        previous = sector;
      }
      if (!best || distance < best.distance) best = { order, distance };
    }
    const breakpointRows = best.order.map((sector) => data.breakpoints[sector.id]).filter(Boolean);
    const max = (key) => breakpointRows.length ? Math.max(...breakpointRows.map((row) => row[key])) : 0;
    currentRoute = {
      ...best,
      fuel: best.order.reduce((sum, sector) => sum + sector.fuel, 0),
      exp: best.order.reduce((sum, sector) => sum + sector.exp, 0),
      breakpoints: {
        surveillanceMid: max("surveillanceMid"),
        surveillanceHigh: max("surveillanceHigh"),
        retrievalNormal: max("retrievalNormal"),
        retrievalOptimal: max("retrievalOptimal"),
        favor: max("favor"),
      },
      start,
    };
    routeSummary.hidden = false;
    routeSummary.innerHTML = `
      <div class="route-path">
        <div>
          <small>最短順</small>
          <strong>${best.order.map((sector) => sector.location).join(" → ")}</strong>
        </div>
        <button class="button button--apply-stats" type="button">必須ステータスを下限に適用</button>
      </div>
      <div><small>必要航続</small><strong>${best.distance}</strong></div>
      <div><small>燃料</small><strong>${currentRoute.fuel}</strong></div>
      <div><small>基本EXP</small><strong>${currentRoute.exp.toLocaleString()}</strong></div>
      <div><small>探査判定</small><strong>${currentRoute.breakpoints.surveillanceMid} / ${currentRoute.breakpoints.surveillanceHigh}</strong></div>
      <div><small>収集判定</small><strong>${currentRoute.breakpoints.retrievalNormal} / ${currentRoute.breakpoints.retrievalOptimal}</strong></div>
      <div><small>必要運</small><strong>${currentRoute.breakpoints.favor}</strong></div>
    `;
    routeSummary.querySelector(".button--apply-stats").addEventListener("click", applyRouteMinimums);
    timeHeader.hidden = false;
  }

  function applyRouteMinimums() {
    if (!currentRoute) return;
    const minimums = {
      surveillance: currentRoute.breakpoints.surveillanceHigh,
      retrieval: currentRoute.breakpoints.retrievalOptimal,
      range: currentRoute.distance,
      favor: currentRoute.breakpoints.favor,
    };
    for (const [stat, value] of Object.entries(minimums)) {
      document.querySelector(`[name="${stat}-min"]`).value = value;
    }
    enumerateBuilds();
  }

  function voyageDuration(route, speed) {
    const safeSpeed = Math.max(1, speed);
    let seconds = 43200;
    let previous = route.start;
    for (const sector of route.order) {
      const spatial = Math.hypot(previous.x - sector.x, previous.y - sector.y, previous.z - sector.z);
      seconds += Math.floor(spatial * 3990 / (safeSpeed * 100) * 60);
      seconds += Math.floor(sector.surveyDuration * 7000 / (safeSpeed * 100) * 60);
      previous = sector;
    }
    return seconds;
  }

  function formatDuration(totalSeconds) {
    const days = Math.floor(totalSeconds / 86400);
    const hours = Math.floor((totalSeconds % 86400) / 3600);
    const minutes = Math.floor((totalSeconds % 3600) / 60);
    return `${days ? `${days}日 ` : ""}${hours}時間 ${minutes}分`;
  }

  function readFilters() {
    const filters = {};
    for (const [key] of statDefs) {
      filters[key] = {};
      for (const mode of ["min", "max", "exact"]) {
        const value = document.querySelector(`[name="${key}-${mode}"]`).value;
        filters[key][mode] = value === "" ? null : Number(value);
      }
    }
    return filters;
  }

  function matchesFilters(build, filters) {
    return statDefs.every(([key]) => {
      const rule = filters[key];
      if (rule.exact !== null && build[key] !== rule.exact) return false;
      if (rule.min !== null && build[key] < rule.min) return false;
      if (rule.max !== null && build[key] > rule.max) return false;
      return true;
    });
  }

  function enumerateBuilds() {
    const rank = rankData();
    const filters = readFilters();
    const bySlot = Object.fromEntries(slots.map(([key, , slot]) => [
      key,
      data.parts.filter((part) =>
        part.Slot === slot &&
        part.Rank <= rank.rank &&
        selectedParts[key].has(partCode(part)),
      ),
    ]));
    const result = [];
    for (const hull of bySlot.hull) {
      for (const stern of bySlot.stern) {
        for (const bow of bySlot.bow) {
          for (const bridge of bySlot.bridge) {
            const parts = [hull, stern, bow, bridge];
            const cost = parts.reduce((sum, part) => sum + part.Components, 0);
            if (cost > rank.Capacity) continue;
            const build = {
              code: parts.map(partCode).join(""),
              parts,
              cost,
              repair: parts.reduce((sum, part) => sum + part.RepairMaterials, 0),
              surveillance: rank.SurveillanceBonus + parts.reduce((sum, part) => sum + part.Surveillance, 0),
              retrieval: rank.RetrievalBonus + parts.reduce((sum, part) => sum + part.Retrieval, 0),
              speed: rank.SpeedBonus + parts.reduce((sum, part) => sum + part.Speed, 0),
              range: rank.RangeBonus + parts.reduce((sum, part) => sum + part.Range, 0),
              favor: rank.FavorBonus + parts.reduce((sum, part) => sum + part.Favor, 0),
            };
            if (currentRoute && build.range < currentRoute.distance) continue;
            if (!matchesFilters(build, filters)) continue;
            build.duration = currentRoute ? voyageDuration(currentRoute, build.speed) : 0;
            result.push(build);
          }
        }
      }
    }
    builds = result;
    renderResults();
  }

  function renderResults() {
    const sorted = builds.slice().sort((a, b) => {
      const av = a[sort.key];
      const bv = b[sort.key];
      const primary = typeof av === "string" ? av.localeCompare(bv) : av - bv;
      return primary * sort.direction || a.code.localeCompare(b.code);
    });
    resultTotal.textContent = sorted.length.toLocaleString();
    resultCaption.textContent = sorted.length > maxRenderedResults ? `上位 ${maxRenderedResults} 件を表示` : "すべて表示";
    emptyState.hidden = sorted.length > 0;
    resultBody.replaceChildren();
    const fragment = document.createDocumentFragment();
    for (const build of sorted.slice(0, maxRenderedResults)) {
      const row = document.createElement("tr");
      row.innerHTML = `
        <td><span class="build-code" title="${build.parts.map((part) => codeName(partCode(part))).join(" / ")}">${build.code}</span></td>
        <td>${build.cost}</td>
        <td class="muted-cell">${build.repair}</td>
        <td>${build.surveillance}</td>
        <td>${build.retrieval}</td>
        <td>${build.speed}</td>
        <td>${build.range}</td>
        <td>${build.favor}</td>
        ${currentRoute ? `<td>${formatDuration(build.duration)}</td>` : ""}
      `;
      fragment.append(row);
    }
    resultBody.append(fragment);
  }

  function setPartPreset(preset) {
    for (const [key] of slots) {
      selectedParts[key] = new Set(
        classCodes.filter((code) =>
          preset === "all" || (preset === "normal" && !code.endsWith("+")) || (preset === "modified" && code.endsWith("+")),
        ),
      );
    }
    document.querySelectorAll(".part-toggle").forEach((button) => {
      button.classList.toggle("is-active", selectedParts[button.dataset.slot].has(button.dataset.code));
    });
  }

  createFilters();
  createPartSelectors();
  createMaps();
  updateCapacity();

  const navToggle = document.querySelector(".nav-toggle");
  const toolNav = document.querySelector(".tool-nav");
  navToggle.addEventListener("click", () => {
    const isOpen = toolNav.classList.toggle("is-open");
    navToggle.setAttribute("aria-expanded", String(isOpen));
  });
  toolNav.querySelectorAll("a").forEach((link) => {
    link.addEventListener("click", () => {
      toolNav.classList.remove("is-open");
      navToggle.setAttribute("aria-expanded", "false");
    });
  });

  document.querySelector("#calculator").addEventListener("submit", (event) => {
    event.preventDefault();
    calculateRoute();
    enumerateBuilds();
    document.querySelector(".results-section").scrollIntoView({ behavior: "smooth", block: "start" });
  });
  rankInput.addEventListener("change", () => { updateCapacity(); enumerateBuilds(); });
  mapSelect.addEventListener("change", () => { selectedSectorIds.clear(); renderSectorList(); enumerateBuilds(); });
  document.querySelector("#clear-route").addEventListener("click", () => {
    selectedSectorIds.clear();
    renderSectorList();
    enumerateBuilds();
  });
  document.querySelector("#parts-all").addEventListener("click", () => setPartPreset("all"));
  document.querySelector("#parts-normal").addEventListener("click", () => setPartPreset("normal"));
  document.querySelector("#parts-modified").addEventListener("click", () => setPartPreset("modified"));
  document.querySelector("#reset-filters").addEventListener("click", () => {
    document.querySelectorAll("#stat-filters input").forEach((input) => { input.value = ""; });
    rankInput.value = 145;
    selectedSectorIds.clear();
    setPartPreset("all");
    updateCapacity();
    enumerateBuilds();
  });
  document.querySelectorAll("th button[data-sort]").forEach((button) => {
    button.addEventListener("click", () => {
      const key = button.dataset.sort;
      sort = sort.key === key ? { key, direction: sort.direction * -1 } : { key, direction: key === "code" ? 1 : -1 };
      document.querySelectorAll("th button[data-sort]").forEach((candidate) => {
        candidate.classList.toggle("is-sorted", candidate === button);
        candidate.textContent = candidate.textContent.replace(/\s[↑↓]$/, "");
      });
      button.textContent += sort.direction === 1 ? " ↑" : " ↓";
      renderResults();
    });
  });

  enumerateBuilds();
})();
