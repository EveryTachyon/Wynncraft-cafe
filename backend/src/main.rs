use axum::{
    Json, Router,
    extract::DefaultBodyLimit,
    extract::{Path, State},
    http::StatusCode,
    response::{IntoResponse, Response},
    routing::{get, post, put},
};
use serde::Deserialize;
use serde_json::{Map, Value, json};
use std::{collections::HashMap, env, sync::Arc};
use tokio::sync::RwLock;

const MAX_LEVEL: u8 = 121;
const MAX_SKILL_POINTS: u16 = 200;
const MAX_MANUAL_SKILL_POINTS_PER_STAT: u16 = 100;
const MAX_EFFECTIVE_SKILL_POINTS: i32 = 150;
const SKILLS: [&str; 5] = ["strength", "dexterity", "intelligence", "defence", "agility"];
const GEAR_SLOTS: [&str; 9] = [
    "helmet",
    "chestplate",
    "leggings",
    "boots",
    "weapon",
    "ring1",
    "ring2",
    "bracelet",
    "necklace",
];
const BUILD_BEAM_WIDTH: usize = 600;
const MAX_CANDIDATES_PER_SLOT: usize = 48;

#[derive(Clone, Default)]
struct AppState {
    datasets: Arc<RwLock<HashMap<String, Arc<Vec<Value>>>>>,
}

#[derive(Deserialize)]
#[serde(rename_all = "camelCase")]
struct BuildRequest {
    level: u8,
    character_class: String,
    focus: String,
    #[serde(default)]
    exclude_quest: bool,
    #[serde(default)]
    exclude_untradeable: bool,
}

#[derive(Deserialize)]
#[serde(rename_all = "camelCase")]
struct CraftRequest {
    recipe_key: String,
    profession_level: u16,
    focus: String,
}

#[derive(Clone)]
struct Candidate {
    item: Value,
    score: f64,
    requirements: [i32; 5],
    skill_bonuses: [i32; 5],
}

#[derive(Clone)]
struct PartialBuild {
    selected: Vec<usize>,
    score: f64,
}

#[tokio::main]
async fn main() -> Result<(), Box<dyn std::error::Error>> {
    let port = env::var("PORT")
        .ok()
        .and_then(|value| value.parse::<u16>().ok())
        .unwrap_or(4174);
    let state = AppState::default();
    let app = Router::new()
        .route("/health", get(health))
        .route("/api/optimizer/data/{kind}", put(update_dataset))
        .route("/api/optimizer/build", post(optimize_build))
        .route("/api/optimizer/craft", post(optimize_craft))
        .layer(DefaultBodyLimit::max(64 * 1024 * 1024))
        .with_state(state);
    let listener = tokio::net::TcpListener::bind(("0.0.0.0", port)).await?;
    println!("Wynncraft optimizer listening on port {port}");
    axum::serve(listener, app).await?;
    Ok(())
}

async fn health() -> Json<Value> {
    Json(json!({ "ok": true }))
}

async fn update_dataset(
    State(state): State<AppState>,
    Path(kind): Path<String>,
    Json(payload): Json<Value>,
) -> Response {
    if !matches!(kind.as_str(), "items" | "recipes" | "ingredients") {
        return api_error(StatusCode::NOT_FOUND, "Unknown dataset.");
    }

    let records = normalize_records(payload);
    if records.is_empty() {
        return api_error(StatusCode::BAD_REQUEST, "Dataset must contain at least one record.");
    }
    let count = records.len();
    state
        .datasets
        .write()
        .await
        .insert(kind, Arc::new(records));
    Json(json!({ "cached": count })).into_response()
}

async fn optimize_build(
    State(state): State<AppState>,
    Json(request): Json<BuildRequest>,
) -> Response {
    if request.level == 0 || request.level > MAX_LEVEL {
        return api_error(
            StatusCode::BAD_REQUEST,
            "Character level must be between 1 and 121.",
        );
    }
    if !is_valid_focus(&request.focus) {
        return api_error(
            StatusCode::BAD_REQUEST,
            "Focus must be damage, defense, or balanced.",
        );
    }
    if request.character_class.trim().is_empty() {
        return api_error(StatusCode::BAD_REQUEST, "Choose a character class.");
    }
    let Some(items) = state.datasets.read().await.get("items").cloned() else {
        return api_error(
            StatusCode::SERVICE_UNAVAILABLE,
            "Item data has not been loaded yet.",
        );
    };

    match tokio::task::spawn_blocking(move || optimize_build_for(&items, request)).await {
        Ok(Ok(result)) => Json(result).into_response(),
        Ok(Err(message)) => api_error(StatusCode::UNPROCESSABLE_ENTITY, &message),
        Err(error) => {
            eprintln!("Build optimization task failed: {error}");
            api_error(StatusCode::INTERNAL_SERVER_ERROR, "Build calculation failed.")
        }
    }
}

