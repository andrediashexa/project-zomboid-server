//! Leitura/escrita das opções do servidor (.ini) e do sandbox (.lua),
//! extraindo tipo, limites, padrão e opções dos comentários do próprio jogo.
use regex::Regex;
use serde::Serialize;
use std::collections::HashMap;
use std::sync::LazyLock;

#[derive(Serialize, Clone, Debug)]
pub struct EnumOpt {
    pub v: String,
    pub l: String,
}

#[derive(Serialize, Clone, Debug)]
pub struct Opt {
    pub id: String,
    pub key: String,
    pub section: Option<String>,
    pub label: String,
    pub label_pt: Option<&'static str>,
    pub desc: String,
    pub kind: &'static str, // bool | int | float | enum | string | list
    pub value: String,
    pub default: Option<String>,
    pub min: Option<f64>,
    pub max: Option<f64>,
    pub options: Vec<EnumOpt>,
    pub category: &'static str,
    pub featured: bool,
    pub locked: bool,
    pub secret: bool,
    #[serde(skip)]
    pub line: usize,
    #[serde(skip)]
    pub indent: String,
}

#[derive(Serialize, Clone)]
pub struct Category {
    pub id: &'static str,
    pub name: &'static str,
    pub icon: &'static str,
}

#[derive(Clone, Copy, PartialEq)]
pub enum File {
    Ini,
    Sandbox,
}

static RE_MINMAX: LazyLock<Regex> =
    LazyLock::new(|| Regex::new(r"Min:\s*(-?[\d.]+)\s+Max:\s*(-?[\d.]+)").unwrap());
static RE_DEF_NUM: LazyLock<Regex> = LazyLock::new(|| Regex::new(r"Default:\s*(\S+)").unwrap());
static RE_DEF_LABEL: LazyLock<Regex> = LazyLock::new(|| Regex::new(r"Default = (.+?)\s*$").unwrap());
static RE_INI_ENUM: LazyLock<Regex> =
    LazyLock::new(|| Regex::new(r"(?:^|[\s,(;])(-?\d+)(?:\s*=\s*|\s+-\s+)").unwrap());
static RE_SB_ENUM: LazyLock<Regex> = LazyLock::new(|| Regex::new(r"^(-?\d+) = (.+)$").unwrap());
static RE_INI_LINE: LazyLock<Regex> = LazyLock::new(|| Regex::new(r"^([A-Za-z_][\w]*)=(.*)$").unwrap());
static RE_SB_SECTION: LazyLock<Regex> = LazyLock::new(|| Regex::new(r"^\s+(\w+) = \{\s*$").unwrap());
static RE_SB_END: LazyLock<Regex> = LazyLock::new(|| Regex::new(r"^\s+\},?\s*$").unwrap());
static RE_SB_VALUE: LazyLock<Regex> = LazyLock::new(|| Regex::new(r"^(\s+)(\w+) = (.*?),\s*$").unwrap());
static RE_SB_COMMENT: LazyLock<Regex> = LazyLock::new(|| Regex::new(r"^\s*-- ?(.*)$").unwrap());

fn humanize(key: &str) -> String {
    let chars: Vec<char> = key.replace('_', " ").chars().collect();
    let mut out = String::new();
    for (i, &c) in chars.iter().enumerate() {
        if i > 0 && c.is_uppercase() {
            let prev = chars[i - 1];
            let next_lower = chars.get(i + 1).map(|n| n.is_lowercase()).unwrap_or(false);
            if prev.is_lowercase() || prev.is_ascii_digit() || (prev.is_uppercase() && next_lower) {
                out.push(' ');
            }
        }
        out.push(c);
    }
    let words: Vec<String> = out
        .split_whitespace()
        .enumerate()
        .map(|(i, w)| {
            let acronym = w.len() > 1 && w.chars().all(|c| c.is_uppercase() || c.is_ascii_digit());
            if acronym {
                w.to_string()
            } else if i == 0 {
                let mut cs = w.chars();
                cs.next().map(|f| f.to_uppercase().collect::<String>() + &cs.as_str().to_lowercase()).unwrap_or_default()
            } else {
                w.to_lowercase()
            }
        })
        .collect();
    words.join(" ")
}

fn num_meta(text: &str) -> (Option<f64>, Option<f64>, Option<String>) {
    let (mut min, mut max) = (None, None);
    if let Some(c) = RE_MINMAX.captures(text) {
        min = c[1].trim_end_matches('.').parse().ok();
        max = c[2].trim_end_matches('.').parse().ok();
    }
    let def = RE_DEF_NUM.captures(text).map(|c| c[1].trim_end_matches(['.', ',']).to_string());
    (min, max, def)
}

