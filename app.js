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
const STAT_GROUP_ORDER = [
  "Earth Element",
  "Thunder Element",
  "Water Element",
  "Fire Element",
  "Air Element",
  "Elemental Bonuses",
  "Main Attack",
  "Spells And Mana",
  "Health",
  "Mobility",
  "XP Looting Gathering",
  "Skills And Defences",
  "Major IDs",
  "Other Stats",
];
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
const SKILLS = [
  { key: "strength", label: "Strength", icon: "✣" },
  { key: "dexterity", label: "Dexterity", icon: "✦" },
  { key: "intelligence", label: "Intelligence", icon: "❋" },
  { key: "defence", label: "Defense", icon: "✷" },
  { key: "agility", label: "Agility", icon: "✳" },
];
const BUILD_BONUSES = {
  "Ability Boosts": [
    { id: "radiance", label: "Radiance (+12%)" },
    { id: "emboldening-cry", label: "Emboldening Cry (+8%)" },
    { id: "lunatic-chant", label: "Lunatic Chant (+20%)" },
    { id: "fanatic-haunt", label: "Fanatic Haunt (+12%)" },
  ],
  "Powder Specials": [
    { id: "divine-honor", label: "Divine Honor (+5%)" },
    { id: "fanatic-chant-powder", label: "Fanatic Chant" },
    { id: "fortitude", label: "Fortitude (+30%)" },
    { id: "judgement", label: "Judgement" },
    { id: "weathering", label: "Weathering (+20%)" },
  ],
  "Raid Buffs": [
    { id: "shine", label: "Shine (+4%)" },
    { id: "vengeful-spirit", label: "Vengeful Spirit (+15%)" },
    { id: "lunatic-haunt", label: "Lunatic Haunt" },
    { id: "eldritch-call", label: "Eldritch Call" },
    { id: "acid-rain", label: "Acid Rain (+8%)" },
    { id: "war-scream", label: "War Scream" },
  ],
};

const elements = {
  viewButtons: [...document.querySelectorAll(".primary-nav-button")],
  apiBadge: document.querySelector(".api-badge"),
  connectionLabel: document.querySelector("#connection-label"),
  totalCount: document.querySelector("#total-count"),
  search: document.querySelector("#search-input"),
  categories: document.querySelector("#category-filters"),
  subtypeGroup: document.querySelector("#subtype-group"),
  subtypes: document.querySelector("#subtype-filters"),
  tiers: document.querySelector("#rarity-filters"),
  identificationSearch: document.querySelector("#identification-search"),
  identificationCount: document.querySelector("#identification-count"),
  selectedIdentifications: document.querySelector("#selected-identifications"),
  identificationGroups: document.querySelector("#identification-groups"),
  clearIdentifications: document.querySelector("#clear-identifications"),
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
  skillGrid: document.querySelector("#skill-grid"),
  skillTotal: document.querySelector("#skill-total"),
  buildLevel: document.querySelector("#build-level"),
  buildWarning: document.querySelector("#build-warning"),
  buildStatus: document.querySelector("#build-status"),
  clearBuild: document.querySelector("#clear-build"),
  buildStatSummary: document.querySelector("#build-stat-summary"),
  buildStatCount: document.querySelector("#build-stat-count"),
  buildStats: document.querySelector("#build-stats"),
  bonusGroups: document.querySelector("#bonus-groups"),
  activeBonusCount: document.querySelector("#active-bonus-count"),
  itemDetails: document.querySelector("#item-details"),
  detailName: document.querySelector("#detail-name"),
  detailType: document.querySelector("#detail-type"),
  detailSummary: document.querySelector("#detail-summary"),
  detailRequirements: document.querySelector("#detail-requirements"),
  baseStatSection: document.querySelector("#base-stat-section"),
  baseStatList: document.querySelector("#base-stat-list"),
  identificationSection: document.querySelector("#identification-section"),
  identificationList: document.querySelector("#identification-list"),
  majorIdSection: document.querySelector("#major-id-section"),
  majorIdList: document.querySelector("#major-id-list"),
  detailClose: document.querySelector("#detail-close"),
  recipeCount: document.querySelector("#recipe-count"),
  recipeSearch: document.querySelector("#recipe-search"),
  recipeProfession: document.querySelector("#recipe-profession"),
  recipeError: document.querySelector("#recipe-error"),
  recipeGrid: document.querySelector("#recipe-grid"),
  recipeLoadMore: document.querySelector("#recipe-load-more"),
  itemCraftError: document.querySelector("#item-craft-error"),
  craftRecipeSelect: document.querySelector("#craft-recipe-select"),
  professionLevel: document.querySelector("#profession-level"),
  craftValidation: document.querySelector("#craft-validation"),
  craftRecipeDetails: document.querySelector("#craft-recipe-details"),
  ingredientSlotCount: document.querySelector("#ingredient-slot-count"),
  ingredientSlots: document.querySelector("#ingredient-slots"),
  ingredientSearch: document.querySelector("#ingredient-search"),
  ingredientResultsCount: document.querySelector("#ingredient-results-count"),
  ingredientResults: document.querySelector("#ingredient-results"),
};

let items = [];
let visibleLimit = PAGE_SIZE;
let selectedType = "";
let selectedSubtype = "";
let selectedTier = "";
let selectedItem = null;
let identificationOptions = [];
const identificationOptionMap = new Map();
const selectedIdentifications = new Set();
const equipped = {};
const skillAllocations = Object.fromEntries(SKILLS.map((skill) => [skill.key, 0]));
const activeBonuses = new Set();
let recipes = [];
let ingredients = [];
let recipesLoadPromise = null;
let ingredientsLoadPromise = null;
let selectedCraftRecipeKey = "";
let selectedIngredients = [];
let recipeVisibleLimit = PAGE_SIZE;
let visibleRecipeMatches = [];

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