async fn optimize_craft(
    State(state): State<AppState>,
    Json(request): Json<CraftRequest>,
) -> Response {
    if !is_valid_focus(&request.focus) {
        return api_error(
            StatusCode::BAD_REQUEST,
            "Focus must be damage, defense, or balanced.",
        );
    }
    let datasets = state.datasets.read().await;
    let (Some(recipes), Some(ingredients)) = (
        datasets.get("recipes").cloned(),
        datasets.get("ingredients").cloned(),
    ) else {
        return api_error(
            StatusCode::SERVICE_UNAVAILABLE,
            "Recipe and ingredient data has not been loaded yet.",
        );
    };
    drop(datasets);

    match tokio::task::spawn_blocking(move || {
        optimize_craft_for(&recipes, &ingredients, request)
    })
    .await
    {
        Ok(Ok(result)) => Json(result).into_response(),
        Ok(Err(message)) => api_error(StatusCode::UNPROCESSABLE_ENTITY, &message),
        Err(error) => {
            eprintln!("Craft optimization task failed: {error}");
            api_error(StatusCode::INTERNAL_SERVER_ERROR, "Craft calculation failed.")
        }
    }
}

fn optimize_build_for(items: &[Value], request: BuildRequest) -> Result<Value, String> {
    let class = request.character_class.trim().to_lowercase();
    let focus = request.focus.as_str();
    let points_budget = skill_points_for_level(request.level);
    let mut slot_candidates = Vec::with_capacity(GEAR_SLOTS.len());

    for slot in GEAR_SLOTS {
        let mut candidates: Vec<Candidate> = items
            .iter()
            .filter(|item| item_fits_slot(item, slot))
            .filter(|item| item_level(item) <= u16::from(request.level))
            .filter(|item| item_matches_class(item, &class))
            .filter(|item| !request.exclude_quest || !is_quest_item(item))
            .filter(|item| !request.exclude_untradeable || is_tradeable(item))
            .map(|item| make_candidate(item.clone(), focus))
            .collect();

        candidates.sort_by(|a, b| {
            candidate_rank(b).total_cmp(&candidate_rank(a))
        });
        candidates.truncate(MAX_CANDIDATES_PER_SLOT);
        if candidates.is_empty() {
            return Err(format!("No eligible items found for the {slot} slot."));
        }
        slot_candidates.push(candidates);
    }

    let mut beam = vec![PartialBuild {
        selected: Vec::new(),
        score: 0.0,
    }];
    for slot_index in 0..slot_candidates.len() {
        let mut next = Vec::new();
        for partial in &beam {
            for candidate_index in 0..slot_candidates[slot_index].len() {
                let candidate = &slot_candidates[slot_index][candidate_index];
                let mut selected = partial.selected.clone();
                selected.push(candidate_index);
                let score = partial.score + candidate.score;
                next.push(PartialBuild { selected, score });
            }
        }
        next.sort_by(|a, b| {
            build_rank(b, &slot_candidates).total_cmp(&build_rank(a, &slot_candidates))
        });
        next.truncate(BUILD_BEAM_WIDTH);
        beam = next;
    }

    let best = beam
        .into_iter()
        .filter(|partial| {
            let (requirements, bonuses) = build_skill_totals(partial, &slot_candidates);
            skill_requirements_fit(&requirements, &bonuses, points_budget)
        })
        .max_by(|a, b| a.score.total_cmp(&b.score))
        .ok_or_else(|| {
            format!(
                "No full gear set fits the {points_budget} skill points available at level {}.",
                request.level
            )
        })?;

    let (requirements, bonuses) = build_skill_totals(&best, &slot_candidates);
    let mut allocations = required_base_points(&requirements, &bonuses);
    distribute_remaining_points(&mut allocations, points_budget, focus);
    let mut gear = Map::new();
    for (slot_index, candidate_index) in best.selected.iter().enumerate() {
        gear.insert(
            GEAR_SLOTS[slot_index].to_string(),
            slot_candidates[slot_index][*candidate_index].item.clone(),
        );
    }

    Ok(json!({
        "focus": focus,
        "level": request.level,
        "skillPointBudget": points_budget,
        "allocatedSkillPoints": skill_map(&allocations),
        "gearSkillBonuses": skill_map_signed(&bonuses),
        "gearRequirements": skill_map_signed(&requirements),
        "gear": gear,
        "score": best.score,
        "method": "heuristic comparison using Wynncraft skill scaling and identification categories; not an exact spell or target damage simulation"
    }))
}

