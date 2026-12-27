#[macro_use]
mod i18n;
mod auth;
mod opts;
mod rcon;
mod workshop;
mod world;

use axum::{
    extract::{ConnectInfo, Path, Request, State},
    http::{header, HeaderMap, StatusCode},
    middleware::{self, Next},
    response::{
        sse::{Event, KeepAlive, Sse},
        Html, IntoResponse, Redirect, Response,
    },
    routing::{get, post},
    Form, Json, Router,
};
use chrono::{DateTime, Local, NaiveDate, NaiveTime, TimeZone, Utc};
use chrono_tz::Tz;
use futures::stream::{self, Stream};
use rand::RngCore;
use serde::{Deserialize, Serialize};
use serde_json::{json, Value};
use std::{
    collections::HashMap,
    convert::Infallible,
    io::{Read, Seek, SeekFrom},
    net::{IpAddr, SocketAddr},
    path::{Path as FsPath, PathBuf},
    sync::{Arc, Mutex},
    time::{Duration, Instant, SystemTime},
};
use tokio::task::AbortHandle;

use opts::File as OptFile;
use rcon::{q, Rcon};

// ============================================================ estado

struct Cfg {
    name: String,
    zdir: PathBuf,
    tz: Tz,
}

#[derive(Serialize, Deserialize, Clone)]
struct Schedule {
    times: Vec<String>,
    warn_minutes: u32,
}

#[derive(Serialize, Clone)]
struct Pending {
    kind: String,
    at: DateTime<Utc>,
    msg: String,
}

#[derive(Serialize, Clone, Default)]
struct Status {
    state: String, // online | starting | stopped | offline | error
    phase: String,
    /// Linha do log que explica a última falha ao carregar o mundo.
    #[serde(skip_serializing_if = "Option::is_none")]
    crash: Option<String>,
    version: Option<String>,
    players: Vec<String>,
    online_since: Option<DateTime<Utc>>,
}

struct App {
    cfg: Cfg,
    rcon: Rcon,
    sessions: Mutex<HashMap<String, Instant>>,
    fails: Mutex<HashMap<IpAddr, (u32, Instant)>>,
    pending: Mutex<Option<(Pending, AbortHandle)>>,
    status: Mutex<Status>,
    schedule: Mutex<Schedule>,
    fired: Mutex<HashMap<String, NaiveDate>>,
    busy: Mutex<Option<String>>,
    creds: Mutex<auth::Creds>,
    steam: workshop::Steam,
    workshop_dir: PathBuf,
    default_pass: Mutex<bool>,
}
type S = Arc<App>;

impl App {
    fn p(&self, rel: &str) -> PathBuf {
        self.cfg.zdir.join(rel)
    }
    fn panel_dir(&self) -> PathBuf {
        self.p(".panel")
    }
    fn hold(&self) -> PathBuf {
        self.panel_dir().join("hold")
    }
    fn file_path(&self, key: &str) -> Option<PathBuf> {
        let n = &self.cfg.name;
        Some(self.p(&match key {
            "ini" => format!("Server/{n}.ini"),
            "sandbox" => format!("Server/{n}_SandboxVars.lua"),
            "spawnregions" => format!("Server/{n}_spawnregions.lua"),
            "spawnpoints" => format!("Server/{n}_spawnpoints.lua"),
            _ => return None,
        }))
    }
    fn auth_path(&self) -> PathBuf {
        self.panel_dir().join("auth.json")
    }
    fn backup_dir(&self) -> PathBuf {
        self.p("Server/panel-backups")
    }
}

// ============================================================ utilidades

type ApiResult = Result<Json<Value>, (StatusCode, Json<Value>)>;

fn err(code: StatusCode, msg: impl Into<String>) -> (StatusCode, Json<Value>) {
    (code, Json(json!({ "error": msg.into() })))
}
fn bad(msg: impl Into<String>) -> (StatusCode, Json<Value>) {
    err(StatusCode::BAD_REQUEST, msg)
}
fn ioerr(e: std::io::Error) -> (StatusCode, Json<Value>) {
    err(StatusCode::INTERNAL_SERVER_ERROR, e.to_string())
}

fn token() -> String {
    let mut b = [0u8; 32];
    rand::thread_rng().fill_bytes(&mut b);
    b.iter().map(|x| format!("{x:02x}")).collect()
}

fn mtime(p: &FsPath) -> Option<DateTime<Utc>> {
    std::fs::metadata(p).ok()?.modified().ok().map(DateTime::<Utc>::from)
}

fn backup_file(app: &App, path: &FsPath) -> std::io::Result<String> {
    std::fs::create_dir_all(app.backup_dir())?;
    let name = format!(
        "{}.{}",
        path.file_name().unwrap().to_string_lossy(),
        Local::now().format("%Y%m%d-%H%M%S")
    );
    std::fs::copy(path, app.backup_dir().join(&name))?;
    Ok(name)
}

fn write_atomic(path: &FsPath, content: &str) -> std::io::Result<()> {
    let tmp = path.with_extension("panel-tmp");
    std::fs::write(&tmp, content)?;
    std::fs::rename(tmp, path)
}

fn read_head(p: &FsPath, n: usize) -> String {
    let mut buf = vec![0u8; n];
    match std::fs::File::open(p) {
        Ok(mut f) => {
            let k = f.read(&mut buf).unwrap_or(0);
            String::from_utf8_lossy(&buf[..k]).to_string()
        }
        Err(_) => String::new(),
    }
}

fn read_tail(p: &FsPath, n: u64) -> (String, u64) {
    let Ok(mut f) = std::fs::File::open(p) else { return (String::new(), 0) };
    let len = f.metadata().map(|m| m.len()).unwrap_or(0);
    let start = len.saturating_sub(n);
    let _ = f.seek(SeekFrom::Start(start));
    let mut buf = Vec::new();
    let _ = f.read_to_end(&mut buf);
    let mut s = String::from_utf8_lossy(&buf).to_string();
    if start > 0 {
        if let Some(i) = s.find('\n') {
            s = s[i + 1..].to_string();
        }
    }
    (s, len)
}

// ============================================================ status e controle

fn boot_phase(app: &App) -> (String, bool) {
    let boot = app.panel_dir().join("boot.log");
    let (tail, _) = read_tail(&boot, 4000);
    let console = app.p("server-console.txt");
    let fresh = |p: &FsPath| {
        std::fs::metadata(p)
            .and_then(|m| m.modified())
            .map(|t| SystemTime::now().duration_since(t).unwrap_or_default() < Duration::from_secs(900))
            .unwrap_or(false)
    };
    let alive = fresh(&boot) || fresh(&console);
    let last = tail.lines().rev().find(|l| !l.trim().is_empty()).unwrap_or("");
    let pct = || {
        last.split("progress: ").nth(1).and_then(|s| s.split_whitespace().next()).map(|s| format!(" {s}%")).unwrap_or_default()
    };
    let phase = if tail.contains(">> Iniciando servidor") {
        tr!("Carregando o mundo…").to_string()
    } else if last.contains("verifying") {
        format!("{}{}", tr!("Verificando arquivos do jogo"), pct())
    } else if last.contains("downloading") {
        format!("{}{}", tr!("Baixando atualização"), pct())
    } else if tail.contains(">> Instalando") || tail.contains("Steam") {
        tr!("Atualizando o jogo…").to_string()
    } else {
        tr!("Preparando…").to_string()
    };
    (phase, alive)
}

