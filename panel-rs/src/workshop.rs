//! Mods da Oficina da Steam (Workshop).
//!
//! - Metadados: Steam Web API `ISteamRemoteStorage/GetPublishedFileDetails` e `GetCollectionDetails`
//!   (não exigem chave). A busca por nome usa `IPublishedFileService/QueryFiles`, que exige
//!   `STEAM_API_KEY` (opcional).
//! - Mod IDs sugeridos a partir da descrição ("Mod ID: X"); a fonte da verdade, depois do download,
//!   são os `mod.info` em `steamapps/workshop/content/108600/<id>/mods/<pasta>/[42.x/]mod.info`.
//! - Configuração: `WorkshopItems=` (IDs do Workshop), `Mods=` (Mod IDs, no B42 com `\` na frente)
//!   e `Map=` (pastas de mapa antes do mapa padrão).

use regex::Regex;
use serde::{Deserialize, Serialize};
use std::{
    collections::{BTreeMap, HashMap, HashSet},
    fs,
    path::Path,
    sync::{LazyLock, Mutex},
    time::{Duration, Instant},
};

pub const APP_ID: u64 = 108600;
pub const VANILLA_MAP: &str = "Muldraugh, KY";
const API: &str = "https://api.steampowered.com";

#[derive(Serialize, Deserialize, Clone, Default, Debug)]
pub struct Item {
    pub id: String,
    pub title: String,
    #[serde(default)]
    pub preview: String,
    #[serde(default)]
    pub size: u64,
    #[serde(default)]
    pub time_updated: i64,
    #[serde(default)]
    pub tags: Vec<String>,
    /// Tag "Build 42" presente.
    #[serde(default)]
    pub b42: bool,
    /// Mod IDs sugeridos pela descrição.
    #[serde(default)]
    pub mod_ids: Vec<String>,
    /// Pastas de mapa sugeridas pela descrição.
    #[serde(default)]
    pub maps: Vec<String>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub error: Option<String>,
}

#[derive(Serialize, Clone, Default, Debug)]
pub struct LocalMod {
    pub id: String,
    pub name: String,
}

#[derive(Serialize, Clone, Default, Debug)]
pub struct Local {
    pub mods: Vec<LocalMod>,
    pub maps: Vec<String>,
    pub time_updated: Option<i64>,
}

// ------------------------------------------------------------ texto

static RE_ID: LazyLock<Regex> = LazyLock::new(|| Regex::new(r"(?:\?|&|\b)id=(\d{5,20})|\b(\d{6,20})\b").unwrap());
static RE_BB: LazyLock<Regex> = LazyLock::new(|| Regex::new(r"\[/?[A-Za-z0-9*]+(?:=[^\]]*)?\]").unwrap());
static RE_MODID: LazyLock<Regex> = LazyLock::new(|| Regex::new(r"(?im)^[\s*•\-]*mod\s*id\s*s?\s*[:=]\s*(.+?)\s*$").unwrap());
static RE_MAP: LazyLock<Regex> = LazyLock::new(|| Regex::new(r"(?im)^[\s*•\-]*map\s*folders?\s*[:=]\s*(.+?)\s*$").unwrap());
static RE_VALID: LazyLock<Regex> = LazyLock::new(|| Regex::new(r"^[A-Za-z0-9_.\- ]{1,100}$").unwrap());

/// IDs do Workshop em um texto livre (IDs soltos, links, vários de uma vez).
pub fn parse_ids(input: &str) -> Vec<String> {
    let mut seen = HashSet::new();
    RE_ID
        .captures_iter(input)
        .filter_map(|c| c.get(1).or_else(|| c.get(2)).map(|m| m.as_str().to_string()))
        .filter(|id| seen.insert(id.clone()))
        .collect()
}

pub fn valid_mod_id(s: &str) -> bool {
    RE_VALID.is_match(s) && s.trim() == s
}

fn split_values(v: &str) -> Vec<String> {
    v.split([';', ','])
        .map(|s| {
            let s = s.split(" (").next().unwrap_or(s); // "Foo (B42)" → "Foo"
            s.trim().trim_start_matches('\\').trim_matches(|c| c == '"' || c == '\'' || c == '`').to_string()
        })
        .filter(|s| valid_mod_id(s))
        .collect()
}

