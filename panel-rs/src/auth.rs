//! Credenciais do painel: guardadas com hash argon2 em `.panel/auth.json`.
//!
//! Na primeira execução o arquivo é criado a partir de PANEL_USER / PANEL_PASSWORD
//! (padrão admin / admin). Com a senha padrão, o primeiro acesso exige trocar a senha
//! — ou confirmar explicitamente que quer manter admin / admin.

use argon2::{
    password_hash::{PasswordHash, PasswordHasher, PasswordVerifier, SaltString},
    Argon2,
};
use rand::RngCore;
use serde::{Deserialize, Serialize};
use std::path::Path;

pub const DEFAULT_USER: &str = "admin";
pub const DEFAULT_PASS: &str = "admin";

#[derive(Serialize, Deserialize, Clone)]
pub struct Creds {
    pub user: String,
    pub hash: String,
    /// Primeiro acesso: precisa trocar (ou aceitar manter) a senha antes de usar o painel.
    pub must_change: bool,
    /// O usuário escolheu manter admin / admin por conta e risco.
    #[serde(default)]
    pub default_kept: bool,
}

pub fn hash(pass: &str) -> String {
    let mut salt = [0u8; 16];
    rand::thread_rng().fill_bytes(&mut salt);
    let salt = SaltString::encode_b64(&salt).expect("salt");
    Argon2::default().hash_password(pass.as_bytes(), &salt).expect("hash").to_string()
}

pub fn check(hash: &str, pass: &str) -> bool {
    PasswordHash::new(hash).map(|h| Argon2::default().verify_password(pass.as_bytes(), &h).is_ok()).unwrap_or(false)
}

impl Creds {
    pub fn new(user: &str, pass: &str) -> Self {
        let is_default = user == DEFAULT_USER && pass == DEFAULT_PASS;
        Creds { user: user.into(), hash: hash(pass), must_change: is_default, default_kept: false }
    }

    pub fn load_or_init(path: &Path, env_user: Option<String>, env_pass: Option<String>) -> Self {
        if let Some(c) = std::fs::read(path).ok().and_then(|b| serde_json::from_slice::<Creds>(&b).ok()) {
            return c;
        }
        let user = env_user.filter(|s| !s.trim().is_empty()).unwrap_or_else(|| DEFAULT_USER.into());
        let pass = env_pass.filter(|s| !s.is_empty()).unwrap_or_else(|| DEFAULT_PASS.into());
        let c = Creds::new(&user, &pass);
        if let Err(e) = c.save(path) {
            eprintln!("aviso: não consegui gravar {}: {e}", path.display());
        }
        c
    }

    pub fn save(&self, path: &Path) -> std::io::Result<()> {
        if let Some(p) = path.parent() {
            std::fs::create_dir_all(p)?;
        }
        let tmp = path.with_extension("tmp");
        std::fs::write(&tmp, serde_json::to_vec_pretty(self).unwrap())?;
        #[cfg(unix)]
        {
            use std::os::unix::fs::PermissionsExt;
            let _ = std::fs::set_permissions(&tmp, std::fs::Permissions::from_mode(0o600));
        }
        std::fs::rename(tmp, path)
    }

    /// Verifica usuário e senha. Sempre roda o argon2, mesmo com usuário errado (tempo constante).
    pub fn verify(&self, user: &str, pass: &str) -> bool {
        let ok_pass = check(&self.hash, pass);
        ok_pass && user == self.user
    }

    pub fn using_default(&self) -> bool {
        self.user == DEFAULT_USER && check(&self.hash, DEFAULT_PASS)
    }
}

/// Valida um novo usuário/senha. Retorna a mensagem de erro, se houver.
pub fn validate(user: &str, pass: &str, confirm: &str) -> Result<(), &'static str> {
    if user.is_empty() || user.len() > 32 || !user.chars().all(|c| c.is_ascii_alphanumeric() || "._-".contains(c)) {
        return Err(tr!("Usuário inválido: use de 1 a 32 letras, números, ponto, hífen ou sublinhado."));
    }
    if pass != confirm {
        return Err(tr!("A confirmação não confere com a nova senha."));
    }
    if pass.chars().count() < 8 {
        return Err(tr!("A senha precisa ter pelo menos 8 caracteres."));
    }
    if pass.chars().count() > 128 {
        return Err(tr!("Senha longa demais (máx. 128)."));
    }
    if pass.eq_ignore_ascii_case(user) || pass == DEFAULT_PASS {
        return Err(tr!("Escolha uma senha diferente do usuário e de “admin”."));
    }
    Ok(())
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn hash_and_flags() {
        let c = Creds::new("admin", "admin");
        assert!(c.must_change && c.using_default());
        assert!(c.verify("admin", "admin") && !c.verify("admin", "x") && !c.verify("root", "admin"));
        let c2 = Creds::new("ops", "uma-senha-boa");
        assert!(!c2.must_change && !c2.using_default() && c2.verify("ops", "uma-senha-boa"));
    }

    #[test]
    fn validation() {
        assert!(validate("admin", "curta", "curta").is_err());
        assert!(validate("admin", "abcdefgh", "abcdefgX").is_err());
        assert!(validate("adm in", "abcdefgh", "abcdefgh").is_err());
        assert!(validate("admin", "abcdefgh", "abcdefgh").is_ok());
    }

    #[test]
    fn init_from_file() {
        let p = std::env::temp_dir().join(format!("pzauth-{}.json", std::process::id()));
        let _ = std::fs::remove_file(&p);
        let c = Creds::load_or_init(&p, None, None);
        assert!(c.must_change && c.verify("admin", "admin"));
        let mut c = c;
        c.hash = hash("nova-senha-123");
        c.must_change = false;
        c.save(&p).unwrap();
        let back = Creds::load_or_init(&p, Some("x".into()), Some("y".into()));
        assert!(back.verify("admin", "nova-senha-123") && !back.must_change);
        let _ = std::fs::remove_file(&p);
    }
}
