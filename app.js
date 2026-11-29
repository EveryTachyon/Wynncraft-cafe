const API_URL = "/api/items";
const PAGE_SIZE = 30;
const CATEGORY_LABELS = {
  weapon: "Weapons",
  armour: "Armours",
  accessory: "Accessories",
  tome: "Tomes",
  charm: "Charms",
  tool: "Tools",
  ingredient: "Ingredients",
  material: "Materials",
};
const RARITY_ORDER = ["normal", "unique", "rare", "legendary", "fabled", "mythic"];
const GEAR_SLOTS = [
  { key: "helmet", label: "Helmet", icon: "H" },
  { key: "chestplate", label: "Chestplate", icon: "C" },
  { key: "leggings", label: "Leggings", icon: "L" },
  { key: "boots", label: "Boots", icon: "B" },
  { key: "weapon", label: "Weapon", icon: "W" },
  { key: "ring1", label: "Ring", icon: "R" },
  { key: "ring2", label: "Ring", icon: "R" },
  { key: "bracelet", label: "Bracelet", icon: "A" },
  { key: "necklace", label: "Necklace", icon: "N" },
];

const elements = {
  apiBadge: document.querySelector(".api-badge"),
  connectionLabel: document.querySelector("#connection-label"),
  totalCount: document.querySelector("#total-count"),
  search: document.querySelector("#search-input"),
  categories: document.querySelector("#category-filters"),
  subtypeGroup: document.querySelector("#subtype-group"),
  subtypes: document.querySelector("#subtype-filters"),
  tiers: document.querySelector("#rarity-filters"),
  minLevel: document.querySelector("#min-level"),
  maxLevel: document.querySelector("#max-level"),
  sort: document.querySelector("#sort-filter"),
  reset: document.querySelector("#reset-filters"),
  grid: document.querySelector("#item-grid"),
  resultsLabel: document.querySelector("#results-label"),
  loadMoreWrap: document.querySelector("#load-more-wrap"),
  loadMore: document.querySelector("#load-more"),
  error: document.querySelector("#error-state"),
  errorMessage: document.querySelector("#error-message"),
  retry: document.querySelector("#retry-button"),
  gearGrid: document.querySelector("#gear-grid"),
  buildLevel: document.querySelector("#build-level"),
  buildWarning: document.querySelector("#build-warning"),
  buildStatus: document.querySelector("#build-status"),
  clearBuild: document.querySelector("#clear-build"),
};

let items = [];
let visibleLimit = PAGE_SIZE;
let selectedType = "";
let selectedSubtype = "";
let selectedTier = "";
const equipped = {};

const formatLabel = (value) => String(value || "")
  .replace(/([a-z])([A-Z])/g, "$1 $2")
  .replace(/[_-]/g, " ")
  .replace(/\b\w/g, (letter) => letter.toUpperCase());

const getItemName = (item) => item.displayName || item.name || item.internalName || "Unnamed item";
const getItemLevel = (item) => Number(item.requirements?.level) || 0;
const getItemKey = (item) => item.internalName || item.name || getItemName(item);

function setConnection(state, label) {
  elements.apiBadge.classList.toggle("is-online", state === "online");
  elements.apiBadge.classList.toggle("is-error", state === "error");
  elements.connectionLabel.textContent = label;
}

function normalizeItems(payload) {
  if (Array.isArray(payload)) return payload;
  if (Array.isArray(payload?.results)) return payload.results;
  if (payload?.results && typeof payload.results === "object") return Object.values(payload.results);
  if (payload && typeof payload === "object") return Object.values(payload);
  throw new Error("The API returned data in an unexpected format.");
}

function createFilterButton(label, value, group, active) {
  const button = document.createElement("button");
  button.type = "button";
  const tierClass = group === "tier" && value
    ? ` tier-${value.toLocaleLowerCase().replace(/[^a-z0-9]+/g, "-")}`
    : "";
  button.className = `filter-option${active ? " is-active" : ""}${tierClass}`;
  button.dataset.filterGroup = group;
  button.dataset.filterValue = value;
  button.setAttribute("aria-pressed", String(active));
  button.textContent = label;
  return button;
}

