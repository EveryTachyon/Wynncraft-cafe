use axum::{
    Json, Router,
    extract::DefaultBodyLimit,
    extract::{Path, State},
    http::StatusCode,
    response::{IntoResponse, Response},
    routing::{get, post, put},
};
use serde::{Deserialize, Serialize};
use serde_json::{Map, Value, json};
use std::{
    collections::HashMap,
    env,
    sync::{Arc, Mutex},
    time::{Duration, Instant, SystemTime, UNIX_EPOCH},
};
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
    build_jobs: Arc<Mutex<HashMap<String, BuildProgress>>>,
}

#[derive(Clone)]
struct BuildProgress {
    started_at: Instant,
    completed_slots: usize,
    best: Option<Value>,
    status: String,
}

#[derive(Deserialize)]
#[serde(rename_all = "camelCase")]
struct BuildRequest {
    #[serde(default)]
    job_id: String,
    level: u8,
    character_class: String,
    focus: String,
    #[serde(default)]
    damage_element: String,
    #[serde(default)]
    focus_weights: FocusWeights,
    #[serde(default)]
    exclude_quest: bool,
    #[serde(default)]
    exclude_untradeable: bool,
    #[serde(default)]
    minimum_health: u32,
}

#[derive(Clone, Copy, Deserialize, Serialize)]
#[serde(rename_all = "camelCase")]
struct FocusWeights {
    spell_damage: u8,
    attack_damage: u8,
    defense: u8,
}

impl Default for FocusWeights {
    fn default() -> Self {
        Self {
            spell_damage: 50,
            attack_damage: 50,
            defense: 0,
        }
    }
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
    health: u32,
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
        .route("/api/optimizer/build/{job_id}", get(build_progress))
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

    let job_id = if request.job_id.is_empty() {
        format!(
            "build-{}",
            SystemTime::now()
                .duration_since(UNIX_EPOCH)
                .unwrap_or_default()
                .as_nanos()
        )
    } else {
        request.job_id.clone()
    };
    let jobs = state.build_jobs.clone();
    {
        let mut job_entries = jobs.lock().unwrap_or_else(|error| error.into_inner());
        job_entries.retain(|_, progress| {
            progress.status == "running"
                || progress.started_at.elapsed() < Duration::from_secs(1800)
        });
        job_entries.insert(
            job_id.clone(),
            BuildProgress {
                started_at: Instant::now(),
                completed_slots: 0,
                best: None,
                status: "running".to_string(),
            },
        );
    }

    let progress_jobs = jobs.clone();
    let progress_job_id = job_id.clone();
    let result = tokio::task::spawn_blocking(move || {
        optimize_build_for(&items, request, |completed_slots, best| {
            if let Some(progress) = progress_jobs
                .lock()
                .unwrap_or_else(|error| error.into_inner())
                .get_mut(&progress_job_id)
            {
                progress.completed_slots = completed_slots;
                if best.is_some() {
                    progress.best = best;
                }
            }
        })
    })
    .await;

    match result {
        Ok(Ok(mut result)) => {
            if let Some(progress) = jobs
                .lock()
                .unwrap_or_else(|error| error.into_inner())
                .get_mut(&job_id)
            {
                progress.status = "complete".to_string();
                progress.completed_slots = GEAR_SLOTS.len();
                progress.best = Some(result.clone());
            }
            if let Some(object) = result.as_object_mut() {
                object.insert("jobId".to_string(), json!(job_id));
            }
            Json(result).into_response()
        }
        Ok(Err(message)) => {
            if let Some(progress) = jobs
                .lock()
                .unwrap_or_else(|error| error.into_inner())
                .get_mut(&job_id)
            {
                progress.status = "failed".to_string();
            }
            api_error(StatusCode::UNPROCESSABLE_ENTITY, &message)
        }
        Err(error) => {
            eprintln!("Build optimization task failed: {error}");
            if let Some(progress) = jobs
                .lock()
                .unwrap_or_else(|error| error.into_inner())
                .get_mut(&job_id)
            {
                progress.status = "failed".to_string();
            }
            api_error(StatusCode::INTERNAL_SERVER_ERROR, "Build calculation failed.")
        }
    }
}

