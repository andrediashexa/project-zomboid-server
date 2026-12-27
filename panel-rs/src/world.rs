//! Backups de mundo: listagem, restauração, mundo novo e cópias manuais.
//!
//! Fontes de backup:
//! - `backups/startup/*.zip` e `backups/version/*.zip`: gerados pelo jogo. Contêm
//!   `Saves/Multiplayer/<nome>/…` (o mundo), `db/<nome>.db` (contas) e `Server/<nome>*` (configuração).
//! - `old-worlds/<pasta>`: cópias feitas pelo painel (ou à mão). O conteúdo do mundo fica na raiz da
//!   pasta; contas e configuração, quando houver, ficam em `_painel/db` e `_painel/Server`.
//!
//! Toda operação destrutiva guarda antes uma cópia completa do estado atual em `old-worlds/`.

use serde::{Deserialize, Serialize};
use std::{
    fs,
    io::{self, Read},
    path::{Component, Path, PathBuf},
};

pub const EXTRA: &str = "_painel";

#[derive(Serialize)]
pub struct Source {
    pub id: String,
    pub kind: &'static str, // startup | version | snapshot
    pub label: String,
    pub size: u64,
    pub mtime: Option<chrono::DateTime<chrono::Utc>>,
    pub world: bool,
    pub db: bool,
    pub config: bool,
    pub note: String,
}

#[derive(Deserialize, Default, Clone, Copy)]
pub struct Parts {
    #[serde(default)]
    pub world: bool,
    #[serde(default)]
    pub db: bool,
    #[serde(default)]
    pub config: bool,
}

pub struct World {
    pub zdir: PathBuf,
    pub name: String,
    pub tz: chrono_tz::Tz,
}

pub fn safe_name(n: &str) -> bool {
    !n.is_empty() && !n.contains('/') && !n.contains('\\') && !n.contains("..") && !n.starts_with('.')
}

/// Caminho relativo seguro (sem `..`, sem raiz), para extrair entradas de zip.
fn safe_rel(p: &str) -> Option<PathBuf> {
    let pb = PathBuf::from(p);
    if pb.components().all(|c| matches!(c, Component::Normal(_))) && pb.components().next().is_some() {
        Some(pb)
    } else {
        None
    }
}

pub fn dir_size(p: &Path) -> u64 {
    fs::read_dir(p)
        .into_iter()
        .flatten()
        .flatten()
        .map(|e| match e.metadata() {
            Ok(m) if m.is_dir() => dir_size(&e.path()),
            Ok(m) => m.len(),
            Err(_) => 0,
        })
        .sum()
}

fn copy_dir(src: &Path, dst: &Path, skip: Option<&str>) -> io::Result<()> {
    fs::create_dir_all(dst)?;
    for e in fs::read_dir(src)? {
        let e = e?;
        let name = e.file_name();
        if skip.is_some_and(|s| name == s) {
            continue;
        }
        let ft = e.file_type()?;
        if ft.is_dir() {
            copy_dir(&e.path(), &dst.join(&name), None)?;
        } else if ft.is_file() {
            fs::copy(e.path(), dst.join(&name))?;
        }
    }
    Ok(())
}

impl World {
    fn p(&self, rel: &str) -> PathBuf {
        self.zdir.join(rel)
    }
    pub fn world_dir(&self) -> PathBuf {
        self.p(&format!("Saves/Multiplayer/{}", self.name))
    }
    fn db_path(&self) -> PathBuf {
        self.p(&format!("db/{}.db", self.name))
    }
    fn config_files(&self) -> Vec<String> {
        let n = &self.name;
        vec![format!("{n}.ini"), format!("{n}_SandboxVars.lua"), format!("{n}_spawnregions.lua"), format!("{n}_spawnpoints.lua")]
    }
    fn old_dir(&self) -> PathBuf {
        self.p("old-worlds")
    }

    /// Resolve um id (`startup/backup_1.zip`, `version/backup_1.zip`, `snapshot/<pasta>`) num caminho.
    fn resolve(&self, id: &str) -> Result<(&'static str, PathBuf), String> {
        let (kind, name) = id.split_once('/').ok_or(tr!("backup inválido"))?;
        if !safe_name(name) {
            return Err(tr!("nome de backup inválido").into());
        }
        let (k, p) = match kind {
            "startup" if name.ends_with(".zip") => ("startup", self.p("backups/startup").join(name)),
            "version" if name.ends_with(".zip") => ("version", self.p("backups/version").join(name)),
            "snapshot" => ("snapshot", self.old_dir().join(name)),
            _ => return Err(tr!("backup inválido").into()),
        };
        if !p.exists() {
            return Err(tr!("backup não encontrado").into());
        }
        Ok((k, p))
    }