fn game_version(app: &App) -> Option<String> {
    let head = read_head(&app.p("server-console.txt"), 200_000);
    head.split("version=").nth(1).and_then(|s| s.split_whitespace().next()).map(|s| s.to_string())
}

async fn status_loop(app: S) {
    loop {
        let res = app.rcon.exec_timeout("players", Duration::from_secs(3)).await;
        let mut st = Status::default();
        match res {
            Ok(out) => {
                let _ = std::fs::remove_file(app.panel_dir().join("last-crash"));
                st.state = "online".into();
                st.players = out.lines().filter_map(|l| l.strip_prefix('-')).map(|s| s.trim().to_string()).collect();
                st.version = game_version(&app);
                let prev = app.status.lock().unwrap().clone();
                st.online_since = if prev.state == "online" { prev.online_since } else { Some(Utc::now()) };
            }
            Err(_) => {
                if let Some(b) = app.busy.lock().unwrap().clone() {
                    st.state = "stopped".into();
                    st.phase = b;
                } else if app.hold().exists() {
                    st.state = "stopped".into();
                    st.phase = tr!("Parado pelo painel").into();
                } else if let Ok(c) = std::fs::read_to_string(app.panel_dir().join("last-crash")) {
                    st.state = "error".into();
                    st.phase = tr!("O mundo não carregou. Causa mais comum: um mod incompatível. Desative o último mod adicionado; o servidor tenta de novo sozinho.").into();
                    st.crash = c.lines().nth(1).map(|l| l.trim().to_string());
                } else {
                    let (phase, alive) = boot_phase(&app);
                    if alive {
                        st.state = "starting".into();
                        st.phase = phase;
                    } else {
                        st.state = "offline".into();
                        st.phase = tr!("Sem resposta. O container pode estar parado (docker compose start pz).").into();
                    }
                }
            }
        }
        *app.status.lock().unwrap() = st;
        tokio::time::sleep(Duration::from_secs(4)).await;
    }
}

fn steps(minutes: u32) -> Vec<u32> {
    let mut v: Vec<u32> = [minutes, 15, 10, 5, 1].into_iter().filter(|m| *m <= minutes && *m > 0).collect();
    v.sort_unstable_by(|a, b| b.cmp(a));
    v.dedup();
    v
}

async fn run_action(app: S, kind: String, minutes: u32) {
    let gl = game_lang();
    let st = steps(minutes);
    for (i, m) in st.iter().enumerate() {
        set_pending_msg(&app, if kind == "stop" { tr!("Desligamento em {0} min", m) } else { tr!("Reinício em {0} min", m) });
        let warn = if kind == "stop" {
            i18n::tr_in(&gl, "Servidor desligando em {0} minuto(s)!", &[m.to_string()])
        } else {
            i18n::tr_in(&gl, "Servidor reiniciando em {0} minuto(s)!", &[m.to_string()])
        };
        let _ = app.rcon.exec(&format!("servermsg \"{}\"", q(&warn))).await;
        let next = st.get(i + 1).copied().unwrap_or(0);
        tokio::time::sleep(Duration::from_secs(((m - next) * 60) as u64)).await;
    }
    set_pending_msg(&app, tr!("Salvando e encerrando…").into());
    if kind == "stop" {
        let _ = std::fs::create_dir_all(app.panel_dir());
        let _ = std::fs::write(app.hold(), b"");
    }
    let now = if kind == "stop" { i18n::tr_in(&gl, "Servidor desligando agora...", &[]) } else { i18n::tr_in(&gl, "Servidor reiniciando agora...", &[]) };
    let _ = app.rcon.exec(&format!("servermsg \"{}\"", q(&now))).await;
    let _ = app.rcon.exec_timeout("save", Duration::from_secs(60)).await;
    tokio::time::sleep(Duration::from_secs(5)).await;
    let _ = app.rcon.exec("quit").await;
    tokio::time::sleep(Duration::from_secs(3)).await;
    *app.pending.lock().unwrap() = None;
}

/// Idioma das mensagens enviadas aos jogadores no chat do jogo (GAME_LANG: pt, en ou es).
fn game_lang() -> String {
    match std::env::var("GAME_LANG").unwrap_or_default().to_lowercase().as_str() {
        l @ ("pt" | "en" | "es") => l.to_string(),
        _ => "en".to_string(),
    }
}

fn set_pending_msg(app: &App, msg: String) {
    if let Some((p, _)) = app.pending.lock().unwrap().as_mut() {
        p.msg = msg;
    }
}

fn schedule_action(app: &S, kind: &str, minutes: u32) -> Result<(), String> {
    let mut g = app.pending.lock().unwrap();
    if g.is_some() {
        return Err(tr!("Já existe uma ação agendada. Cancele-a primeiro.").into());
    }
    let task = tokio::spawn(run_action(app.clone(), kind.to_string(), minutes));
    let p = Pending {
        kind: kind.into(),
        at: Utc::now() + chrono::Duration::minutes(minutes as i64),
        msg: tr!("Agendado").into(),
    };
    *g = Some((p, task.abort_handle()));
    Ok(())
}

fn next_restart(app: &App) -> Option<DateTime<Utc>> {
    let sch = app.schedule.lock().unwrap().clone();
    let now = Utc::now().with_timezone(&app.cfg.tz);
    let mut best: Option<DateTime<Utc>> = None;
    for t in &sch.times {
        let Ok(nt) = NaiveTime::parse_from_str(t, "%H:%M") else { continue };
        for add in 0..2 {
            let d = now.date_naive() + chrono::Duration::days(add);
            if let Some(dt) = app.cfg.tz.from_local_datetime(&d.and_time(nt)).single() {
                if dt > now {
                    let u = dt.with_timezone(&Utc);
                    if best.map(|b| u < b).unwrap_or(true) {
                        best = Some(u);
                    }
                    break;
                }
            }
        }
    }
    best
}

async fn scheduler_loop(app: S) {
    loop {
        tokio::time::sleep(Duration::from_secs(15)).await;
        let sch = app.schedule.lock().unwrap().clone();
        let now = Utc::now().with_timezone(&app.cfg.tz);
        for t in &sch.times {
            let Ok(nt) = NaiveTime::parse_from_str(t, "%H:%M") else { continue };
            let Some(target) = app.cfg.tz.from_local_datetime(&now.date_naive().and_time(nt)).single() else { continue };
            let warn_at = target - chrono::Duration::minutes(sch.warn_minutes as i64);
            let in_window = now >= warn_at && now < warn_at + chrono::Duration::minutes(2);
            let already = app.fired.lock().unwrap().get(t) == Some(&now.date_naive());
            if in_window && !already {
                app.fired.lock().unwrap().insert(t.clone(), now.date_naive());
                let online = app.status.lock().unwrap().state == "online";
                if online {
                    let _ = schedule_action(&app, "restart", sch.warn_minutes);
                }
            }
        }
    }
}

// ============================================================ autenticação

fn session_of(headers: &HeaderMap) -> Option<String> {
    headers
        .get_all(header::COOKIE)
        .iter()
        .filter_map(|v| v.to_str().ok())
        .flat_map(|v| v.split(';'))
        .filter_map(|c| c.trim().strip_prefix("pzsess="))
        .map(|s| s.to_string())
        .next()
}

