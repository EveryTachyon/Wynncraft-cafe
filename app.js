const API_URL = "https://api.wynncraft.com/v3/item/database?fullResult";
const PAGE_SIZE = 30;

const elements = {
  apiBadge: document.querySelector(".api-badge"),
  connectionLabel: document.querySelector("#connection-label"),
  totalCount: document.querySelector("#total-count"),
  matchCount: document.querySelector("#match-count"),
  search: document.querySelector("#search-input"),
  type: document.querySelector("#type-filter"),
  tier: document.querySelector("#tier-filter"),
  level: document.querySelector("#level-filter"),
  sort: document.querySelector("#sort-filter"),
  reset: document.querySelector("#reset-filters"),
  filterToggle: document.querySelector("#filter-toggle"),
  filters: document.querySelector("#filters"),
  grid: document.querySelector("#item-grid"),
  resultsLabel: document.querySelector("#results-label"),
  loadMoreWrap: document.querySelector("#load-more-wrap"),
  loadMore: document.querySelector("#load-more"),
  error: document.querySelector("#error-state"),
  errorMessage: document.querySelector("#error-message"),
  retry: document.querySelector("#retry-button"),
};

let items = [];
let visibleLimit = PAGE_SIZE;

const formatLabel = (value) => String(value || "")
  .replace(/([a-z])([A-Z])/g, "$1 $2")
  .replace(/[_-]/g, " ")
  .replace(/\b\w/g, (letter) => letter.toUpperCase());

const getItemName = (item) => item.displayName || item.name || item.internalName || "Unnamed item";
const getItemLevel = (item) => Number(item.requirements?.level) || 0;

function setConnection(state, label) {
  elements.apiBadge.classList.toggle("is-online", state === "online");
  elements.apiBadge.classList.toggle("is-error", state === "error");
  elements.connectionLabel.textContent = label;
}

function setControlsEnabled(enabled) {
  [elements.search, elements.type, elements.tier, elements.level, elements.sort, elements.reset].forEach((control) => {
    control.disabled = !enabled;
  });
}

function normalizeItems(payload) {
  if (Array.isArray(payload)) return payload;
  if (Array.isArray(payload?.results)) return payload.results;
  if (payload?.results && typeof payload.results === "object") return Object.values(payload.results);
  if (payload && typeof payload === "object") return Object.values(payload);
  throw new Error("The API returned data in an unexpected format.");
}

function addOptions(select, values, allLabel) {
  select.replaceChildren(new Option(allLabel, ""));
  values.forEach((value) => select.add(new Option(formatLabel(value), value)));
}

function populateFilters() {
  const types = [...new Set(items.map((item) => item.type).filter(Boolean))]
    .sort((a, b) => a.localeCompare(b));
  const tiers = [...new Set(items.map((item) => item.tier).filter(Boolean))]
    .sort((a, b) => a.localeCompare(b));
  addOptions(elements.type, types, "All types");
  addOptions(elements.tier, tiers, "All rarities");
}

function matchesFilters(item) {
  const search = elements.search.value.trim().toLocaleLowerCase();
  const itemName = getItemName(item);
  const searchable = [
    itemName,
    item.internalName,
    item.type,
    item.subType,
    item.tier,
    item.requirements?.classRequirement,
    ...(Array.isArray(item.elements) ? item.elements : []),
  ].filter(Boolean).join(" ").toLocaleLowerCase();
  const minimumLevel = elements.level.value === "" ? null : Number(elements.level.value);

  return (!search || searchable.includes(search))
    && (!elements.type.value || item.type === elements.type.value)
    && (!elements.tier.value || item.tier === elements.tier.value)
    && (minimumLevel === null || getItemLevel(item) >= minimumLevel);
}

function sortedMatches() {
  const results = items.filter(matchesFilters);
  const sortBy = elements.sort.value;
  results.sort((a, b) => {
    if (sortBy === "level-desc") return getItemLevel(b) - getItemLevel(a) || getItemName(a).localeCompare(getItemName(b));
    if (sortBy === "level-asc") return getItemLevel(a) - getItemLevel(b) || getItemName(a).localeCompare(getItemName(b));
    return getItemName(a).localeCompare(getItemName(b));
  });
  return results;
}

function createMeta(text, strongText) {
  const span = document.createElement("span");
  if (strongText) {
    const strong = document.createElement("strong");
    strong.textContent = strongText;
    span.append(strong, document.createTextNode(` ${text}`));
  } else {
    span.textContent = text;
  }
  return span;
}

