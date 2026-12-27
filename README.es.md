<p align="center">
  <img src="assets/branding/banners/pzs-readme-1600x500.png" alt="Project Zomboid Server — servidor dedicado en Docker" width="100%">
</p>

# Servidor dedicado de Project Zomboid en Docker + panel web en Rust

[![License: MIT](https://img.shields.io/badge/license-MIT-green.svg)](LICENSE) [![Contributions welcome](https://img.shields.io/badge/contributions-welcome-brightgreen.svg)](CONTRIBUTING.md)

🌐 [English](README.md) · [Português](README.pt-BR.md) · **Español**

Servidor dedicado de **Project Zomboid (Build 42)** en Docker, con un **panel web de administración** ligero escrito en
Rust. El panel expone **todas las opciones del juego** con una interfaz pensada para quien no quiere editar archivos
`.ini` y `.lua` a mano.

---

## Funciones

**Servidor**
- Instala y actualiza el juego en cada arranque mediante SteamCMD (rama `public`, Build 42 estable).
- Apagado limpio: el mundo se guarda antes de cada parada (`docker stop`, reinicio, panel).
- Consola remota (RCON) accesible solo dentro de la red de Docker; el puerto no se publica.
- Configuración inicial mediante `.env` (nombre, contraseña, jugadores, memoria, cuenta de administrador).

**Panel web**
- **Panel**: estado del servidor (en línea / iniciando con la fase actual / detenido), iniciar, detener o reiniciar con
  avisos en el juego y cuenta regresiva cancelable, guardar el mundo, mensajes para todos y datos de conexión con botón de
  copiar.
- **Jugadores**: quién está en línea y todas las cuentas (leídas de la base de datos del juego), nivel de acceso, kick,
  ban/unban, teletransporte, modo dios, invisibilidad y creación de cuentas.
- **Consola**: log en vivo con filtros, comandos de administrador con historial y lista de comandos útiles.
- **Servidor / Reglas del mundo**: **todas** las opciones del `.ini` (~145) y del sandbox (~269), leídas de los comentarios
  de los propios archivos del juego (tipo, mínimo/máximo, valor por defecto, opciones), así que las opciones nuevas de
  futuras versiones aparecen solas. Categorías, búsqueda, filtro “solo lo que difiere del valor por defecto”, restaurar
  valor por defecto, revisión antes/después, validación en el servidor, detección de edición simultánea y copia de
  seguridad automática en cada guardado.
- **Aparición**: ciudades donde pueden aparecer los jugadores.
- **Mods**: mods del Workshop de Steam instalados pegando un enlace, un ID o una colección entera (ver abajo).
- **Programación**: reinicios diarios con aviso previo.
- **Copias de seguridad**: restauración del mundo (mundo, cuentas y/o configuración) desde las copias automáticas del
  juego o copias manuales; copia de seguridad automática antes de restaurar; “empezar un mundo nuevo” (archiva el
  actual); historial de configuraciones con restauración.
- **Archivos**: editor de los archivos de configuración para uso avanzado.
- Funciona en el móvil, en **español, inglés y portugués**: el idioma se detecta según el navegador/sistema y se puede cambiar en el menú.

**Seguridad del panel**
- Acceso por defecto `admin` / `admin` con **cambio de contraseña obligatorio en el primer acceso**. Se puede mantener
  la contraseña por defecto solo tras aceptar explícitamente el riesgo; en ese caso el panel muestra un aviso permanente.
- Contraseñas con hash **argon2**; cookie de sesión `HttpOnly` + `SameSite=Strict`; protección CSRF; bloqueo tras 5
  intentos fallidos.
- El panel **no** tiene acceso al socket de Docker: inicia y detiene el juego mediante un archivo de control (ver abajo).

---

## Requisitos

- Linux con Docker y el plugin Docker Compose.
- ~4 GB de RAM libre para el juego (configurable) y ~10 GB de disco.
- **Puertos UDP 16261 y 16262** abiertos para los jugadores.

## Inicio rápido

```bash
git clone https://github.com/andrediashexa/project-zomboid-server.git
cd project-zomboid-server
cp .env.example .env
# edita .env: SERVER_NAME, SERVER_PASSWORD, ADMIN_PASSWORD y genera RCON_PASSWORD:
sed -i "s/^RCON_PASSWORD=.*/RCON_PASSWORD=$(openssl rand -hex 16)/" .env
chmod 600 .env
docker compose up -d --build
```

El primer arranque descarga el juego (~3 GB) y genera el mundo, lo que tarda unos minutos. Síguelo con
`docker compose logs -f pz`.

Abre el panel en `http://<PANEL_BIND>:8090` (solo `127.0.0.1` por defecto), entra con **admin / admin** y elige una
contraseña nueva.

En el juego: **Join → Add server**, introduce la IP del servidor, el puerto `16261` y la contraseña del servidor. La
cuenta de jugador (usuario/contraseña) se crea en el primer acceso.

## Configuración (`.env`)

| Variable | Descripción |
|---|---|
| `SERVER_NAME` | Nombre interno del mundo y de los archivos de configuración (sin espacios). |
| `PUBLIC_NAME` | Nombre mostrado en la lista de servidores.¹ |
| `SERVER_PASSWORD` | Contraseña para entrar al servidor.¹ |
| `MAX_PLAYERS` | Máximo de jugadores.¹ |
| `MAX_RAM` | Memoria de la JVM (p. ej. `4g`). |
| `MEM_LIMIT` | Límite de memoria del contenedor del juego (por defecto `6g`). Mantenlo unos 3-4 GB por encima de `MAX_RAM`. |
| `CPUS` | Núcleos de CPU que puede usar el juego (por defecto `0` = sin límite). `MAX_RAM`, `MEM_LIMIT` y `CPUS` se aplican tras `docker compose up -d pz`. |
| `ADMIN_USERNAME` / `ADMIN_PASSWORD` | Cuenta de administrador creada en el juego en el primer arranque. |
| `RCON_PASSWORD` | Contraseña de la consola remota (uso interno del panel). |
| `PANEL_TZ` | Zona horaria de la programación (p. ej. `America/Sao_Paulo`). |
| `STEAM_API_KEY` | Opcional. Activa la búsqueda de mods por nombre en el panel ([obtener clave](https://steamcommunity.com/dev/apikey)). Pegar enlaces funciona sin ella. |
| `DAILY_RESTART` | Hora(s) inicial(es) de reinicio diario, p. ej. `05:00` (vacío = desactivado). Editable en el panel. |
| `STEAM_VALIDATE` | `1` hace que SteamCMD compruebe todos los archivos del juego en cada inicio (lento, minutos). Desactivado por defecto: las actualizaciones se siguen descargando; la comprobación completa solo se hace en la primera instalación. |
| `GAME_LANG` | Idioma de los avisos de reinicio enviados al chat del juego: `en`, `pt` o `es`. |
| `BIND_IP` | IP donde escucha el juego (por defecto `0.0.0.0`). |
| `PANEL_BIND` | IP donde escucha el panel (por defecto `127.0.0.1`). |
| `BIND_IP6` | IPv6 donde escucha el juego (por defecto `::`, todas las direcciones). |
| `PANEL_BIND6` | IPv6 donde escucha el panel (por defecto `::1`, solo local). |
| `PANEL_USER` / `PANEL_PASSWORD` | Opcional: acceso inicial al panel en lugar de `admin` / `admin`. |

¹ Se aplican solo en el primer arranque; después, cámbialos en el panel (el `.ini` pasa a mandar).

**IPv6** funciona de serie en el juego y en el panel: define `BIND_IP6` / `PANEL_BIND6` con la IPv6 del servidor (el
panel abre en `http://[dirección]:8090`). **Los jugadores deben conectarse por IPv4**: el cliente del juego en Steam
se conecta por la red de Steam, que solo funciona en IPv4. Los puertos del juego siguen publicados en IPv6, listos para cuando el cliente lo soporte. El panel usa una red Docker
propia con IPv6 para ver la dirección real de cada visitante (el bloqueo de login es por persona). Si el host tiene
IPv6 desactivado, quita las líneas de puerto con `[…]` de `docker-compose.yml`.

## Operación

| Acción | Comando |
|---|---|
| Logs | `docker compose logs -f pz` |
| Reiniciar (guarda antes y actualiza el juego al arrancar) | `docker compose restart pz` |
| Detener / arrancar todo | `docker compose down` / `docker compose up -d` |
| Comando de administrador | `docker compose exec pz pzcmd servermsg "Hola"` |
| Otros comandos | `players`, `save`, `kick "nombre"`, `setaccesslevel "nombre" admin`, `adduser "nombre" "contraseña"` |

**Reiniciar desde el panel** avisa a los jugadores, guarda el mundo y cierra el juego; el contenedor `pz` sale y Docker
(`restart: unless-stopped`) lo vuelve a iniciar. El reinicio tarda alrededor de un minuto (más si el juego se actualiza).

**Detener desde el panel** crea `data/zomboid/.panel/hold`. Mientras exista, el contenedor `pz` sigue en marcha pero el
juego no arranca, ni siquiera tras reiniciar la máquina. Para iniciar sin el panel: `rm data/zomboid/.panel/hold`.

**¿Olvidaste la contraseña del panel?** Borra `data/zomboid/.panel/auth.json` y reinicia el panel
(`docker compose restart panel`). El acceso vuelve a ser `admin` / `admin` (o `PANEL_USER` / `PANEL_PASSWORD`).

## Mods del Workshop de Steam

1. Busca el mod en el [Workshop de Project Zomboid](https://steamcommunity.com/app/108600/workshop/) y copia el enlace
   de la página (el enlace de una colección añade todos sus mods).
2. En **Mods**, pégalo y pulsa **Añadir**. El panel muestra título, imagen, tamaño, si el autor marcó compatibilidad
   con la **Build 42** y los **Mod IDs** encontrados en la descripción. Desmarca los que no quieras.
3. **Guarda** y reinicia el servidor. El juego descarga los archivos de Steam al iniciar; los jugadores los descargan
   automáticamente al entrar.
4. Tras la descarga, el panel lee el `mod.info` de cada mod y muestra sus Mod IDs reales. Avisa cuando un Mod ID
   activado no existe en los archivos e indica actualizaciones publicadas en el Workshop.

El panel escribe `WorkshopItems=`, `Mods=` (formato de la Build 42, cada ID con `\` delante) y `Map=` (mapas de mods
antes del mapa base) en el `.ini` del servidor, con copia de seguridad automática. Usa **Orden de carga** para poner
frameworks y librerías primero. Usa solo mods marcados para la Build 42: los mods de la Build 41 suelen romper el mundo. La etiqueta "Build 42" la pone
cada autor y no es garantía: si un mod impide que el mundo cargue, el panel muestra **Error al iniciar** con la línea
del error. Desactiva el último mod añadido y el servidor lo reintenta solo; hasta entonces reintenta cada minuto.

## Copias de seguridad y restauración

- El juego crea una copia en cada arranque (guarda las últimas 5) y otra al cambiar de versión, en `data/zomboid/backups/`.
- En **Backups**, con el servidor detenido, elige una copia y qué restaurar: **mundo** (mapa, construcciones y
  personajes), **cuentas** (usuarios, niveles de acceso y bans) y/o **configuración**.
- Antes de cualquier restauración, el panel guarda una copia completa del estado actual en `data/zomboid/old-worlds/`,
  que también aparece en la lista y se puede restaurar.
- **Empezar un mundo nuevo** archiva el mundo actual en `old-worlds/` y conserva las cuentas y la configuración.
- Para copias externas, copia la carpeta `data/zomboid/`.

## Estructura

```
build/                Imagen del servidor (Debian + SteamCMD) y entrypoint
panel-rs/             Panel web (Rust: axum + tokio; frontend HTML/CSS/JS embebido en el binario)
  src/main.rs         Rutas HTTP, autenticación, estado, programación
  src/opts.rs         Lectura/validación/guardado de todas las opciones del .ini y del sandbox
  src/world.rs        Copias del mundo, restauración, mundo nuevo
  src/workshop.rs     Workshop de Steam: consulta, lectura de mod.info, Mods/Map
  src/auth.rs         Credenciales (argon2) y primer acceso
  src/rcon.rs         Cliente RCON
  static/             Interfaz
docker-compose.yml
.env.example
scripts/release.sh    Genera una versión (VERSION, Cargo.toml, tag)
CHANGELOG.md          Qué cambió en cada versión
VERSION               Versión actual
data/                 (se crea al ejecutar, no versionado) juego instalado, mundo, configuración, copias
```

Las pruebas del panel se ejecutan durante el build de la imagen (`cargo test`).

## Versiones y actualización

Las versiones siguen el [Versionado Semántico](https://semver.org/lang/es/) (`MAJOR.MINOR.PATCH`) y se publican como
[releases en GitHub](https://github.com/andrediashexa/project-zomboid-server/releases); lo que cambió en cada una está
en [CHANGELOG.md](CHANGELOG.md). El panel muestra la versión en la barra lateral.

Para actualizar (el mundo y la configuración en `data/` se conservan):

```bash
git fetch --tags
git checkout vX.Y.Z            # la versión que quieras
docker compose up -d --build
```

Un cambio de versión MAJOR significa que el changelog indica algo que debes hacer (por ejemplo, una variable del
`.env` renombrada).

## Contribuir

Este es un proyecto **de código abierto** y **las contribuciones son bienvenidas**: reportes de errores, ideas,
traducciones, documentación y código. Consulta [CONTRIBUTING.md](CONTRIBUTING.md) y no dudes en abrir un issue o un
pull request.

## Identidad visual

El logo, los iconos, los banners, los colores y la guía de marca están en [`assets/branding/`](assets/branding/README.md). El panel web usa la misma identidad (favicon, logo, paleta y fuentes).

## Licencia

[MIT](LICENSE): libre para usar, modificar y redistribuir.

## Seguridad

- **No expongas el panel a internet** sin un proxy inverso con HTTPS (o una VPN). Por defecto solo escucha en `127.0.0.1`.
- Cambia la contraseña por defecto `admin` / `admin` en el primer acceso.
- `.env` contiene contraseñas: mantenlo con `chmod 600` y fuera del control de versiones (ya está en `.gitignore`).

---

Project Zomboid es una marca de The Indie Stone. Este proyecto no está afiliado a The Indie Stone.