fn authed(app: &App, headers: &HeaderMap) -> bool {
    let Some(t) = session_of(headers) else { return false };
    let mut s = app.sessions.lock().unwrap();
    match s.get(&t) {
        Some(exp) if *exp > Instant::now() => true,
        Some(_) => {
            s.remove(&t);
            false
        }
        None => false,
    }
}

async fn auth_mw(State(app): State<S>, req: Request, next: Next) -> Response {
    let path = req.uri().path().to_string();
    let open = path == "/login" || path == "/favicon.ico" || path.starts_with("/static/");
    if open {
        return next.run(req).await;
    }
    if !authed(&app, req.headers()) {
        return if path.starts_with("/api/") {
            err(StatusCode::UNAUTHORIZED, tr!("sessão expirada")).into_response()
        } else {
            Redirect::to("/login").into_response()
        };
    }
    // primeiro acesso: só a tela de troca de senha fica liberada
    let must_change = app.creds.lock().unwrap().must_change;
    if must_change && !(path == "/setup" || path == "/logout" || path.starts_with("/api/account/")) {
        return if path.starts_with("/api/") {
            (StatusCode::FORBIDDEN, Json(json!({ "error": tr!("Defina a senha do painel primeiro."), "must_change": true }))).into_response()
        } else {
            Redirect::to("/setup").into_response()
        };
    }
    // CSRF: toda escrita precisa do cabeçalho customizado (navegadores não o enviam cross-site sem CORS)
    if req.method() != axum::http::Method::GET && req.headers().get("x-pz").is_none() {
        return err(StatusCode::FORBIDDEN, tr!("requisição inválida")).into_response();
    }
    next.run(req).await
}

#[derive(Deserialize)]
struct LoginForm {
    u: String,
    p: String,
}

async fn login_page() -> Html<&'static str> {
    Html(include_str!("../static/login.html"))
}

async fn login(State(app): State<S>, ConnectInfo(addr): ConnectInfo<SocketAddr>, Form(f): Form<LoginForm>) -> Response {
    let ip = addr.ip();
    {
        let fails = app.fails.lock().unwrap();
        if let Some((n, t)) = fails.get(&ip) {
            if *n >= 5 && t.elapsed() < Duration::from_secs(600) {
                return Redirect::to("/login?e=bloqueado").into_response();
            }
        }
    }
    let creds = app.creds.lock().unwrap().clone();
    let ok = tokio::task::spawn_blocking(move || creds.verify(f.u.trim(), &f.p)).await.unwrap_or(false);
    if ok {
        app.fails.lock().unwrap().remove(&ip);
        let t = token();
        app.sessions.lock().unwrap().insert(t.clone(), Instant::now() + Duration::from_secs(7 * 86400));
        let cookie = format!("pzsess={t}; HttpOnly; SameSite=Strict; Path=/; Max-Age=604800");
        return ([(header::SET_COOKIE, cookie)], Redirect::to("/")).into_response();
    }
    {
        let mut fails = app.fails.lock().unwrap();
        let e = fails.entry(ip).or_insert((0, Instant::now()));
        if e.1.elapsed() > Duration::from_secs(600) {
            *e = (0, Instant::now());
        }
        e.0 += 1;
        e.1 = Instant::now();
    }
    tokio::time::sleep(Duration::from_millis(800)).await;
    Redirect::to("/login?e=1").into_response()
}

async fn logout(State(app): State<S>, headers: HeaderMap) -> Response {
    if let Some(t) = session_of(&headers) {
        app.sessions.lock().unwrap().remove(&t);
    }
    ([(header::SET_COOKIE, "pzsess=; HttpOnly; SameSite=Strict; Path=/; Max-Age=0".to_string())], Redirect::to("/login")).into_response()
}

async fn setup_page(State(app): State<S>) -> Response {
    if !app.creds.lock().unwrap().must_change {
        return Redirect::to("/").into_response();
    }
    Html(include_str!("../static/setup.html")).into_response()
}

async fn api_me(State(app): State<S>) -> Json<Value> {
    let c = app.creds.lock().unwrap().clone();
    Json(json!({ "user": c.user, "must_change": c.must_change, "default_pass": *app.default_pass.lock().unwrap() }))
}

#[derive(Deserialize)]
struct AccountReq {
    /// "change" (trocar) ou "keep" (manter admin/admin — só no primeiro acesso)
    #[serde(default)]
    action: String,
    #[serde(default)]
    current: String,
    #[serde(default)]
    user: String,
    #[serde(default)]
    password: String,
    #[serde(default)]
    confirm: String,
    #[serde(default)]
    ack: bool,
}

async fn api_account(State(app): State<S>, headers: HeaderMap, Json(r): Json<AccountReq>) -> ApiResult {
    let mut c = app.creds.lock().unwrap().clone();
    let first = c.must_change;
    if r.action == "keep" {
        if !first {
            return Err(bad(tr!("Opção disponível só no primeiro acesso.")));
        }
        if !r.ack {
            return Err(bad(tr!("Marque a confirmação de que entende o risco.")));
        }
        c.must_change = false;
        c.default_kept = true;
        c.save(&app.auth_path()).map_err(ioerr)?;
        *app.creds.lock().unwrap() = c;
        return Ok(Json(json!({ "msg": tr!("Senha padrão mantida. Você pode trocá-la quando quiser em “Alterar senha”.") })));
    }
    // fora do primeiro acesso, exige a senha atual
    if !first {
        let (cc, cur) = (c.clone(), r.current.clone());
        if !tokio::task::spawn_blocking(move || auth::check(&cc.hash, &cur)).await.unwrap_or(false) {
            tokio::time::sleep(Duration::from_millis(800)).await;
            return Err(bad(tr!("Senha atual incorreta.")));
        }
    }
    let user = if r.user.trim().is_empty() { c.user.clone() } else { r.user.trim().to_string() };
    auth::validate(&user, &r.password, &r.confirm).map_err(bad)?;
    let pw = r.password.clone();
    c.hash = tokio::task::spawn_blocking(move || auth::hash(&pw)).await.map_err(|_| bad(tr!("falha interna")))?;
    c.user = user;
    c.must_change = false;
    c.default_kept = false;
    c.save(&app.auth_path()).map_err(ioerr)?;
    *app.creds.lock().unwrap() = c;
    *app.default_pass.lock().unwrap() = false;
    // encerra as outras sessões
    let me = session_of(&headers);
    app.sessions.lock().unwrap().retain(|k, _| Some(k) == me.as_ref());
    Ok(Json(json!({ "msg": tr!("Senha alterada. Outras sessões abertas foram encerradas.") })))
}

// ============================================================ API: status / servidor

async fn api_status(State(app): State<S>) -> Json<Value> {
    let st = app.status.lock().unwrap().clone();
    let pending = app.pending.lock().unwrap().as_ref().map(|(p, _)| p.clone());
    let since = st.online_since;
    let restart_needed = since
        .map(|s| ["ini", "sandbox", "spawnregions"].iter().filter_map(|k| app.file_path(k)).filter_map(|p| mtime(&p)).any(|m| m > s + chrono::Duration::seconds(5)))
        .unwrap_or(false);
    Json(json!({
        "name": app.cfg.name,
        "version": env!("CARGO_PKG_VERSION"),
        "status": st,
        "pending": pending,
        "restart_needed": restart_needed && st.state == "online",
        "next_restart": next_restart(&app),
        "tz": app.cfg.tz.name(),
        "default_pass": *app.default_pass.lock().unwrap(),
    }))
}