fn is_num(v: &str) -> bool {
    v.parse::<f64>().is_ok()
}

/// Enum no estilo do .ini: "1=Hidden 2=Friends ..." ou "1 - ban, 2 - kick".
fn ini_enum(text: &str) -> Option<(usize, Vec<EnumOpt>)> {
    let ms: Vec<_> = RE_INI_ENUM.captures_iter(text).collect();
    if ms.len() < 2 {
        return None;
    }
    let stop = text.find("Min:").or_else(|| text.find("Default:")).unwrap_or(text.len());
    let mut opts = Vec::new();
    let mut prev: Option<i64> = None;
    for (i, c) in ms.iter().enumerate() {
        let whole = c.get(0).unwrap();
        let n: i64 = c[1].parse().ok()?;
        if let Some(p) = prev {
            if n != p + 1 {
                return None;
            }
        }
        prev = Some(n);
        let start = whole.end();
        let end = ms.get(i + 1).map(|m| m.get(0).unwrap().start()).unwrap_or(stop).min(text.len()).max(start);
        let label = text[start..end].trim().trim_end_matches([',', '.', ';']).trim().to_string();
        if label.is_empty() {
            return None;
        }
        opts.push(EnumOpt { v: n.to_string(), l: label });
    }
    let first = ms[0].get(0).unwrap().start();
    Some((first, opts))
}

const INI_LOCKED: &[&str] = &["DefaultPort", "UDPPort", "RCONPort", "RCONPassword", "ResetID", "ServerPlayerID"];
const SECRET: &[&str] = &["Password", "RCONPassword", "DiscordToken"];
const LISTS: &[&str] = &["Mods", "WorkshopItems", "Map"];

pub fn parse_ini(text: &str) -> Vec<Opt> {
    let mut out = Vec::new();
    let mut comment: Vec<String> = Vec::new();
    for (i, line) in text.lines().enumerate() {
        let t = line.trim();
        if t.is_empty() {
            comment.clear();
            continue;
        }
        if let Some(c) = t.strip_prefix('#') {
            comment.push(c.trim().to_string());
            continue;
        }
        let Some(c) = RE_INI_LINE.captures(t) else { comment.clear(); continue };
        let key = c[1].to_string();
        let value = c[2].to_string();
        let text = comment.join(" ");
        comment.clear();
        let (min, max, def) = num_meta(&text);
        let mut desc_end = text.find("Min:").or_else(|| text.find("Default:")).unwrap_or(text.len());
        let mut options = Vec::new();
        let kind: &'static str = if LISTS.contains(&key.as_str()) {
            "list"
        } else if value == "true" || value == "false" {
            "bool"
        } else if let Some((start, opts)) = ini_enum(&text).filter(|_| value.parse::<i64>().is_ok()) {
            desc_end = desc_end.min(start);
            options = opts;
            "enum"
        } else if is_num(&value) && (min.is_some() || !value.is_empty()) {
            let float = value.contains('.') || min.map(|m| m.fract() != 0.0).unwrap_or(false)
                || def.as_deref().map(|d| d.contains('.')).unwrap_or(false);
            if float { "float" } else { "int" }
        } else {
            "string"
        };
        if kind == "enum" && !options.iter().any(|o| o.v == value) {
            options.push(EnumOpt { v: value.clone(), l: format!("{value} (atual)") });
        }
        let desc = text[..desc_end.min(text.len())].trim().trim_end_matches(':').trim().to_string();
        out.push(Opt {
            id: key.clone(),
            label: humanize(&key),
            label_pt: label_pt(&key),
            category: ini_category(&key),
            featured: INI_FEATURED.contains(&key.as_str()),
            locked: INI_LOCKED.contains(&key.as_str()),
            secret: SECRET.contains(&key.as_str()),
            section: None,
            desc,
            kind,
            value,
            default: def,
            min,
            max,
            options,
            line: i,
            indent: String::new(),
            key,
        });
    }
    out
}