/// Mod IDs e pastas de mapa citados na descrição do Workshop.
pub fn parse_description(desc: &str) -> (Vec<String>, Vec<String>) {
    let clean = RE_BB.replace_all(desc, "");
    let mut ids: Vec<String> = vec![];
    for c in RE_MODID.captures_iter(&clean) {
        for v in split_values(&c[1]) {
            if !ids.contains(&v) {
                ids.push(v);
            }
        }
    }
    let mut maps: Vec<String> = vec![];
    for c in RE_MAP.captures_iter(&clean) {
        for v in c[1].split(';').map(str::trim).filter(|s| !s.is_empty() && s.len() <= 100) {
            if !maps.iter().any(|m| m == v) {
                maps.push(v.to_string());
            }
        }
    }
    (ids, maps)
}

// ------------------------------------------------------------ Steam Web API

pub struct Steam {
    http: reqwest::Client,
    key: Option<String>,
    cache: Mutex<HashMap<String, (Instant, Item)>>,
}

#[derive(Deserialize)]
struct DetailsResp {
    response: DetailsInner,
}
#[derive(Deserialize)]
struct DetailsInner {
    #[serde(default)]
    publishedfiledetails: Vec<serde_json::Value>,
}
#[derive(Deserialize)]
struct CollResp {
    response: CollInner,
}
#[derive(Deserialize)]
struct CollInner {
    #[serde(default)]
    collectiondetails: Vec<serde_json::Value>,
}

fn num(v: &serde_json::Value) -> i64 {
    v.as_i64().or_else(|| v.as_str().and_then(|s| s.parse().ok())).unwrap_or(0)
}

fn item_from(v: &serde_json::Value) -> Item {
    let s = |k: &str| v.get(k).and_then(|x| x.as_str()).unwrap_or("").to_string();
    let id = v.get("publishedfileid").map(|x| x.as_str().map(String::from).unwrap_or_else(|| x.to_string())).unwrap_or_default();
    if num(v.get("result").unwrap_or(&serde_json::Value::from(1))) != 1 {
        return Item { id, error: Some(tr!("Item não encontrado ou privado.").into()), ..Default::default() };
    }
    let tags: Vec<String> = v
        .get("tags")
        .and_then(|t| t.as_array())
        .map(|a| a.iter().filter_map(|t| t.get("tag").and_then(|x| x.as_str()).map(String::from)).collect())
        .unwrap_or_default();
    let desc = [s("description"), s("file_description"), s("short_description")].join("\n");
    let (mod_ids, maps) = parse_description(&desc);
    let app = num(v.get("consumer_app_id").unwrap_or(&serde_json::Value::Null));
    let mut it = Item {
        id,
        title: s("title"),
        preview: s("preview_url"),
        size: num(v.get("file_size").unwrap_or(&serde_json::Value::Null)).max(0) as u64,
        time_updated: num(v.get("time_updated").unwrap_or(&serde_json::Value::Null)),
        b42: tags.iter().any(|t| t.to_lowercase().contains("build 42")),
        tags,
        mod_ids,
        maps,
        error: None,
    };
    if app != 0 && app as u64 != APP_ID {
        it.error = Some(tr!("Não é um item de Project Zomboid.").into());
    }
    it
}

impl Steam {
    pub fn new(key: Option<String>) -> Self {
        let http = reqwest::Client::builder()
            .timeout(Duration::from_secs(15))
            .user_agent("pz-panel")
            .build()
            .expect("cliente http");
        Steam { http, key: key.filter(|k| !k.trim().is_empty()), cache: Mutex::new(HashMap::new()) }
    }

    pub fn can_search(&self) -> bool {
        self.key.is_some()
    }

    async fn post<T: for<'de> Deserialize<'de>>(&self, path: &str, form: Vec<(String, String)>) -> Result<T, String> {
        let r = self
            .http
            .post(format!("{API}/{path}"))
            .form(&form)
            .send()
            .await
            .map_err(|e| tr!("Falha ao consultar a Steam: {0}", e))?;
        if !r.status().is_success() {
            return Err(tr!("Falha ao consultar a Steam: {0}", r.status()));
        }
        r.json::<T>().await.map_err(|e| tr!("Falha ao consultar a Steam: {0}", e))
    }