#[derive(Deserialize)]
struct MinutesReq {
    #[serde(default)]
    minutes: u32,
}

async fn api_server(State(app): State<S>, Path(action): Path<String>, Json(body): Json<MinutesReq>) -> ApiResult {
    let minutes = body.minutes.min(60);
    let state = app.status.lock().unwrap().state.clone();
    match action.as_str() {
        "start" => {
            if let Some(b) = app.busy.lock().unwrap().clone() {
                return Err(bad(tr!("Aguarde: {0}", b)));
            }
            let _ = std::fs::remove_file(app.hold());
            Ok(Json(json!({ "msg": tr!("Iniciando o servidor. Leva cerca de 2 minutos.") })))
        }
        "stop" | "restart" => {
            if state != "online" {
                if action == "stop" {
                    std::fs::create_dir_all(app.panel_dir()).map_err(ioerr)?;
                    std::fs::write(app.hold(), b"").map_err(ioerr)?;
                    return Ok(Json(json!({ "msg": tr!("Servidor marcado como parado.") })));
                }
                return Err(bad(tr!("O servidor não está online.")));
            }
            schedule_action(&app, &action, minutes).map_err(bad)?;
            let msg = match (action == "stop", minutes == 0) {
                (true, true) => tr!("Desligamento em andamento…").to_string(),
                (false, true) => tr!("Reinício em andamento…").to_string(),
                (true, false) => tr!("Desligamento agendado para daqui a {0} min.", minutes),
                (false, false) => tr!("Reinício agendado para daqui a {0} min.", minutes),
            };
            Ok(Json(json!({ "msg": msg })))
        }
        "cancel" => {
            let taken = app.pending.lock().unwrap().take();
            match taken {
                Some((p, h)) => {
                    h.abort();
                    let _ = app.rcon.exec(&format!("servermsg \"{}\"", q(&i18n::tr_in(&game_lang(), "Reinício/desligamento cancelado.", &[])))).await;
                    Ok(Json(json!({ "msg": if p.kind == "stop" { tr!("Desligamento cancelado.") } else { tr!("Reinício cancelado.") } })))
                }
                None => Err(bad(tr!("Nada agendado."))),
            }
        }
        "save" => app.rcon.exec_timeout("save", Duration::from_secs(60)).await.map(|o| Json(json!({ "msg": o }))).map_err(bad),
        "reload" => app.rcon.exec("reloadoptions").await.map(|o| Json(json!({ "msg": o }))).map_err(bad),
        _ => Err(bad(tr!("ação desconhecida"))),
    }
}

#[derive(Deserialize)]
struct TextReq {
    text: String,
}

async fn api_broadcast(State(app): State<S>, Json(r): Json<TextReq>) -> ApiResult {
    let t = q(&r.text);
    if t.is_empty() {
        return Err(bad("Mensagem vazia"));
    }
    app.rcon.exec(&format!("servermsg \"{t}\"")).await.map(|o| Json(json!({ "msg": o }))).map_err(bad)
}

// ============================================================ API: jogadores

#[derive(Serialize)]
struct Account {
    username: String,
    role: String,
    last_connection: Option<String>,
    steamid: Option<String>,
}

fn read_accounts(db: PathBuf) -> Result<(Vec<Account>, Vec<Value>), String> {
    use rusqlite::{Connection, OpenFlags};
    let c = Connection::open_with_flags(&db, OpenFlags::SQLITE_OPEN_READ_ONLY).map_err(|e| e.to_string())?;
    c.busy_timeout(Duration::from_secs(3)).ok();
    let mut st = c
        .prepare("SELECT w.username, COALESCE(r.name, CAST(w.role AS TEXT)), w.lastConnection, w.steamid FROM whitelist w LEFT JOIN role r ON r.id = w.role ORDER BY w.lastConnection DESC")
        .map_err(|e| e.to_string())?;
    let accounts = st
        .query_map([], |r| Ok(Account { username: r.get(0)?, role: r.get(1)?, last_connection: r.get(2)?, steamid: r.get(3)? }))
        .map_err(|e| e.to_string())?
        .filter_map(|r| r.ok())
        .collect();
    let mut bans = Vec::new();
    if let Ok(mut s) = c.prepare("SELECT username, ip, reason FROM bannedip") {
        if let Ok(rows) = s.query_map([], |r| Ok(json!({"username": r.get::<_, Option<String>>(0)?, "ip": r.get::<_, String>(1)?, "reason": r.get::<_, Option<String>>(2)?}))) {
            bans.extend(rows.filter_map(|r| r.ok()));
        }
    }
    if let Ok(mut s) = c.prepare("SELECT steamid, reason FROM bannedid") {
        if let Ok(rows) = s.query_map([], |r| Ok(json!({"steamid": r.get::<_, String>(0)?, "reason": r.get::<_, Option<String>>(1)?}))) {
            bans.extend(rows.filter_map(|r| r.ok()));
        }
    }
    Ok((accounts, bans))
}

async fn api_players(State(app): State<S>) -> ApiResult {
    let online = app.status.lock().unwrap().players.clone();
    let db = app.p(&format!("db/{}.db", app.cfg.name));
    let (accounts, bans) = tokio::task::spawn_blocking(move || read_accounts(db))
        .await
        .map_err(|e| bad(e.to_string()))?
        .unwrap_or_default();
    Ok(Json(json!({ "online": online, "accounts": accounts, "bans": bans })))
}

#[derive(Deserialize)]
struct PlayerAction {
    action: String,
    user: String,
    #[serde(default)]
    arg: String,
}

async fn api_player_action(State(app): State<S>, Json(r): Json<PlayerAction>) -> ApiResult {
    let u = q(&r.user);
    let a = q(&r.arg);
    if u.is_empty() {
        return Err(bad("Informe o jogador"));
    }
    let reason = |verb: &str| if a.is_empty() { format!("{verb} \"{u}\"") } else { format!("{verb} \"{u}\" -r \"{a}\"") };
    let cmd = match r.action.as_str() {
        "kick" => reason("kickuser"),
        "ban" => reason("banuser"),
        "unban" => format!("unbanuser \"{u}\""),
        "access" => {
            const LV: &[&str] = &["admin", "moderator", "overseer", "gm", "observer", "user", "none"];
            if !LV.contains(&a.as_str()) {
                return Err(bad(tr!("Nível inválido")));
            }
            format!("setaccesslevel \"{u}\" \"{a}\"")
        }
        "teleport" => {
            if a.is_empty() {
                return Err(bad("Informe o destino"));
            }
            format!("teleport \"{u}\" \"{a}\"")
        }
        "godmode" => format!("godmod \"{u}\""),
        "invisible" => format!("invisible \"{u}\""),
        "adduser" => {
            if a.len() < 3 {
                return Err(bad(tr!("Senha muito curta")));
            }
            format!("adduser \"{u}\" \"{a}\"")
        }
        _ => return Err(bad(tr!("ação desconhecida"))),
    };
    app.rcon.exec(&cmd).await.map(|o| Json(json!({ "msg": if o.trim().is_empty() { "Feito.".to_string() } else { o } }))).map_err(bad)
}

