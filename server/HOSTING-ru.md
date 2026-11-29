# Cyber Forge Arena — хостинг с аккаунтами

В корне архива находится `index.js` и команда `npm start`, поэтому Node-хостингу не нужно искать файл сервера во вложенной папке.

## Настройки хоста

- Runtime: Node.js 18 или новее (Node 19 на скриншоте поддерживается).
- Start command: `npm start` или `node index.js`.
- Если хост просит startup file: `index.js`.
- Порт берётся из `SERVER_PORT` или `PORT`; если хост не задаёт переменную автоматически, создай `PORT` со значением основного порта сервера из панели.
- Для сохранения аккаунтов включи постоянный диск и задай `DB_PATH` на нём, например `/data/cyberforge.json`.
- На HTTPS-хостинге включи `TRUST_PROXY=1`, если приложение работает за reverse proxy.
- Если игра размещена отдельно на `https://cyber-arena.freesrv.com`, задай `WEB_ORIGIN=https://cyber-arena.freesrv.com` и `COOKIE_SECURE=1`. Node API должен иметь доступный HTTPS-поддомен в той же зоне `freesrv.com`, например `https://cyber-arena-api.freesrv.com`.
- Хранилище рассчитано на один запущенный экземпляр; нескольким репликам нужна общая база данных.

Загружай содержимое архива так, чтобы `index.js`, `package.json`, `server/` и `dist-server/` оказались в корне проекта хоста. Не загружай только папку `dist-server`: в ней находится клиент игры, но нет API аккаунтов.

## Раздельный Website и Node API на Wispbyte

Статический Website не запускает `index.js`. Для раздельного размещения:

1. Оставь Node-сервер запущенным и задай в его Startup variables `WEB_ORIGIN=https://cyber-arena.freesrv.com`, `COOKIE_SECURE=1` и `TRUST_PROXY=1`.
2. Назначь Node-серверу свободный HTTPS-поддомен в той же зоне, например `cyber-arena-api.freesrv.com`. Поддомен должен проксировать запросы на основной порт приложения.
3. Открой этот адрес с `/api/health`; продолжай только если сервер вернул `{"ok":true}`.
4. В Website → File Manager открой `cyberforge-config.js` и укажи проверенный API origin без пути и без завершающего `/`, например `window.CYBERFORGE_API_BASE = 'https://cyber-arena-api.freesrv.com';`.
5. Загрузи содержимое `cyberforge-website-accounts.zip` в корень Website. В нём должны замениться `index.html`, `assets/` и `cyberforge-config.js`.

Клиент отправляет запросы с `credentials: include`. API отвечает только origin-у из `WEB_ORIGIN`; сессионная cookie остаётся `HttpOnly` и `SameSite=Lax`. Используй HTTPS и поддомены одной зоны: API на другом сайте не сможет надёжно хранить сессию в Safari из-за блокировки сторонних cookie.