    // ------------------------------------------------------------ listagem

    pub fn current(&self) -> serde_json::Value {
        let wd = self.world_dir();
        let exists = wd.join("map_t.bin").exists() || wd.join("map").exists();
        serde_json::json!({
            "exists": exists,
            "size": if exists { dir_size(&wd) } else { 0 },
            "mtime": fs::metadata(wd.join("map_t.bin")).and_then(|m| m.modified()).ok().map(chrono::DateTime::<chrono::Utc>::from),
            "path": format!("Saves/Multiplayer/{}", self.name),
        })
    }

    pub fn list(&self) -> Vec<Source> {
        let mut v = Vec::new();
        for (kind, dir, label) in [("startup", "backups/startup", tr!("Automático (ao iniciar)")), ("version", "backups/version", tr!("Automático (mudança de versão)"))] {
            for e in fs::read_dir(self.p(dir)).into_iter().flatten().flatten() {
                let name = e.file_name().to_string_lossy().to_string();
                if !name.ends_with(".zip") {
                    continue;
                }
                let m = match e.metadata() {
                    Ok(m) => m,
                    Err(_) => continue,
                };
                let (world, db, config, note) = match self.zip_contents(&e.path()) {
                    Ok(x) => x,
                    Err(er) => (false, false, false, tr!("arquivo ilegível: {0}", er)),
                };
                v.push(Source {
                    id: format!("{kind}/{name}"),
                    kind,
                    label: label.into(),
                    size: m.len(),
                    mtime: m.modified().ok().map(Into::into),
                    world,
                    db,
                    config,
                    note,
                });
            }
        }
        for e in fs::read_dir(self.old_dir()).into_iter().flatten().flatten() {
            let name = e.file_name().to_string_lossy().to_string();
            let path = e.path();
            if !path.is_dir() || !safe_name(&name) {
                continue;
            }
            let world = path.join("map_t.bin").exists() || path.join("map").exists();
            let x = path.join(EXTRA);
            let config = self.config_files().iter().any(|f| x.join("Server").join(f).exists());
            let label = if name.contains("antes-restauracao") {
                tr!("Cópia de segurança (antes de restaurar)")
            } else if name.contains("arquivado") {
                tr!("Mundo arquivado")
            } else if name.contains("manual") {
                tr!("Cópia manual")
            } else {
                tr!("Mundo antigo")
            };
            v.push(Source {
                id: format!("snapshot/{name}"),
                kind: "snapshot",
                label: label.into(),
                size: dir_size(&path),
                mtime: fs::metadata(path.join("map_t.bin")).or_else(|_| e.metadata()).and_then(|m| m.modified()).ok().map(Into::into),
                world,
                db: x.join("db").join(format!("{}.db", self.name)).exists(),
                config,
                note: name,
            });
        }
        v.sort_by(|a, b| b.mtime.cmp(&a.mtime));
        v
    }

    fn zip_contents(&self, p: &Path) -> Result<(bool, bool, bool, String), String> {
        let f = fs::File::open(p).map_err(|e| e.to_string())?;
        let mut z = zip::ZipArchive::new(f).map_err(|e| e.to_string())?;
        let wp = format!("Saves/Multiplayer/{}/", self.name);
        let dbn = format!("db/{}.db", self.name);
        let cfg = format!("Server/{}.ini", self.name);
        let (mut world, mut db, mut config) = (false, false, false);
        for n in z.file_names() {
            world |= n.starts_with(&wp) && n.len() > wp.len();
            db |= n == dbn;
            config |= n == cfg;
        }
        let mut note = String::new();
        if let Ok(mut r) = z.by_name("readme.txt") {
            let mut s = String::new();
            let _ = r.by_ref().take(2000).read_to_string(&mut s);
            note = s.lines().map(str::trim).filter(|l| !l.is_empty()).collect::<Vec<_>>().join(" · ");
        }
        Ok((world, db, config, note))
    }

    // ------------------------------------------------------------ cópia do estado atual