function getIdentificationGroup(key, major = false) {
  if (major) return "Major IDs";
  const normalized = key.toLocaleLowerCase();
  const elements = ["earth", "thunder", "water", "fire", "air"];
  const element = elements.find((name) => normalized.includes(name));
  if (element) return `${formatLabel(element)} Element`;
  if (normalized.includes("elemental")) return "Elemental Bonuses";
  if (/mainattack|attackspeed|attackrange/.test(normalized)) return "Main Attack";
  if (/spell|mana/.test(normalized)) return "Spells And Mana";
  if (/health|regen|lifesteal|poison/.test(normalized)) return "Health";
  if (/walkspeed|sprint|jump|movement/.test(normalized)) return "Mobility";
  if (/experience|loot|gather|emerald|profession/.test(normalized)) return "XP Looting Gathering";
  if (/strength|dexterity|intelligence|defence|defense|agility/.test(normalized)) return "Skills And Defences";
  return "Other Stats";
}

function getMajorIdKeys(majorIds) {
  if (Array.isArray(majorIds)) return majorIds.map(String);
  if (majorIds && typeof majorIds === "object") return Object.keys(majorIds);
  return [];
}

function createIdentificationOption(id, label, count) {
  const button = document.createElement("button");
  button.type = "button";
  button.className = "identification-option";
  button.setAttribute("aria-pressed", String(selectedIdentifications.has(id)));
  const name = document.createElement("span");
  name.textContent = label;
  const total = document.createElement("span");
  total.className = "identification-option-count";
  total.textContent = count.toLocaleString();
  button.append(name, total);
  button.addEventListener("click", () => toggleIdentification(id));
  return button;
}

function buildIdentificationOptions() {
  const options = new Map();
  items.forEach((item) => {
    Object.keys(item.identifications || {}).forEach((key) => {
      const id = `identification:${key}`;
      const option = options.get(id) || {
        id,
        key,
        label: formatLabel(key),
        group: getIdentificationGroup(key),
        major: false,
        count: 0,
      };
      option.count += 1;
      options.set(id, option);
    });
    getMajorIdKeys(item.majorIds).forEach((key) => {
      const id = `major:${key}`;
      const option = options.get(id) || {
        id,
        key,
        label: formatLabel(key),
        group: getIdentificationGroup(key, true),
        major: true,
        count: 0,
      };
      option.count += 1;
      options.set(id, option);
    });
  });
  identificationOptions = [...options.values()].sort((a, b) => {
    const groupOrder = STAT_GROUP_ORDER.indexOf(a.group) - STAT_GROUP_ORDER.indexOf(b.group);
    return groupOrder || a.label.localeCompare(b.label);
  });
  identificationOptionMap.clear();
  identificationOptions.forEach((option) => identificationOptionMap.set(option.id, option));
  renderIdentificationFilters();
}

function toggleIdentification(id) {
  if (selectedIdentifications.has(id)) selectedIdentifications.delete(id);
  else selectedIdentifications.add(id);
  visibleLimit = PAGE_SIZE;
  renderIdentificationFilters();
  render();
}

function renderIdentificationFilters() {
  const query = elements.identificationSearch.value.trim().toLocaleLowerCase();
  const visibleOptions = identificationOptions.filter((option) => (
    !query || `${option.label} ${option.key} ${option.group}`.toLocaleLowerCase().includes(query)
  ));
  const grouped = new Map();
  visibleOptions.forEach((option) => {
    if (!grouped.has(option.group)) grouped.set(option.group, []);
    grouped.get(option.group).push(option);
  });

  elements.identificationGroups.replaceChildren();
  if (visibleOptions.length === 0) {
    const empty = document.createElement("p");
    empty.className = "identification-empty";
    empty.textContent = query ? "No matching stats." : "Stats will appear when item data is loaded.";
    elements.identificationGroups.append(empty);
  } else {
    grouped.forEach((options, group) => {
      const details = document.createElement("details");
      details.className = "identification-group";
      details.open = Boolean(query);
      const heading = document.createElement("summary");
      heading.textContent = `${group} · ${options.length}`;
      const optionList = document.createElement("div");
      optionList.className = "identification-options";
      options.forEach((option) => {
        optionList.append(createIdentificationOption(option.id, option.label, option.count));
      });
      details.append(heading, optionList);
      elements.identificationGroups.append(details);
    });
  }

  elements.selectedIdentifications.replaceChildren();
  selectedIdentifications.forEach((id) => {
    const option = identificationOptionMap.get(id);
    if (!option) return;
    const chip = document.createElement("span");
    chip.className = "selected-identification";
    const label = document.createElement("span");
    label.textContent = option.label;
    const remove = document.createElement("button");
    remove.type = "button";
    remove.textContent = "×";
    remove.setAttribute("aria-label", `Remove ${option.label} stat filter`);
    remove.addEventListener("click", () => toggleIdentification(id));
    chip.append(label, remove);
    elements.selectedIdentifications.append(chip);
  });
  elements.identificationCount.textContent = `${selectedIdentifications.size} selected`;
  elements.clearIdentifications.disabled = selectedIdentifications.size === 0;
}

function updateFilterSelection(container, group, value) {
  container.querySelectorAll(`[data-filter-group="${group}"]`).forEach((button) => {
    const active = button.dataset.filterValue === value;
    button.classList.toggle("is-active", active);
    button.setAttribute("aria-pressed", String(active));
  });
}