    /// Filhos das coleções entre os IDs informados (IDs que não são coleção ficam de fora).
    async fn collections(&self, ids: &[String]) -> Result<HashMap<String, Vec<String>>, String> {
        let mut form = vec![("collectioncount".to_string(), ids.len().to_string())];
        for (i, id) in ids.iter().enumerate() {
            form.push((format!("publishedfileids[{i}]"), id.clone()));
        }
        let r: CollResp = self.post("ISteamRemoteStorage/GetCollectionDetails/v1/", form).await?;
        Ok(r.response
            .collectiondetails
            .iter()
            .filter(|c| num(c.get("result").unwrap_or(&serde_json::Value::Null)) == 1)
            .filter_map(|c| {
                let id = c.get("publishedfileid")?.as_str()?.to_string();
                let kids: Vec<String> = c
                    .get("children")?
                    .as_array()?
                    .iter()
                    .filter_map(|k| k.get("publishedfileid").and_then(|x| x.as_str()).map(String::from))
                    .collect();
                (!kids.is_empty()).then_some((id, kids))
            })
            .collect())
    }

    pub async fn details(&self, ids: &[String]) -> Result<Vec<Item>, String> {
        let now = Instant::now();
        let mut out: HashMap<String, Item> = HashMap::new();
        let mut need = vec![];
        {
            let c = self.cache.lock().unwrap();
            for id in ids {
                match c.get(id) {
                    Some((t, it)) if now.duration_since(*t) < Duration::from_secs(600) => {
                        out.insert(id.clone(), it.clone());
                    }
                    _ => need.push(id.clone()),
                }
            }
        }
        for chunk in need.chunks(100) {
            let mut form = vec![("itemcount".to_string(), chunk.len().to_string())];
            for (i, id) in chunk.iter().enumerate() {
                form.push((format!("publishedfileids[{i}]"), id.clone()));
            }
            let r: DetailsResp = self.post("ISteamRemoteStorage/GetPublishedFileDetails/v1/", form).await?;
            let mut c = self.cache.lock().unwrap();
            for v in &r.response.publishedfiledetails {
                let it = item_from(v);
                if it.error.is_none() {
                    c.insert(it.id.clone(), (now, it.clone()));
                }
                out.insert(it.id.clone(), it);
            }
        }
        Ok(ids.iter().filter_map(|id| out.remove(id)).collect())
    }

    /// Link, ID, vários IDs ou coleção → itens.
    pub async fn lookup(&self, input: &str) -> Result<Vec<Item>, String> {
        let ids = parse_ids(input);
        if ids.is_empty() {
            return Err(tr!("Nenhum ID ou link do Workshop encontrado.").into());
        }
        let ids: Vec<String> = ids.into_iter().take(50).collect();
        let colls = self.collections(&ids).await.unwrap_or_default();
        let mut seen = HashSet::new();
        let all: Vec<String> = ids
            .iter()
            .flat_map(|id| colls.get(id).cloned().unwrap_or_else(|| vec![id.clone()]))
            .filter(|id| seen.insert(id.clone()))
            .take(300)
            .collect();
        self.details(&all).await
    }

    /// Busca por nome (exige STEAM_API_KEY).
    pub async fn search(&self, q: &str) -> Result<Vec<Item>, String> {
        let key = self.key.as_ref().ok_or_else(|| tr!("Busca por nome indisponível: configure STEAM_API_KEY.").to_string())?;
        let r = self
            .http
            .get(format!("{API}/IPublishedFileService/QueryFiles/v1/"))
            .query(&[
                ("key", key.as_str()),
                ("appid", "108600"),
                ("search_text", q),
                ("query_type", "12"),
                ("numperpage", "20"),
                ("return_details", "true"),
                ("return_tags", "true"),
                ("return_short_description", "true"),
            ])
            .send()
            .await
            .map_err(|_| tr!("Falha ao consultar a Steam: {0}", "QueryFiles").to_string())?;
        // a URL contém a chave: nunca repassar o erro original
        if !r.status().is_success() {
            return Err(tr!("Falha ao consultar a Steam: {0}", r.status()));
        }
        let v: serde_json::Value = r.json().await.map_err(|_| tr!("Falha ao consultar a Steam: {0}", "JSON").to_string())?;
        Ok(v["response"]["publishedfiledetails"].as_array().map(|a| a.iter().map(item_from).collect()).unwrap_or_default())
    }
}

// ------------------------------------------------------------ arquivos baixados

fn mod_info(p: &Path) -> Option<LocalMod> {
    let t = fs::read_to_string(p).ok()?;
    let get = |k: &str| t.lines().find_map(|l| l.trim().strip_prefix(k).map(|v| v.trim().to_string()));
    let id = get("id=")?;
    Some(LocalMod { name: get("name=").unwrap_or_else(|| id.clone()), id })
}