    /// Copia mundo + contas + configuração atuais para `old-worlds/<nome>-<data>-<sufixo>`.
    /// Com `move_world`, o mundo é movido (rename) em vez de copiado.
    pub fn snapshot(&self, suffix: &str, move_world: bool) -> io::Result<Option<String>> {
        let wd = self.world_dir();
        let has_world = wd.exists();
        let base = format!("{}-{}-{suffix}", self.name, chrono::Utc::now().with_timezone(&self.tz).format("%Y%m%d-%H%M%S"));
        let mut folder = base.clone();
        let mut i = 2;
        while self.old_dir().join(&folder).exists() {
            folder = format!("{base}-{i}");
            i += 1;
        }
        let dst = self.old_dir().join(&folder);
        fs::create_dir_all(self.old_dir())?;
        if has_world {
            if move_world {
                fs::rename(&wd, &dst)?;
            } else {
                copy_dir(&wd, &dst, None)?;
            }
        } else if !self.db_path().exists() {
            return Ok(None);
        }
        let x = dst.join(EXTRA);
        fs::create_dir_all(x.join("db"))?;
        fs::create_dir_all(x.join("Server"))?;
        if self.db_path().exists() {
            fs::copy(self.db_path(), x.join("db").join(format!("{}.db", self.name)))?;
        }
        for f in self.config_files() {
            let s = self.p("Server").join(&f);
            if s.exists() {
                fs::copy(&s, x.join("Server").join(&f))?;
            }
        }
        Ok(Some(folder))
    }

    // ------------------------------------------------------------ restauração

    pub fn restore(&self, id: &str, parts: Parts) -> Result<String, String> {
        if !(parts.world || parts.db || parts.config) {
            return Err(tr!("Escolha pelo menos uma parte para restaurar.").into());
        }
        let (kind, src) = self.resolve(id)?;
        // confere antes de mexer em qualquer coisa
        let avail = match kind {
            "snapshot" => {
                let x = src.join(EXTRA);
                (
                    src.join("map_t.bin").exists() || src.join("map").exists(),
                    x.join("db").join(format!("{}.db", self.name)).exists(),
                    self.config_files().iter().any(|f| x.join("Server").join(f).exists()),
                )
            }
            _ => {
                let (w, d, c, _) = self.zip_contents(&src)?;
                (w, d, c)
            }
        };
        if parts.world && !avail.0 {
            return Err(tr!("Este backup não contém o mundo.").into());
        }
        if parts.db && !avail.1 {
            return Err(tr!("Este backup não contém as contas.").into());
        }
        if parts.config && !avail.2 {
            return Err(tr!("Este backup não contém a configuração.").into());
        }

        let safety = self.snapshot("antes-restauracao", false).map_err(|e| tr!("Falha ao copiar o estado atual: {0}", e))?;

        let do_it = || -> Result<(), String> {
            if parts.world {
                let tmp = self.p(&format!("Saves/Multiplayer/.{}.restaurando", self.name));
                let _ = fs::remove_dir_all(&tmp);
                let r = match kind {
                    "snapshot" => copy_dir(&src, &tmp, Some(EXTRA)).map_err(|e| e.to_string()),
                    _ => self.extract_prefix(&src, &format!("Saves/Multiplayer/{}/", self.name), &tmp),
                };
                if let Err(e) = r {
                    let _ = fs::remove_dir_all(&tmp);
                    return Err(tr!("Falha ao extrair o mundo: {0}", e));
                }
                let wd = self.world_dir();
                if wd.exists() {
                    fs::remove_dir_all(&wd).map_err(|e| tr!("Falha ao remover o mundo atual: {0}", e))?;
                }
                fs::rename(&tmp, &wd).map_err(|e| tr!("Falha ao colocar o mundo no lugar: {0}", e))?;
            }
            if parts.db {
                let dbn = format!("db/{}.db", self.name);
                let data = match kind {
                    "snapshot" => fs::read(src.join(EXTRA).join(&dbn)).map_err(|e| e.to_string())?,
                    _ => self.read_entry(&src, &dbn)?,
                };
                write_replace(&self.db_path(), &data).map_err(|e| tr!("Falha ao gravar as contas: {0}", e))?;
            }
            if parts.config {
                for f in self.config_files() {
                    let rel = format!("Server/{f}");
                    let data = match kind {
                        "snapshot" => fs::read(src.join(EXTRA).join(&rel)).ok(),
                        _ => self.read_entry(&src, &rel).ok(),
                    };
                    if let Some(d) = data {
                        write_replace(&self.p(&rel), &d).map_err(|e| tr!("Falha ao gravar {0}: {1}", f, e))?;
                    }
                }
            }
            Ok(())
        };
        do_it().map_err(|e| match &safety {
            Some(s) => tr!("{0}. O estado anterior está salvo em old-worlds/{1}.", e, s),
            None => e,
        })?;

        let mut what = vec![];
        if parts.world {
            what.push(tr!("mundo"));
        }
        if parts.db {
            what.push(tr!("contas"));
        }
        if parts.config {
            what.push(tr!("configuração"));
        }
        Ok(match safety {
            Some(s) => tr!("Restaurado: {0}. O estado anterior foi guardado como “{1}”.", what.join(", "), s),
            None => tr!("Restaurado: {0}.", what.join(", ")),
        })
    }