fn optimize_craft_for(
    recipes: &[Value],
    ingredients: &[Value],
    request: CraftRequest,
) -> Result<Value, String> {
    let recipe = recipes
        .iter()
        .find(|recipe| record_key(recipe) == request.recipe_key)
        .ok_or_else(|| "Selected recipe was not found.".to_string())?;
    let recipe_level = recipe_minimum_level(recipe);
    if request.profession_level < recipe_level {
        return Err(format!(
            "Profession level {} is below the recipe requirement of {recipe_level}.",
            request.profession_level
        ));
    }
    let profession = recipe_profession(recipe);
    let mut candidates: Vec<(f64, Value)> = ingredients
        .iter()
        .filter(|ingredient| {
            ingredient_level(ingredient)
                .is_none_or(|level| level <= request.profession_level)
        })
        .filter(|ingredient| ingredient_matches_profession(ingredient, &profession))
        .map(|ingredient| {
            (
                score_stats(ingredient_stats(ingredient), &request.focus),
                ingredient.clone(),
            )
        })
        .collect();
    candidates.sort_by(|a, b| b.0.total_cmp(&a.0));
    if candidates.is_empty() {
        return Err("No compatible ingredients are available for this recipe.".to_string());
    }

    let selected: Vec<Value> = (0..6)
        .map(|index| {
            let candidate_index = if candidates.len() < 6 { 0 } else { index };
            candidates[candidate_index].1.clone()
        })
        .collect();
    let combined_stats = combine_ingredient_stats(&selected);
    let score = selected
        .iter()
        .map(|ingredient| score_stats(ingredient_stats(ingredient), &request.focus))
        .sum::<f64>();

    Ok(json!({
        "focus": request.focus,
        "recipe": recipe,
        "ingredients": selected,
        "combinedStats": combined_stats,
        "score": score,
        "note": "Estimate uses ingredient identification values; position modifiers and randomized final rolls are not simulated."
    }))
}

fn normalize_records(payload: Value) -> Vec<Value> {
    let collection = payload
        .get("results")
        .or_else(|| payload.get("data"))
        .or_else(|| payload.get("items"))
        .or_else(|| payload.get("recipes"))
        .or_else(|| payload.get("ingredients"))
        .unwrap_or(&payload);
    match collection {
        Value::Array(records) => records.clone(),
        Value::Object(records) => records.values().cloned().collect(),
        _ => Vec::new(),
    }
}

fn item_fits_slot(item: &Value, slot: &str) -> bool {
    let kind = string_value(item.get("type")).to_lowercase();
    let subtype = string_value(item.get("subType")).to_lowercase();
    match slot {
        "weapon" => kind == "weapon",
        "helmet" | "chestplate" | "leggings" | "boots" => {
            (kind == "armour" || kind == "armor") && subtype == slot
        }
        "ring1" | "ring2" => kind == "accessory" && subtype == "ring",
        "bracelet" | "necklace" => kind == "accessory" && subtype == slot,
        _ => false,
    }
}

fn item_matches_class(item: &Value, class: &str) -> bool {
    let required = item
        .get("requirements")
        .and_then(|value| value.get("classRequirement"))
        .and_then(Value::as_str)
        .unwrap_or("")
        .to_lowercase();
    required.is_empty() || required == "any" || required == class
}

fn item_level(item: &Value) -> u16 {
    item.get("requirements")
        .and_then(|value| value.get("level"))
        .and_then(number_value)
        .unwrap_or(0.0)
        .max(0.0) as u16
}