fn subdirs(p: &Path) -> Vec<std::path::PathBuf> {
    let mut v: Vec<_> = fs::read_dir(p).into_iter().flatten().flatten().map(|e| e.path()).filter(|p| p.is_dir()).collect();
    v.sort();
    v
}

/// Lê os itens já baixados: Mod IDs (mod.info, preferindo a pasta versionada 42.x), mapas e data de atualização.
pub fn scan_local(workshop: &Path) -> HashMap<String, Local> {
    let acf = fs::read_to_string(workshop.join(format!("appworkshop_{APP_ID}.acf"))).unwrap_or_default();
    let re = Regex::new(r#""(\d+)"\s*\{\s*"size"\s*"\d+"\s*"timeupdated"\s*"(\d+)""#).unwrap();
    let times: HashMap<String, i64> = re.captures_iter(&acf).filter_map(|c| Some((c[1].to_string(), c[2].parse().ok()?))).collect();

    let mut out = HashMap::new();
    for item in subdirs(&workshop.join(format!("content/{APP_ID}"))) {
        let Some(wid) = item.file_name().map(|s| s.to_string_lossy().to_string()) else { continue };
        let mut local = Local { time_updated: times.get(&wid).copied(), ..Default::default() };
        for m in subdirs(&item.join("mods")) {
            // B42: <pasta>/42.x/mod.info tem prioridade; B41: <pasta>/mod.info
            let mut versioned: Vec<_> = subdirs(&m).into_iter().filter(|d| d.file_name().is_some_and(|n| n.to_string_lossy().starts_with("42"))).collect();
            versioned.sort();
            let info = versioned.iter().rev().find_map(|d| mod_info(&d.join("mod.info"))).or_else(|| mod_info(&m.join("mod.info")));
            if let Some(mi) = info {
                if !local.mods.iter().any(|x| x.id == mi.id) {
                    local.mods.push(mi);
                }
            }
            let mut bases = vec![m.clone(), m.join("common")];
            bases.extend(versioned);
            for b in bases {
                for map in subdirs(&b.join("media/maps")) {
                    let n = map.file_name().unwrap().to_string_lossy().to_string();
                    if !local.maps.contains(&n) {
                        local.maps.push(n);
                    }
                }
            }
        }
        out.insert(wid, local);
    }
    out
}

// ------------------------------------------------------------ configuração (.ini)

pub struct ModConfig {
    pub workshop_items: Vec<String>,
    pub mods: Vec<String>,
    pub maps: Vec<String>,
}

fn ini_get<'a>(ini: &'a str, key: &str) -> &'a str {
    ini.lines().find_map(|l| l.strip_prefix(key).and_then(|r| r.strip_prefix('='))).unwrap_or("")
}

fn list(v: &str) -> Vec<String> {
    v.split(';').map(|s| s.trim().trim_start_matches('\\').to_string()).filter(|s| !s.is_empty()).collect()
}

pub fn read_config(ini: &str) -> ModConfig {
    ModConfig {
        workshop_items: list(ini_get(ini, "WorkshopItems")),
        mods: list(ini_get(ini, "Mods")),
        maps: ini_get(ini, "Map").split(';').map(str::trim).filter(|s| !s.is_empty()).map(String::from).collect(),
    }
}

fn ini_set(ini: &str, key: &str, value: &str) -> String {
    let prefix = format!("{key}=");
    let mut found = false;
    let mut out: Vec<String> = ini
        .lines()
        .map(|l| {
            if !found && l.starts_with(&prefix) {
                found = true;
                format!("{prefix}{value}")
            } else {
                l.to_string()
            }
        })
        .collect();
    if !found {
        out.push(format!("{prefix}{value}"));
    }
    let mut s = out.join("\n");
    if ini.ends_with('\n') {
        s.push('\n');
    }
    s
}

/// Grava as três chaves. No B42, cada Mod ID leva `\` na frente.
pub fn write_config(ini: &str, c: &ModConfig) -> String {
    let mods: Vec<String> = c.mods.iter().map(|m| format!("\\{m}")).collect();
    let s = ini_set(ini, "WorkshopItems", &c.workshop_items.join(";"));
    let s = ini_set(&s, "Mods", &mods.join(";"));
    ini_set(&s, "Map", &c.maps.join(";"))
}

