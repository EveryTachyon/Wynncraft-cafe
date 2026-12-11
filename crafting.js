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
  const professionLevel = Number(elements.professionLevel.value) || 0;
  const matches = ingredients.filter((ingredient) => {
    const level = getIngredientLevel(ingredient);
    if (level !== null && level > professionLevel) return false;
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
    const ingredientKey = getRecordKey(ingredient);
    const alreadySelected = Boolean(ingredientKey) && selectedIngredients.some(
      (selected) => getRecordKey(selected) === ingredientKey,
    );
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
    add.textContent = alreadySelected ? "ADDED" : "ADD";
    add.disabled = alreadySelected || selectedIngredients.length >= 6;
    add.setAttribute(
      "aria-label",
      alreadySelected
        ? `${getIngredientName(ingredient)} is already in the build`
        : `Add ${getIngredientName(ingredient)} to the build`,
    );
    add.addEventListener("click", () => {
      if (selectedIngredients.length >= 6 || alreadySelected) return;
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
      syncOptimizerData("recipes", recipes).catch((error) => {
        elements.craftOptimizerStatus.textContent = `Optimizer data unavailable: ${error.message}`;
      });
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
      syncOptimizerData("ingredients", ingredients).catch((error) => {
        elements.craftOptimizerStatus.textContent = `Optimizer data unavailable: ${error.message}`;
      });
    })
    .catch((error) => {
      ingredientsLoadPromise = null;
      elements.itemCraftError.textContent = `Could not load ingredients: ${error.message}`;
      elements.itemCraftError.hidden = false;
      throw error;
    });
  return ingredientsLoadPromise;
}