// ============================================================ API: console

async fn api_console_stream(State(app): State<S>) -> Sse<impl Stream<Item = Result<Event, Infallible>>> {
    let path = app.p("server-console.txt");
    let (init, len) = read_tail(&path, 120_000);
    let lines: Vec<&str> = init.lines().collect();
    let start = lines.len().saturating_sub(500);
    let first = lines[start..].join("\n");
    let st = stream::unfold((path, len, Some(first)), |(path, pos, first)| async move {
        if let Some(f) = first {
            return Some((Ok(Event::default().event("init").data(f)), (path, pos, None)));
        }
        loop {
            tokio::time::sleep(Duration::from_millis(1000)).await;
            let len = std::fs::metadata(&path).map(|m| m.len()).unwrap_or(0);
            if len < pos {
                return Some((Ok(Event::default().event("reset").data("")), (path, 0, None)));
            }
            if len > pos {
                let mut buf = Vec::new();
                if let Ok(mut f) = std::fs::File::open(&path) {
                    let _ = f.seek(SeekFrom::Start(pos));
                    let _ = f.take(len - pos).read_to_end(&mut buf);
                }
                // só envia linhas completas
                let cut = buf.iter().rposition(|b| *b == b'\n').map(|i| i + 1).unwrap_or(0);
                if cut == 0 {
                    continue;
                }
                let s = String::from_utf8_lossy(&buf[..cut]).trim_end().to_string();
                return Some((Ok(Event::default().event("lines").data(s)), (path, pos + cut as u64, None)));
            }
        }
    });
    Sse::new(st).keep_alive(KeepAlive::default())
}

#[derive(Deserialize)]
struct CmdReq {
    cmd: String,
}

async fn api_console_cmd(State(app): State<S>, Json(r): Json<CmdReq>) -> ApiResult {
    let cmd = r.cmd.replace(['\r', '\n'], " ");
    let cmd = cmd.trim();
    if cmd.is_empty() {
        return Err(bad("Comando vazio"));
    }
    if cmd == "quit" {
        return Err(bad(tr!("Use os botões Reiniciar/Parar para desligar com segurança.")));
    }
    app.rcon.exec_timeout(cmd, Duration::from_secs(30)).await.map(|o| Json(json!({ "msg": o }))).map_err(bad)
}

// ============================================================ API: opções

fn which(file: &str) -> Result<(OptFile, &'static str), (StatusCode, Json<Value>)> {
    match file {
        "ini" => Ok((OptFile::Ini, "ini")),
        "sandbox" => Ok((OptFile::Sandbox, "sandbox")),
        _ => Err(err(StatusCode::NOT_FOUND, tr!("arquivo desconhecido"))),
    }
}

async fn api_options(State(app): State<S>, Path(file): Path<String>) -> ApiResult {
    let (kind, key) = which(&file)?;
    let path = app.file_path(key).unwrap();
    let text = std::fs::read_to_string(&path).map_err(ioerr)?;
    let options = match kind {
        OptFile::Ini => opts::parse_ini(&text),
        OptFile::Sandbox => opts::parse_sandbox(&text),
    };
    Ok(Json(json!({ "options": options, "categories": opts::categories(kind), "mtime": mtime(&path) })))
}

#[derive(Deserialize)]
struct ChangesReq {
    changes: HashMap<String, String>,
    #[serde(default)]
    mtime: Option<DateTime<Utc>>,
}

async fn api_options_save(State(app): State<S>, Path(file): Path<String>, Json(r): Json<ChangesReq>) -> ApiResult {
    let (kind, key) = which(&file)?;
    if r.changes.is_empty() {
        return Err(bad(tr!("Nenhuma alteração")));
    }
    let path = app.file_path(key).unwrap();
    if let (Some(client), Some(disk)) = (r.mtime, mtime(&path)) {
        if (disk - client).num_milliseconds().abs() > 1000 {
            return Err(err(StatusCode::CONFLICT, tr!("O arquivo foi alterado por outra pessoa ou pelo jogo. Recarregue a página para ver a versão atual.")));
        }
    }
    let text = std::fs::read_to_string(&path).map_err(ioerr)?;
    let new = opts::apply(kind, &text, &r.changes).map_err(bad)?;
    let bk = backup_file(&app, &path).map_err(ioerr)?;
    write_atomic(&path, &new).map_err(ioerr)?;
    Ok(Json(json!({ "msg": tr!("{0} alteração(ões) salvas.", r.changes.len()), "backup": bk, "mtime": mtime(&path) })))
}

// ============================================================ API: spawn

async fn api_spawn(State(app): State<S>) -> ApiResult {
    let text = std::fs::read_to_string(app.file_path("spawnregions").unwrap()).map_err(ioerr)?;
    Ok(Json(json!({ "regions": opts::parse_spawns(&text) })))
}

#[derive(Deserialize)]
struct SpawnReq {
    enabled: Vec<String>,
}

async fn api_spawn_save(State(app): State<S>, Json(r): Json<SpawnReq>) -> ApiResult {
    let path = app.file_path("spawnregions").unwrap();
    let text = std::fs::read_to_string(&path).map_err(ioerr)?;
    let new = opts::apply_spawns(&text, &r.enabled).map_err(bad)?;
    backup_file(&app, &path).map_err(ioerr)?;
    write_atomic(&path, &new).map_err(ioerr)?;
    Ok(Json(json!({ "msg": "Cidades de nascimento salvas." })))
}

// ============================================================ API: agendamento

fn schedule_path(app: &App) -> PathBuf {
    app.panel_dir().join("schedule.json")
}

async fn api_schedule(State(app): State<S>) -> Json<Value> {
    let s = app.schedule.lock().unwrap().clone();
    Json(json!({ "schedule": s, "next": next_restart(&app), "tz": app.cfg.tz.name() }))
}

async fn api_schedule_save(State(app): State<S>, Json(mut s): Json<Schedule>) -> ApiResult {
    for t in &s.times {
        NaiveTime::parse_from_str(t, "%H:%M").map_err(|_| bad(tr!("Horário inválido: {0}", t)))?;
    }
    s.times.sort();
    s.times.dedup();
    s.warn_minutes = s.warn_minutes.clamp(0, 30);
    std::fs::create_dir_all(app.panel_dir()).map_err(ioerr)?;
    std::fs::write(schedule_path(&app), serde_json::to_vec_pretty(&s).unwrap()).map_err(ioerr)?;
    *app.schedule.lock().unwrap() = s;
    Ok(Json(json!({ "msg": tr!("Agendamento salvo."), "next": next_restart(&app) })))
}

// ============================================================ API: backups e arquivos

fn list_dir(dir: &FsPath, base: &str) -> Vec<Value> {
    let mut v: Vec<Value> = std::fs::read_dir(dir)
        .into_iter()
        .flatten()
        .flatten()
        .filter_map(|e| {
            let m = e.metadata().ok()?;
            let size = if m.is_dir() { world::dir_size(&e.path()) } else { m.len() };
            Some(json!({
                "name": e.file_name().to_string_lossy(),
                "group": base,
                "size": size,
                "mtime": m.modified().ok().map(DateTime::<Utc>::from),
            }))
        })
        .collect();
    v.sort_by(|a, b| b["mtime"].as_str().cmp(&a["mtime"].as_str()));
    v
}