/// Monta o Map= final: mapas dos mods ativados primeiro, depois os demais que já existiam
/// (exceto mapas de mods desativados/removidos), e o mapa padrão sempre por último.
pub fn merge_maps(current: &[String], enabled: &[String], known_mod_maps: &HashSet<String>) -> Vec<String> {
    let mut out: Vec<String> = vec![];
    for m in enabled.iter().chain(current.iter().filter(|m| !known_mod_maps.contains(*m))) {
        if m != VANILLA_MAP && !out.contains(m) {
            out.push(m.clone());
        }
    }
    out.push(VANILLA_MAP.to_string());
    out
}

/// Metadados guardados pelo painel (`.panel/mods.json`), para mostrar título/imagem sem consultar a Steam.
pub fn load_meta(p: &Path) -> BTreeMap<String, Item> {
    fs::read(p).ok().and_then(|b| serde_json::from_slice(&b).ok()).unwrap_or_default()
}

pub fn save_meta(p: &Path, m: &BTreeMap<String, Item>) -> std::io::Result<()> {
    let tmp = p.with_extension("tmp");
    fs::write(&tmp, serde_json::to_vec_pretty(m).unwrap())?;
    fs::rename(tmp, p)
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn ids_from_text() {
        assert_eq!(parse_ids("https://steamcommunity.com/sharedfiles/filedetails/?id=2875848298&searchtext="), vec!["2875848298"]);
        assert_eq!(parse_ids("2875848298, 3490188370\n3402493701"), vec!["2875848298", "3490188370", "3402493701"]);
        assert!(parse_ids("nada aqui 123").is_empty());
    }

    #[test]
    fn description_parsing() {
        let d = "[img]x[/img]\r\n[b]Workshop ID:[/b] 2875848298\r\n[b]Mod ID:[/b] BB_CommonSense\r\nMod ID: OtherMod (B41); \\Third\r\nMap Folder: MyTown";
        let (ids, maps) = parse_description(d);
        assert_eq!(ids, vec!["BB_CommonSense", "OtherMod", "Third"]);
        assert_eq!(maps, vec!["MyTown"]);
    }

    #[test]
    fn config_roundtrip() {
        let ini = "# c\nMods=\nMap=Muldraugh, KY\nWorkshopItems=\nOther=1\n";
        let c = ModConfig { workshop_items: vec!["1".into(), "2".into()], mods: vec!["A".into(), "B".into()], maps: vec!["Town".into(), VANILLA_MAP.into()] };
        let out = write_config(ini, &c);
        assert_eq!(out, "# c\nMods=\\A;\\B\nMap=Town;Muldraugh, KY\nWorkshopItems=1;2\nOther=1\n");
        let back = read_config(&out);
        assert_eq!(back.mods, vec!["A", "B"]);
        assert_eq!(back.workshop_items, vec!["1", "2"]);
        assert_eq!(back.maps, vec!["Town", VANILLA_MAP]);
    }

    #[test]
    fn maps_merge() {
        let known: HashSet<String> = ["Old".to_string(), "Town".to_string()].into();
        let m = merge_maps(&["Old".into(), "Custom".into(), VANILLA_MAP.into()], &["Town".into()], &known);
        assert_eq!(m, vec!["Town", "Custom", VANILLA_MAP]);
    }

    #[test]
    fn local_scan() {
        let d = std::env::temp_dir().join(format!("pzws-{}", std::process::id()));
        let _ = fs::remove_dir_all(&d);
        let m = d.join("content/108600/111/mods/Cool");
        fs::create_dir_all(m.join("42.0")).unwrap();
        fs::create_dir_all(m.join("common/media/maps/CoolTown")).unwrap();
        fs::write(m.join("mod.info"), "name=Cool old\nid=CoolOld\n").unwrap();
        fs::write(m.join("42.0/mod.info"), "name=Cool\nid=Cool42\n").unwrap();
        fs::write(d.join("appworkshop_108600.acf"), "\"WorkshopItemsInstalled\"\n{\n\"111\"\n{\n\"size\"\t\t\"10\"\n\"timeupdated\"\t\t\"1700000000\"\n}\n}").unwrap();
        let l = scan_local(&d);
        let it = &l["111"];
        assert_eq!(it.mods[0].id, "Cool42");
        assert_eq!(it.maps, vec!["CoolTown"]);
        assert_eq!(it.time_updated, Some(1700000000));
        let _ = fs::remove_dir_all(&d);
    }
}