function hasSelectedIdentifications(item) {
  for (const id of selectedIdentifications) {
    const option = identificationOptionMap.get(id);
    if (!option) return false;
    if (option.major) {
      const majorIds = item.majorIds;
      const hasMajor = Array.isArray(majorIds)
        ? majorIds.includes(option.key)
        : Boolean(majorIds && Object.prototype.hasOwnProperty.call(majorIds, option.key));
      if (!hasMajor) return false;
    } else if (!Object.prototype.hasOwnProperty.call(item.identifications || {}, option.key)) {
      return false;
    }
  }
  return true;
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
    && (maximum === null || level <= maximum)
    && hasSelectedIdentifications(item);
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

function createItemStatPreview(item) {
  const baseStats = Object.entries(item.base || {}).map(([key, value]) => ({
    label: `Base ${formatStatLabel(key.replace(/^base/, ""))}`,
    value: formatStatValue(key, value, true),
  }));
  const identifications = Object.entries(item.identifications || {}).map(([key, value]) => ({
    label: formatStatLabel(key),
    value: formatStatValue(key, value),
  }));
  const stats = [...baseStats, ...identifications].slice(0, 3);
  if (!stats.length) return null;

  const preview = document.createElement("div");
  preview.className = "card-stat-preview";
  stats.forEach((stat) => {
    const row = document.createElement("div");
    row.className = "card-stat";
    const label = document.createElement("span");
    label.textContent = stat.label;
    const value = document.createElement("strong");
    value.textContent = stat.value;
    if (stat.value.startsWith("-")) value.classList.add("is-negative");
    row.append(label, value);
    preview.append(row);
  });
  return preview;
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
  const statPreview = createItemStatPreview(item);
  if (statPreview) card.append(statPreview);
  const actions = document.createElement("div");
  actions.className = "card-actions";
  const viewStats = document.createElement("button");
  viewStats.className = "stats-button";
  viewStats.type = "button";
  viewStats.textContent = selectedItem && getItemKey(selectedItem) === getItemKey(item) ? "VIEWING STATS" : "VIEW STATS";
  viewStats.setAttribute("aria-pressed", String(Boolean(selectedItem && getItemKey(selectedItem) === getItemKey(item))));
  viewStats.addEventListener("click", () => {
    selectedItem = item;
    renderDetails();
    render();
  });
  actions.append(viewStats);

  const slot = getTargetSlot(item);
  if (slot) {
    const action = document.createElement("button");
    action.className = "equip-button";
    action.type = "button";
    const equippedSlot = getEquippedSlot(item);
    action.textContent = equippedSlot ? "UNPIN" : "PIN TO BUILD";
    action.setAttribute("aria-pressed", String(Boolean(equippedSlot)));
    action.addEventListener("click", () => toggleEquipment(item));
    actions.append(action);
  }
  card.append(actions);
  return card;
}

function formatStatLabel(key) {
  const label = key.replace(/^raw/, "");
  return formatLabel(label);
}

function isPercentageStat(key) {
  if (/^raw/i.test(key) || /raw$/i.test(key)) return false;
  return /damage|defen[cs]e|walkspeed|spellcost|healthregen$|manaregen$|lootbonus|lootquality|combatexperience|gather|thorns|reflection|exploding|stealing|soulpointregen/i.test(key);
}

function formatStatNumber(value, percentage) {
  const number = Number(value);
  if (!Number.isFinite(number)) return String(value);
  const formatted = `${number > 0 ? "+" : ""}${number.toLocaleString()}`;
  return `${formatted}${percentage ? "%" : ""}`;
}

function formatStatValue(key, value, baseStat = false) {
  const percentage = !baseStat && isPercentageStat(key);
  if (value && typeof value === "object") {
    if (value.min !== undefined && value.max !== undefined) {
      return `${formatStatNumber(value.min, percentage)} to ${formatStatNumber(value.max, percentage)}`;
    }
    if (value.raw !== undefined) return formatStatNumber(value.raw, percentage);
  }
  return formatStatNumber(value, percentage);
}

function renderStatList(list, section, values, baseStats = false) {
  list.replaceChildren();
  const entries = Object.entries(values || {}).filter(([, value]) => value !== null && value !== undefined);
  section.hidden = entries.length === 0;
  entries.forEach(([key, value]) => {
    const label = document.createElement("dt");
    label.textContent = formatStatLabel(baseStats ? key.replace(/^base/, "") : key);
    const amount = document.createElement("dd");
    amount.textContent = formatStatValue(key, value, baseStats);
    if (amount.textContent.startsWith("-")) amount.classList.add("is-negative");
    list.append(label, amount);
  });
}

function renderDetails() {
  if (!selectedItem) {
    elements.itemDetails.hidden = true;
    return;
  }

  const item = selectedItem;
  elements.detailName.textContent = getItemName(item);
  elements.detailType.textContent = [
    formatLabel(item.tier),
    [item.type, item.subType].filter(Boolean).map(formatLabel).join(" / "),
  ].filter(Boolean).join(" · ");

  elements.detailSummary.replaceChildren();
  const summaryValues = [
    `Combat level ${getItemLevel(item)}`,
    item.attackSpeed ? formatLabel(item.attackSpeed) : "",
    Number.isFinite(item.averageDps) ? `${item.averageDps} DPS` : "",
    item.powderSlots ? `${item.powderSlots} powder slots` : "",
  ].filter(Boolean);
  summaryValues.forEach((value) => {
    const tag = document.createElement("span");
    tag.className = "detail-tag";
    tag.textContent = value;
    elements.detailSummary.append(tag);
  });

  elements.detailRequirements.replaceChildren();
  const requirements = item.requirements || {};
  const requirementValues = Object.entries(requirements)
    .filter(([key, value]) => key === "classRequirement" ? Boolean(value) : Number(value) > 0);
  if (requirementValues.length) {
    const heading = document.createElement("strong");
    heading.textContent = "Requirements";
    elements.detailRequirements.append(heading);
    requirementValues.forEach(([key, value]) => {
      const tag = document.createElement("span");
      tag.className = "requirement-tag";
      tag.textContent = key === "classRequirement"
        ? formatLabel(value)
        : `${formatLabel(key)} ${Number(value).toLocaleString()}`;
      elements.detailRequirements.append(tag);
    });
  }

  renderStatList(elements.baseStatList, elements.baseStatSection, item.base, true);
  renderStatList(elements.identificationList, elements.identificationSection, item.identifications);

  const majorIds = item.majorIds;
  const majorEntries = Array.isArray(majorIds)
    ? majorIds.map((value) => [value, ""])
    : Object.entries(majorIds || {});
  elements.majorIdList.replaceChildren();
  elements.majorIdSection.hidden = majorEntries.length === 0;
  majorEntries.forEach(([key, value]) => {
    const tag = document.createElement("span");
    tag.className = "major-id-tag";
    tag.textContent = value ? `${formatLabel(key)}: ${value}` : formatLabel(key);
    elements.majorIdList.append(tag);
  });
  elements.itemDetails.hidden = false;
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
  const health = document.createElement("span");
  health.className = "gear-health";
  const meta = document.createElement("span");
  meta.className = "gear-meta";

  if (equipped[slot.key]) {
    const item = equipped[slot.key];
    name.textContent = getItemName(item);
    health.textContent = `♥ ${getItemHealth(item).toLocaleString()}`;
    meta.textContent = `Lv. ${getItemLevel(item)} · ${Number(item.powderSlots) || 0} slots`;
    name.title = getItemName(item);
  } else {
    name.textContent = `No ${slot.label.toLocaleLowerCase()}`;
    health.textContent = "♥ 0";
    meta.textContent = "Lv. 0 · 0 slots";
  }

  details.append(label, name, health, meta);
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

function getRawStatValue(value) {
  if (value && typeof value === "object") {
    if (value.raw !== undefined) return Number(value.raw) || 0;
    if (value.min !== undefined) return Number(value.min) || 0;
    if (value.max !== undefined) return Number(value.max) || 0;
  }
  return Number(value) || 0;
}

function getItemHealth(item) {
  return getRawStatValue(item.base?.baseHealth) + getRawStatValue(item.identifications?.rawHealth);
}

function getGearSkillRequirements() {
  const requirements = Object.fromEntries(SKILLS.map((skill) => [skill.key, 0]));
  Object.values(equipped).forEach((item) => {
    SKILLS.forEach(({ key }) => {
      requirements[key] = Math.max(requirements[key], Number(item.requirements?.[key]) || 0);
    });
  });
  return requirements;
}

function updateSkillPoints() {
  const requirements = getGearSkillRequirements();
  const assignedTotal = SKILLS.reduce((total, skill) => total + skillAllocations[skill.key], 0);
  const requiredTotal = Object.values(requirements).reduce((total, value) => total + value, 0);
  elements.skillTotal.textContent = `${assignedTotal.toLocaleString()} assigned · ${requiredTotal.toLocaleString()} gear req`;
  SKILLS.forEach(({ key }) => {
    const card = elements.skillGrid.querySelector(`[data-skill-card="${key}"]`);
    if (!card) return;
    const assigned = skillAllocations[key];
    const required = requirements[key];
    card.classList.toggle("meets-requirement", required > 0 && assigned >= required);
    card.querySelector("[data-assigned-value]").textContent = assigned.toLocaleString();
    card.querySelector("[data-gear-requirement]").textContent = required.toLocaleString();
  });
}

function renderSkillPoints() {
  elements.skillGrid.replaceChildren();
  SKILLS.forEach((skill) => {
    const card = document.createElement("article");
    card.className = `skill-card skill-${skill.key}`;
    card.dataset.skillCard = skill.key;
    const heading = document.createElement("h3");
    const icon = document.createElement("span");
    icon.setAttribute("aria-hidden", "true");
    icon.textContent = skill.icon;
    const name = document.createElement("span");
    name.textContent = skill.label;
    heading.append(icon, name);

    const inputLabel = document.createElement("label");
    inputLabel.className = "skill-input-label";
    inputLabel.textContent = "Assign";
    const input = document.createElement("input");
    input.type = "number";
    input.min = "0";
    input.max = "200";
    input.step = "1";
    input.value = String(skillAllocations[skill.key]);
    input.setAttribute("aria-label", `Assigned ${skill.label} points`);
    input.addEventListener("input", () => {
      skillAllocations[skill.key] = Math.max(0, Math.min(200, Math.floor(Number(input.value) || 0)));
      input.value = String(skillAllocations[skill.key]);
      updateSkillPoints();
    });
    inputLabel.append(input);

    const assignedRow = document.createElement("div");
    assignedRow.className = "skill-point-row";
    assignedRow.append(document.createTextNode("Assigned"));
    const assigned = document.createElement("strong");
    assigned.dataset.assignedValue = "";
    assigned.textContent = String(skillAllocations[skill.key]);
    assignedRow.append(assigned);

    const requirementRow = document.createElement("div");
    requirementRow.className = "skill-point-row";
    requirementRow.append(document.createTextNode("Gear req"));
    const requirement = document.createElement("strong");
    requirement.dataset.gearRequirement = "";
    requirementRow.append(requirement);

    card.append(heading, inputLabel, assignedRow, requirementRow);
    elements.skillGrid.append(card);
  });
  updateSkillPoints();
}

function getNumericStatComponents(value) {
  const toNumber = (entry) => entry === null || entry === undefined || !Number.isFinite(Number(entry))
    ? null
    : Number(entry);
  if (!value || typeof value !== "object") {
    const number = toNumber(value);
    return number === null ? null : { min: number, max: number, raw: number };
  }

  const min = toNumber(value.min);
  const max = toNumber(value.max);
  const raw = toNumber(value.raw);
  const fallback = raw ?? min ?? max;
  if (fallback === null) return null;
  return {
    min: min ?? fallback,
    max: max ?? fallback,
    raw,
  };
}

function renderBuildStats() {
  const totals = new Map();
  Object.values(equipped).forEach((item) => {
    [
      { prefix: "base", values: item.base || {} },
      { prefix: "identification", values: item.identifications || {} },
    ].forEach(({ prefix, values }) => {
      Object.entries(values).forEach(([key, value]) => {
        const parts = getNumericStatComponents(value);
        if (!parts) return;
        const id = `${prefix}:${key}`;
        const total = totals.get(id) || {
          key,
          group: prefix === "base" ? "Base stats" : getIdentificationGroup(key),
          base: prefix === "base",
          min: 0,
          max: 0,
          raw: 0,
          rawCount: 0,
          count: 0,
        };
        total.min += parts.min;
        total.max += parts.max;
        if (parts.raw !== null) {
          total.raw += parts.raw;
          total.rawCount += 1;
        }
        total.count += 1;
        totals.set(id, total);
      });
    });
  });

  elements.buildStats.replaceChildren();
  elements.buildStatCount.textContent = `${totals.size} stats`;
  elements.buildStatSummary.open = Object.keys(equipped).length > 0;
  if (!totals.size) {
    const empty = document.createElement("p");
    empty.className = "build-stats-empty";
    empty.textContent = "Pin gear to see combined stats.";
    elements.buildStats.append(empty);
    return;
  }

  const grouped = new Map();
  totals.forEach((total) => {
    if (!grouped.has(total.group)) grouped.set(total.group, []);
    grouped.get(total.group).push(total);
  });
  grouped.forEach((stats, group) => {
    const section = document.createElement("section");
    section.className = "build-stat-group";
    const heading = document.createElement("h3");
    heading.textContent = group;
    const list = document.createElement("dl");
    stats.sort((a, b) => a.key.localeCompare(b.key)).forEach((stat) => {
      const label = document.createElement("dt");
      label.textContent = formatStatLabel(stat.base ? stat.key.replace(/^base/, "") : stat.key);
      const amount = document.createElement("dd");
      const value = { min: stat.min, max: stat.max };
      if (stat.rawCount === stat.count) value.raw = stat.raw;
      amount.textContent = stat.min === stat.max
        ? formatStatValue(stat.key, stat.min, stat.base)
        : formatStatValue(stat.key, value, stat.base);
      if (amount.textContent.startsWith("-")) amount.classList.add("is-negative");
      list.append(label, amount);
    });
    section.append(heading, list);
    elements.buildStats.append(section);
  });
}

function renderBonuses() {
  elements.bonusGroups.replaceChildren();
  Object.entries(BUILD_BONUSES).forEach(([group, bonuses]) => {
    const details = document.createElement("details");
    details.className = "bonus-group";
    details.open = true;
    const heading = document.createElement("summary");
    const selectedCount = bonuses.filter((bonus) => activeBonuses.has(bonus.id)).length;
    heading.textContent = `${group} · ${selectedCount}/${bonuses.length}`;
    const options = document.createElement("div");
    options.className = "bonus-options";
    bonuses.forEach((bonus) => {
      const button = document.createElement("button");
      button.type = "button";
      button.className = "bonus-option";
      button.textContent = bonus.label;
      button.setAttribute("aria-pressed", String(activeBonuses.has(bonus.id)));
      button.addEventListener("click", () => {
        if (activeBonuses.has(bonus.id)) activeBonuses.delete(bonus.id);
        else activeBonuses.add(bonus.id);
        renderBonuses();
      });
      options.append(button);
    });
    details.append(heading, options);
    elements.bonusGroups.append(details);
  });
  elements.activeBonusCount.textContent = `${activeBonuses.size} selected`;
}

function renderGear() {
  elements.gearGrid.replaceChildren(...GEAR_SLOTS.map(createGearSlot));
  renderSkillPoints();
  renderBuildStats();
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
  elements.identificationSearch.value = "";
  elements.minLevel.value = "";
  elements.maxLevel.value = "";
  elements.sort.value = "name";
  selectedType = "";
  selectedSubtype = "";
  selectedTier = "";
  selectedIdentifications.clear();
  visibleLimit = PAGE_SIZE;
  populateCategoryFilters();
  populateSubtypeFilters();
  populateTierFilters();
  renderIdentificationFilters();
  render();
}

function setControlsEnabled(enabled) {
  [
    elements.search,
    elements.identificationSearch,
    elements.minLevel,
    elements.maxLevel,
    elements.sort,
    elements.reset,
  ].forEach((control) => {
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
    buildIdentificationOptions();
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

function normalizeDatabase(payload) {
  const collection = payload?.results
    || payload?.data
    || payload?.recipes
    || payload?.ingredients
    || payload;
  const records = Array.isArray(collection)
    ? collection
    : collection && typeof collection === "object"
      ? Object.values(collection)
      : [];
  return records.filter((record) => record && typeof record === "object" && !Array.isArray(record));
}

async function fetchDatabase(url) {
  const response = await fetch(url, { headers: { Accept: "application/json" } });
  if (!response.ok) throw new Error(`Data source returned HTTP ${response.status}.`);
  return response.json();
}

function getRecordKey(record) {
  return String(record.internalName || record.name || record.id || record.displayName || "");
}

function getRecipeName(recipe) {
  return recipe.displayName || recipe.name || recipe.internalName || "Unnamed recipe";
}

function getRecipeSkill(recipe) {
  return String(recipe.skill || recipe.profession || recipe.craftingSkill || "").toLocaleLowerCase();
}

function getRecipeLevelRange(recipe) {
  const level = recipe.level;
  const minimum = Number(typeof level === "object" ? level?.minimum ?? level?.min : level)
    || Number(recipe.minimumLevel)
    || 0;
  const maximum = Number(typeof level === "object" ? level?.maximum ?? level?.max : level)
    || Number(recipe.maximumLevel)
    || minimum;
  return { minimum, maximum };
}

function getRecipeMaterials(recipe) {
  return Array.isArray(recipe.materials) ? recipe.materials : [];
}

function getIngredientName(ingredient) {
  return ingredient.displayName || ingredient.name || ingredient.internalName || "Unnamed ingredient";
}

function getIngredientLevel(ingredient) {
  const level = ingredient.level ?? ingredient.craftingLevel ?? ingredient.requirements?.level;
  const parsed = Number(level);
  return Number.isFinite(parsed) && level !== null && level !== undefined ? parsed : null;
}

function getIngredientProfessions(ingredient) {
  const source = ingredient.professions
    ?? ingredient.skills
    ?? ingredient.profession
    ?? ingredient.skill
    ?? ingredient.craftingSkills
    ?? ingredient.craftingSkill;
  if (Array.isArray(source)) return source.map(String).map((value) => value.toLocaleLowerCase());
  if (source && typeof source === "object") {
    return Object.entries(source)
      .filter(([, enabled]) => enabled === true)
      .map(([profession]) => profession.toLocaleLowerCase());
  }
  return source ? [String(source).toLocaleLowerCase()] : [];
}

function formatCraftLevel(recipe) {
  const { minimum, maximum } = getRecipeLevelRange(recipe);
  return minimum === maximum ? `Lv. ${minimum}` : `Lv. ${minimum}-${maximum}`;
}

function formatRecipeRange(value) {
  if (value === null || value === undefined) return "";
  if (typeof value !== "object") return String(value);
  const minimum = value.minimum ?? value.min;
  const maximum = value.maximum ?? value.max;
  if (minimum === undefined && maximum === undefined) return "";
  if (minimum === maximum || maximum === undefined) return String(minimum ?? maximum);
  return `${minimum}–${maximum}`;
}

function renderRecipes() {
  const query = elements.recipeSearch.value.trim().toLocaleLowerCase();
  const profession = elements.recipeProfession.value;
  visibleRecipeMatches = recipes.filter((recipe) => {
    const skill = getRecipeSkill(recipe);
    if (profession && skill !== profession) return false;
    const haystack = [
      getRecipeName(recipe),
      recipe.type,
      skill,
      ...getRecipeMaterials(recipe).map((material) => material.item || material.name || ""),
    ].join(" ").toLocaleLowerCase();
    return !query || haystack.includes(query);
  });

  const shown = visibleRecipeMatches.slice(0, recipeVisibleLimit);
  elements.recipeCount.textContent = `${visibleRecipeMatches.length.toLocaleString()} recipes`;
  elements.recipeGrid.replaceChildren();
  if (!shown.length) {
    const empty = document.createElement("p");
    empty.className = "craft-empty";
    empty.textContent = recipes.length ? "No recipes match these filters." : "Recipes will appear here when loaded.";
    elements.recipeGrid.append(empty);
  } else {
    shown.forEach((recipe) => {
      const card = document.createElement("article");
      card.className = "recipe-card";
      const heading = document.createElement("div");
      heading.className = "recipe-card-heading";
      const name = document.createElement("h2");
      name.textContent = getRecipeName(recipe);
      const type = document.createElement("span");
      type.textContent = formatLabel(recipe.type || "Crafting");
      heading.append(name, type);

      const meta = document.createElement("p");
      meta.className = "recipe-meta";
      meta.textContent = `${formatLabel(getRecipeSkill(recipe) || "Profession")} · ${formatCraftLevel(recipe)}`;

      const materials = document.createElement("p");
      materials.className = "recipe-materials";
      const materialText = getRecipeMaterials(recipe)
        .map((material) => `${material.amount || 1} × ${material.item || material.name || "Material"}`)
        .join(" · ");
      materials.textContent = materialText || "Material list unavailable";

      const output = formatRecipeRange(recipe.healthOrDamage || recipe.output);
      if (output) {
        const outputText = document.createElement("p");
        outputText.className = "recipe-output";
        outputText.textContent = `Health / damage: ${output}`;
        card.append(heading, meta, materials, outputText);
      } else {
        card.append(heading, meta, materials);
      }

      const useRecipe = document.createElement("button");
      useRecipe.className = "recipe-use-button";
      useRecipe.type = "button";
      useRecipe.textContent = "USE RECIPE";
      useRecipe.addEventListener("click", () => {
        selectCraftRecipe(getRecordKey(recipe));
        showView("item-craft");
      });
      card.append(useRecipe);
      elements.recipeGrid.append(card);
    });
  }
  elements.recipeLoadMore.hidden = shown.length >= visibleRecipeMatches.length;
}

function renderCraftRecipeSelect() {
  const selectedKey = selectedCraftRecipeKey;
  elements.craftRecipeSelect.replaceChildren(new Option("Choose a recipe", ""));
  recipes.forEach((recipe) => {
    const option = new Option(
      `${getRecipeName(recipe)} · ${formatLabel(getRecipeSkill(recipe) || "Crafting")} · ${formatCraftLevel(recipe)}`,
      getRecordKey(recipe),
    );
    elements.craftRecipeSelect.append(option);
  });
  elements.craftRecipeSelect.value = selectedKey;
}

function getSelectedCraftRecipe() {
  return recipes.find((recipe) => getRecordKey(recipe) === selectedCraftRecipeKey) || null;
}

function selectCraftRecipe(key) {
  const recipe = recipes.find((entry) => getRecordKey(entry) === key);
  if (!recipe) return;
  selectedCraftRecipeKey = getRecordKey(recipe);
  selectedIngredients = [];
  elements.craftRecipeSelect.value = selectedCraftRecipeKey;
  renderItemCraft();
}

function renderCraftRecipeDetails(recipe) {
  elements.craftRecipeDetails.replaceChildren();
  if (!recipe) return;
  const card = document.createElement("section");
  card.className = "craft-recipe-card";
  const heading = document.createElement("h2");
  heading.textContent = getRecipeName(recipe);
  const meta = document.createElement("p");
  meta.className = "recipe-meta";
  meta.textContent = `${formatLabel(getRecipeSkill(recipe) || "Profession")} · ${formatCraftLevel(recipe)} · ${formatLabel(recipe.type || "Crafting")}`;
  const materialHeading = document.createElement("h3");
  materialHeading.textContent = "Required materials";
  const materialList = document.createElement("ul");
  materialList.className = "craft-material-list";
  getRecipeMaterials(recipe).forEach((material) => {
    const entry = document.createElement("li");
    entry.textContent = `${material.amount || 1} × ${material.item || material.name || "Material"}`;
    materialList.append(entry);
  });
  if (!materialList.children.length) {
    const entry = document.createElement("li");
    entry.textContent = "Material requirements unavailable.";
    materialList.append(entry);
  }
  card.append(heading, meta, materialHeading, materialList);

  const outputs = [
    ["Health / damage", recipe.healthOrDamage],
    ["Durability", recipe.durability],
    ["Duration", recipe.duration],
  ].filter(([, value]) => formatRecipeRange(value));
  if (outputs.length) {
    const outputList = document.createElement("dl");
    outputList.className = "craft-output-list";
    outputs.forEach(([label, value]) => {
      const term = document.createElement("dt");
      term.textContent = label;
      const amount = document.createElement("dd");
      amount.textContent = formatRecipeRange(value);
      outputList.append(term, amount);
    });
    card.append(outputList);
  }
  elements.craftRecipeDetails.append(card);
}

function ingredientPreview(ingredient) {
  const values = ingredient.identifications || ingredient.modifiers || ingredient.stats || {};
  return Object.entries(values)
    .slice(0, 3)
    .map(([key, value]) => `${formatStatLabel(key)} ${formatStatValue(key, value)}`)
    .join(" · ");
}

function renderIngredientSlots() {
  elements.ingredientSlots.replaceChildren();
  for (let index = 0; index < 6; index += 1) {
    const slot = document.createElement("article");
    slot.className = `ingredient-slot${selectedIngredients[index] ? " is-filled" : ""}`;
    const number = document.createElement("span");
    number.className = "ingredient-slot-number";
    number.textContent = `SLOT ${index + 1}`;
    slot.append(number);
    const ingredient = selectedIngredients[index];
    if (ingredient) {
      const name = document.createElement("strong");
      name.textContent = getIngredientName(ingredient);
      const preview = document.createElement("span");
      preview.className = "ingredient-slot-preview";
      preview.textContent = ingredientPreview(ingredient) || `Level ${getIngredientLevel(ingredient) ?? "?"}`;
      const remove = document.createElement("button");
      remove.type = "button";
      remove.className = "ingredient-remove";
      remove.textContent = "REMOVE";
      remove.addEventListener("click", () => {
        selectedIngredients.splice(index, 1);
        renderItemCraft();
      });
      slot.append(name, preview, remove);
    } else {
      const empty = document.createElement("span");
      empty.className = "ingredient-slot-empty";
      empty.textContent = "Empty";
      slot.append(empty);
    }
    elements.ingredientSlots.append(slot);
  }
  elements.ingredientSlotCount.textContent = `${selectedIngredients.length} / 6 selected`;
}

function renderIngredientResults() {
  elements.ingredientResults.replaceChildren();
  const recipe = getSelectedCraftRecipe();
  const query = elements.ingredientSearch.value.trim().toLocaleLowerCase();
  if (!recipe) {
    elements.ingredientSearch.disabled = true;
    elements.ingredientResultsCount.textContent = "Choose a recipe to find ingredients.";
    return;
  }
  elements.ingredientSearch.disabled = ingredients.length === 0;
  const skill = getRecipeSkill(recipe);
  const recipeLevel = getRecipeLevelRange(recipe).minimum;
  const matches = ingredients.filter((ingredient) => {
    const level = getIngredientLevel(ingredient);
    if (level !== null && level >= recipeLevel) return false;
    const compatibleSkills = getIngredientProfessions(ingredient);
    if (skill && compatibleSkills.length && !compatibleSkills.includes(skill)) return false;
    const haystack = `${getIngredientName(ingredient)} ${ingredientPreview(ingredient)}`.toLocaleLowerCase();
    return !query || haystack.includes(query);
  });
  elements.ingredientResultsCount.textContent = `${matches.length.toLocaleString()} compatible ingredients`;
  if (!matches.length) {
    const empty = document.createElement("p");
    empty.className = "craft-empty";
    empty.textContent = ingredients.length ? "No compatible ingredients match this search." : "Ingredients will appear here when loaded.";
    elements.ingredientResults.append(empty);
    return;
  }

  matches.slice(0, 36).forEach((ingredient) => {
    const card = document.createElement("article");
    card.className = "ingredient-result";
    const info = document.createElement("div");
    const name = document.createElement("strong");
    name.textContent = getIngredientName(ingredient);
    const meta = document.createElement("span");
    meta.textContent = `Level ${getIngredientLevel(ingredient) ?? "?"}`;
    const preview = document.createElement("p");
    preview.textContent = ingredientPreview(ingredient) || "No stat preview available";
    info.append(name, meta, preview);
    const add = document.createElement("button");
    add.type = "button";
    add.className = "ingredient-add-button";
    add.textContent = "ADD";
    add.disabled = selectedIngredients.length >= 6;
    add.setAttribute("aria-label", `Add ${getIngredientName(ingredient)} to the build`);
    add.addEventListener("click", () => {
      if (selectedIngredients.length >= 6) return;
      selectedIngredients.push(ingredient);
      renderItemCraft();
    });
    card.append(info, add);
    elements.ingredientResults.append(card);
  });
}

function renderItemCraft() {
  const recipe = getSelectedCraftRecipe();
  renderCraftRecipeDetails(recipe);
  renderIngredientSlots();
  renderIngredientResults();
  if (!recipe) {
    elements.craftValidation.textContent = "Select a recipe to see its materials and ingredient options.";
    return;
  }
  const { minimum } = getRecipeLevelRange(recipe);
  const professionLevel = Number(elements.professionLevel.value) || 0;
  if (professionLevel < minimum) {
    elements.craftValidation.textContent = `${formatLabel(getRecipeSkill(recipe) || "Profession")} level ${minimum} is needed for this recipe; your selected level is ${professionLevel}.`;
    elements.craftValidation.className = "craft-validation is-warning";
  } else {
    elements.craftValidation.textContent = `Level ${professionLevel} meets the ${formatLabel(getRecipeSkill(recipe) || "profession")} requirement (level ${minimum}).`;
    elements.craftValidation.className = "craft-validation is-valid";
  }
}

async function ensureRecipes() {
  if (recipesLoadPromise) return recipesLoadPromise;
  elements.recipeError.hidden = true;
  elements.recipeCount.textContent = "Loading recipes...";
  elements.recipeGrid.replaceChildren();
  recipesLoadPromise = fetchDatabase("/api/recipes")
    .then((payload) => {
      recipes = normalizeDatabase(payload);
      if (!recipes.length) throw new Error("The recipe database was empty or had an unsupported format.");
      recipes.sort((first, second) => getRecipeName(first).localeCompare(getRecipeName(second)));
      renderRecipes();
      renderCraftRecipeSelect();
      renderItemCraft();
    })
    .catch((error) => {
      recipesLoadPromise = null;
      elements.recipeError.textContent = `Could not load recipes: ${error.message}`;
      elements.recipeError.hidden = false;
      elements.itemCraftError.textContent = `Could not load recipes: ${error.message}`;
      elements.itemCraftError.hidden = false;
      throw error;
    });
  return recipesLoadPromise;
}

async function ensureIngredients() {
  if (ingredientsLoadPromise) return ingredientsLoadPromise;
  elements.itemCraftError.hidden = true;
  ingredientsLoadPromise = fetchDatabase("/api/ingredients")
    .then((payload) => {
      ingredients = normalizeDatabase(payload);
      if (!ingredients.length) throw new Error("The ingredient database was empty or had an unsupported format.");
      ingredients.sort((first, second) => getIngredientName(first).localeCompare(getIngredientName(second)));
      renderIngredientResults();
    })
    .catch((error) => {
      ingredientsLoadPromise = null;
      elements.itemCraftError.textContent = `Could not load ingredients: ${error.message}`;
      elements.itemCraftError.hidden = false;
      throw error;
    });
  return ingredientsLoadPromise;
}

function showView(viewId) {
  document.querySelectorAll(".app-view").forEach((view) => {
    view.hidden = view.id !== viewId;
  });
  elements.viewButtons.forEach((button) => {
    const active = button.dataset.viewTarget === viewId;
    button.classList.toggle("is-active", active);
    if (active) button.setAttribute("aria-current", "page");
    else button.removeAttribute("aria-current");
  });
  if (viewId === "craft-recipes" || viewId === "item-craft") ensureRecipes().catch(() => {});
  if (viewId === "item-craft") ensureIngredients().catch(() => {});
  window.scrollTo({ top: 0, behavior: "smooth" });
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

elements.viewButtons.forEach((button) => {
  button.addEventListener("click", () => showView(button.dataset.viewTarget));
});
elements.recipeSearch.addEventListener("input", () => {
  recipeVisibleLimit = PAGE_SIZE;
  renderRecipes();
});
elements.recipeProfession.addEventListener("change", () => {
  recipeVisibleLimit = PAGE_SIZE;
  renderRecipes();
});
elements.recipeLoadMore.addEventListener("click", () => {
  recipeVisibleLimit += PAGE_SIZE;
  renderRecipes();
});
elements.craftRecipeSelect.addEventListener("change", () => {
  selectedCraftRecipeKey = elements.craftRecipeSelect.value;
  selectedIngredients = [];
  renderItemCraft();
});
elements.professionLevel.addEventListener("input", renderItemCraft);
elements.ingredientSearch.addEventListener("input", renderIngredientResults);

elements.categories.addEventListener("click", (event) => handleFilterClick(event, elements.categories));
elements.subtypes.addEventListener("click", (event) => handleFilterClick(event, elements.subtypes));
elements.tiers.addEventListener("click", (event) => handleFilterClick(event, elements.tiers));
elements.identificationSearch.addEventListener("input", renderIdentificationFilters);
elements.clearIdentifications.addEventListener("click", () => {
  selectedIdentifications.clear();
  renderIdentificationFilters();
  render();
});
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
  activeBonuses.clear();
  SKILLS.forEach(({ key }) => {
    skillAllocations[key] = 0;
  });
  renderBonuses();
  renderGear();
  render();
});
elements.buildLevel.addEventListener("input", renderGear);
elements.detailClose.addEventListener("click", () => {
  selectedItem = null;
  renderDetails();
  render();
});
elements.loadMore.addEventListener("click", () => {
  visibleLimit += PAGE_SIZE;
  render();
});

renderBonuses();
renderGear();
loadItems();