async fn api_backups(State(app): State<S>) -> Json<Value> {
    let a = app.clone();
    let res = tokio::task::spawn_blocking(move || {
        json!({ "config": list_dir(&a.backup_dir(), "Configuração") })
    })
    .await
    .unwrap_or_else(|_| json!({}));
    Json(res)
}

fn safe_name(n: &str) -> bool {
    !n.is_empty() && !n.contains('/') && !n.contains("..") && !n.starts_with('.')
}

async fn api_config_backup(State(app): State<S>, Path(name): Path<String>) -> ApiResult {
    if !safe_name(&name) {
        return Err(bad(tr!("nome inválido")));
    }
    let text = std::fs::read_to_string(app.backup_dir().join(&name)).map_err(ioerr)?;
    Ok(Json(json!({ "content": text })))
}

async fn api_config_restore(State(app): State<S>, Path(name): Path<String>) -> ApiResult {
    if !safe_name(&name) {
        return Err(bad(tr!("nome inválido")));
    }
    let n = &app.cfg.name;
    let target = [
        (format!("{n}.ini."), "ini"),
        (format!("{n}_SandboxVars.lua."), "sandbox"),
        (format!("{n}_spawnregions.lua."), "spawnregions"),
        (format!("{n}_spawnpoints.lua."), "spawnpoints"),
    ]
    .into_iter()
    .find(|(p, _)| name.starts_with(p.as_str()))
    .map(|(_, k)| k)
    .ok_or_else(|| bad(tr!("backup não corresponde a um arquivo conhecido")))?;
    let path = app.file_path(target).unwrap();
    let content = std::fs::read_to_string(app.backup_dir().join(&name)).map_err(ioerr)?;
    let bk = backup_file(&app, &path).map_err(ioerr)?;
    write_atomic(&path, &content).map_err(ioerr)?;
    Ok(Json(json!({ "msg": tr!("Restaurado. A versão anterior foi guardada como {0}.", bk) })))
}

async fn api_file(State(app): State<S>, Path(key): Path<String>) -> ApiResult {
    let path = app.file_path(&key).ok_or_else(|| err(StatusCode::NOT_FOUND, tr!("arquivo desconhecido")))?;
    let text = std::fs::read_to_string(&path).map_err(ioerr)?;
    Ok(Json(json!({ "content": text, "path": path.strip_prefix(&app.cfg.zdir).unwrap_or(&path).to_string_lossy(), "mtime": mtime(&path) })))
}

#[derive(Deserialize)]
struct FileReq {
    content: String,
}

async fn api_file_save(State(app): State<S>, Path(key): Path<String>, Json(r): Json<FileReq>) -> ApiResult {
    let path = app.file_path(&key).ok_or_else(|| err(StatusCode::NOT_FOUND, tr!("arquivo desconhecido")))?;
    let content = r.content.replace("\r\n", "\n");
    let bk = backup_file(&app, &path).map_err(ioerr)?;
    write_atomic(&path, &content).map_err(ioerr)?;
    Ok(Json(json!({ "msg": tr!("Arquivo salvo (backup: {0}).", bk), "mtime": mtime(&path) })))
}

// ============================================================ API: mods da Oficina da Steam

fn mods_meta_path(app: &App) -> PathBuf {
    app.panel_dir().join("mods.json")
}

fn union(a: impl IntoIterator<Item = String>, b: impl IntoIterator<Item = String>) -> Vec<String> {
    let mut v: Vec<String> = vec![];
    for x in a.into_iter().chain(b) {
        if !v.contains(&x) {
            v.push(x);
        }
    }
    v
}

async fn api_mods(State(app): State<S>) -> ApiResult {
    let ini_path = app.file_path("ini").unwrap();
    let ini = std::fs::read_to_string(&ini_path).map_err(ioerr)?;
    let cfg = workshop::read_config(&ini);
    let meta = workshop::load_meta(&mods_meta_path(&app));
    let wdir = app.workshop_dir.clone();
    let local = tokio::task::spawn_blocking(move || workshop::scan_local(&wdir)).await.unwrap_or_default();
    // dados atuais da Steam (cache de 10 min); sem internet, usa o que foi guardado
    let fresh: HashMap<String, workshop::Item> = app
        .steam
        .details(&cfg.workshop_items)
        .await
        .unwrap_or_default()
        .into_iter()
        .filter(|i| i.error.is_none())
        .map(|i| (i.id.clone(), i))
        .collect();
    let items: Vec<Value> = cfg
        .workshop_items
        .iter()
        .map(|id| {
            let m = fresh.get(id).or_else(|| meta.get(id));
            let saved = meta.get(id);
            let l = local.get(id);
            let ids = union(
                saved.map(|s| s.mod_ids.clone()).unwrap_or_default().into_iter().chain(m.map(|m| m.mod_ids.clone()).unwrap_or_default()),
                l.map(|l| l.mods.iter().map(|x| x.id.clone()).collect::<Vec<_>>()).unwrap_or_default(),
            );
            let maps = union(
                saved.map(|s| s.maps.clone()).unwrap_or_default().into_iter().chain(m.map(|m| m.maps.clone()).unwrap_or_default()),
                l.map(|l| l.maps.clone()).unwrap_or_default(),
            );
            let enabled_mods: Vec<&String> = ids.iter().filter(|x| cfg.mods.contains(x)).collect();
            let enabled_maps: Vec<&String> = maps.iter().filter(|x| cfg.maps.contains(x)).collect();
            let status = match l {
                None => "pending",
                Some(l) if enabled_mods.iter().any(|x| !l.mods.iter().any(|y| &&y.id == x)) => "missing_id",
                Some(l) if m.is_some_and(|m| l.time_updated.is_some_and(|t| m.time_updated > t)) => "update",
                Some(_) if enabled_mods.is_empty() => "no_mods",
                Some(_) => "ok",
            };
            json!({
                "id": id, "meta": m, "local": l, "mod_ids": ids, "maps": maps,
                "enabled_mods": enabled_mods, "enabled_maps": enabled_maps, "status": status,
            })
        })
        .collect();
    Ok(Json(json!({
        "items": items,
        "mods": cfg.mods,
        "maps": cfg.maps,
        "search": app.steam.can_search(),
        "mtime": mtime(&ini_path),
    })))
}

#[derive(Deserialize)]
struct LookupReq {
    input: String,
}

async fn api_mods_lookup(State(app): State<S>, Json(r): Json<LookupReq>) -> ApiResult {
    let mut items = app.steam.lookup(&r.input).await.map_err(bad)?;
    // se já foi baixado, os mod.info valem mais que a descrição
    let wdir = app.workshop_dir.clone();
    let local = tokio::task::spawn_blocking(move || workshop::scan_local(&wdir)).await.unwrap_or_default();
    for it in items.iter_mut() {
        if let Some(l) = local.get(&it.id) {
            it.mod_ids = union(l.mods.iter().map(|m| m.id.clone()), it.mod_ids.clone());
            it.maps = union(l.maps.clone(), it.maps.clone());
        }
    }
    Ok(Json(json!({ "items": items })))
}