function populateCategoryFilters() {
  const counts = new Map();
  items.forEach((item) => counts.set(item.type, (counts.get(item.type) || 0) + 1));

  elements.categories.replaceChildren(createFilterButton("All", "", "type", selectedType === ""));
  Object.entries(CATEGORY_LABELS).forEach(([value, label]) => {
    if (counts.has(value)) {
      elements.categories.append(createFilterButton(label, value, "type", selectedType === value));
    }
  });
}

function populateSubtypeFilters() {
  const available = selectedType
    ? [...new Set(items.filter((item) => item.type === selectedType).map((item) => item.subType).filter(Boolean))]
      .sort((a, b) => a.localeCompare(b))
    : [];
  elements.subtypeGroup.hidden = available.length === 0;
  elements.subtypes.replaceChildren();
  if (!available.includes(selectedSubtype)) selectedSubtype = "";
  available.forEach((value) => {
    elements.subtypes.append(createFilterButton(formatLabel(value), value, "subtype", selectedSubtype === value));
  });
}

function populateTierFilters() {
  const available = [...new Set(items.map((item) => item.tier).filter(Boolean))];
  available.sort((a, b) => {
    const first = RARITY_ORDER.indexOf(a.toLowerCase());
    const second = RARITY_ORDER.indexOf(b.toLowerCase());
    if (first === -1 && second === -1) return a.localeCompare(b);
    if (first === -1) return 1;
    if (second === -1) return -1;
    return first - second;
  });
  elements.tiers.replaceChildren(
    createFilterButton("All", "", "tier", selectedTier === ""),
    ...available.map((value) => createFilterButton(formatLabel(value), value, "tier", selectedTier === value)),
  );
}

function updateFilterSelection(container, group, value) {
  container.querySelectorAll(`[data-filter-group="${group}"]`).forEach((button) => {
    const active = button.dataset.filterValue === value;
    button.classList.toggle("is-active", active);
    button.setAttribute("aria-pressed", String(active));
  });
}