pub fn parse_sandbox(text: &str) -> Vec<Opt> {
    let mut out = Vec::new();
    let mut comment: Vec<String> = Vec::new();
    let mut section: Option<String> = None;
    let mut depth = 0;
    for (i, line) in text.lines().enumerate() {
        if line.starts_with("SandboxVars") {
            depth = 1;
            continue;
        }
        if depth == 0 {
            continue;
        }
        if let Some(c) = RE_SB_SECTION.captures(line) {
            section = Some(c[1].to_string());
            comment.clear();
            continue;
        }
        if RE_SB_END.is_match(line) {
            section = None;
            comment.clear();
            continue;
        }
        if let Some(c) = RE_SB_COMMENT.captures(line) {
            comment.push(c[1].trim().to_string());
            continue;
        }
        let Some(c) = RE_SB_VALUE.captures(line) else { continue };
        let indent = c[1].to_string();
        let key = c[2].to_string();
        let raw = c[3].trim().to_string();
        if key == "VERSION" {
            comment.clear();
            continue;
        }
        let mut options = Vec::new();
        let mut desc_lines = Vec::new();
        let mut def_label = None;
        for l in &comment {
            if let Some(e) = RE_SB_ENUM.captures(l) {
                options.push(EnumOpt { v: e[1].to_string(), l: e[2].trim().to_string() });
            } else {
                if let Some(d) = RE_DEF_LABEL.captures(l) {
                    def_label = Some(d[1].to_string());
                }
                desc_lines.push(l.clone());
            }
        }
        let alltext = desc_lines.join(" ");
        let (min, max, mut def) = num_meta(&alltext);
        let desc = desc_lines
            .iter()
            .map(|l| {
                let mut s = l.as_str();
                if let Some(p) = s.find("Min:") { s = &s[..p]; }
                if let Some(p) = s.find("Default = ") { s = &s[..p]; }
                if let Some(p) = s.find("Default:") { s = &s[..p]; }
                s.trim().trim_end_matches('.').trim().to_string()
            })
            .filter(|s| !s.is_empty())
            .collect::<Vec<_>>()
            .join(". ");
        let (kind, value): (&'static str, String) = if raw == "true" || raw == "false" {
            ("bool", raw.clone())
        } else if raw.starts_with('"') && raw.ends_with('"') && raw.len() >= 2 {
            ("string", raw[1..raw.len() - 1].replace("\\\"", "\"").replace("\\\\", "\\"))
        } else if !options.is_empty() && raw.parse::<i64>().is_ok() {
            ("enum", raw.clone())
        } else if raw.contains('.') && is_num(&raw) {
            ("float", raw.clone())
        } else if is_num(&raw) {
            ("int", raw.clone())
        } else {
            ("string", raw.clone())
        };
        if kind == "enum" {
            if let Some(dl) = def_label {
                def = options.iter().find(|o| o.l.eq_ignore_ascii_case(dl.trim())).map(|o| o.v.clone());
            }
            if !options.iter().any(|o| o.v == value) {
                options.push(EnumOpt { v: value.clone(), l: format!("{value} (atual)") });
            }
        } else {
            options.clear();
        }
        let id = match &section { Some(s) => format!("{s}.{key}"), None => key.clone() };
        out.push(Opt {
            label: humanize(&key),
            label_pt: label_pt(&id),
            category: sandbox_category(section.as_deref(), &key),
            featured: SB_FEATURED.contains(&id.as_str()),
            locked: false,
            secret: false,
            section: section.clone(),
            desc,
            kind,
            value,
            default: def,
            min,
            max,
            options,
            line: i,
            indent,
            id,
            key,
        });
        comment.clear();
    }
    out
}

fn fmt_num(v: f64) -> String {
    if v.fract() == 0.0 && v.abs() < 1e15 { format!("{v:.1}") } else { v.to_string() }
}

fn validate(o: &Opt, v: &str) -> Result<String, String> {
    let name = o.id.clone();
    if o.locked {
        return Err(tr!("{0}: opção gerenciada pelo servidor", name));
    }
    if v.contains('\n') || v.contains('\r') {
        return Err(tr!("{0}: quebra de linha não é permitida", name));
    }
    let range = |n: f64| -> Result<(), String> {
        if let Some(mn) = o.min { if n < mn { return Err(tr!("{0}: mínimo {1}", name, mn)); } }
        if let Some(mx) = o.max { if n > mx { return Err(tr!("{0}: máximo {1}", name, mx)); } }
        Ok(())
    };
    match o.kind {
        "bool" => match v { "true" | "false" => Ok(v.to_string()), _ => Err(tr!("{0}: valor inválido", name)) },
        "int" => {
            let n: i64 = v.trim().parse().map_err(|_| tr!("{0}: precisa ser número inteiro", name))?;
            range(n as f64)?;
            Ok(n.to_string())
        }
        "float" => {
            let n: f64 = v.trim().replace(',', ".").parse().map_err(|_| tr!("{0}: precisa ser número", name))?;
            if !n.is_finite() { return Err(tr!("{0}: número inválido", name)); }
            range(n)?;
            Ok(fmt_num(n))
        }
        "enum" => {
            if o.options.iter().any(|e| e.v == v) { Ok(v.to_string()) } else { Err(tr!("{0}: opção inválida", name)) }
        }
        _ => Ok(v.trim().to_string()),
    }
}