async fn api_mods_search(State(app): State<S>, axum::extract::Query(q): axum::extract::Query<HashMap<String, String>>) -> ApiResult {
    let text = q.get("q").map(|s| s.trim()).unwrap_or("");
    if text.is_empty() {
        return Err(bad(tr!("Digite um nome para buscar.")));
    }
    let items = app.steam.search(text).await.map_err(bad)?;
    Ok(Json(json!({ "items": items })))
}

#[derive(Deserialize)]
struct ModsSaveItem {
    id: String,
    #[serde(default)]
    maps: Vec<String>,
    #[serde(default)]
    meta: Option<workshop::Item>,
}

#[derive(Deserialize)]
struct ModsSave {
    items: Vec<ModsSaveItem>,
    /// Lista final de Mod IDs, na ordem de carregamento.
    order: Vec<String>,
    #[serde(default)]
    mtime: Option<DateTime<Utc>>,
}

async fn api_mods_save(State(app): State<S>, Json(r): Json<ModsSave>) -> ApiResult {
    let path = app.file_path("ini").unwrap();
    if let (Some(client), Some(disk)) = (r.mtime, mtime(&path)) {
        if (disk - client).num_milliseconds().abs() > 1000 {
            return Err(err(StatusCode::CONFLICT, tr!("O arquivo foi alterado por outra pessoa ou pelo jogo. Recarregue a página para ver a versão atual.")));
        }
    }
    // validação
    let mut seen = std::collections::HashSet::new();
    for it in &r.items {
        if it.id.is_empty() || it.id.len() > 20 || !it.id.bytes().all(|b| b.is_ascii_digit()) || !seen.insert(it.id.clone()) {
            return Err(bad(tr!("ID do Workshop inválido: {0}", it.id)));
        }
        if let Some(m) = it.maps.iter().find(|m| m.is_empty() || m.len() > 100 || m.contains([';', '\n', '\r'])) {
            return Err(bad(tr!("Pasta de mapa inválida: {0}", m)));
        }
    }
    let mut seen = std::collections::HashSet::new();
    for m in &r.order {
        if !workshop::valid_mod_id(m) || !seen.insert(m.clone()) {
            return Err(bad(tr!("Mod ID inválido: {0}", m)));
        }
    }
    let text = std::fs::read_to_string(&path).map_err(ioerr)?;
    let cur = workshop::read_config(&text);
    // mapas que pertencem a mods (atuais ou anteriores): saem do Map= se o mod for desativado
    let mut meta = workshop::load_meta(&mods_meta_path(&app));
    let wdir = app.workshop_dir.clone();
    let local = tokio::task::spawn_blocking(move || workshop::scan_local(&wdir)).await.unwrap_or_default();
    let mut known: std::collections::HashSet<String> = meta.values().flat_map(|m| m.maps.clone()).collect();
    known.extend(local.values().flat_map(|l| l.maps.clone()));
    known.extend(r.items.iter().flat_map(|i| i.maps.clone()));
    known.extend(r.items.iter().filter_map(|i| i.meta.as_ref()).flat_map(|m| m.maps.clone()));
    let enabled_maps: Vec<String> = r.items.iter().flat_map(|i| i.maps.clone()).collect();
    let new_cfg = workshop::ModConfig {
        workshop_items: r.items.iter().map(|i| i.id.clone()).collect(),
        mods: r.order.clone(),
        maps: workshop::merge_maps(&cur.maps, &enabled_maps, &known),
    };
    let new = workshop::write_config(&text, &new_cfg);
    if new == text {
        return Err(bad(tr!("Nenhuma alteração")));
    }
    let bk = backup_file(&app, &path).map_err(ioerr)?;
    write_atomic(&path, &new).map_err(ioerr)?;
    for it in r.items {
        if let Some(m) = it.meta {
            if m.id == it.id {
                meta.insert(it.id.clone(), m);
            }
        }
    }
    let _ = workshop::save_meta(&mods_meta_path(&app), &meta);
    Ok(Json(json!({ "msg": tr!("Mods salvos. Reinicie o servidor para baixar e ativar."), "backup": bk, "mtime": mtime(&path) })))
}

// ============================================================ API: mundo (restaurar, novo, cópias)

fn world_of(app: &App) -> world::World {
    world::World { zdir: app.cfg.zdir.clone(), name: app.cfg.name.clone(), tz: app.cfg.tz }
}

/// O jogo está garantidamente desligado: painel mandou parar, o container está na espera
/// (última linha do boot.log) e o console não responde.
fn game_idle(app: &App) -> bool {
    let (tail, _) = read_tail(&app.panel_dir().join("boot.log"), 2000);
    app.hold().exists()
        && tail.lines().rev().find(|l| !l.trim().is_empty()).is_some_and(|l| l.contains("Aguardando comando para iniciar"))
        && app.status.lock().unwrap().state == "stopped"
}

async fn api_world(State(app): State<S>) -> Json<Value> {
    let a = app.clone();
    let (current, sources) = tokio::task::spawn_blocking(move || {
        let w = world_of(&a);
        (w.current(), w.list())
    })
    .await
    .unwrap_or_else(|_| (json!({}), vec![]));
    Json(json!({
        "current": current,
        "sources": sources,
        "idle": game_idle(&app),
        "busy": app.busy.lock().unwrap().clone(),
    }))
}

#[derive(Deserialize)]
struct WorldReq {
    #[serde(default)]
    id: String,
    #[serde(flatten)]
    parts: world::Parts,
}

async fn api_world_action(State(app): State<S>, Path(action): Path<String>, Json(r): Json<WorldReq>) -> ApiResult {
    let label = match action.as_str() {
        "restore" => tr!("Restaurando backup…"),
        "new" => tr!("Arquivando o mundo atual…"),
        "snapshot" => tr!("Copiando o mundo…"),
        "delete" => tr!("Apagando cópia…"),
        _ => return Err(bad(tr!("ação desconhecida"))),
    };
    if action != "delete" && !game_idle(&app) {
        return Err(err(StatusCode::CONFLICT, tr!("Pare o servidor pelo painel antes (botão Parar) e espere ele aparecer como “Parado”.")));
    }
    {
        let mut b = app.busy.lock().unwrap();
        if let Some(x) = b.as_ref() {
            return Err(err(StatusCode::CONFLICT, tr!("Já existe uma operação em andamento: {0}", x)));
        }
        *b = Some(label.into());
    }
    let a = app.clone();
    let res = tokio::task::spawn_blocking(move || {
        let w = world_of(&a);
        match action.as_str() {
            "restore" => w.restore(&r.id, r.parts),
            "new" => w.new_world(),
            "snapshot" => w
                .snapshot("manual", false)
                .map_err(|e| e.to_string())
                .and_then(|s| s.map(|s| tr!("Cópia criada: “{0}”.", s)).ok_or_else(|| tr!("Não há mundo para copiar.").to_string())),
            _ => w.delete_snapshot(&r.id),
        }
    })
    .await
    .unwrap_or_else(|e| Err(tr!("falha interna: {0}", e)));
    *app.busy.lock().unwrap() = None;
    res.map(|m| Json(json!({ "msg": m }))).map_err(bad)
}

// ============================================================ estáticos

