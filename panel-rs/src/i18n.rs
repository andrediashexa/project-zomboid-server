//! Traduções. As mensagens do backend são escritas em português com `tr!` e enviadas assim
//! ao navegador, que as traduz pelo mesmo dicionário (`static/i18n.json`). Para os avisos
//! dentro do jogo (que não passam pelo navegador) o próprio servidor traduz, com `tr_in`.

use std::{collections::HashMap, sync::LazyLock};

pub const DICT_JSON: &str = include_str!("../static/i18n.json");

static DICT: LazyLock<HashMap<String, HashMap<String, String>>> =
    LazyLock::new(|| serde_json::from_str(DICT_JSON).expect("static/i18n.json inválido"));

/// Substitui {0}, {1}… pelos argumentos.
pub fn fill(tpl: &str, args: &[String]) -> String {
    let mut s = tpl.to_string();
    for (i, a) in args.iter().enumerate() {
        s = s.replace(&format!("{{{i}}}"), a);
    }
    s
}

/// Traduz um modelo para o idioma pedido (pt = o próprio modelo).
pub fn tr_in(lang: &str, tpl: &str, args: &[String]) -> String {
    let t = DICT.get(lang).and_then(|d| d.get(tpl)).map(String::as_str).unwrap_or(tpl);
    fill(t, args)
}

/// Marca um texto para tradução. Sem argumentos devolve o próprio literal (`&'static str`);
/// com argumentos, devolve `String` com {0}, {1}… preenchidos.
#[macro_export]
macro_rules! tr {
    ($s:literal) => {
        $s
    };
    ($s:literal, $($a:expr),+ $(,)?) => {
        $crate::i18n::fill($s, &[$(($a).to_string()),+])
    };
}

#[cfg(test)]
mod tests {
    use super::*;
    use regex::Regex;
    use std::collections::BTreeSet;

    fn placeholders(s: &str) -> BTreeSet<String> {
        Regex::new(r"\{\d+\}").unwrap().find_iter(s).map(|m| m.as_str().to_string()).collect()
    }

    /// Toda chave usada no código precisa existir em en e es, com os mesmos {n}.
    #[test]
    fn every_key_is_translated() {
        let js = [
            include_str!("../static/app.js"),
            include_str!("../static/i18n.js"),
        ];
        let html = [
            include_str!("../static/index.html"),
            include_str!("../static/login.html"),
            include_str!("../static/setup.html"),
        ];
        let rs = [
            include_str!("main.rs"),
            include_str!("world.rs"),
            include_str!("auth.rs"),
            include_str!("opts.rs"),
            include_str!("rcon.rs"),
        ];
        let mut keys = BTreeSet::new();
        let re_js = Regex::new(r"\bt\('((?:[^'\\]|\\.)*)'").unwrap();
        for src in js.iter().chain(html.iter()) {
            for c in re_js.captures_iter(src) {
                keys.insert(c[1].replace("\\'", "'"));
            }
        }
        let re_html = Regex::new(r#"data-i18n(?:-ph|-title)?="([^"]*)""#).unwrap();
        for src in html {
            for c in re_html.captures_iter(src) {
                keys.insert(c[1].to_string());
            }
        }
        let re_rs = Regex::new(r#"\btr!\(\s*"((?:[^"\\]|\\.)*)""#).unwrap();
        let re_tr_in = Regex::new(r#"tr_in\([^,]+,\s*"((?:[^"\\]|\\.)*)""#).unwrap();
        for src in rs {
            for c in re_rs.captures_iter(src).chain(re_tr_in.captures_iter(src)) {
                keys.insert(c[1].replace("\\\"", "\""));
            }
        }
        // nomes de opções traduzidos pelo painel: obrigatórios em es (en usa o nome do jogo)
        let opts = include_str!("opts.rs");
        let lp = &opts[opts.find("fn label_pt").expect("fn label_pt")..];
        let re_lbl = Regex::new(r#"=> "((?:[^"\\]|\\.)*)""#).unwrap();
        let labels: BTreeSet<String> = re_lbl.captures_iter(lp).map(|c| c[1].to_string()).collect();

        keys.remove("");
        assert!(keys.len() > 200, "poucas chaves encontradas ({}): regex quebrada?", keys.len());
        let mut missing = vec![];
        for lang in ["en", "es"] {
            let d = DICT.get(lang).unwrap_or_else(|| panic!("idioma {lang} ausente"));
            for k in &keys {
                match d.get(k) {
                    None => missing.push(format!("[{lang}] {k}")),
                    Some(v) if placeholders(v) != placeholders(k) => missing.push(format!("[{lang}] placeholders diferentes: {k} → {v}")),
                    _ => {}
                }
            }
        }
        let es = DICT.get("es").unwrap();
        for l in &labels {
            if !es.contains_key(l) {
                missing.push(format!("[es] (opção) {l}"));
            }
        }
        assert!(missing.is_empty(), "{} tradução(ões) faltando:\n{}", missing.len(), missing.join("\n"));
    }

    #[test]
    fn fill_and_lookup() {
        assert_eq!(fill("a {0} b {1}", &["x".into(), "y".into()]), "a x b y");
        assert_eq!(tr!("Nada agendado."), "Nada agendado.");
        assert_eq!(tr!("Horário inválido: {0}", "25:00"), "Horário inválido: 25:00");
    }
}
