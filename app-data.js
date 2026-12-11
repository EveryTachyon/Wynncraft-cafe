const API_URL = "/api/items";
const PAGE_SIZE = 30;
const MAX_CHARACTER_LEVEL = 121;
const MAX_SKILL_POINTS = 200;
const MAX_MANUAL_SKILL_POINTS_PER_STAT = 100;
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
    { id: "radiance", label: "Radiance (+12%)", damagePercent: 12 },
    { id: "emboldening-cry", label: "Emboldening Cry (+8%)", damagePercent: 8 },
    { id: "lunatic-chant", label: "Lunatic Chant (+20%)", damagePercent: 20 },
    { id: "fanatic-haunt", label: "Fanatic Haunt (+12%)", damagePercent: 12 },
  ],
  "Powder Specials": [
    { id: "divine-honor", label: "Divine Honor (+5%)", damagePercent: 5 },
    { id: "fanatic-chant-powder", label: "Fanatic Chant" },
    { id: "fortitude", label: "Fortitude (+30%)", damagePercent: 30 },
    { id: "judgement", label: "Judgement" },
    { id: "weathering", label: "Weathering (+20%)", damagePercent: 20 },
  ],
  "Raid Buffs": [
    { id: "shine", label: "Shine (+4%)", damagePercent: 4 },
    { id: "vengeful-spirit", label: "Vengeful Spirit (+15%)", damagePercent: 15 },
    { id: "lunatic-haunt", label: "Lunatic Haunt" },
    { id: "eldritch-call", label: "Eldritch Call" },
    { id: "acid-rain", label: "Acid Rain (+8%)", damagePercent: 8 },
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
  spellMultiplier: document.querySelector("#spell-multiplier"),
  spellCastsPerSecond: document.querySelector("#spell-casts-per-second"),
  spellElement: document.querySelector("#spell-element"),
  weaponDamageBreakdown: document.querySelector("#weapon-damage-breakdown"),
  combatSummary: document.querySelector("#combat-summary"),
  combatBuffs: document.querySelector("#combat-buffs"),
  buildClass: document.querySelector("#build-class"),
  buildFocus: document.querySelector("#build-focus"),
  customFocusControls: document.querySelector("#custom-focus-controls"),
  focusSpellWeight: document.querySelector("#focus-spell-weight"),
  focusAttackWeight: document.querySelector("#focus-attack-weight"),
  focusDefenseWeight: document.querySelector("#focus-defense-weight"),
  minimumHealth: document.querySelector("#minimum-health"),
  includeQuestItems: document.querySelector("#include-quest-items"),
  includeUntradeableItems: document.querySelector("#include-untradeable-items"),
  optimizeBuild: document.querySelector("#optimize-build"),
  buildOptimizerStatus: document.querySelector("#build-optimizer-status"),
  optimizerRetry: document.querySelector("#optimizer-retry"),
  buildSearchProgress: document.querySelector("#build-search-progress"),
  buildProgressBar: document.querySelector("#build-progress-bar"),
  buildProgressPercent: document.querySelector("#build-progress-percent"),
  buildProgressTime: document.querySelector("#build-progress-time"),
  provisionalBuild: document.querySelector("#provisional-build"),
  provisionalBuildScore: document.querySelector("#provisional-build-score"),
  provisionalBuildGear: document.querySelector("#provisional-build-gear"),
  useProvisionalBuild: document.querySelector("#use-provisional-build"),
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
  craftFocus: document.querySelector("#craft-focus"),
  optimizeCraft: document.querySelector("#optimize-craft"),
  craftOptimizerStatus: document.querySelector("#craft-optimizer-status"),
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
const optimizerDataReady = {
  items: false,
  recipes: false,
  ingredients: false,
};

function getSkillPointBudget(level) {
  const parsedLevel = Math.floor(Number(level) || 0);
  return Math.min(MAX_SKILL_POINTS, Math.max(0, (parsedLevel - 1) * 2));
}