    fn extract_prefix(&self, zip_path: &Path, prefix: &str, dst: &Path) -> Result<(), String> {
        let f = fs::File::open(zip_path).map_err(|e| e.to_string())?;
        let mut z = zip::ZipArchive::new(f).map_err(|e| e.to_string())?;
        fs::create_dir_all(dst).map_err(|e| e.to_string())?;
        let mut n = 0usize;
        for i in 0..z.len() {
            let mut e = z.by_index(i).map_err(|e| e.to_string())?;
            let name = e.name().replace('\\', "/");
            let Some(rest) = name.strip_prefix(prefix) else { continue };
            let rest = rest.trim_end_matches('/');
            if rest.is_empty() {
                continue;
            }
            let rel = safe_rel(rest).ok_or_else(|| tr!("caminho suspeito no zip: {0}", name))?;
            let out = dst.join(rel);
            if e.is_dir() {
                fs::create_dir_all(&out).map_err(|e| e.to_string())?;
                continue;
            }
            if let Some(parent) = out.parent() {
                fs::create_dir_all(parent).map_err(|e| e.to_string())?;
            }
            let mut w = fs::File::create(&out).map_err(|e| e.to_string())?;
            io::copy(&mut e, &mut w).map_err(|e| e.to_string())?;
            n += 1;
        }
        if n == 0 {
            return Err(tr!("nenhum arquivo do mundo no backup").into());
        }
        Ok(())
    }

    fn read_entry(&self, zip_path: &Path, name: &str) -> Result<Vec<u8>, String> {
        let f = fs::File::open(zip_path).map_err(|e| e.to_string())?;
        let mut z = zip::ZipArchive::new(f).map_err(|e| e.to_string())?;
        let mut e = z.by_name(name).map_err(|_| tr!("{0} não está no backup", name))?;
        let mut v = Vec::new();
        e.read_to_end(&mut v).map_err(|e| e.to_string())?;
        Ok(v)
    }

    // ------------------------------------------------------------ outras operações

    /// Arquiva o mundo atual em `old-worlds/` (o jogo cria um mundo novo na próxima inicialização).
    pub fn new_world(&self) -> Result<String, String> {
        if !self.world_dir().exists() {
            return Err(tr!("Não há mundo atual para arquivar; o próximo início já cria um mundo novo.").into());
        }
        let s = self.snapshot("arquivado", true).map_err(|e| e.to_string())?;
        Ok(tr!(
            "Mundo atual arquivado como “{0}”. Ao iniciar, o servidor cria um mundo novo (as contas foram mantidas).",
            s.unwrap_or_default()
        ))
    }

    pub fn delete_snapshot(&self, id: &str) -> Result<String, String> {
        let (kind, p) = self.resolve(id)?;
        if kind != "snapshot" {
            return Err(tr!("Só é possível apagar cópias em old-worlds; os backups automáticos são rotacionados pelo jogo.").into());
        }
        fs::remove_dir_all(&p).map_err(|e| e.to_string())?;
        Ok(tr!("Cópia apagada.").into())
    }
}

/// Grava em arquivo temporário ao lado e renomeia por cima (troca atômica).
fn write_replace(path: &Path, data: &[u8]) -> io::Result<()> {
    if let Some(p) = path.parent() {
        fs::create_dir_all(p)?;
    }
    let tmp = path.with_extension("restaurando.tmp");
    fs::write(&tmp, data)?;
    fs::rename(&tmp, path)
}

#[cfg(test)]
mod tests {
    use super::*;
    use std::io::Write;

    fn tmpdir(tag: &str) -> PathBuf {
        let d = std::env::temp_dir().join(format!("pzw-{tag}-{}", std::process::id()));
        let _ = fs::remove_dir_all(&d);
        fs::create_dir_all(&d).unwrap();
        d
    }