function matchesFilters(item) {
  const search = elements.search.value.trim().toLocaleLowerCase();
  const searchable = [
    getItemName(item),
    item.internalName,
    item.type,
    item.subType,
    item.tier,
    item.requirements?.classRequirement,
    ...(Array.isArray(item.elements) ? item.elements : []),
  ].filter(Boolean).join(" ").toLocaleLowerCase();
  const minimum = elements.minLevel.value === "" ? null : Number(elements.minLevel.value);
  const maximum = elements.maxLevel.value === "" ? null : Number(elements.maxLevel.value);
  const level = getItemLevel(item);

  return (!search || searchable.includes(search))
    && (!selectedType || item.type === selectedType)
    && (!selectedSubtype || item.subType === selectedSubtype)
    && (!selectedTier || item.tier === selectedTier)
    && (minimum === null || level >= minimum)
    && (maximum === null || level <= maximum);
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

function getEquippedSlot(item) {
  return GEAR_SLOTS.find((slot) => equipped[slot.key] && getItemKey(equipped[slot.key]) === getItemKey(item))?.key || "";
}

function getTargetSlot(item) {
  if (item.type === "weapon") return "weapon";
  if (item.type === "armour" && GEAR_SLOTS.some((slot) => slot.key === item.subType)) return item.subType;
  if (item.type !== "accessory") return "";
  if (item.subType === "ring") return !equipped.ring1 ? "ring1" : !equipped.ring2 ? "ring2" : "ring1";
  return GEAR_SLOTS.some((slot) => slot.key === item.subType) ? item.subType : "";
}

function createDivider() {
  const divider = document.createElement("span");
  divider.className = "meta-divider";
  divider.setAttribute("aria-hidden", "true");
  return divider;
}

function createCard(item) {
  const card = document.createElement("article");
  const tierClass = String(item.tier || "normal").toLocaleLowerCase().replace(/[^a-z0-9]+/g, "-");
  card.className = `item-card tier-${tierClass}`;

  const top = document.createElement("div");
  top.className = "card-top";
  const type = document.createElement("span");
  type.className = "item-type";
  type.textContent = [item.type, item.subType].filter(Boolean).map(formatLabel).join(" / ");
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
  const level = document.createElement("span");
  const levelValue = document.createElement("strong");
  levelValue.textContent = `Lv. ${getItemLevel(item)}`;
  level.append(levelValue);
  meta.append(level);
  if (item.requirements?.classRequirement) {
    meta.append(createDivider());
    const className = document.createElement("span");
    className.textContent = formatLabel(item.requirements.classRequirement);
    meta.append(className);
  }
  if (item.attackSpeed) {
    meta.append(createDivider());
    const speed = document.createElement("span");
    speed.textContent = formatLabel(item.attackSpeed);
    meta.append(speed);
  } else if (Number.isFinite(item.averageDps)) {
    meta.append(createDivider());
    const dps = document.createElement("span");
    dps.textContent = `${item.averageDps} DPS`;
    meta.append(dps);
  }

  card.append(top, name, meta);
  const slot = getTargetSlot(item);
  if (slot) {
    const action = document.createElement("button");
    action.className = "equip-button";
    action.type = "button";
    const equippedSlot = getEquippedSlot(item);
    action.textContent = equippedSlot ? "UNPIN" : "PIN TO BUILD";
    action.setAttribute("aria-pressed", String(Boolean(equippedSlot)));
    action.addEventListener("click", () => toggleEquipment(item));
    card.append(action);
  }
  return card;
}

function createGearSlot(slot) {
  const card = document.createElement("article");
  card.className = `gear-slot${equipped[slot.key] ? " is-equipped" : ""}`;

  const icon = document.createElement("span");
  icon.className = "gear-icon";
  icon.setAttribute("aria-hidden", "true");
  icon.textContent = slot.icon;

  const details = document.createElement("div");
  details.className = "gear-details";
  const label = document.createElement("span");
  label.className = "gear-label";
  label.textContent = slot.label;
  const name = document.createElement("strong");
  name.className = "gear-name";
  const meta = document.createElement("span");
  meta.className = "gear-meta";

  if (equipped[slot.key]) {
    const item = equipped[slot.key];
    name.textContent = getItemName(item);
    meta.textContent = `Lv. ${getItemLevel(item)}${item.powderSlots ? ` · ${item.powderSlots} powder slots` : ""}`;
    name.title = getItemName(item);
  } else {
    name.textContent = `No ${slot.label.toLocaleLowerCase()}`;
    meta.textContent = "Pin an item from the list";
  }

  details.append(label, name, meta);
  card.append(icon, details);
  if (equipped[slot.key]) {
    const remove = document.createElement("button");
    remove.type = "button";
    remove.className = "remove-slot";
    remove.textContent = "×";
    remove.setAttribute("aria-label", `Remove ${getItemName(equipped[slot.key])} from ${slot.label}`);
    remove.addEventListener("click", () => {
      delete equipped[slot.key];
      renderGear();
      render();
    });
    card.append(remove);
  }
  return card;
}

function renderGear() {
  elements.gearGrid.replaceChildren(...GEAR_SLOTS.map(createGearSlot));
  const selected = Object.values(equipped);
  elements.buildStatus.textContent = `${selected.length} of ${GEAR_SLOTS.length} items equipped`;
  const requiredLevel = selected.reduce((highest, item) => Math.max(highest, getItemLevel(item)), 0);
  const buildLevel = Number(elements.buildLevel.value) || 0;
  if (requiredLevel > buildLevel) {
    elements.buildWarning.hidden = false;
    elements.buildWarning.textContent = `Build level is below the level ${requiredLevel} gear requirement.`;
  } else {
    elements.buildWarning.hidden = true;
  }
}

function toggleEquipment(item) {
  const existingSlot = getEquippedSlot(item);
  if (existingSlot) {
    delete equipped[existingSlot];
  } else {
    const slot = getTargetSlot(item);
    if (!slot) return;
    equipped[slot] = item;
  }
  renderGear();
  render();
}

function render() {
  const results = sortedMatches();
  const shown = results.slice(0, visibleLimit);
  elements.resultsLabel.textContent = `${results.length.toLocaleString()} items`;
  elements.grid.replaceChildren();

  if (shown.length === 0) {
    const empty = document.createElement("div");
    empty.className = "empty-state";
    const title = document.createElement("strong");
    title.textContent = "No items found";
    const message = document.createElement("span");
    message.textContent = "Try changing your filters.";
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
  elements.minLevel.value = "";
  elements.maxLevel.value = "";
  elements.sort.value = "name";
  selectedType = "";
  selectedSubtype = "";
  selectedTier = "";
  visibleLimit = PAGE_SIZE;
  populateCategoryFilters();
  populateSubtypeFilters();
  populateTierFilters();
  render();
}

function setControlsEnabled(enabled) {
  [elements.search, elements.minLevel, elements.maxLevel, elements.sort, elements.reset].forEach((control) => {
    control.disabled = !enabled;
  });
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
  title.textContent = "Loading items...";
  loading.append(spinner, title);
  elements.grid.append(loading);

  try {
    const response = await fetch(API_URL, { headers: { Accept: "application/json" } });
    if (!response.ok) {
      let message = `The API responded with HTTP ${response.status}.`;
      try {
        const details = await response.json();
        if (typeof details.error === "string") message = details.error;
      } catch {
        message = `The API responded with HTTP ${response.status}.`;
      }
      throw new Error(message);
    }
    const payload = await response.json();
    items = normalizeItems(payload);
    if (!items.length) throw new Error("The API returned an empty item database.");
    elements.totalCount.textContent = `${items.length.toLocaleString()} items`;
    populateCategoryFilters();
    populateSubtypeFilters();
    populateTierFilters();
    setConnection("online", "API connected");
    setControlsEnabled(true);
    renderGear();
    render();
  } catch (error) {
    setConnection("error", "API unavailable");
    elements.totalCount.textContent = "Items unavailable";
    elements.resultsLabel.textContent = "Could not load items";
    elements.errorMessage.textContent = error.message;
    elements.error.hidden = false;
    elements.grid.replaceChildren();
    elements.grid.setAttribute("aria-busy", "false");
  }
}

function handleFilterClick(event, container) {
  const button = event.target.closest("button[data-filter-group]");
  if (!button || !container.contains(button)) return;
  const { filterGroup, filterValue } = button.dataset;
  visibleLimit = PAGE_SIZE;

  if (filterGroup === "type") {
    selectedType = filterValue;
    selectedSubtype = "";
    updateFilterSelection(elements.categories, "type", selectedType);
    populateSubtypeFilters();
  } else if (filterGroup === "subtype") {
    selectedSubtype = selectedSubtype === filterValue ? "" : filterValue;
    elements.subtypes.querySelectorAll("[data-filter-group='subtype']").forEach((option) => {
      const active = option.dataset.filterValue === selectedSubtype;
      option.classList.toggle("is-active", active);
      option.setAttribute("aria-pressed", String(active));
    });
  } else if (filterGroup === "tier") {
    selectedTier = filterValue;
    updateFilterSelection(elements.tiers, "tier", selectedTier);
  }
  render();
}

elements.categories.addEventListener("click", (event) => handleFilterClick(event, elements.categories));
elements.subtypes.addEventListener("click", (event) => handleFilterClick(event, elements.subtypes));
elements.tiers.addEventListener("click", (event) => handleFilterClick(event, elements.tiers));
[elements.search, elements.minLevel, elements.maxLevel, elements.sort].forEach((control) => {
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
elements.clearBuild.addEventListener("click", () => {
  Object.keys(equipped).forEach((slot) => delete equipped[slot]);
  renderGear();
  render();
});
elements.buildLevel.addEventListener("input", renderGear);
elements.loadMore.addEventListener("click", () => {
  visibleLimit += PAGE_SIZE;
  render();
});

renderGear();
loadItems();