fn is_quest_item(item: &Value) -> bool {
    item.get("questItem").and_then(Value::as_bool) == Some(true)
        || item.get("quest").and_then(Value::as_bool) == Some(true)
        || item
            .get("restrictions")
            .and_then(Value::as_array)
            .is_some_and(|values| {
                values.iter().any(|value| {
                    value
                        .as_str()
                        .is_some_and(|restriction| restriction.eq_ignore_ascii_case("quest"))
                })
            })
}

fn is_tradeable(item: &Value) -> bool {
    if item.get("tradeable").and_then(Value::as_bool) == Some(false)
        || item.get("tradable").and_then(Value::as_bool) == Some(false)
        || item.get("untradeable").and_then(Value::as_bool) == Some(true)
        || item.get("untradable").and_then(Value::as_bool) == Some(true)
        || item
            .get("restrictions")
            .and_then(Value::as_array)
            .is_some_and(|values| {
                values.iter().any(|value| {
                    value.as_str().is_some_and(|restriction| {
                        ["untradeable", "untradable", "soulbound"]
                            .iter()
                            .any(|blocked| restriction.eq_ignore_ascii_case(blocked))
                    })
                })
            })
    {
        return false;
    }
    true
}

fn make_candidate(item: Value, focus: &str) -> Candidate {
    let requirements = skill_values(item.get("requirements"), false);
    let skill_bonuses = skill_values(item.get("identifications"), true);
    let mut score = score_stats(item.get("identifications"), focus)
        + score_stats(item.get("base"), focus);
    if focus != "defense" {
        score += item.get("averageDps").and_then(number_value).unwrap_or(0.0);
    }
    Candidate {
        item,
        score,
        requirements,
        skill_bonuses,
    }
}

fn candidate_rank(candidate: &Candidate) -> f64 {
    let requirement_cost: u16 = required_base_points(
        &candidate.requirements,
        &candidate.skill_bonuses,
    )
    .iter()
    .sum();
    candidate.score - f64::from(requirement_cost) * 0.25
}

fn build_rank(partial: &PartialBuild, slots: &[Vec<Candidate>]) -> f64 {
    let (requirements, bonuses) = build_skill_totals(partial, slots);
    let requirement_cost: u16 = required_base_points(&requirements, &bonuses).iter().sum();
    partial.score - f64::from(requirement_cost) * 0.25
}

fn build_skill_totals(
    partial: &PartialBuild,
    slots: &[Vec<Candidate>],
) -> ([i32; 5], [i32; 5]) {
    let mut requirements = [0; 5];
    let mut bonuses = [0; 5];
    for (slot_index, candidate_index) in partial.selected.iter().enumerate() {
        let candidate = &slots[slot_index][*candidate_index];
        for index in 0..SKILLS.len() {
            requirements[index] = requirements[index].max(candidate.requirements[index]);
            bonuses[index] += candidate.skill_bonuses[index];
        }
    }
    (requirements, bonuses)
}

fn required_base_points(requirements: &[i32; 5], bonuses: &[i32; 5]) -> [u16; 5] {
    std::array::from_fn(|index| (requirements[index] - bonuses[index]).max(0) as u16)
}

fn skill_requirements_fit(
    requirements: &[i32; 5],
    bonuses: &[i32; 5],
    budget: u16,
) -> bool {
    let required_points = required_base_points(requirements, bonuses);
    requirements
        .iter()
        .all(|requirement| *requirement <= MAX_EFFECTIVE_SKILL_POINTS)
        && required_points
            .iter()
            .all(|points| *points <= MAX_MANUAL_SKILL_POINTS_PER_STAT)
        && required_points.iter().sum::<u16>() <= budget
}

fn skill_values(values: Option<&Value>, allow_raw: bool) -> [i32; 5] {
    std::array::from_fn(|index| {
        let Some(values) = values.and_then(Value::as_object) else {
            return 0;
        };
        let key = SKILLS[index];
        let value = values.get(key).or_else(|| {
            if allow_raw {
                values.get(&format!("raw{}", capitalize(key)))
            } else {
                None
            }
        });
        value
            .and_then(|value| {
                if allow_raw {
                    minimum_number_value(value)
                } else {
                    number_value(value)
                }
            })
            .unwrap_or(0.0)
            .round()
            .clamp(-1000.0, 1000.0) as i32
    })
}

