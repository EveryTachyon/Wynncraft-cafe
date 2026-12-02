const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const test = require("node:test");
const vm = require("node:vm");

const source = fs.readFileSync(path.join(__dirname, "..", "build.js"), "utf8");

function createCalculatorContext(weapon) {
  const context = {
    equipped: weapon ? { weapon } : {},
    skillAllocations: {
      strength: 0,
      dexterity: 0,
      intelligence: 0,
      defence: 0,
      agility: 0,
    },
    SKILLS: [
      { key: "strength" },
      { key: "dexterity" },
      { key: "intelligence" },
      { key: "defence" },
      { key: "agility" },
    ],
    BUILD_BONUSES: {},
    activeBonuses: new Set(),
    elements: {
      spellElement: { value: "neutral" },
      spellMultiplier: { value: "100" },
      spellCastsPerSecond: { value: "1" },
    },
  };
  vm.createContext(context);
  vm.runInContext(source, context);
  return context;
}

test("reads API weapon base stats and preserves elemental damage proportions", () => {
  const context = createCalculatorContext({
    base: {
      baseDamage: { min: 100, raw: 100, max: 100 },
      baseEarthDamage: { min: 300, raw: 300, max: 300 },
    },
  });
  const splits = context.getWeaponBaseSplits(context.equipped.weapon, 400);

  assert.equal(splits.length, 2);
  assert.equal(splits[0][0], "neutral");
  assert.equal(splits[0][1], 100);
  assert.equal(splits[1][0], "earth");
  assert.equal(splits[1][1], 300);
});

test("applies neutral damage percentage and raw identifications", () => {
  const context = createCalculatorContext({
    attackSpeed: "normal",
    averageDps: 205,
    base: { baseDamage: { min: 100, max: 100 } },
    identifications: {
      neutralDamage: { min: 20, raw: 20, max: 20 },
      rawNeutralDamage: { min: 10, raw: 10, max: 10 },
    },
  });
  const estimates = context.calculateCombatEstimates();

  assert.equal(estimates.attackHit, 130);
});

test("adds general raw damage once to mixed-element attacks and spells", () => {
  const context = createCalculatorContext({
    attackSpeed: "normal",
    averageDps: 205,
    base: {
      baseDamage: { min: 50, max: 50 },
      baseEarthDamage: { min: 50, max: 50 },
      baseThunderDamage: { min: 50, max: 50 },
    },
    identifications: {
      rawDamages: { min: 10, raw: 10, max: 10 },
    },
  });
  const estimates = context.calculateCombatEstimates();

  assert.ok(Math.abs(estimates.attackHit - 110) < 1e-9);
  assert.equal(estimates.spellHit, 215);
});

test("summarizes offensive identifications and relevant gear skill-point damage", () => {
  const context = createCalculatorContext({
    attackSpeed: "normal",
    averageDps: 205,
    base: {
      baseDamage: { min: 50, max: 50 },
      baseEarthDamage: { min: 50, max: 50 },
    },
  });
  context.equipped.helmet = {
    identifications: {
      spellDamage: { min: 10, max: 20 },
      strength: { min: 10, raw: 10, max: 10 },
      dexterity: { min: 5, raw: 5, max: 5 },
      health: { min: 100, raw: 100, max: 100 },
    },
  };

  const buffs = context.getGearDamageBuffs();

  assert.deepEqual(
    Array.from(buffs, ({ key, min, max, points, damageIncrease }) => [
      key,
      min,
      max,
      points,
      Math.round(damageIncrease * 10) / 10,
    ]),
    [
      ["skill:dexterity", undefined, undefined, 5, 4.76],
      ["skill:strength", undefined, undefined, 10, 9.52],
      ["spellDamage", 10, 20, undefined, undefined],
    ],
  );
});
