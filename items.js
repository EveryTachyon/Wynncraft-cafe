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
    syncOptimizerData("items", items).catch((error) => {
      elements.buildOptimizerStatus.textContent = `Optimizer unavailable. Start it with “docker compose up --build -d backend”, then retry. ${error.message}`;
      elements.optimizerRetry.hidden = false;
    });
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