async fn build_progress(State(state): State<AppState>, Path(job_id): Path<String>) -> Response {
    let jobs = state.build_jobs.lock().unwrap_or_else(|error| error.into_inner());
    let Some(progress) = jobs.get(&job_id) else {
        return api_error(StatusCode::NOT_FOUND, "Build search was not found.");
    };
    let elapsed_ms = progress.started_at.elapsed().as_millis() as u64;
    let remaining_ms = if progress.completed_slots == 0 {
        None
    } else {
        Some(
            elapsed_ms
                .saturating_mul(GEAR_SLOTS.len().saturating_sub(progress.completed_slots) as u64)
                / progress.completed_slots as u64,
        )
    };
    Json(json!({
        "jobId": job_id,
        "status": progress.status,
        "completedSlots": progress.completed_slots,
        "totalSlots": GEAR_SLOTS.len(),
        "elapsedMs": elapsed_ms,
        "estimatedRemainingMs": remaining_ms,
        "best": progress.best,
    }))
    .into_response()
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

fn optimize_build_for(
    items: &[Value],
    request: BuildRequest,
    mut on_progress: impl FnMut(usize, Option<Value>),
) -> Result<Value, String> {
    let class = request.character_class.trim().to_lowercase();
    let focus = request.focus.as_str();
    let weights = normalized_focus_weights(focus, request.focus_weights);
    let damage_element = normalize_damage_element(&request.damage_element);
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
            .map(|item| make_candidate(item.clone(), weights, damage_element))
            .collect();

        candidates.sort_by(|first, second| {
            candidate_rank(second).total_cmp(&candidate_rank(first))
        });
        if request.minimum_health > 0 && candidates.len() > MAX_CANDIDATES_PER_SLOT {
            let mut selected: Vec<Candidate> = candidates
                .iter()
                .take(MAX_CANDIDATES_PER_SLOT * 3 / 4)
                .cloned()
                .collect();
            let mut by_health = candidates.clone();
            by_health.sort_by(|first, second| {
                second
                    .health
                    .cmp(&first.health)
                    .then_with(|| candidate_rank(second).total_cmp(&candidate_rank(first)))
            });
            for candidate in by_health {
                if selected.len() >= MAX_CANDIDATES_PER_SLOT {
                    break;
                }
                if !selected.iter().any(|existing| existing.item == candidate.item) {
                    selected.push(candidate);
                }
            }
            candidates = selected;
            candidates.sort_by(|first, second| {
                candidate_rank(second).total_cmp(&candidate_rank(first))
            });
        } else {
            candidates.truncate(MAX_CANDIDATES_PER_SLOT);
        }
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
        next.sort_by(|first, second| {
            if request.minimum_health > 0 {
                let first_health = build_health_total(first, &slot_candidates);
                let second_health = build_health_total(second, &slot_candidates);
                let first_meets_target = first_health >= request.minimum_health;
                let second_meets_target = second_health >= request.minimum_health;
                if first_meets_target != second_meets_target {
                    return second_meets_target.cmp(&first_meets_target);
                }
                if !first_meets_target {
                    let health_order = second_health.cmp(&first_health);
                    if health_order != std::cmp::Ordering::Equal {
                        return health_order;
                    }
                }
            }
            build_rank(second, &slot_candidates).total_cmp(&build_rank(first, &slot_candidates))
        });
        next.truncate(BUILD_BEAM_WIDTH);
        beam = next;

        let progress_best = beam
            .iter()
            .filter_map(|partial| {
                complete_partial(
                    partial,
                    slot_index + 1,
                    &slot_candidates,
                    points_budget,
                    request.minimum_health,
                )
            })
            .max_by(|first, second| first.score.total_cmp(&second.score));
        let snapshot = progress_best.map(|partial| {
                    create_build_result(
                        &partial,
                        &slot_candidates,
                        request.level,
                        focus,
                        weights,
                        damage_element,
                        request.minimum_health,
                    )
        });
        on_progress(slot_index + 1, snapshot);
    }

    let best = beam
        .into_iter()
        .filter(|partial| {
            let (requirements, bonuses) = build_skill_totals(partial, &slot_candidates);
            skill_requirements_fit(&requirements, &bonuses, points_budget)
                && build_health_total(partial, &slot_candidates) >= request.minimum_health
        })
        .max_by(|a, b| a.score.total_cmp(&b.score))
        .ok_or_else(|| {
            if request.minimum_health > 0 {
                format!(
                    "The optimizer did not find a full gear set meeting the {} equipped HP minimum and fitting the {} skill points available at level {}.",
                    request.minimum_health, points_budget, request.level
                )
            } else {
                format!(
                    "No full gear set fits the {points_budget} skill points available at level {}.",
                    request.level
                )
            }
        })?;

    Ok(create_build_result(
        &best,
        &slot_candidates,
        request.level,
        focus,
        weights,
        damage_element,
        request.minimum_health,
    ))
}

