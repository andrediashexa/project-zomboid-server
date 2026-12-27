//! Cliente RCON (protocolo Source) assíncrono.
use std::time::Duration;
use tokio::io::{AsyncReadExt, AsyncWriteExt};
use tokio::net::TcpStream;
use tokio::sync::Mutex;
use tokio::time::timeout;

pub struct Rcon {
    pub addr: String,
    pub password: String,
    lock: Mutex<()>,
}

const AUTH: i32 = 3;
const EXEC: i32 = 2;
const AUTH_RESPONSE: i32 = 2;

fn packet(id: i32, typ: i32, body: &str) -> Vec<u8> {
    let mut data = Vec::with_capacity(body.len() + 14);
    data.extend_from_slice(&id.to_le_bytes());
    data.extend_from_slice(&typ.to_le_bytes());
    data.extend_from_slice(body.as_bytes());
    data.extend_from_slice(&[0, 0]);
    let mut out = (data.len() as i32).to_le_bytes().to_vec();
    out.extend(data);
    out
}

async fn read_packet(s: &mut TcpStream) -> Result<(i32, i32, String), String> {
    let mut len = [0u8; 4];
    s.read_exact(&mut len).await.map_err(|e| e.to_string())?;
    let len = i32::from_le_bytes(len);
    if !(10..=1_048_576).contains(&len) {
        return Err(tr!("pacote RCON inválido ({0} bytes)", len));
    }
    let mut buf = vec![0u8; len as usize];
    s.read_exact(&mut buf).await.map_err(|e| e.to_string())?;
    let id = i32::from_le_bytes(buf[0..4].try_into().unwrap());
    let typ = i32::from_le_bytes(buf[4..8].try_into().unwrap());
    let body = String::from_utf8_lossy(&buf[8..buf.len() - 2]).to_string();
    Ok((id, typ, body))
}

impl Rcon {
    pub fn new(addr: String, password: String) -> Self {
        Self { addr, password, lock: Mutex::new(()) }
    }

    pub async fn exec(&self, cmd: &str) -> Result<String, String> {
        self.exec_timeout(cmd, Duration::from_secs(8)).await
    }

    pub async fn exec_timeout(&self, cmd: &str, t: Duration) -> Result<String, String> {
        let _g = self.lock.lock().await;
        timeout(t, async {
            let mut s = TcpStream::connect(&self.addr).await.map_err(|_| tr!("Servidor fora do ar (sem conexão com o console).").to_string())?;
            s.write_all(&packet(1, AUTH, &self.password)).await.map_err(|e| e.to_string())?;
            loop {
                let (id, typ, _) = read_packet(&mut s).await?;
                if typ == AUTH_RESPONSE {
                    if id == -1 {
                        return Err(tr!("senha RCON inválida").to_string());
                    }
                    break;
                }
            }
            s.write_all(&packet(2, EXEC, cmd)).await.map_err(|e| e.to_string())?;
            let (_, _, body) = read_packet(&mut s).await?;
            Ok(body)
        })
        .await
        .map_err(|_| "tempo esgotado no RCON".to_string())?
    }
}

/// Remove aspas e quebras de linha de um argumento que vai entre aspas num comando.
pub fn q(s: &str) -> String {
    s.chars().filter(|c| !matches!(c, '"' | '\r' | '\n')).collect::<String>().trim().to_string()
}