fn distribute_remaining_points(allocations: &mut [u16; 5], budget: u16, focus: &str) {
    let used: u16 = allocations.iter().sum();
    let remaining = budget.saturating_sub(used);
    let focus_skills: &[usize] = match focus {
        "damage" => &[0, 1, 2],
        "defense" => &[3, 4],
        _ => &[0, 1, 2, 3, 4],
    };
    for index in 0..usize::from(remaining) {
        let preferred = (0..focus_skills.len())
            .map(|offset| focus_skills[(index + offset) % focus_skills.len()])
            .find(|skill| allocations[*skill] < MAX_MANUAL_SKILL_POINTS_PER_STAT);
        let skill = preferred.or_else(|| {
            (0..SKILLS.len())
                .find(|skill| allocations[*skill] < MAX_MANUAL_SKILL_POINTS_PER_STAT)
        });
        if let Some(skill) = skill {
            allocations[skill] += 1;
        }
    }
}

fn skill_points_for_level(level: u8) -> u16 {
    u16::from(level.saturating_sub(1))
        .saturating_mul(2)
        .min(MAX_SKILL_POINTS)
}

fn score_stats(values: Option<&Value>, focus: &str) -> f64 {
    let Some(values) = values.and_then(Value::as_object) else {
        return 0.0;
    };
    values
        .iter()
        .map(|(key, value)| {
            let stat = number_value(value).unwrap_or(0.0);
            score_identification(key, stat, focus)
        })
        .sum()
}

fn score_identification(key: &str, value: f64, focus: &str) -> f64 {
    let normalized = normalize_id_key(key);
    if let Some(skill) = skill_index_for_key(&normalized) {
        return score_skill_points(skill, value, focus);
    }

    let damage_stat = normalized.contains("damage")
        && !normalized.contains("poison")
        && !normalized.contains("thorns")
        && !normalized.contains("reflection");
    let defense_stat = normalized.contains("health")
        || normalized.contains("defence")
        || normalized.contains("defense")
        || normalized.contains("lifesteal");
    let damage_score = if damage_stat {
        if normalized.starts_with("raw") {
            value / 10.0
        } else {
            value
        }
    } else {
        0.0
    };
    let defense_score = if !defense_stat {
        0.0
    } else if normalized.contains("health") {
        value / 100.0
    } else if normalized.contains("lifesteal") {
        value / 10.0
    } else {
        value / 10.0
    };

    match focus {
        "damage" => damage_score,
        "defense" => defense_score,
        "balanced" => (damage_score + defense_score) * 0.5,
        _ => 0.0,
    }
}

fn score_skill_points(skill: usize, value: f64, focus: &str) -> f64 {
    let sign = value.signum();
    let effect = skill_effect_percent(skill, value.abs().round() as i32) * sign;
    let damage_score = effect;
    let defense_score = match skill {
        3 => expected_defence_percent(value.abs().round() as i32, 0) * sign,
        4 => expected_defence_percent(0, value.abs().round() as i32) * sign,
        _ => 0.0,
    };
    match focus {
        "damage" => damage_score,
        "defense" => defense_score,
        "balanced" => (damage_score + defense_score) * 0.5,
        _ => 0.0,
    }
}

fn expected_defence_percent(defence: i32, agility: i32) -> f64 {
    let defence_reduction = skill_effect_percent(3, defence) / 100.0;
    let dodge_chance = skill_effect_percent(4, agility) / 100.0;
    100.0 * (1.0 - ((1.0 - dodge_chance) * (1.0 - defence_reduction) + dodge_chance * 0.1))
}

fn skill_effect_percent(skill: usize, points: i32) -> f64 {
    let points = points.clamp(0, MAX_EFFECTIVE_SKILL_POINTS) as f64;
    match skill {
        0..=2 => interpolate_skill_curve(points),
        3 if points <= 100.0 => interpolate_skill_curve(points),
        3 => 65.0 + ((points - 100.0) / 50.0) * 5.0,
        4 => interpolate_skill_curve(points) * 76.8 / 80.8,
        _ => 0.0,
    }
}