async fn index() -> Html<&'static str> {
    Html(include_str!("../static/index.html"))
}
async fn app_js() -> impl IntoResponse {
    ([(header::CONTENT_TYPE, "text/javascript; charset=utf-8"), (header::CACHE_CONTROL, "no-cache")], include_str!("../static/app.js"))
}
async fn i18n_js() -> impl IntoResponse {
    (
        [(header::CONTENT_TYPE, "text/javascript; charset=utf-8"), (header::CACHE_CONTROL, "no-cache")],
        concat!("window.I18N = ", include_str!("../static/i18n.json"), ";\n", include_str!("../static/i18n.js")),
    )
}
// Identidade visual (assets/branding): ícones e logo embutidos no binário.
const BRAND: &[(&str, &str, &[u8])] = &[
    ("favicon.ico", "image/x-icon", include_bytes!("../static/brand/favicon.ico")),
    ("pzs-icon-32.png", "image/png", include_bytes!("../static/brand/pzs-icon-32.png")),
    ("pzs-icon-128.png", "image/png", include_bytes!("../static/brand/pzs-icon-128.png")),
    ("pzs-icon-180.png", "image/png", include_bytes!("../static/brand/pzs-icon-180.png")),
    ("pzs-icon-192.png", "image/png", include_bytes!("../static/brand/pzs-icon-192.png")),
    ("pzs-icon-512.png", "image/png", include_bytes!("../static/brand/pzs-icon-512.png")),
    ("pzs-logo-512.png", "image/png", include_bytes!("../static/brand/pzs-logo-512.png")),
];
async fn brand_file(Path(name): Path<String>) -> Response {
    match BRAND.iter().find(|(n, _, _)| *n == name) {
        Some((_, ct, bytes)) => ([(header::CONTENT_TYPE, *ct), (header::CACHE_CONTROL, "max-age=604800")], *bytes).into_response(),
        None => StatusCode::NOT_FOUND.into_response(),
    }
}
async fn favicon() -> Response {
    brand_file(Path("favicon.ico".to_string())).await
}
async fn manifest() -> impl IntoResponse {
    ([(header::CONTENT_TYPE, "application/manifest+json"), (header::CACHE_CONTROL, "max-age=86400")],
     r##"{"name":"Project Zomboid Server","short_name":"PZS","start_url":"/","display":"standalone","theme_color":"#1E1C1A","background_color":"#1E1C1A","icons":[{"src":"/static/brand/pzs-icon-192.png","sizes":"192x192","type":"image/png","purpose":"any"},{"src":"/static/brand/pzs-icon-512.png","sizes":"512x512","type":"image/png","purpose":"any"}]}"##)
}
async fn app_css() -> impl IntoResponse {
    ([(header::CONTENT_TYPE, "text/css; charset=utf-8"), (header::CACHE_CONTROL, "no-cache")], include_str!("../static/app.css"))
}

// ============================================================ main

fn env(k: &str) -> String {
    std::env::var(k).unwrap_or_else(|_| panic!("variável {k} não definida"))
}

#[tokio::main]
async fn main() {
    let zdir = PathBuf::from(std::env::var("ZDIR").unwrap_or_else(|_| "/zomboid".into()));
    let tz: Tz = std::env::var("PANEL_TZ").ok().and_then(|s| s.parse().ok()).unwrap_or(chrono_tz::America::Sao_Paulo);
    let sch_path = zdir.join(".panel/schedule.json");
    let schedule = std::fs::read(&sch_path).ok().and_then(|b| serde_json::from_slice(&b).ok()).unwrap_or_else(|| Schedule {
        times: std::env::var("DAILY_RESTART").ok().filter(|s| !s.is_empty()).into_iter().collect(),
        warn_minutes: 5,
    });
    let creds = auth::Creds::load_or_init(&zdir.join(".panel/auth.json"), std::env::var("PANEL_USER").ok(), std::env::var("PANEL_PASSWORD").ok());
    let default_pass = creds.using_default();
    if default_pass {
        println!("AVISO: o painel está com a senha padrão admin / admin.");
    }
    let app: S = Arc::new(App {
        cfg: Cfg { name: env("SERVER_NAME"), zdir, tz },
        rcon: Rcon::new(
            format!("{}:{}", std::env::var("RCON_HOST").unwrap_or_else(|_| "pz".into()), std::env::var("RCON_PORT").unwrap_or_else(|_| "27015".into())),
            env("RCON_PASSWORD"),
        ),
        sessions: Mutex::new(HashMap::new()),
        fails: Mutex::new(HashMap::new()),
        pending: Mutex::new(None),
        status: Mutex::new(Status { state: "starting".into(), phase: tr!("Consultando…").into(), ..Default::default() }),
        schedule: Mutex::new(schedule),
        fired: Mutex::new(HashMap::new()),
        busy: Mutex::new(None),
        creds: Mutex::new(creds),
        steam: workshop::Steam::new(std::env::var("STEAM_API_KEY").ok()),
        workshop_dir: PathBuf::from(std::env::var("WORKSHOP_DIR").unwrap_or_else(|_| "/pzserver/steamapps/workshop".into())),
        default_pass: Mutex::new(default_pass),
    });
    tokio::spawn(status_loop(app.clone()));
    tokio::spawn(scheduler_loop(app.clone()));

    let api = Router::new()
        .route("/status", get(api_status))
        .route("/server/{action}", post(api_server))
        .route("/broadcast", post(api_broadcast))
        .route("/players", get(api_players))
        .route("/players/action", post(api_player_action))
        .route("/console/stream", get(api_console_stream))
        .route("/console/cmd", post(api_console_cmd))
        .route("/options/{file}", get(api_options).post(api_options_save))
        .route("/spawn", get(api_spawn).post(api_spawn_save))
        .route("/schedule", get(api_schedule).post(api_schedule_save))
        .route("/backups", get(api_backups))
        .route("/backups/config/{name}", get(api_config_backup))
        .route("/backups/config/{name}/restore", post(api_config_restore))
        .route("/account/me", get(api_me))
        .route("/account/password", post(api_account))
        .route("/mods", get(api_mods).post(api_mods_save))
        .route("/mods/lookup", post(api_mods_lookup))
        .route("/mods/search", get(api_mods_search))
        .route("/world", get(api_world))
        .route("/world/{action}", post(api_world_action))
        .route("/files/{key}", get(api_file).post(api_file_save));

    let router = Router::new()
        .route("/", get(index))
        .route("/login", get(login_page).post(login))
        .route("/logout", get(logout))
        .route("/setup", get(setup_page))
        .route("/static/app.js", get(app_js))
        .route("/static/app.css", get(app_css))
        .route("/static/i18n.js", get(i18n_js))
        .route("/favicon.ico", get(favicon))
        .route("/static/brand/{name}", get(brand_file))
        .route("/static/manifest.webmanifest", get(manifest))
        .nest("/api", api)
        .layer(middleware::from_fn_with_state(app.clone(), auth_mw))
        .with_state(app);

    let addr: SocketAddr = std::env::var("LISTEN").unwrap_or_else(|_| "0.0.0.0:8090".into()).parse().unwrap();
    println!("painel ouvindo em {addr}");
    let listener = tokio::net::TcpListener::bind(addr).await.unwrap();
    axum::serve(listener, router.into_make_service_with_connect_info::<SocketAddr>()).await.unwrap();
}
