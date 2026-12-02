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

function getGearSkillBonuses() {
  const bonuses = Object.fromEntries(SKILLS.map((skill) => [skill.key, 0]));
  Object.values(equipped).forEach((item) => {
    SKILLS.forEach(({ key }) => {
      const rawKey = `raw${key[0].toLocaleUpperCase()}${key.slice(1)}`;
      bonuses[key] += getRawStatValue(item.identifications?.[key] ?? item.identifications?.[rawKey]);
    });
  });
  return bonuses;
}

function updateSkillPoints() {
  const requirements = getGearSkillRequirements();
  const bonuses = getGearSkillBonuses();
  const assignedTotal = SKILLS.reduce((total, skill) => total + skillAllocations[skill.key], 0);
  const requiredTotal = SKILLS.reduce(
    (total, { key }) => total + Math.max(0, requirements[key] - bonuses[key]),
    0,
  );
  const budget = getSkillPointBudget(elements.buildLevel.value);
  elements.skillTotal.textContent = `${assignedTotal.toLocaleString()} / ${budget.toLocaleString()} assigned · ${requiredTotal.toLocaleString()} gear req`;
  SKILLS.forEach(({ key }) => {
    const card = elements.skillGrid.querySelector(`[data-skill-card="${key}"]`);
    if (!card) return;
    const assigned = skillAllocations[key];
    const required = Math.max(0, requirements[key] - bonuses[key]);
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
    input.max = String(Math.min(
      MAX_MANUAL_SKILL_POINTS_PER_STAT,
      getSkillPointBudget(elements.buildLevel.value),
    ));
    input.step = "1";
    input.value = String(skillAllocations[skill.key]);
    input.setAttribute("aria-label", `Assigned ${skill.label} points`);
    input.addEventListener("input", () => {
      const otherAllocations = SKILLS
        .filter(({ key }) => key !== skill.key)
        .reduce((total, { key }) => total + skillAllocations[key], 0);
      const available = Math.max(0, getSkillPointBudget(elements.buildLevel.value) - otherAllocations);
      skillAllocations[skill.key] = Math.max(0, Math.min(
        MAX_MANUAL_SKILL_POINTS_PER_STAT,
        available,
        Math.floor(Number(input.value) || 0),
      ));
      input.value = String(skillAllocations[skill.key]);
      updateSkillPoints();
      renderCombatSummary();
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

function getCombinedDamageId(match) {
  return Object.values(equipped).reduce((total, item) => {
    return total + Object.entries(item.identifications || {}).reduce((itemTotal, [key, value]) => {
      const normalized = key.toLocaleLowerCase().replace(/[^a-z0-9]/g, "");
      if (!match(normalized)) return itemTotal;
      const parts = getNumericStatComponents(value);
      const amount = parts ? (parts.raw ?? (parts.min + parts.max) / 2) : 0;
      return itemTotal + amount;
    }, 0);
  }, 0);
}

function getGearDamageBuffs() {
  const totals = new Map();
  Object.values(equipped).forEach((item) => {
    Object.entries(item.identifications || {}).forEach(([key, value]) => {
      const normalized = key.toLocaleLowerCase().replace(/[^a-z0-9]/g, "");
      if (!normalized.includes("damage") && normalized !== "attackspeed") return;
      const parts = getNumericStatComponents(value);
      if (!parts) return;
      const total = totals.get(key) || { key, min: 0, max: 0 };
      total.min += parts.min;
      total.max += parts.max;
      totals.set(key, total);
    });
  });

  const buffs = [...totals.values()].map((stat) => ({
    key: stat.key,
    min: stat.min,
    max: stat.max,
  }));
  const skillByElement = {
    earth: "strength",
    thunder: "dexterity",
    water: "intelligence",
    fire: "defence",
    air: "agility",
  };
  const relevantSkills = new Set(["strength"]);
  const weapon = equipped.weapon;
  const weaponElements = weapon
    ? getWeaponBaseDamageComponents(weapon).map(([element]) => element)
    : [elements.spellElement.value];
  weaponElements.forEach((element) => {
    if (skillByElement[element]) relevantSkills.add(skillByElement[element]);
  });
  const gearSkills = getGearSkillBonuses();
  relevantSkills.forEach((key) => {
    const points = gearSkills[key];
    if (!points) return;
    const allocated = skillAllocations[key];
    const damageIncrease = getSkillDamagePercent(allocated + points) - getSkillDamagePercent(allocated);
    buffs.push({
      key: `skill:${key}`,
      points,
      damageIncrease,
    });
  });
  return buffs.sort((a, b) => a.key.localeCompare(b.key));
}

function getSkillDamagePercent(points) {
  const curve = [
    [0, 0], [25, 23.8], [50, 40], [75, 53], [100, 65], [125, 74], [150, 80.8],
  ];
  const bounded = Math.max(0, Math.min(150, points));
  for (let index = 1; index < curve.length; index += 1) {
    const [endPoints, endPercent] = curve[index];
    if (bounded <= endPoints) {
      const [startPoints, startPercent] = curve[index - 1];
      const progress = (bounded - startPoints) / (endPoints - startPoints);
      return startPercent + progress * (endPercent - startPercent);
    }
  }
  return 80.8;
}

function getWeaponAttacksPerSecond(weapon, tierShift = 0) {
  const speed = String(weapon.attackSpeed || "").toLocaleLowerCase().replace(/[^a-z]/g, "");
  const tiers = [
    ["superslow", 0.51], ["veryslow", 0.83], ["slow", 1.5], ["normal", 2.05],
    ["fast", 2.5], ["veryfast", 3.1], ["superfast", 4.3],
  ];
  const index = tiers.findIndex(([key]) => key === speed);
  if (index < 0) return 0;
  return tiers[Math.max(0, Math.min(tiers.length - 1, index + tierShift))][1];
}

function getWeaponBaseDamageComponents(weapon) {
  const damage = weapon.damage || weapon.damages || weapon.base?.damage || weapon.base?.damages || weapon.baseDamage;
  const elementKeys = ["neutral", "earth", "thunder", "water", "fire", "air"];
  return elementKeys.map((element) => {
    const elementKey = element === "neutral"
      ? "baseDamage"
      : `base${element[0].toLocaleUpperCase()}${element.slice(1)}Damage`;
    const component = damage?.[element]
      ?? weapon.base?.[elementKey]
      ?? (element === "neutral" ? weapon.baseDamage : undefined);
    const parts = getNumericStatComponents(component);
    const amount = parts ? (parts.min + parts.max) / 2 : 0;
    return [element, Math.max(0, amount)];
  }).filter(([, amount]) => amount > 0);
}

function getWeaponBaseSplits(weapon, baseHit) {
  const components = getWeaponBaseDamageComponents(weapon);
  const total = components.reduce((sum, [, amount]) => sum + amount, 0);
  if (!total) return [["neutral", baseHit]];
  return components.map(([element, amount]) => [element, baseHit * amount / total]);
}

function renderWeaponDamageBreakdown(weapon) {
  elements.weaponDamageBreakdown.replaceChildren();
  if (!weapon) return;

  const heading = document.createElement("h4");
  heading.textContent = `${getItemName(weapon)} · base damage per hit`;
  elements.weaponDamageBreakdown.append(heading);

  const components = getWeaponBaseDamageComponents(weapon);
  const total = components.reduce((sum, [, amount]) => sum + amount, 0);
  if (!total) {
    const note = document.createElement("p");
    note.textContent = "Damage split is missing from item data; the estimate treats the weapon damage as Neutral.";
    elements.weaponDamageBreakdown.append(note);
    return;
  }

  const list = document.createElement("dl");
  components.forEach(([element, amount]) => {
    const label = document.createElement("dt");
    label.textContent = element === "neutral" ? "Neutral" : `${element[0].toLocaleUpperCase()}${element.slice(1)}`;
    const value = document.createElement("dd");
    value.textContent = `${Math.round(amount).toLocaleString()} · ${(amount / total * 100).toFixed(1)}%`;
    list.append(label, value);
  });
  elements.weaponDamageBreakdown.append(list);
}

function getElementSkillDamage(element) {
  const skillByElement = {
    earth: "strength",
    thunder: "dexterity",
    water: "intelligence",
    fire: "defence",
    air: "agility",
  };
  const skill = skillByElement[element];
  if (!skill) return 0;
  return getSkillDamagePercent(skillAllocations[skill] + getGearSkillBonuses()[skill]);
}

function getDamageIdModifiers(kind, element) {
  const generalPercent = getCombinedDamageId((key) => ["damage", "damagebonus", "alldamage"].includes(key));
  const kindPercent = getCombinedDamageId((key) => key === kind);
  const elementPercent = getCombinedDamageId((key) => key === `${element}damage` || key === `${element}${kind}`);
  const elementalPercent = element !== "neutral"
    ? getCombinedDamageId((key) => key === "elementaldamage" || key === `elemental${kind}`)
    : 0;
  const generalRaw = getCombinedDamageId((key) => (
    key === `raw${kind}` || key === "rawdamage" || key === "rawdamages"
  ));
  const typedRaw = element !== "neutral"
    ? getCombinedDamageId((key) => key === `raw${element}${kind}` || key === `raw${element}damage`)
    : getCombinedDamageId((key) => (
      key === `rawneutral${kind}` || key === "rawneutraldamage"
    ));
  const elementalRaw = element !== "neutral"
    ? getCombinedDamageId((key) => key === `rawelemental${kind}` || key === "rawelementaldamage")
    : 0;
  const strengthBonus = getSkillDamagePercent(
    skillAllocations.strength + getGearSkillBonuses().strength,
  );
  const skillBonus = strengthBonus + getElementSkillDamage(element);
  return {
    multiplier: Math.max(0, 1 + (
      generalPercent + kindPercent + elementPercent + elementalPercent + skillBonus
    ) / 100),
    raw: typedRaw + elementalRaw,
    generalRaw,
  };
}

function getActiveBonusDamageEstimate() {
  const selected = [...activeBonuses]
    .map((id) => Object.values(BUILD_BONUSES).flat().find((bonus) => bonus.id === id))
    .filter((bonus) => Number.isFinite(bonus?.damagePercent));
  const percent = selected.reduce((total, bonus) => total + bonus.damagePercent, 0);
  return {
    percent,
    multiplier: Math.max(0, 1 + percent / 100),
    count: selected.length,
  };
}

function calculateCombatEstimates() {
  const weapon = equipped.weapon;
  const weaponDps = Number(weapon?.averageDps);
  if (!weapon || !Number.isFinite(weaponDps) || weaponDps <= 0) return null;

  const baseAttacksPerSecond = getWeaponAttacksPerSecond(weapon);
  const attackSpeedShift = Math.round(getCombinedDamageId((key) => key === "attackspeed"));
  const attacksPerSecond = getWeaponAttacksPerSecond(weapon, attackSpeedShift);
  const spellMultiplierInput = Number(elements.spellMultiplier.value);
  const castsPerSecondInput = Number(elements.spellCastsPerSecond.value);
  const spellMultiplier = Math.min(10000, Math.max(0, Number.isFinite(spellMultiplierInput) ? spellMultiplierInput : 0)) / 100;
  const castsPerSecond = Math.min(20, Math.max(0, Number.isFinite(castsPerSecondInput) ? castsPerSecondInput : 0));
  const baseAttackHit = baseAttacksPerSecond ? weaponDps / baseAttacksPerSecond : null;
  const attackHit = baseAttackHit === null || !attacksPerSecond
    ? null
    : getWeaponBaseSplits(weapon, baseAttackHit).reduce((total, [element, hit]) => {
      const modifiers = getDamageIdModifiers("mainattackdamage", element);
      return total + hit * modifiers.multiplier + modifiers.raw;
    }, getCombinedDamageId((key) => (
      key === "rawmainattackdamage" || key === "rawdamage" || key === "rawdamages"
    )));
  const baseSpellHit = weaponDps * spellMultiplier;
  const spellModifiers = getDamageIdModifiers("spelldamage", elements.spellElement.value);
  const spellHit = Math.max(0, baseSpellHit * spellModifiers.multiplier + spellModifiers.raw + spellModifiers.generalRaw);
  const bonusEstimate = getActiveBonusDamageEstimate();
  const buffedAttackHit = attackHit === null ? null : attackHit * bonusEstimate.multiplier;
  const buffedSpellHit = spellHit * bonusEstimate.multiplier;
  const attackDps = buffedAttackHit === null ? null : buffedAttackHit * attacksPerSecond;
  const baseSpellDps = baseSpellHit * castsPerSecond;
  const spellDps = buffedSpellHit * castsPerSecond;

  return {
    attackHit: buffedAttackHit,
    baseAttackHit,
    attackDps,
    baseAttackDps: weaponDps,
    spellHit: buffedSpellHit,
    baseSpellHit,
    spellDps,
    baseSpellDps,
    bonusEstimate,
  };
}

function formatCombatNumber(value) {
  return value === null ? "Unavailable" : Math.round(value).toLocaleString();
}

function renderCombatSummary() {
  const estimates = calculateCombatEstimates();
  elements.combatSummary.replaceChildren();
  elements.combatBuffs.replaceChildren();
  renderWeaponDamageBreakdown(equipped.weapon);
  const buffs = getGearDamageBuffs();
  if (buffs.length) {
    buffs.forEach((buff) => {
      const label = document.createElement("dt");
      const value = document.createElement("dd");
      if (buff.key.startsWith("skill:")) {
        const skill = buff.key.slice("skill:".length);
        label.textContent = `${formatStatLabel(skill)} skill points`;
        value.textContent =
          `${formatStatValue(skill, buff.points)} · ${formatStatValue("damage", buff.damageIncrease)} damage`;
      } else {
        label.textContent = formatStatLabel(buff.key);
        value.textContent = formatStatValue(buff.key, { min: buff.min, max: buff.max });
      }
      elements.combatBuffs.append(label, value);
    });
  } else {
    const empty = document.createElement("p");
    empty.className = "combat-empty";
    empty.textContent = "Equip gear with damage bonuses or relevant skill points to see its buffs here.";
    elements.combatBuffs.append(empty);
  }
  if (!estimates) {
    const empty = document.createElement("p");
    empty.className = "combat-empty";
    empty.textContent = "Equip a weapon with average DPS to estimate damage.";
    elements.combatSummary.append(empty);
    return;
  }

  if (estimates.bonusEstimate.count > 0) {
    const bonusNote = document.createElement("p");
    bonusNote.className = "combat-empty";
    bonusNote.textContent =
      `${estimates.bonusEstimate.count} percentage buff(s) selected: ` +
      `+${estimates.bonusEstimate.percent}% estimate (${estimates.bonusEstimate.multiplier.toFixed(2)}x final damage). ` +
      "Buffs without explicit percentages are not included.";
    elements.combatSummary.append(bonusNote);
  }

  [
    ["Attack / hit", estimates.attackHit, estimates.baseAttackHit],
    ["Attack DPS", estimates.attackDps, estimates.baseAttackDps],
    ["Spell / cast", estimates.spellHit, estimates.baseSpellHit],
    ["Spell DPS", estimates.spellDps, estimates.baseSpellDps],
  ].forEach(([label, current, baseline]) => {
    const row = document.createElement("div");
    row.className = "combat-metric";
    const title = document.createElement("span");
    title.textContent = label;
    const amount = document.createElement("strong");
    amount.textContent = formatCombatNumber(current);
    const increase = document.createElement("small");
    if (current === null || baseline === null) {
      increase.textContent = "Attack speed unavailable";
    } else {
      const delta = current - baseline;
      const percent = baseline ? (delta / baseline) * 100 : 0;
      const change = `${delta >= 0 ? "+" : "-"}${formatCombatNumber(Math.abs(delta))}`;
      increase.textContent = baseline
        ? `${change} (${delta >= 0 ? "+" : "-"}${Math.abs(percent).toFixed(1)}%)`
        : `${change} (from 0)`;
      increase.classList.toggle("is-negative", delta < 0);
    }
    row.append(title, amount, increase);
    elements.combatSummary.append(row);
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
        renderCombatSummary();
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
  renderCombatSummary();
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