fn interpolate_skill_curve(points: f64) -> f64 {
    const CURVE: [(f64, f64); 7] = [
        (0.0, 0.0),
        (25.0, 23.8),
        (50.0, 40.0),
        (75.0, 53.0),
        (100.0, 65.0),
        (125.0, 74.0),
        (150.0, 80.8),
    ];
    for pair in CURVE.windows(2) {
        let (start_points, start_effect) = pair[0];
        let (end_points, end_effect) = pair[1];
        if points <= end_points {
            let progress = (points - start_points) / (end_points - start_points);
            return start_effect + progress * (end_effect - start_effect);
        }
    }
    80.8
}

fn normalize_id_key(key: &str) -> String {
    key.chars()
        .filter(|character| character.is_ascii_alphanumeric())
        .flat_map(char::to_lowercase)
        .collect()
}

fn skill_index_for_key(key: &str) -> Option<usize> {
    SKILLS
        .iter()
        .position(|skill| key == *skill || key.strip_prefix("raw") == Some(*skill))
}

fn is_valid_focus(focus: &str) -> bool {
    matches!(focus, "damage" | "defense" | "balanced")
}

fn record_key(record: &Value) -> String {
    ["internalName", "name", "id", "displayName"]
        .iter()
        .find_map(|field| record.get(field).map(|value| string_value(Some(value))))
        .unwrap_or_default()
}

fn string_value(value: Option<&Value>) -> String {
    match value {
        Some(Value::String(value)) => value.clone(),
        Some(Value::Number(value)) => value.to_string(),
        _ => String::new(),
    }
}

fn number_value(value: &Value) -> Option<f64> {
    if let Some(number) = value.as_f64() {
        return Some(number);
    }
    let object = value.as_object()?;
    object
        .get("raw")
        .and_then(Value::as_f64)
        .or_else(|| {
            let minimum = object.get("min").and_then(Value::as_f64)?;
            let maximum = object.get("max").and_then(Value::as_f64)?;
            Some((minimum + maximum) / 2.0)
        })
        .or_else(|| object.get("min").and_then(Value::as_f64))
        .or_else(|| object.get("max").and_then(Value::as_f64))
}

fn minimum_number_value(value: &Value) -> Option<f64> {
    if let Some(number) = value.as_f64() {
        return Some(number);
    }
    let object = value.as_object()?;
    object
        .get("raw")
        .and_then(Value::as_f64)
        .or_else(|| object.get("min").and_then(Value::as_f64))
        .or_else(|| object.get("max").and_then(Value::as_f64))
}

fn capitalize(value: &str) -> String {
    let mut chars = value.chars();
    match chars.next() {
        Some(first) => first.to_uppercase().collect::<String>() + chars.as_str(),
        None => String::new(),
    }
}

fn recipe_minimum_level(recipe: &Value) -> u16 {
    let level = recipe.get("level");
    let nested = level.and_then(Value::as_object);
    nested
        .and_then(|value| value.get("minimum").or_else(|| value.get("min")))
        .and_then(number_value)
        .or_else(|| level.and_then(number_value))
        .or_else(|| recipe.get("minimumLevel").and_then(number_value))
        .unwrap_or(0.0)
        .max(0.0) as u16
}

fn recipe_profession(recipe: &Value) -> String {
    ["skill", "profession", "craftingSkill"]
        .iter()
        .find_map(|field| recipe.get(field).and_then(Value::as_str))
        .unwrap_or("")
        .to_lowercase()
}

fn ingredient_level(ingredient: &Value) -> Option<u16> {
    ingredient
        .get("level")
        .or_else(|| ingredient.get("craftingLevel"))
        .or_else(|| {
            ingredient
                .get("requirements")
                .and_then(|value| value.get("level"))
        })
        .and_then(number_value)
        .map(|value| value.max(0.0) as u16)
}

