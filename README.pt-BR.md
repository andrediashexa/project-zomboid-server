<p align="center">
  <img src="assets/branding/banners/pzs-readme-1600x500.png" alt="Project Zomboid Server — servidor dedicado em Docker" width="100%">
</p>

# Servidor dedicado de Project Zomboid em Docker + painel web em Rust

[![License: MIT](https://img.shields.io/badge/license-MIT-green.svg)](LICENSE) [![Contributions welcome](https://img.shields.io/badge/contributions-welcome-brightgreen.svg)](CONTRIBUTING.md)

🌐 [English](README.md) · **Português** · [Español](README.es.md)

Servidor dedicado de **Project Zomboid (Build 42)** em Docker, com um **painel web de administração** leve, escrito em
Rust. O painel expõe **todas as opções do jogo** com uma interface pensada para quem não quer editar arquivos `.ini`
e `.lua` à mão.

---

## Recursos

**Servidor**
- Instala e atualiza o jogo sozinho via SteamCMD a cada inicialização (branch `public`, Build 42 estável).
- Desligamento limpo: o mundo é salvo antes de qualquer parada (`docker stop`, reinício, painel).
- Console remoto (RCON) acessível apenas na rede interna do Docker; a porta não é exposta.
- Configuração inicial via `.env` (nome, senha, jogadores, memória, conta admin).

**Painel web**
- **Painel**: estado do servidor (online / iniciando com a fase atual / parado), iniciar, parar ou reiniciar com aviso aos
  jogadores e contagem regressiva cancelável, salvar o mundo, mensagem para todos e dados de conexão com botão de copiar.
- **Jogadores**: quem está online e todas as contas (lidas do banco do jogo), nível de acesso, kick, ban/unban,
  teleporte, modo deus, invisível e criação de contas.
- **Console**: log ao vivo com filtros, comandos de admin com histórico e lista de comandos úteis.
- **Servidor / Regras do mundo**: **todas** as opções do `.ini` (~145) e do sandbox (~269), lidas dos comentários dos
  próprios arquivos do jogo (tipo, mínimo/máximo, padrão, lista de escolhas), por isso opções novas de versões futuras
  aparecem sozinhas. Categorias, busca, filtro “só o que difere do padrão”, voltar ao padrão, revisão antes/depois,
  validação no servidor, detecção de edição simultânea e backup automático a cada gravação.
- **Nascimento**: cidades onde os jogadores podem nascer.
- **Mods**: mods da Oficina da Steam instalados colando um link, um ID ou uma coleção inteira (veja abaixo).
- **Agendamentos**: reinícios diários com aviso prévio.
- **Backups**: restauração de mundo (mundo, contas e/ou configuração) a partir dos backups automáticos do jogo ou de
  cópias manuais; cópia de segurança automática antes de restaurar; “começar mundo novo” (arquiva o atual); histórico
  de configurações com restauração.
- **Arquivos**: editor dos arquivos de configuração, para casos avançados.
- Funciona no celular, em **português, inglês e espanhol**: o idioma é detectado pelo navegador/sistema e pode ser trocado no menu.

**Segurança do painel**
- Login padrão `admin` / `admin` com **troca obrigatória no primeiro acesso**. É possível manter a senha padrão,
  mas só depois de confirmar explicitamente o risco; enquanto isso, o painel mostra um aviso permanente.
- Senhas armazenadas com hash **argon2**; cookie de sessão `HttpOnly` + `SameSite=Strict`; proteção contra CSRF;
  bloqueio após 5 tentativas de login erradas.
- O painel **não** tem acesso ao socket do Docker: liga e desliga o jogo por um arquivo de controle (veja abaixo).

---

## Requisitos

- Linux com Docker e o plugin Docker Compose.
- ~4 GB de RAM livres para o jogo (configurável) e ~10 GB de disco.
- Portas **UDP 16261 e 16262** liberadas para os jogadores.

## Início rápido

```bash
git clone https://github.com/andrediashexa/project-zomboid-server.git
cd project-zomboid-server
cp .env.example .env
# edite o .env: SERVER_NAME, SERVER_PASSWORD, ADMIN_PASSWORD e gere o RCON_PASSWORD:
sed -i "s/^RCON_PASSWORD=.*/RCON_PASSWORD=$(openssl rand -hex 16)/" .env
chmod 600 .env
docker compose up -d --build
```

O primeiro start baixa o jogo (~3 GB) e gera o mundo: leva alguns minutos. Acompanhe com `docker compose logs -f pz`.

Abra o painel em `http://<PANEL_BIND>:8090` (por padrão só `127.0.0.1`), entre com **admin / admin** e defina uma
senha nova.

No jogo: **Join → Add server**, informe o IP do servidor, a porta `16261` e a senha do servidor. A conta de jogador
(usuário/senha) é criada no primeiro acesso.

## Configuração (`.env`)

| Variável | Descrição |
|---|---|
| `SERVER_NAME` | Nome interno do mundo e dos arquivos de config (sem espaços). |
| `PUBLIC_NAME` | Nome exibido na lista de servidores.¹ |
| `SERVER_PASSWORD` | Senha para entrar no servidor.¹ |
| `MAX_PLAYERS` | Máximo de jogadores.¹ |
| `MAX_RAM` | Memória da JVM (ex.: `4g`). |
| `MEM_LIMIT` | Teto de memória do container do jogo (padrão `6g`). Mantenha cerca de 3-4 GB acima de `MAX_RAM`. |
| `CPUS` | Núcleos de CPU que o jogo pode usar (padrão `0` = sem limite). `MAX_RAM`, `MEM_LIMIT` e `CPUS` valem após `docker compose up -d pz`. |
| `ADMIN_USERNAME` / `ADMIN_PASSWORD` | Conta de admin criada dentro do jogo no primeiro start. |
| `RCON_PASSWORD` | Senha do console remoto (uso interno do painel). |
| `PANEL_TZ` | Fuso horário dos agendamentos (ex.: `America/Sao_Paulo`). |
| `STEAM_API_KEY` | Opcional. Ativa a busca de mods por nome no painel ([obter chave](https://steamcommunity.com/dev/apikey)). Colar links funciona sem ela. |
| `DAILY_RESTART` | Horário(s) iniciais de reinício diário, ex.: `05:00` (vazio = desligado). Editável no painel. |
| `STEAM_VALIDATE` | `1` faz o SteamCMD conferir todos os arquivos do jogo a cada início (lento, minutos). Desligado por padrão: as atualizações continuam sendo baixadas; a conferência completa só roda na primeira instalação. |
| `GAME_LANG` | Idioma dos avisos de reinício enviados ao chat do jogo: `en`, `pt` ou `es`. |
| `BIND_IP` | IP onde o jogo escuta (padrão `0.0.0.0`). |
| `PANEL_BIND` | IP onde o painel escuta (padrão `127.0.0.1`). |
| `BIND_IP6` | IPv6 onde o jogo escuta (padrão `::`, todos os endereços). |
| `PANEL_BIND6` | IPv6 onde o painel escuta (padrão `::1`, só local). |
| `PANEL_USER` / `PANEL_PASSWORD` | Opcional: login inicial do painel, se não quiser `admin` / `admin`. |

¹ Aplicados só na primeira inicialização; depois, altere pelo painel (o `.ini` passa a mandar).

**IPv6** funciona de fábrica no jogo e no painel: defina `BIND_IP6` / `PANEL_BIND6` com o IPv6 do servidor (o
painel abre em `http://[endereço]:8090`). **Os jogadores precisam entrar por IPv4**: o cliente do jogo na Steam conecta
pela rede da Steam, que só funciona em IPv4. As portas do jogo ficam publicadas em IPv6 mesmo assim, prontas para quando o cliente suportar. O painel roda numa rede Docker
própria com IPv6 para enxergar o endereço real de cada visitante (o bloqueio de login é por pessoa). Se o host tiver
IPv6 desativado, remova as linhas de porta com `[…]` do `docker-compose.yml`.

## Operação

| Ação | Comando |
|---|---|
| Logs | `docker compose logs -f pz` |
| Reiniciar (salva antes e atualiza o jogo ao subir) | `docker compose restart pz` |
| Parar / subir tudo | `docker compose down` / `docker compose up -d` |
| Comando de admin no console | `docker compose exec pz pzcmd servermsg "Olá"` |
| Outros comandos | `players`, `save`, `kick "nome"`, `setaccesslevel "nome" admin`, `adduser "nome" "senha"` |

**Reiniciar pelo painel** avisa os jogadores, salva o mundo e encerra o jogo; o container `pz` então sai e o Docker
(`restart: unless-stopped`) o inicia de novo. O reinício leva cerca de um minuto (mais quando o jogo se atualiza).

**Parar pelo painel**: o painel cria `data/zomboid/.panel/hold`. Com esse arquivo presente, o container `pz` continua
no ar, mas o jogo não sobe, nem após reinício da máquina. Para iniciar sem o painel: `rm data/zomboid/.panel/hold`.

**Esqueci a senha do painel**: apague `data/zomboid/.panel/auth.json` e reinicie o painel
(`docker compose restart panel`). O login volta a ser `admin` / `admin` (ou `PANEL_USER` / `PANEL_PASSWORD`).

## Mods da Oficina da Steam

1. Encontre o mod na [Oficina do Project Zomboid](https://steamcommunity.com/app/108600/workshop/) e copie o link da
   página (o link de uma coleção adiciona todos os mods dela).
2. Em **Mods**, cole e clique em **Adicionar**. O painel mostra título, imagem, tamanho, se o autor marcou
   compatibilidade com o **Build 42** e os **Mod IDs** encontrados na descrição. Desmarque os que não quiser.
3. **Salve** e reinicie o servidor. O jogo baixa os arquivos da Steam ao iniciar; os jogadores baixam
   automaticamente ao entrar.
4. Depois do download, o painel lê o `mod.info` de cada mod e mostra os Mod IDs reais. Ele avisa quando um Mod ID
   ativado não existe nos arquivos e indica atualizações publicadas na Oficina.

O painel grava `WorkshopItems=`, `Mods=` (formato do Build 42, cada ID com `\` na frente) e `Map=` (mapas de mods
antes do mapa base) no `.ini` do servidor, com backup automático. Use **Ordem de carregamento** para colocar frameworks e
bibliotecas primeiro. Use só mods marcados para o Build 42: mods do Build 41 costumam quebrar o mundo. A marcação "Build 42" é feita pelo
autor e não é garantia: se um mod impedir o mundo de carregar, o painel mostra **Falha ao iniciar** com a linha do erro.
Desative o último mod adicionado e o servidor tenta de novo sozinho; até lá, ele tenta cerca de uma vez por minuto.

## Backups e restauração

- O jogo cria um backup ao iniciar (guarda os últimos 5) e outro ao mudar de versão, em `data/zomboid/backups/`.
- Em **Backups**, com o servidor parado, escolha um backup e o que restaurar: **mundo** (mapa, construções e
  personagens), **contas** (usuários, níveis de acesso e bans) e/ou **configuração**.
- Antes de qualquer restauração, o painel guarda uma cópia completa do estado atual em `data/zomboid/old-worlds/`, que
  também aparece na lista e pode ser restaurada.
- **Começar mundo novo** arquiva o mundo atual em `old-worlds/` e mantém as contas e as configurações.
- Para backups externos, copie a pasta `data/zomboid/` (exceto `backups/`, se preferir).

## Estrutura

```
build/                Imagem do servidor (Debian + SteamCMD) e entrypoint
panel-rs/             Painel web (Rust: axum + tokio; frontend HTML/CSS/JS embutido no binário)
  src/main.rs         Rotas HTTP, autenticação, status, agendamentos
  src/opts.rs         Leitura/validação/gravação de todas as opções do .ini e do sandbox
  src/world.rs        Backups de mundo, restauração, mundo novo
  src/workshop.rs     Oficina da Steam: consulta, leitura do mod.info, Mods/Map
  src/auth.rs         Credenciais (argon2) e primeiro acesso
  src/rcon.rs         Cliente RCON
  static/             Interface
docker-compose.yml
.env.example
scripts/release.sh    Gera uma versão (VERSION, Cargo.toml, tag)
CHANGELOG.md          O que mudou em cada versão
VERSION               Versão atual
data/                 (criado em execução, não versionado) jogo instalado, mundo, configs, backups
```

Os testes do painel rodam durante o build da imagem (`cargo test`).

## Versões e atualização

As versões seguem o [Versionamento Semântico](https://semver.org/lang/pt-BR/) (`MAJOR.MINOR.PATCH`) e são publicadas
como [releases no GitHub](https://github.com/andrediashexa/project-zomboid-server/releases); o que mudou em cada uma
está no [CHANGELOG.md](CHANGELOG.md). O painel mostra a versão na barra lateral.

Para atualizar (o mundo e as configurações em `data/` são mantidos):

```bash
git fetch --tags
git checkout vX.Y.Z            # a versão desejada
docker compose up -d --build
```

Uma mudança de versão MAJOR significa que o changelog lista algo que você precisa fazer (por exemplo, uma variável do
`.env` renomeada).

## Contribuindo

Este é um projeto **de código aberto** e **ajudas são bem-vindas**: relatos de bugs, ideias, traduções, documentação e
código. Veja o [CONTRIBUTING.md](CONTRIBUTING.md) e fique à vontade para abrir uma issue ou um pull request.

## Identidade visual

Logo, ícones, banners, cores e guia da marca ficam em [`assets/branding/`](assets/branding/README.md). O painel web usa a mesma identidade (favicon, logo, paleta e fontes).

## Licença

[MIT](LICENSE): livre para usar, modificar e redistribuir.

## Segurança

- **Não exponha o painel na internet** sem um proxy reverso com HTTPS (ou uma VPN). Por padrão ele escuta só em `127.0.0.1`.
- Troque a senha padrão `admin` / `admin` no primeiro acesso.
- O `.env` contém senhas: mantenha-o com `chmod 600` e fora do controle de versão (já está no `.gitignore`).

---

Project Zomboid é uma marca da The Indie Stone. Este projeto não é afiliado à The Indie Stone.
