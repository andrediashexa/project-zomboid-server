#!/bin/bash
set -euo pipefail

SERVER_DIR=/opt/pzserver
INI="/home/pz/Zomboid/Server/${SERVER_NAME}.ini"
FIFO=/tmp/pz.stdin

PANEL_DIR=/home/pz/Zomboid/.panel
mkdir -p "$PANEL_DIR"
BOOT="$PANEL_DIR/boot.log"

# Servidor "pausado" pelo painel: o container fica no ar aguardando a ordem de iniciar
trap 'exit 0' SIGTERM SIGINT
if [ -f "$PANEL_DIR/hold" ]; then
  echo ">> Servidor parado pelo painel. Aguardando comando para iniciar..." | tee "$BOOT"
  while [ -f "$PANEL_DIR/hold" ]; do sleep 2; done
fi
: > "$BOOT"

echo ">> Instalando/atualizando Project Zomboid Dedicated Server (branch public = Build 42 estável)..."
# "validate" confere os ~7 GB do jogo e leva minutos: só na primeira instalação ou com STEAM_VALIDATE=1.
# Sem ele, o SteamCMD continua baixando atualizações normalmente.
VALIDATE=""
if [ ! -f "$SERVER_DIR/ProjectZomboid64.json" ] || [ "${STEAM_VALIDATE:-0}" = "1" ]; then VALIDATE="validate"; fi
/opt/steamcmd/steamcmd.sh +force_install_dir "$SERVER_DIR" +login anonymous \
  +app_update 380870 -beta public $VALIDATE +quit 2>&1 | tee -a "$BOOT"

# Memória da JVM
sed -i -E "s/-Xmx[0-9]+[mMgG]/-Xmx${MAX_RAM}/; s/-Xms[0-9]+[mMgG]/-Xms${MAX_RAM}/" "$SERVER_DIR/ProjectZomboid64.json"

# Aplica configurações do .ini (cria se ainda não existir; o jogo completa o resto)
mkdir -p "$(dirname "$INI")"
touch "$INI"
set_ini() {
  local k="$1" v="$2"
  if grep -q "^${k}=" "$INI"; then
    sed -i "s|^${k}=.*|${k}=${v}|" "$INI"
  else
    echo "${k}=${v}" >> "$INI"
  fi
}
# Sempre aplicadas (necessárias para portas e painel web)
set_ini DefaultPort  "16261"
set_ini UDPPort      "16262"
set_ini RCONPort     "27015"
set_ini RCONPassword "${RCON_PASSWORD}"

# Valores iniciais: aplicados só uma vez. Depois disso, o .ini (e o painel) mandam.
if [ ! -f "$INI.seeded" ]; then
  set_ini PublicName      "${PUBLIC_NAME}"
  set_ini Password        "${SERVER_PASSWORD}"
  set_ini MaxPlayers      "${MAX_PLAYERS}"
  set_ini Public          "false"
  set_ini Open            "true"
  set_ini PVP             "false"
  set_ini PauseEmpty      "true"
  set_ini SaveWorldEveryMinutes "10"
  set_ini BackupsOnStart  "true"
  set_ini BackupsOnVersionChange "true"
  set_ini BackupsCount    "5"
  set_ini PlayerSafehouse "true"
  set_ini SafehouseAllowTrepass "false"
  set_ini SafehouseAllowLoot "false"
  set_ini SleepAllowed    "true"
  set_ini SleepNeeded     "true"
  set_ini VoiceEnable     "true"
  set_ini AnnounceDeath   "true"
  set_ini GlobalChat      "true"
  set_ini DisplayUserName "true"
  touch "$INI.seeded"
fi

# Console do servidor via FIFO (para pzcmd e desligamento limpo)
rm -f "$FIFO"; mkfifo "$FIFO"

shutdown() {
  echo ">> Recebido sinal de parada: salvando mundo e encerrando..."
  echo "save" > "$FIFO"; sleep 5
  echo "quit" > "$FIFO"
  wait "$PZ_PID" || true
  exit 0
}
trap shutdown SIGTERM SIGINT

# Vigia: se o mundo não carregar (ex.: mod incompatível), o jogo imprime o erro e fica travado sem sair.
# Registramos o motivo para o painel e encerramos o jogo; o container sai e o Docker tenta de novo.
# Assim que o mod problemático for desativado no painel, a tentativa seguinte sobe normalmente.
CONSOLE=/home/pz/Zomboid/server-console.txt
rm -f "$CONSOLE"   # o jogo recria o log a cada início; apagar evita ler o erro da tentativa anterior
watch_boot() {
  local line=""
  while kill -0 "$$" 2>/dev/null; do
    sleep 5
    grep -q "RCON: listening" "$CONSOLE" 2>/dev/null && return 0          # mundo carregou
    line="$(grep -m1 -E 'World loading could not proceed|GameServer\.main> Exception thrown' "$CONSOLE" 2>/dev/null)" && break
  done
  [ -n "$line" ] || return 0
  { date -Iseconds; echo "$line" | cut -c1-300; } > "$PANEL_DIR/last-crash"
  echo ">> ERRO: o mundo não carregou (provável mod incompatível). Encerrando o jogo para tentar de novo." | tee -a "$BOOT"
  sleep 5
  for p in /proc/[0-9]*; do
    exe="$(tr '\0' '\n' < "$p/cmdline" 2>/dev/null | head -n1)" || continue
    [ "${exe##*/}" = "ProjectZomboid64" ] && kill "${p#/proc/}" 2>/dev/null || true
  done
}
watch_boot &

echo ">> Iniciando servidor ${SERVER_NAME}..." | tee -a "$BOOT"
# O FIFO fica aberto para leitura e escrita no fd 3: o jogo nunca recebe EOF e não há
# processo auxiliar (antes um "tail -f | ..." prendia o script depois do "quit", e o
# container nunca saía; sem sair, o Docker não religava e o reinício pelo painel travava).
exec 3<>"$FIFO"
"$SERVER_DIR/start-server.sh" \
  -servername "$SERVER_NAME" \
  -adminusername "$ADMIN_USERNAME" \
  -adminpassword "$ADMIN_PASSWORD" <&3 &
PZ_PID=$!
set +e
wait "$PZ_PID"
code=$?
echo ">> Servidor encerrado (código $code). O container sai para o Docker religar." | tee -a "$BOOT"
exit 0