    fn mkzip(path: &Path, entries: &[(&str, &[u8])]) {
        let f = fs::File::create(path).unwrap();
        let mut z = zip::ZipWriter::new(f);
        for (n, d) in entries {
            z.start_file(*n, zip::write::SimpleFileOptions::default()).unwrap();
            z.write_all(d).unwrap();
        }
        z.finish().unwrap();
    }

    #[test]
    fn safe_paths() {
        assert!(safe_rel("map/1_2.bin").is_some());
        assert!(safe_rel("../x").is_none());
        assert!(safe_rel("/etc/passwd").is_none());
        assert!(safe_rel("a/../../x").is_none());
        assert!(!safe_name("../x") && !safe_name(".panel") && safe_name("backup_1.zip"));
    }

    #[test]
    fn restore_roundtrip() {
        let z = tmpdir("rt");
        let w = World { zdir: z.clone(), name: "K".into(), tz: chrono_tz::UTC };
        // estado atual
        fs::create_dir_all(w.world_dir().join("map")).unwrap();
        fs::write(w.world_dir().join("map_t.bin"), b"novo").unwrap();
        fs::write(w.world_dir().join("lixo.bin"), b"x").unwrap();
        fs::create_dir_all(z.join("db")).unwrap();
        fs::write(z.join("db/K.db"), b"db-novo").unwrap();
        fs::create_dir_all(z.join("Server")).unwrap();
        fs::write(z.join("Server/K.ini"), b"ini-novo").unwrap();
        // backup
        fs::create_dir_all(z.join("backups/startup")).unwrap();
        mkzip(
            &z.join("backups/startup/backup_1.zip"),
            &[
                ("Saves/Multiplayer/K/map_t.bin", b"velho"),
                ("Saves/Multiplayer/K/map/0_0.bin", b"c"),
                ("Saves/Multiplayer/Outro/x.bin", b"nao"),
                ("db/K.db", b"db-velho"),
                ("Server/K.ini", b"ini-velho"),
                ("readme.txt", b"backup de teste"),
            ],
        );
        let l = w.list();
        assert_eq!(l.len(), 1);
        assert!(l[0].world && l[0].db && l[0].config);

        let msg = w.restore("startup/backup_1.zip", Parts { world: true, db: true, config: false }).unwrap();
        assert!(msg.contains("antes-restauracao"), "{msg}");
        assert_eq!(fs::read(w.world_dir().join("map_t.bin")).unwrap(), b"velho");
        assert!(w.world_dir().join("map/0_0.bin").exists());
        assert!(!w.world_dir().join("lixo.bin").exists());
        assert!(!w.world_dir().join("x.bin").exists());
        assert_eq!(fs::read(z.join("db/K.db")).unwrap(), b"db-velho");
        assert_eq!(fs::read(z.join("Server/K.ini")).unwrap(), b"ini-novo");

        // a cópia de segurança aparece e restaura o estado anterior de volta
        let snap = w.list().into_iter().find(|s| s.kind == "snapshot").unwrap();
        assert!(snap.world && snap.db && snap.config);
        w.restore(&snap.id, Parts { world: true, db: true, config: true }).unwrap();
        assert_eq!(fs::read(w.world_dir().join("map_t.bin")).unwrap(), b"novo");
        assert!(w.world_dir().join("lixo.bin").exists());
        assert!(!w.world_dir().join(EXTRA).exists());
        assert_eq!(fs::read(z.join("db/K.db")).unwrap(), b"db-novo");

        // mundo novo arquiva e remove a pasta do mundo
        w.new_world().unwrap();
        assert!(!w.world_dir().exists());
        assert!(w.restore("snapshot/../../etc", Parts { world: true, ..Default::default() }).is_err());
        let _ = fs::remove_dir_all(&z);
    }

    #[test]
    fn rejects_zip_slip() {
        let z = tmpdir("slip");
        let w = World { zdir: z.clone(), name: "K".into(), tz: chrono_tz::UTC };
        fs::create_dir_all(z.join("backups/startup")).unwrap();
        mkzip(&z.join("backups/startup/backup_1.zip"), &[("Saves/Multiplayer/K/map_t.bin", b"a"), ("Saves/Multiplayer/K/../../../../evil", b"x")]);
        assert!(w.restore("startup/backup_1.zip", Parts { world: true, ..Default::default() }).is_err());
        assert!(!z.join("evil").exists() && !z.parent().unwrap().join("evil").exists());
        let _ = fs::remove_dir_all(&z);
    }
}