fn complete_partial(
    partial: &PartialBuild,
    next_slot: usize,
    slots: &[Vec<Candidate>],
    budget: u16,
    minimum_health: u32,
) -> Option<PartialBuild> {
    let mut completed = partial.clone();
    for slot_index in next_slot..slots.len() {
        let prioritize_health = minimum_health > 0
            && build_health_total(&completed, slots) < minimum_health;
        let candidate_index = slots[slot_index]
            .iter()
            .enumerate()
            .filter_map(|(candidate_index, candidate)| {
                let mut selected = completed.clone();
                selected.selected.push(candidate_index);
                let (requirements, bonuses) = build_skill_totals(&selected, slots);
                skill_requirements_fit(&requirements, &bonuses, budget)
                    .then_some((candidate_index, candidate.health, candidate_rank(candidate)))
            })
            .max_by(|first, second| {
                if prioritize_health {
                    first
                        .1
                        .cmp(&second.1)
                        .then_with(|| first.2.total_cmp(&second.2))
                } else {
                    first.2.total_cmp(&second.2)
                }
            })?
            .0;
        completed.score += slots[slot_index][candidate_index].score;
        completed.selected.push(candidate_index);
    }
    let (requirements, bonuses) = build_skill_totals(&completed, slots);
    (skill_requirements_fit(&requirements, &bonuses, budget)
        && build_health_total(&completed, slots) >= minimum_health)
        .then_some(completed)
}