/// Aplica mudanças (id -> valor) preservando comentários e formatação.
pub fn apply(file: File, text: &str, changes: &HashMap<String, String>) -> Result<String, String> {
    let opts = match file { File::Ini => parse_ini(text), File::Sandbox => parse_sandbox(text) };
    let by_id: HashMap<&str, &Opt> = opts.iter().map(|o| (o.id.as_str(), o)).collect();
    let mut lines: Vec<String> = text.lines().map(|s| s.to_string()).collect();
    let mut errors = Vec::new();
    for (id, v) in changes {
        let Some(o) = by_id.get(id.as_str()) else { errors.push(tr!("{0}: opção desconhecida", id)); continue };
        match validate(o, v) {
            Ok(val) => {
                lines[o.line] = match file {
                    File::Ini => format!("{}={}", o.key, val),
                    File::Sandbox => {
                        let lit = if o.kind == "string" {
                            format!("\"{}\"", val.replace('\\', "\\\\").replace('"', "\\\""))
                        } else {
                            val
                        };
                        format!("{}{} = {},", o.indent, o.key, lit)
                    }
                }
            }
            Err(e) => errors.push(e),
        }
    }
    if !errors.is_empty() {
        return Err(errors.join("; "));
    }
    let mut out = lines.join("\n");
    if text.ends_with('\n') { out.push('\n'); }
    Ok(out)
}

// ---------------------------------------------------------------- spawn regions