function createCard(item) {
  const card = document.createElement("article");
  const tierClass = String(item.tier || "normal").toLocaleLowerCase().replace(/[^a-z0-9]+/g, "-");
  card.className = `item-card tier-${tierClass}`;

  const top = document.createElement("div");
  top.className = "card-top";
  const type = document.createElement("span");
  type.className = "item-type";
  type.textContent = [item.type, item.subType].filter(Boolean).map(formatLabel).join(" / ") || "Item";
  const tier = document.createElement("span");
  tier.className = "tier-badge";
  tier.textContent = formatLabel(item.tier || "Unknown");
  top.append(type, tier);

  const name = document.createElement("h3");
  name.className = "item-name";
  name.textContent = getItemName(item);
  name.title = getItemName(item);

  const meta = document.createElement("div");
  meta.className = "card-meta";
  meta.append(createMeta("", `Lv. ${getItemLevel(item)}`));
  if (item.requirements?.classRequirement) {
    meta.append(createDivider(), createMeta("", formatLabel(item.requirements.classRequirement)));
  }
  if (item.attackSpeed) {
    meta.append(createDivider(), createMeta("", formatLabel(item.attackSpeed)));
  } else if (Number.isFinite(item.averageDps)) {
    meta.append(createDivider(), createMeta("DPS", String(item.averageDps)));
  }
  card.append(top, name, meta);
  return card;
}

function createDivider() {
  const divider = document.createElement("span");
  divider.className = "meta-divider";
  divider.setAttribute("aria-hidden", "true");
  return divider;
}

function render() {
  const results = sortedMatches();
  const shown = results.slice(0, visibleLimit);
  elements.matchCount.textContent = results.length.toLocaleString();
  elements.resultsLabel.textContent = `${results.length.toLocaleString()} ITEMS FOUND`;
  elements.grid.replaceChildren();

  if (shown.length === 0) {
    const empty = document.createElement("div");
    empty.className = "empty-state";
    const title = document.createElement("strong");
    title.textContent = "No items found";
    const message = document.createElement("span");
    message.textContent = "Try adjusting your search or filters.";
    empty.append(title, message);
    elements.grid.append(empty);
  } else {
    const fragment = document.createDocumentFragment();
    shown.forEach((item) => fragment.append(createCard(item)));
    elements.grid.append(fragment);
  }

  elements.loadMoreWrap.hidden = shown.length >= results.length;
  elements.grid.setAttribute("aria-busy", "false");
}

function resetFilters() {
  elements.search.value = "";
  elements.type.value = "";
  elements.tier.value = "";
  elements.level.value = "";
  elements.sort.value = "name";
  visibleLimit = PAGE_SIZE;
  render();
}

async function loadItems() {
  setConnection("loading", "Connecting");
  setControlsEnabled(false);
  elements.error.hidden = true;
  elements.grid.setAttribute("aria-busy", "true");
  elements.grid.replaceChildren();
  const loading = document.createElement("div");
  loading.className = "loading-state";
  const spinner = document.createElement("span");
  spinner.className = "loader";
  spinner.setAttribute("aria-hidden", "true");
  const title = document.createElement("p");
  title.textContent = "Fetching the armory...";
  const detail = document.createElement("span");
  detail.textContent = "Connecting to the official Wynncraft API";
  loading.append(spinner, title, detail);
  elements.grid.append(loading);

  try {
    const response = await fetch(API_URL, { headers: { Accept: "application/json" } });
    if (!response.ok) throw new Error(`The API responded with HTTP ${response.status}.`);
    const payload = await response.json();
    items = normalizeItems(payload);
    if (!items.length) throw new Error("The API returned an empty item database.");
    populateFilters();
    elements.totalCount.textContent = items.length.toLocaleString();
    setConnection("online", "API connected");
    setControlsEnabled(true);
    visibleLimit = PAGE_SIZE;
    render();
  } catch (error) {
    setConnection("error", "API unavailable");
    elements.totalCount.textContent = "—";
    elements.matchCount.textContent = "—";
    elements.resultsLabel.textContent = "DATA COULD NOT BE LOADED";
    elements.errorMessage.textContent = error instanceof TypeError
      ? "The request was blocked or your connection is offline. Try again, or open this site through a local web server."
      : error.message;
    elements.error.hidden = false;
    elements.grid.replaceChildren();
    elements.grid.setAttribute("aria-busy", "false");
  }
}

[elements.search, elements.type, elements.tier, elements.level, elements.sort].forEach((control) => {
  control.addEventListener("input", () => {
    visibleLimit = PAGE_SIZE;
    render();
  });
  control.addEventListener("change", () => {
    visibleLimit = PAGE_SIZE;
    render();
  });
});
elements.reset.addEventListener("click", resetFilters);
elements.retry.addEventListener("click", loadItems);
elements.loadMore.addEventListener("click", () => {
  visibleLimit += PAGE_SIZE;
  render();
});
elements.filterToggle.addEventListener("click", () => {
  const collapsed = elements.filters.classList.toggle("is-collapsed");
  elements.filterToggle.setAttribute("aria-expanded", String(!collapsed));
});
document.addEventListener("keydown", (event) => {
  if (event.key === "/" && !["INPUT", "SELECT", "TEXTAREA"].includes(document.activeElement.tagName)) {
    event.preventDefault();
    elements.search.focus();
  }
  if (event.key === "Escape" && document.activeElement === elements.search) {
    elements.search.value = "";
    render();
  }
});

loadItems();