fn ingredient_matches_profession(ingredient: &Value, profession: &str) -> bool {
    let skills = [
        "professions",
        "skills",
        "profession",
        "skill",
        "craftingSkills",
        "craftingSkill",
    ]
    .iter()
    .find_map(|field| ingredient.get(field).filter(|value| !value.is_null()))
    .or_else(|| {
        ingredient
            .get("requirements")
            .and_then(|value| value.get("skills"))
            .filter(|value| !value.is_null())
    });
    let Some(skills) = skills else {
        return true;
    };

    match skills {
        Value::String(skill) => skill.is_empty() || skill.eq_ignore_ascii_case(profession),
        Value::Array(skills) => {
            skills.is_empty()
                || skills.iter().any(|skill| {
                    skill
                        .as_str()
                        .is_some_and(|value| value.eq_ignore_ascii_case(profession))
                })
        }
        Value::Object(skills) => {
            let enabled: Vec<&str> = skills
                .iter()
                .filter_map(|(skill, enabled)| enabled.as_bool().filter(|value| *value).map(|_| skill.as_str()))
                .collect();
            enabled.is_empty()
                || enabled
                    .iter()
                    .any(|skill| skill.eq_ignore_ascii_case(profession))
        }
        _ => true,
    }
}

fn ingredient_stats(ingredient: &Value) -> Option<&Value> {
    ["identifications", "modifiers", "stats"]
        .iter()
        .find_map(|field| ingredient.get(field).filter(|value| !value.is_null()))
}

fn combine_ingredient_stats(ingredients: &[Value]) -> Value {
    let mut totals: HashMap<String, (f64, f64)> = HashMap::new();
    for ingredient in ingredients {
        let Some(ids) = ingredient_stats(ingredient).and_then(Value::as_object) else {
            continue;
        };
        for (key, value) in ids {
            let (minimum, maximum) = stat_range(value);
            let total = totals.entry(key.clone()).or_insert((0.0, 0.0));
            total.0 += minimum;
            total.1 += maximum;
        }
    }
    let mut result = Map::new();
    for (key, (minimum, maximum)) in totals {
        result.insert(
            key,
            json!({ "min": minimum, "max": maximum }),
        );
    }
    Value::Object(result)
}

fn stat_range(value: &Value) -> (f64, f64) {
    if let Some(number) = value.as_f64() {
        return (number, number);
    }
    let Some(object) = value.as_object() else {
        return (0.0, 0.0);
    };
    let raw = object.get("raw").and_then(Value::as_f64);
    let minimum = object
        .get("min")
        .and_then(Value::as_f64)
        .or(raw)
        .unwrap_or(0.0);
    let maximum = object
        .get("max")
        .and_then(Value::as_f64)
        .or(raw)
        .unwrap_or(minimum);
    (minimum, maximum)
}

fn skill_map(values: &[u16; 5]) -> Value {
    let mut result = Map::new();
    for (index, key) in SKILLS.iter().enumerate() {
        result.insert((*key).to_string(), json!(values[index]));
    }
    Value::Object(result)
}

fn skill_map_signed(values: &[i32; 5]) -> Value {
    let mut result = Map::new();
    for (index, key) in SKILLS.iter().enumerate() {
        result.insert((*key).to_string(), json!(values[index]));
    }
    Value::Object(result)
}

