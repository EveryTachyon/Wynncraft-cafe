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

function clampLevelInput(input) {
  const level = Number(input.value);
  if (input.value !== "" && Number.isFinite(level) && level > MAX_CHARACTER_LEVEL) {
    input.value = String(MAX_CHARACTER_LEVEL);
  }
}

function updateOptimizerAvailability() {
  elements.optimizeBuild.disabled = !optimizerDataReady.items;
  elements.optimizeCraft.disabled = !(optimizerDataReady.recipes && optimizerDataReady.ingredients);
}

async function syncOptimizerData(kind, records) {
  const response = await fetch(`/api/optimizer/data/${kind}`, {
    method: "PUT",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(records),
  });
  let result = {};
  try {
    result = await response.json();
  } catch {
    if (response.ok) throw new Error(`The optimizer returned invalid data for ${kind}.`);
  }
  if (!response.ok) {
    throw new Error(result.error || `Could not send ${kind} data to the optimizer.`);
  }
  optimizerDataReady[kind] = true;
  updateOptimizerAvailability();
  if (kind === "items") {
    elements.buildOptimizerStatus.textContent = "Ready. Choose a class and focus, then find a build.";
  }
  if (optimizerDataReady.recipes && optimizerDataReady.ingredients) {
    elements.craftOptimizerStatus.textContent = "Ready. Choose a recipe and focus to optimize ingredients.";
  }
}

async function postOptimizerRequest(endpoint, payload) {
  const response = await fetch(endpoint, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(payload),
  });
  let result = {};
  try {
    result = await response.json();
  } catch {
    if (response.ok) throw new Error("The optimizer returned invalid data.");
  }
  if (!response.ok) {
    throw new Error(result.error || `Optimizer request failed with HTTP ${response.status}.`);
  }
  return result;
}

async function optimizeBuild() {
  if (!elements.buildClass.value) {
    elements.buildOptimizerStatus.textContent = "Choose a character class first.";
    return;
  }
  elements.optimizeBuild.disabled = true;
  elements.buildOptimizerStatus.textContent = "Calculating the best gear set...";
  try {
    const result = await postOptimizerRequest("/api/optimizer/build", {
      level: Number(elements.buildLevel.value),
      characterClass: elements.buildClass.value,
      focus: elements.buildFocus.value,
      excludeQuest: !elements.includeQuestItems.checked,
      excludeUntradeable: !elements.includeUntradeableItems.checked,
    });
    Object.keys(equipped).forEach((slot) => delete equipped[slot]);
    Object.entries(result.gear).forEach(([slot, item]) => {
      equipped[slot] = item;
    });
    SKILLS.forEach(({ key }) => {
      skillAllocations[key] = Number(result.allocatedSkillPoints[key]) || 0;
    });
    renderGear();
    render();
    elements.buildOptimizerStatus.textContent = `Best ${result.focus} set found for level ${result.level}; ${result.skillPointBudget} skill points used.`;
  } catch (error) {
    console.error("Build optimization failed.", error);
    elements.buildOptimizerStatus.textContent = error.message;
  } finally {
    updateOptimizerAvailability();
  }
}

async function optimizeCraft() {
  const recipe = getSelectedCraftRecipe();
  if (!recipe) {
    elements.craftOptimizerStatus.textContent = "Choose a recipe first.";
    return;
  }
  elements.optimizeCraft.disabled = true;
  elements.craftOptimizerStatus.textContent = "Finding the best ingredient combination...";
  try {
    const result = await postOptimizerRequest("/api/optimizer/craft", {
      recipeKey: getRecordKey(recipe),
      professionLevel: Number(elements.professionLevel.value),
      focus: elements.craftFocus.value,
    });
    selectedIngredients = result.ingredients;
    renderItemCraft();
    elements.craftOptimizerStatus.textContent = `Best ${result.focus} ingredient set selected. ${result.note}`;
  } catch (error) {
    console.error("Craft optimization failed.", error);
    elements.craftOptimizerStatus.textContent = error.message;
  } finally {
    updateOptimizerAvailability();
  }
}

function initializeApplication() {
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
  elements.optimizeBuild.addEventListener("click", optimizeBuild);
  elements.optimizeCraft.addEventListener("click", optimizeCraft);
  [elements.spellMultiplier, elements.spellCastsPerSecond].forEach((input) => {
    input.addEventListener("input", renderCombatSummary);
  });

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
    const updateResults = () => {
      if (control === elements.minLevel || control === elements.maxLevel) clampLevelInput(control);
      visibleLimit = PAGE_SIZE;
      render();
    };
    control.addEventListener("input", updateResults);
    control.addEventListener("change", updateResults);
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
  elements.buildLevel.addEventListener("input", () => {
    clampLevelInput(elements.buildLevel);
    let remainingPoints = getSkillPointBudget(elements.buildLevel.value);
    SKILLS.forEach(({ key }) => {
      skillAllocations[key] = Math.min(
        skillAllocations[key],
        MAX_MANUAL_SKILL_POINTS_PER_STAT,
        remainingPoints,
      );
      remainingPoints -= skillAllocations[key];
    });
    renderGear();
  });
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
}

async function loadApplicationScripts() {
  const scripts = ["app-data.js", "items.js", "build.js", "crafting.js"];
  for (const src of scripts) {
    await new Promise((resolve, reject) => {
      const script = document.createElement("script");
      script.src = src;
      script.onload = resolve;
      script.onerror = () => reject(new Error(`Could not load ${src}.`));
      document.head.append(script);
    });
  }
}

loadApplicationScripts()
  .then(initializeApplication)
  .catch((error) => {
    console.error("The application could not start.", error);
    const message = document.createElement("p");
    message.setAttribute("role", "alert");
    message.textContent = `The application could not start: ${error.message}`;
    document.querySelector("main").prepend(message);
  });