static RE_SPAWN: LazyLock<Regex> =
    LazyLock::new(|| Regex::new(r#"^(\s*)(--)?(\s*)\{\s*name\s*=\s*"([^"]+)"\s*,\s*(file|serverfile)"#).unwrap());

#[derive(Serialize)]
pub struct Spawn {
    pub name: String,
    pub enabled: bool,
    pub custom: bool,
}

pub fn parse_spawns(text: &str) -> Vec<Spawn> {
    text.lines()
        .filter_map(|l| RE_SPAWN.captures(l))
        .map(|c| Spawn { name: c[4].to_string(), enabled: c.get(2).is_none(), custom: &c[5] == "serverfile" })
        .collect()
}

pub fn apply_spawns(text: &str, enabled: &[String]) -> Result<String, String> {
    if enabled.is_empty() {
        return Err(tr!("Escolha pelo menos uma cidade").into());
    }
    let mut out: Vec<String> = Vec::new();
    for l in text.lines() {
        if let Some(c) = RE_SPAWN.captures(l) {
            let rest = l.trim_start().trim_start_matches("--").trim_start();
            let on = enabled.iter().any(|e| e == &c[4]);
            out.push(if on { format!("\t\t{rest}") } else { format!("--\t\t{rest}") });
        } else {
            out.push(l.to_string());
        }
    }
    let mut s = out.join("\n");
    if text.ends_with('\n') { s.push('\n'); }
    Ok(s)
}

// ---------------------------------------------------------------- categorias

pub fn categories(file: File) -> Vec<Category> {
    let c = |id, name, icon| Category { id, name, icon };
    match file {
        File::Ini => vec![
            c("principais", tr!("Principais"), "★"),
            c("geral", tr!("Geral"), "⚙"),
            c("jogadores", tr!("Jogadores e exibição"), "👤"),
            c("pvp", tr!("PvP e segurança"), "⚔"),
            c("safehouse", tr!("Safehouses e facções"), "🏠"),
            c("chat", tr!("Chat, voz e Discord"), "💬"),
            c("mundo", tr!("Mundo e itens"), "🌎"),
            c("mods", tr!("Mods e mapas"), "🧩"),
            c("saves", tr!("Saves e backups"), "💾"),
            c("rede", tr!("Rede e desempenho"), "📡"),
            c("anticheat", tr!("Anti-cheat e logs"), "🛡"),
            c("outros", tr!("Outros"), "…"),
        ],
        File::Sandbox => vec![
            c("principais", tr!("Principais"), "★"),
            c("populacao", tr!("População de zumbis"), "🧟"),
            c("zumbis", tr!("Comportamento dos zumbis"), "🧠"),
            c("tempo", tr!("Tempo e calendário"), "🕒"),
            c("mundo", tr!("Mundo e eventos"), "🌎"),
            c("loot", tr!("Loot e itens"), "🎒"),
            c("natureza", tr!("Natureza, clima e agricultura"), "🌱"),
            c("personagem", tr!("Personagem e sobrevivência"), "❤"),
            c("combate", tr!("Combate e armas"), "🔫"),
            c("veiculos", tr!("Veículos"), "🚗"),
            c("animais", tr!("Animais"), "🐄"),
            c("mapa", tr!("Mapa"), "🗺"),
            c("xp", tr!("Experiência (XP)"), "📈"),
            c("outros", tr!("Outros"), "…"),
        ],
    }
}

fn any(key: &str, list: &[&str]) -> bool {
    list.iter().any(|p| {
        if let Some(pre) = p.strip_suffix('*') { key.starts_with(pre) } else { key == *p }
    })
}

fn ini_category(k: &str) -> &'static str {
    if any(k, &["AntiCheat*", "ClientCommandFilter", "ClientActionLogs", "PerkLogs", "PVPLogTool*", "MultiplayerStatisticsPeriod", "DoLuaChecksum", "SteamVAC"]) {
        "anticheat"
    } else if any(k, &["PVP*", "Safety*", "ShowSafety", "War*", "PlayerBumpPlayer", "UsePhysicsHitReaction", "SneakModeHideFromOtherPlayers", "KnockedDownAllowed"]) {
        "pvp"
    } else if any(k, &["Safehouse*", "SafeHouse*", "PlayerSafehouse", "AdminSafehouse", "MaxSafezoneSize", "Faction*", "DisableSafehouseWhenOwnerConnected", "AllowDestructionBySledgehammer", "SledgehammerOnlyInSafehouse"]) {
        "safehouse"
    } else if any(k, &["GlobalChat", "ChatStreams", "Chat*", "Voice*", "Discord*", "WebhookAddress", "BadWord*", "GoodWordListFile", "AnnounceDeath", "AnnounceAnimalDeath", "DisableRadio*", "BanKickGlobalSound", "ServerWelcomeMessage"]) {
        "chat"
    } else if any(k, &["DisplayUserName", "ShowFirstAndLastName", "UsernameDisguises", "HideDisguisedUserName", "MouseOverToSeeDisplayName", "HidePlayersBehindYou", "MapRemotePlayerVisibility", "ShowCoordinates", "DisableScoreboard", "HideAdminsInPlayerList", "SteamScoreboard", "AllowNonAsciiUsername", "MaxAccountsPerUser", "AllowCoop", "PlayerRespawnWith*", "DropOffWhiteListAfterDeath", "SpawnPoint", "SpawnItems", "SleepAllowed", "SleepNeeded"]) {
        "jogadores"
    } else if any(k, &["Mods", "WorkshopItems", "Map"]) {
        "mods"
    } else if any(k, &["SaveWorldEveryMinutes", "Backups*"]) {
        "saves"
    } else if any(k, &["DefaultPort", "UDPPort", "UPnP", "PingLimit", "DenyLoginOnOverloadedServer", "LoginQueue*", "MaxPacketsPerSecond", "SpeedLimit", "server_browser_announced_ip", "SwitchZombiesOwnershipEachUpdate", "ResetID", "ServerPlayerID", "RCON*"]) {
        "rede"
    } else if any(k, &["NoFire", "BloodSplatLifespanDays", "RemovePlayerCorpsesOnCorpseRemoval", "TrashDeleteAll", "ItemNumbersLimitPerContainer", "CarEngineAttractionModifier", "DisableVehicleTowing", "DisableTrailerTowing", "DisableBurntTowing", "UltraSpeedDoesnotAffectToAnimals", "FastForwardMultiplier", "Seed"]) {
        "mundo"
    } else if any(k, &["PublicName", "PublicDescription", "Public", "Open", "Password", "MaxPlayers", "PauseEmpty"]) {
        "geral"
    } else {
        "outros"
    }
}

fn sandbox_category(section: Option<&str>, k: &str) -> &'static str {
    match section {
        Some("ZombieLore") => return "zumbis",
        Some("ZombieConfig") => return "populacao",
        Some("MultiplierConfig") => return "xp",
        Some("Map") => return "mapa",
        Some("Basement") => return "mundo",
        Some(_) => return "outros",
        None => {}
    }
    if any(k, &["Zombies", "Distribution", "ZombieVoronoiNoise", "ZombieRespawn", "ZombieMigrate"]) {
        "populacao"
    } else if any(k, &["DayLength", "StartYear", "StartMonth", "StartDay", "StartTime", "DayNightCycle", "TimeSinceApo", "NightDarkness", "NightLength"]) {
        "tempo"
    } else if any(k, &["Animal*", "MaximumRatIndex", "DaysUntilMaximumRatIndex"]) {
        "animais"
    } else if any(k, &["EnableVehicles", "CarSpawnRate", "ZombieAttractionMultiplier", "VehicleEasyUse", "InitialGas", "FuelStation*", "LockedCar", "CarGasConsumption", "CarGeneralCondition", "CarDamageOnImpact", "DamageToPlayerFromHitByACar", "TrafficJam", "CarAlarm", "PlayerDamageFromCrash", "SirenShutoffHours", "ChanceHasGas", "RecentlySurvivorVehicles", "SirenEffectsZombies"]) {
        "veiculos"
    } else if any(k, &["Firearm*", "MultiHitZombies", "RearVulnerability", "AttackBlockMovements"]) {
        "combate"
    } else if any(k, &["*"]) && (k.contains("Loot") || any(k, &["RollsMultiplier", "WorldItemRemovalList", "HoursForWorldItemRemoval", "ItemRemovalListBlacklistToggle", "MaximumLooted*", "DaysUntilMaximumLooted", "RuralLooted", "MaximumDiminishedLoot", "DaysUntilMaximumDiminishedLoot", "DaysForRottenFoodRemoval", "SeenHoursPreventLootRespawn", "MaxItemsForLootRespawn", "ConstructionPreventsLootRespawn", "AnnotatedMapChance", "GeneratorSpawning"])) {
        "loot"
    } else if any(k, &["Temperature", "Rain", "ClimateCycle", "FogCycle", "MaxFogIntensity", "MaxRainFxIntensity", "EnableSnowOnGround", "ErosionSpeed", "ErosionDays", "Farming", "CompostTime", "NatureAbundance", "PlantResilience", "PlantAbundance", "FarmingSpeedNew", "FarmingAmountNew", "KillInsideCrops", "PlantGrowingSeasons", "PlaceDirtAboveground", "FishAbundance", "Clay*"]) {
        "natureza"
    } else if any(k, &["StatsDecrease", "StarterKit", "Nutrition", "FoodRotSpeed", "FridgeFactor", "EndRegen", "CharacterFreePoints", "ConstructionBonusPoints", "BoneFracture", "InjurySeverity", "DecayingCorpseHealthImpact", "ZombieHealthImpact", "ClothingDegradation", "AllClothesUnlocked", "MetaKnowledge", "SeeNotLearntRecipe", "EnablePoisoning", "LevelFor*", "LiteratureCooldown", "NegativeTraitsPenalty", "MinutesPerPage", "MuscleStrainFactor", "DiscomfortFactor", "WoundInfectionFactor", "NoBlackClothes", "EasyClimbing", "EnableTaintedWaterText"]) {
        "personagem"
    } else if any(k, &["WaterShut*", "ElecShut*", "AlarmDecay*", "Alarm", "LockedHouses", "Helicopter", "MetaEvent", "SleepingEvent", "Generator*", "AllowExteriorGenerator", "LightBulbLifespan", "FireSpread", "SurvivorHouseChance", "VehicleStoryChance", "ZoneStoryChance", "MaximumFireFuelHours", "BloodSplatLifespanDays", "BloodLevel", "HoursForCorpseRemoval", "MaggotSpawn"]) {
        "mundo"
    } else {
        "outros"
    }
}