fn api_error(status: StatusCode, message: &str) -> Response {
    (status, Json(json!({ "error": message }))).into_response()
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn skill_points_follow_level_and_cap_at_two_hundred() {
        assert_eq!(skill_points_for_level(1), 0);
        assert_eq!(skill_points_for_level(2), 2);
        assert_eq!(skill_points_for_level(101), 200);
        assert_eq!(skill_points_for_level(121), 200);
    }

    #[test]
    fn gear_skill_bonuses_and_penalties_change_required_allocations() {
        let requirements = [20, 10, 0, 0, 0];
        let gear_bonuses = [10, -5, 0, 0, 0];
        assert_eq!(
            required_base_points(&requirements, &gear_bonuses),
            [10, 15, 0, 0, 0]
        );
    }

    #[test]
    fn focus_scores_damage_and_defense_stats_separately() {
        let stats = json!({
            "strength": 10,
            "rawSpellDamage": 20,
            "health": 30,
            "agility": 5
        });
        assert!((score_stats(Some(&stats), "damage") - 16.0448).abs() < 0.01);
        assert!((score_stats(Some(&stats), "defense") - 4.3723).abs() < 0.01);
        assert!((score_stats(Some(&stats), "balanced") - 10.2086).abs() < 0.01);
    }

    #[test]
    fn armor_is_assigned_by_subtype() {
        let item = json!({ "type": "armour", "subType": "helmet" });
        assert!(item_fits_slot(&item, "helmet"));
        assert!(!item_fits_slot(&item, "boots"));
    }

    #[test]
    fn craft_uses_profession_level_to_filter_ingredients() {
        let recipes = vec![json!({
            "name": "Test recipe",
            "skill": "Tailoring",
            "level": { "minimum": 40, "maximum": 50 }
        })];
        let ingredients = vec![
            json!({
                "name": "Low level",
                "level": 20,
                "profession": "tailoring",
                "identifications": { "health": 1 }
            }),
            json!({
                "name": "Available at player level",
                "craftingLevel": 50,
                "skills": ["tailoring"],
                "modifiers": { "health": 10 }
            }),
            json!({
                "name": "Too high",
                "level": 61,
                "profession": "tailoring",
                "identifications": { "health": 100 }
            }),
        ];
        let result = optimize_craft_for(
            &recipes,
            &ingredients,
            CraftRequest {
                recipe_key: "Test recipe".to_string(),
                profession_level: 60,
                focus: "defense".to_string(),
            },
        )
        .unwrap();

        assert_eq!(
            result["ingredients"][0]["name"],
            "Available at player level"
        );
        assert_eq!(result["combinedStats"]["health"]["min"], 60.0);
    }

    #[test]
    fn ingredient_profession_metadata_matches_ui_supported_shapes() {
        assert!(ingredient_matches_profession(
            &json!({ "craftingSkills": ["Tailoring", "Woodworking"] }),
            "tailoring"
        ));
        assert!(ingredient_matches_profession(
            &json!({ "professions": { "tailoring": true, "cooking": false } }),
            "TAILORING"
        ));
        assert!(!ingredient_matches_profession(
            &json!({ "skill": "Cooking" }),
            "tailoring"
        ));
    }

    #[test]
    fn item_restrictions_control_quest_and_tradeable_filters_case_insensitively() {
        let item = json!({ "restrictions": ["Quest", "Soulbound"] });
        assert!(is_quest_item(&item));
        assert!(!is_tradeable(&item));
    }

    #[test]
    fn skill_effects_follow_documented_scaling_values() {
        assert_eq!(skill_effect_percent(0, 25), 23.8);
        assert_eq!(skill_effect_percent(0, 100), 65.0);
        assert_eq!(skill_effect_percent(0, 150), 80.8);
        assert_eq!(skill_effect_percent(3, 150), 70.0);
        assert!((skill_effect_percent(4, 150) - 76.8).abs() < f64::EPSILON);
    }

    #[test]
    fn gear_requirements_respect_manual_and_effective_skill_caps() {
        assert!(!skill_requirements_fit(&[101, 0, 0, 0, 0], &[0; 5], 200));
        assert!(!skill_requirements_fit(&[151, 0, 0, 0, 0], &[60, 0, 0, 0, 0], 200));
        assert!(skill_requirements_fit(&[120, 0, 0, 0, 0], &[20, 0, 0, 0, 0], 100));
    }

    #[test]
    fn skill_bonus_only_offsets_the_matching_requirement() {
        let candidate = Candidate {
            item: json!({}),
            score: 0.0,
            requirements: [0, 20, 0, 0, 0],
            skill_bonuses: [20, 0, 0, 0, 0],
        };
        assert_eq!(candidate_rank(&candidate), -5.0);
    }

    #[test]
    fn remaining_allocations_never_exceed_one_hundred_per_skill() {
        let mut allocations = [0; 5];
        distribute_remaining_points(&mut allocations, 200, "damage");
        assert_eq!(allocations.iter().sum::<u16>(), 200);
        assert!(allocations
            .iter()
            .all(|points| *points <= MAX_MANUAL_SKILL_POINTS_PER_STAT));
    }

    #[test]
    fn identification_scoring_respects_damage_and_defence_categories() {
        assert_eq!(score_identification("attackSpeed", 3.0, "damage"), 0.0);
        assert_eq!(score_identification("spellCostRaw1", 2.0, "damage"), 0.0);
        assert_eq!(score_identification("thorns", 100.0, "defense"), 0.0);
        assert_eq!(score_identification("reflection", 100.0, "defense"), 0.0);
        assert_eq!(score_identification("rawSpellDamage", 100.0, "damage"), 10.0);
        assert_eq!(score_identification("strength", 25.0, "damage"), 23.8);
    }
}