fn create_build_result(
    build: &PartialBuild,
    slots: &[Vec<Candidate>],
    level: u8,
    focus: &str,
    weights: FocusWeights,
    damage_element: &str,
    minimum_health: u32,
) -> Value {
    let (requirements, bonuses) = build_skill_totals(build, slots);
    let mut allocations = required_base_points(&requirements, &bonuses);
    distribute_remaining_points(
        &mut allocations,
        skill_points_for_level(level),
        &bonuses,
        weights,
        damage_element,
    );
    let mut gear = Map::new();
    for (slot_index, candidate_index) in build.selected.iter().enumerate() {
        gear.insert(
            GEAR_SLOTS[slot_index].to_string(),
            slots[slot_index][*candidate_index].item.clone(),
        );
    }

    json!({
        "focus": focus,
        "level": level,
        "skillPointBudget": skill_points_for_level(level),
        "allocatedSkillPoints": skill_map(&allocations),
        "focusWeights": weights,
        "damageElement": damage_element,
        "gearSkillBonuses": skill_map_signed(&bonuses),
        "gearRequirements": skill_map_signed(&requirements),
        "gear": gear,
        "minimumHealth": minimum_health,
        "equippedHealth": build_health_total(build, slots),
        "score": build.score,
        "method": "heuristic comparison using Wynncraft skill scaling and identification categories; not an exact spell or target damage simulation"
    })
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

    let selected: Vec<Value> = candidates
        .into_iter()
        .take(6)
        .map(|(_, ingredient)| ingredient)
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

fn item_health(item: &Value) -> u32 {
    let base_health = item
        .get("base")
        .and_then(|base| base.get("baseHealth"))
        .and_then(minimum_number_value)
        .unwrap_or(0.0);
    let raw_health = item
        .get("identifications")
        .and_then(|identifications| identifications.get("rawHealth"))
        .and_then(minimum_number_value)
        .unwrap_or(0.0);
    (base_health + raw_health)
        .round()
        .clamp(0.0, f64::from(u32::MAX)) as u32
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

fn make_candidate(item: Value, weights: FocusWeights, damage_element: &str) -> Candidate {
    let requirements = skill_values(item.get("requirements"), false);
    let skill_bonuses = skill_values(item.get("identifications"), true);
    let health = item_health(&item);
    let mut score = score_build_stats(item.get("identifications"), weights, damage_element)
        + score_build_stats(item.get("base"), weights, damage_element);
    if weights.spell_damage + weights.attack_damage > 0 {
        score += item.get("averageDps").and_then(number_value).unwrap_or(0.0)
            * f64::from(weights.spell_damage + weights.attack_damage)
            / 100.0;
    }
    Candidate {
        item,
        score,
        health,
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

fn build_health_total(build: &PartialBuild, slots: &[Vec<Candidate>]) -> u32 {
    build
        .selected
        .iter()
        .enumerate()
        .fold(0_u32, |total, (slot_index, candidate_index)| {
            total.saturating_add(slots[slot_index][*candidate_index].health)
        })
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

fn distribute_remaining_points(
    allocations: &mut [u16; 5],
    budget: u16,
    gear_bonuses: &[i32; 5],
    weights: FocusWeights,
    damage_element: &str,
) {
    let used: u16 = allocations.iter().sum();
    let remaining = budget.saturating_sub(used);
    for _ in 0..usize::from(remaining) {
        let skill = (0..SKILLS.len())
            .filter(|skill| allocations[*skill] < MAX_MANUAL_SKILL_POINTS_PER_STAT)
            .max_by(|first, second| {
                marginal_skill_score(*first, allocations, gear_bonuses, weights, damage_element)
                    .total_cmp(&marginal_skill_score(*second, allocations, gear_bonuses, weights, damage_element))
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

fn normalized_focus_weights(focus: &str, requested: FocusWeights) -> FocusWeights {
    let preset = match focus {
        "spell" => [100, 0, 0],
        "attack" => [0, 100, 0],
        "damage" => [50, 50, 0],
        "defense" => [0, 0, 100],
        "balanced" => [25, 25, 50],
        _ => [requested.spell_damage, requested.attack_damage, requested.defense],
    };
    let total: u16 = preset.iter().map(|value| u16::from(*value)).sum();
    if total == 0 {
        return FocusWeights::default();
    }
    let to_percent = |value: u8| (u16::from(value) * 100 / total).min(100) as u8;
    let mut normalized = preset.map(to_percent);
    let allocated: u16 = normalized.iter().map(|value| u16::from(*value)).sum();
    let largest_weight = (0..preset.len())
        .max_by_key(|index| preset[*index])
        .unwrap_or(0);
    normalized[largest_weight] += (100 - allocated) as u8;
    FocusWeights {
        spell_damage: normalized[0],
        attack_damage: normalized[1],
        defense: normalized[2],
    }
}

fn normalize_damage_element(element: &str) -> &'static str {
    match element.to_lowercase().as_str() {
        "earth" => "earth",
        "thunder" => "thunder",
        "water" => "water",
        "fire" => "fire",
        "air" => "air",
        _ => "neutral",
    }
}

fn marginal_skill_score(
    skill: usize,
    allocations: &[u16; 5],
    gear_bonuses: &[i32; 5],
    weights: FocusWeights,
    damage_element: &str,
) -> f64 {
    let points = (i32::from(allocations[skill]) + gear_bonuses[skill]).clamp(0, 150);
    let damage_weight = f64::from(weights.spell_damage + weights.attack_damage);
    let damage_multiplier = skill_damage_multiplier(skill, damage_element);
    let damage_gain = (skill_effect_percent(skill, points + 1) - skill_effect_percent(skill, points))
        * damage_multiplier
        * damage_weight
        / 100.0;
    let defense_gain = match skill {
        3 => expected_defence_percent(points + 1, 0) - expected_defence_percent(points, 0),
        4 => expected_defence_percent(0, points + 1) - expected_defence_percent(0, points),
        _ => 0.0,
    };
    damage_gain + defense_gain * f64::from(weights.defense) / 100.0
}

fn skill_damage_multiplier(skill: usize, damage_element: &str) -> f64 {
    match skill {
        0 if damage_element == "earth" => 2.0,
        0 => 1.0,
        1 if damage_element == "thunder" => 1.0,
        2 if damage_element == "water" => 1.0,
        3 if damage_element == "fire" => 1.0,
        4 if damage_element == "air" => 1.0,
        _ => 0.0,
    }
}

fn score_build_stats(values: Option<&Value>, weights: FocusWeights, damage_element: &str) -> f64 {
    let Some(values) = values.and_then(Value::as_object) else {
        return 0.0;
    };
    values
        .iter()
        .map(|(key, value)| {
            score_build_identification(key, number_value(value).unwrap_or(0.0), weights, damage_element)
        })
        .sum()
}

fn score_build_identification(
    key: &str,
    value: f64,
    weights: FocusWeights,
    damage_element: &str,
) -> f64 {
    let normalized = normalize_id_key(key);
    if let Some(skill) = skill_index_for_key(&normalized) {
        let effect = skill_effect_percent(skill, value.abs().round() as i32) * value.signum();
        let damage_weight = f64::from(weights.spell_damage + weights.attack_damage);
        let damage_multiplier = skill_damage_multiplier(skill, damage_element);
        let damage_score = effect * damage_multiplier * damage_weight / 100.0;
        let defense_effect = match skill {
            3 => expected_defence_percent(value.abs().round() as i32, 0),
            4 => expected_defence_percent(0, value.abs().round() as i32),
            _ => 0.0,
        };
        let defense_score =
            defense_effect * value.signum() * f64::from(weights.defense) / 100.0;
        return damage_score + defense_score;
    }

    let typed_element = ["earth", "thunder", "water", "fire", "air"]
        .into_iter()
        .find(|element| normalized.starts_with(element));
    if typed_element.is_some_and(|element| element != damage_element) {
        return 0.0;
    }
    if normalized.starts_with("elemental") && damage_element == "neutral" {
        return 0.0;
    }

    let is_damage = normalized.contains("damage")
        && !normalized.contains("poison")
        && !normalized.contains("thorns")
        && !normalized.contains("reflection");
    let is_defense = normalized.contains("health")
        || normalized.contains("defence")
        || normalized.contains("defense")
        || normalized.contains("lifesteal");
    let mut score = 0.0;
    if is_damage {
        let stat_value = if normalized.starts_with("raw") { value / 10.0 } else { value };
        let weighted = if normalized.contains("spell") {
            f64::from(weights.spell_damage)
        } else if normalized.contains("mainattack") {
            f64::from(weights.attack_damage)
        } else {
            f64::from(weights.spell_damage + weights.attack_damage)
        };
        score += stat_value * weighted / 100.0;
    }
    if is_defense {
        let defense_score = if normalized.contains("health") {
            value / 100.0
        } else {
            value / 10.0
        };
        score += defense_score * f64::from(weights.defense) / 100.0;
    }
    score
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
    let points = points.clamp(0, MAX_EFFECTIVE_SKILL_POINTS);
    let base_effect = skill_points_to_percentage(points);
    match skill {
        0..=2 => base_effect,
        3 => base_effect * 0.867,
        4 => base_effect * 0.951,
        _ => 0.0,
    }
}

fn skill_points_to_percentage(points: i32) -> f64 {
    let points = points.clamp(0, MAX_EFFECTIVE_SKILL_POINTS) as f64;
    if points == 0.0 {
        return 0.0;
    }
    let ratio: f64 = 0.9908;
    ratio / (1.0 - ratio) * (1.0 - ratio.powf(points))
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
    matches!(focus, "spell" | "attack" | "damage" | "defense" | "balanced" | "custom")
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
            result["ingredients"]
                .as_array()
                .unwrap()
                .iter()
                .map(|ingredient| ingredient["name"].as_str().unwrap())
                .collect::<Vec<_>>(),
            vec!["Available at player level", "Low level"]
        );
        assert_eq!(result["combinedStats"]["health"]["min"], 11.0);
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
    fn item_health_matches_the_build_health_display() {
        let item = json!({
            "base": { "baseHealth": { "min": 100, "raw": 150, "max": 200 } },
            "identifications": { "rawHealth": { "min": 10, "raw": 20, "max": 30 } }
        });
        assert_eq!(item_health(&item), 170);
    }

    #[test]
    fn build_search_enforces_a_minimum_equipped_health_target() {
        let mut items = Vec::new();
        for slot in GEAR_SLOTS {
            let (kind, subtype) = match slot {
                "weapon" => ("weapon", ""),
                "helmet" | "chestplate" | "leggings" | "boots" => ("armour", slot),
                "ring1" | "ring2" => ("accessory", "ring"),
                "bracelet" | "necklace" => ("accessory", slot),
                _ => unreachable!(),
            };
            for (variant, health, damage) in [("low", 0, 100), ("high", 1000, 0)] {
                items.push(json!({
                    "name": format!("{slot}-{variant}"),
                    "type": kind,
                    "subType": subtype,
                    "base": { "baseHealth": health },
                    "identifications": { "mainAttackDamage": damage }
                }));
            }
        }

        let request_with_health = |minimum_health| BuildRequest {
            job_id: "health-target-test".to_string(),
            level: 121,
            character_class: "archer".to_string(),
            focus: "attack".to_string(),
            focus_weights: FocusWeights::default(),
            damage_element: "neutral".to_string(),
            exclude_quest: false,
            exclude_untradeable: false,
            minimum_health,
        };
        let result = optimize_build_for(
            &items,
            request_with_health(9000),
            |_, _| {},
        )
        .unwrap();

        assert_eq!(result["minimumHealth"], 9000);
        assert_eq!(result["equippedHealth"], 9000);
        let error = optimize_build_for(&items, request_with_health(9001), |_, _| {}).unwrap_err();
        assert!(error.contains("9001 equipped HP minimum"));
    }

    #[test]
    fn skill_effects_follow_documented_scaling_values() {
        assert!((skill_effect_percent(0, 10) - 9.507711912445085).abs() < 1e-10);
        assert!((skill_effect_percent(0, 25) - 22.218879073958288).abs() < 1e-10);
        assert!((skill_effect_percent(0, 150) - 80.77423873602497).abs() < 1e-10);
        assert!((skill_effect_percent(3, 150) - 70.03126498413364).abs() < 1e-10);
        assert!((skill_effect_percent(4, 150) - 76.81630103795975).abs() < 1e-10);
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
            health: 0,
            requirements: [0, 20, 0, 0, 0],
            skill_bonuses: [20, 0, 0, 0, 0],
        };
        assert_eq!(candidate_rank(&candidate), -5.0);
    }

    #[test]
    fn remaining_allocations_never_exceed_one_hundred_per_skill() {
        let mut allocations = [0; 5];
        distribute_remaining_points(
            &mut allocations,
            200,
            &[0; 5],
            normalized_focus_weights("damage", FocusWeights::default()),
            "neutral",
        );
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

    #[test]
    fn build_focus_weights_separate_spell_and_attack_damage_ids() {
        let spell = FocusWeights {
            spell_damage: 100,
            attack_damage: 0,
            defense: 0,
        };
        let attack = FocusWeights {
            spell_damage: 0,
            attack_damage: 100,
            defense: 0,
        };
        assert_eq!(score_build_identification("spellDamage", 40.0, spell, "neutral"), 40.0);
        assert_eq!(score_build_identification("mainAttackDamage", 25.0, spell, "neutral"), 0.0);
        assert_eq!(score_build_identification("mainAttackDamage", 25.0, attack, "neutral"), 25.0);
        assert_eq!(score_build_identification("spellDamage", 40.0, attack, "neutral"), 0.0);
        assert_eq!(score_build_identification("earthDamage", 40.0, spell, "neutral"), 0.0);
        assert_eq!(score_build_identification("earthDamage", 40.0, spell, "earth"), 40.0);
    }

    #[test]
    fn strength_improves_all_damage_and_adds_earth_damage() {
        let damage_focus = FocusWeights {
            spell_damage: 100,
            attack_damage: 0,
            defense: 0,
        };
        let strength_effect = skill_effect_percent(0, 25);

        assert_eq!(
            score_build_identification("strength", 25.0, damage_focus, "neutral"),
            strength_effect
        );
        assert_eq!(
            score_build_identification("strength", 25.0, damage_focus, "earth"),
            strength_effect * 2.0
        );
        assert_eq!(
            marginal_skill_score(0, &[0; 5], &[0; 5], damage_focus, "neutral"),
            skill_effect_percent(0, 1)
        );
    }

    #[test]
    fn fire_and_air_skill_points_keep_damage_and_defense_value_in_mixed_focus() {
        let mixed_focus = FocusWeights {
            spell_damage: 50,
            attack_damage: 0,
            defense: 50,
        };
        let fire_damage = skill_effect_percent(3, 25);
        let fire_defense = expected_defence_percent(25, 0);
        let air_damage = skill_effect_percent(4, 25);
        let air_defense = expected_defence_percent(0, 25);

        assert_eq!(
            score_build_identification("defence", 25.0, mixed_focus, "fire"),
            (fire_damage + fire_defense) / 2.0
        );
        assert_eq!(
            score_build_identification("agility", 25.0, mixed_focus, "air"),
            (air_damage + air_defense) / 2.0
        );
    }

    #[test]
    fn custom_focus_weights_are_normalized_and_presets_override_them() {
        let custom = normalized_focus_weights(
            "custom",
            FocusWeights {
                spell_damage: 70,
                attack_damage: 20,
                defense: 10,
            },
        );
        assert_eq!(custom.spell_damage, 70);
        assert_eq!(custom.attack_damage, 20);
        assert_eq!(custom.defense, 10);
        let spell = normalized_focus_weights("spell", FocusWeights::default());
        assert_eq!((spell.spell_damage, spell.attack_damage, spell.defense), (100, 0, 0));
        let uneven = normalized_focus_weights(
            "custom",
            FocusWeights {
                spell_damage: 1,
                attack_damage: 1,
                defense: 1,
            },
        );
        assert_eq!(
            u16::from(uneven.spell_damage)
                + u16::from(uneven.attack_damage)
                + u16::from(uneven.defense),
            100
        );
    }

    #[test]
    fn build_search_emits_complete_feasible_progress_snapshots() {
        let mut items = vec![json!({
            "name": "Test weapon",
            "type": "weapon",
            "averageDps": 1000,
            "attackSpeed": "Fast",
            "identifications": { "spellDamage": 20 }
        })];
        for subtype in ["helmet", "chestplate", "leggings", "boots"] {
            items.push(json!({ "name": subtype, "type": "armour", "subType": subtype }));
        }
        for subtype in ["ring", "bracelet", "necklace"] {
            items.push(json!({ "name": subtype, "type": "accessory", "subType": subtype }));
        }
        let mut snapshots = Vec::new();
        let result = optimize_build_for(
            &items,
            BuildRequest {
                job_id: "test-job".to_string(),
                level: 121,
                character_class: "archer".to_string(),
                focus: "spell".to_string(),
                focus_weights: FocusWeights::default(),
                damage_element: "neutral".to_string(),
                exclude_quest: false,
                exclude_untradeable: false,
                minimum_health: 0,
            },
            |completed_slots, best| snapshots.push((completed_slots, best)),
        )
        .unwrap();

        assert_eq!(snapshots.len(), GEAR_SLOTS.len());
        assert!(snapshots.iter().all(|(slots, best)| {
            *slots > 0
                && best.as_ref().is_some_and(|build| {
                    build["gear"].as_object().is_some_and(|gear| gear.len() == GEAR_SLOTS.len())
                })
        }));
        assert_eq!(result["focusWeights"]["spellDamage"], 100);
    }
}