const INI_FEATURED: &[&str] = &[
    "PublicName", "Password", "MaxPlayers", "ServerWelcomeMessage", "PVP", "PauseEmpty", "SaveWorldEveryMinutes",
    "PlayerSafehouse", "MapRemotePlayerVisibility", "HidePlayersBehindYou", "VoiceEnable", "SleepAllowed",
    "AnnounceDeath", "Mods", "WorkshopItems",
];
const SB_FEATURED: &[&str] = &[
    "Zombies", "ZombieConfig.PopulationMultiplier", "ZombieLore.Speed", "ZombieLore.Transmission", "DayLength",
    "WaterShutModifier", "ElecShutModifier", "HoursForLootRespawn", "StarterKit", "CharacterFreePoints",
    "MultiplierConfig.Global", "FoodRotSpeed", "InjurySeverity", "NightDarkness", "RearVulnerability", "Helicopter",
    "Map.MapAllKnown", "Map.AllowMiniMap", "EnableVehicles",
];

fn label_pt(id: &str) -> Option<&'static str> {
    Some(match id {
        // .ini
        "PublicName" => "Nome do servidor",
        "PublicDescription" => "Descrição pública",
        "ServerWelcomeMessage" => "Mensagem de boas-vindas",
        "Password" => "Senha do servidor",
        "MaxPlayers" => "Máximo de jogadores",
        "Public" => "Listar no navegador público",
        "Open" => "Aberto (qualquer um cria conta)",
        "PauseEmpty" => "Pausar quando não há ninguém",
        "PVP" => "PvP (jogadores podem se atacar)",
        "SaveWorldEveryMinutes" => "Salvar o mundo a cada (minutos)",
        "BackupsCount" => "Quantidade de backups guardados",
        "BackupsOnStart" => "Backup ao iniciar",
        "BackupsOnVersionChange" => "Backup ao mudar de versão",
        "BackupsPeriod" => "Backup periódico (minutos)",
        "PlayerSafehouse" => "Jogadores podem reivindicar safehouse",
        "AdminSafehouse" => "Só admins criam safehouse",
        "SafehouseAllowLoot" => "Outros podem lootear safehouses",
        "SafehouseAllowTrepass" => "Outros podem entrar em safehouses",
        "SafehouseAllowRespawn" => "Renascer na safehouse",
        "SafehouseAllowFire" => "Fogo pode atingir safehouses",
        "SafehouseDaySurvivedToClaim" => "Dias sobrevividos para reivindicar",
        "SleepAllowed" => "Permitir dormir",
        "SleepNeeded" => "Personagem precisa dormir",
        "VoiceEnable" => "Chat de voz",
        "VoiceMinDistance" => "Distância mínima da voz",
        "VoiceMaxDistance" => "Distância máxima da voz",
        "Voice3D" => "Voz posicional (3D)",
        "GlobalChat" => "Chat global",
        "AnnounceDeath" => "Anunciar mortes no chat",
        "MapRemotePlayerVisibility" => "Ver outros jogadores no mapa",
        "HidePlayersBehindYou" => "Esconder jogadores fora do campo de visão",
        "DisplayUserName" => "Mostrar nome acima dos jogadores",
        "ShowFirstAndLastName" => "Mostrar nome e sobrenome do personagem",
        "ShowCoordinates" => "Mostrar coordenadas",
        "Mods" => "Mods (IDs)",
        "WorkshopItems" => "Itens da Steam Workshop (IDs)",
        "Map" => "Mapas carregados",
        "SpawnItems" => "Itens ao nascer",
        "SpawnPoint" => "Ponto de nascimento fixo (x,y,z)",
        "Faction" => "Permitir facções",
        "PlayerRespawnWithSelf" => "Renascer onde morreu",
        "PlayerRespawnWithOther" => "Renascer junto de outro jogador",
        "NoFire" => "Desativar fogo",
        "KnockedDownAllowed" => "Jogadores podem ser derrubados",
        "AllowCoop" => "Permitir tela dividida/coop",
        "MaxAccountsPerUser" => "Contas por usuário Steam",
        "PingLimit" => "Limite de ping",
        "FastForwardMultiplier" => "Aceleração do tempo ao dormir",
        "DropOffWhiteListAfterDeath" => "Apagar conta ao morrer",
        "SafetySystem" => "Sistema de segurança PvP",
        "War" => "Guerras entre safehouses",
        "DiscordEnable" => "Integração com Discord",
        "DiscordToken" => "Token do bot do Discord",
        "DiscordChatChannel" => "Canal de chat do Discord",
        "UPnP" => "UPnP",
        "DefaultPort" => "Porta do jogo",
        "UDPPort" => "Porta UDP",
        "RCONPort" => "Porta RCON",
        "RCONPassword" => "Senha RCON",
        "SteamVAC" => "Steam VAC (anti-cheat)",
        "PlayerBumpPlayer" => "Jogadores se esbarram",
        // sandbox
        "Zombies" => "Quantidade de zumbis",
        "Distribution" => "Distribuição dos zumbis",
        "ZombieRespawn" => "Reaparecimento de zumbis",
        "ZombieMigrate" => "Zumbis migram para áreas vazias",
        "DayLength" => "Duração de um dia no jogo",
        "StartYear" => "Ano inicial",
        "StartMonth" => "Mês inicial",
        "StartDay" => "Dia inicial",
        "StartTime" => "Hora inicial",
        "WaterShut" => "Quando a água acaba",
        "ElecShut" => "Quando a luz acaba",
        "WaterShutModifier" => "Dias até a água acabar",
        "ElecShutModifier" => "Dias até a luz acabar",
        "Helicopter" => "Evento do helicóptero",
        "MetaEvent" => "Eventos de barulho (tiros, gritos)",
        "SleepingEvent" => "Eventos durante o sono",
        "StarterKit" => "Kit inicial",
        "CharacterFreePoints" => "Pontos extras na criação",
        "FoodRotSpeed" => "Velocidade com que a comida estraga",
        "FridgeFactor" => "Eficiência da geladeira",
        "HoursForLootRespawn" => "Horas para o loot reaparecer",
        "SeenHoursPreventLootRespawn" => "Não reaparecer loot em áreas visitadas há (h)",
        "MaxItemsForLootRespawn" => "Máx. itens no contêiner para reaparecer loot",
        "NightDarkness" => "Escuridão da noite",
        "NightLength" => "Duração da noite",
        "InjurySeverity" => "Gravidade dos ferimentos",
        "BoneFracture" => "Fraturas",
        "RearVulnerability" => "Chance de mordida por trás",
        "Temperature" => "Temperatura",
        "Rain" => "Chuva",
        "FogCycle" => "Neblina",
        "MaxFogIntensity" => "Intensidade máxima da neblina",
        "Nutrition" => "Nutrição (peso e dieta)",
        "EnableVehicles" => "Veículos",
        "CarSpawnRate" => "Quantidade de carros",
        "LockedCar" => "Carros trancados",
        "InitialGas" => "Gasolina inicial dos carros",
        "ChanceHasGas" => "Chance de carro com gasolina",
        "FuelStationGasInfinite" => "Postos com gasolina infinita",
        "Alarm" => "Casas com alarme",
        "LockedHouses" => "Casas trancadas",
        "NatureAbundance" => "Abundância da natureza (forrageio)",
        "Farming" => "Velocidade da agricultura",
        "ErosionSpeed" => "Velocidade da vegetação tomar a cidade",
        "StatsDecrease" => "Velocidade de fome, sede e cansaço",
        "EndRegen" => "Recuperação de fôlego",
        "ClothingDegradation" => "Desgaste das roupas",
        "MultiHitZombies" => "Armas acertam vários zumbis",
        "FireSpread" => "Fogo se espalha",
        "HoursForCorpseRemoval" => "Horas para corpos sumirem",
        "AllClothesUnlocked" => "Todas as roupas liberadas na criação",
        "ZombieLore.Speed" => "Velocidade dos zumbis",
        "ZombieLore.SprinterPercentage" => "% de zumbis corredores",
        "ZombieLore.Strength" => "Força dos zumbis",
        "ZombieLore.Toughness" => "Resistência dos zumbis",
        "ZombieLore.Transmission" => "Transmissão da infecção",
        "ZombieLore.Mortality" => "Tempo até a infecção matar",
        "ZombieLore.Reanimate" => "Tempo para o corpo levantar",
        "ZombieLore.Cognition" => "Inteligência dos zumbis",
        "ZombieLore.Memory" => "Memória dos zumbis",
        "ZombieLore.Sight" => "Visão dos zumbis",
        "ZombieLore.Hearing" => "Audição dos zumbis",
        "ZombieLore.CrawlUnderVehicle" => "Zumbis rastejam sob carros",
        "ZombieLore.DoorOpeningPercentage" => "% de zumbis que abrem portas",
        "ZombieConfig.PopulationMultiplier" => "Multiplicador de população",
        "ZombieConfig.PopulationStartMultiplier" => "Multiplicador no início",
        "ZombieConfig.PopulationPeakMultiplier" => "Multiplicador no pico",
        "ZombieConfig.PopulationPeakDay" => "Dia do pico de população",
        "ZombieConfig.RespawnHours" => "Horas para zumbis reaparecerem",
        "ZombieConfig.RespawnUnseenHours" => "Horas sem ser visto para reaparecer",
        "ZombieConfig.RespawnMultiplier" => "Fração que reaparece",
        "ZombieConfig.RedistributeHours" => "Horas para redistribuir zumbis",
        "ZombieConfig.FollowSoundDistance" => "Distância que seguem um som",
        "ZombieConfig.RallyGroupSize" => "Tamanho das hordas",
        "MultiplierConfig.Global" => "Multiplicador de XP global",
        "MultiplierConfig.GlobalToggle" => "Usar o multiplicador global para tudo",
        "Map.AllowMiniMap" => "Minimapa",
        "Map.AllowWorldMap" => "Mapa do mundo",
        "Map.MapAllKnown" => "Mapa já revelado",
        "Map.MapNeedsLight" => "Precisa de luz para ler o mapa",
        "Basement.SpawnFrequency" => "Frequência de porões",
        _ => return None,
    })
}

#[cfg(test)]
mod tests {
    use super::*;
    #[test]
    fn humanize_works() {
        assert_eq!(humanize("PVPLogToolChat"), "PVP log tool chat");
        assert_eq!(humanize("HoursForLootRespawn"), "Hours for loot respawn");
    }
    #[test]
    fn ini_enum_parse() {
        let (_, o) = ini_enum("Controls display. 1=Hidden 2=Friends 3=Friends and nearby players 4=Everyone Min: 1 Max: 4 Default: 1").unwrap();
        assert_eq!(o.len(), 4);
        assert_eq!(o[2].l, "Friends and nearby players");
        let (_, o) = ini_enum("What to do: 1 - ban, 2 - kick, 3 - record the violation in the database, 4 - mute").unwrap();
        assert_eq!(o[1].l, "kick");
    }
}
