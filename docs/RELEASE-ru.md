# Выпуск Cyber-Forge Arena 2.1

Две площадки: **Google Play** (Android-приложение) и **Яндекс Игры** (веб). Готовые файлы лежат в папке `release/` (в git не попадает).

```
release/
  google-play/
    cyber-forge-arena-2.1-unsigned.aab   ← для Play, но сначала подписать (шаг 1–3 ниже)
    cyber-forge-arena-2.1-test.apk       ← поставить на телефон и проверить, в Play не загружать
  yandex-games/
    cyber-forge-yandex-2.1.zip           ← загружать в консоль Яндекс Игр как есть
```

## Google Play

### Перед публикацией: свои ID AdMob

AdMob подключён (`@capacitor-community/admob` 8.5.1, окно согласия Google UMP для ЕС включено). Сейчас стоят **тестовые ID Google**: показывается реклама с пометкой «Test Ad», денег она не приносит. Перед выпуском:

1. В [AdMob](https://admob.google.com) добавь приложение (Android, пакет `uz.abdulloh.cyberforge`) и создай два блока: **вознаграждаемый** и **межстраничный**.
2. App ID (`ca-app-pub-…~…`) впиши в `android/gradle.properties` → `ADMOB_APP_ID=`.
3. ID блоков (`ca-app-pub-…/…`) впиши в `src/services/adBridge.js` → `ADMOB_IDS`. Как только там не тестовые ID, игра сама выключает тестовый режим.
4. Пересобери (шаг 2 ниже). Свою рекламу на своём телефоне не нажимай: AdMob может заблокировать аккаунт за недействительные клики. Для проверки добавь телефон в тестовые устройства в консоли AdMob.

### 1. Ключ загрузки (один раз)

Ключ и пароли — только твои. Не теряй файл ключа и пароль: без них не выпустить обновление (при Play App Signing ключ загрузки можно сбросить через поддержку, но это долго).

```powershell
cd android
& "C:\Program Files\Eclipse Adoptium\jdk-21.0.13.10002-hotspot\bin\keytool.exe" -genkeypair -v -keystore cyberforge-upload.jks -alias cyberforge -keyalg RSA -keysize 2048 -validity 10000
```

keytool спросит пароль и имя — вводи свои. Затем скопируй `android/keystore.properties.example` в `android/keystore.properties` и впиши туда свои пароли. Оба файла (`*.jks` и `keystore.properties`) уже в `.gitignore`.

Сделай резервную копию `cyberforge-upload.jks` и паролей вне компьютера (менеджер паролей, флешка).

### 2. Подписанная сборка

```powershell
npm run android:sync
cd android
$env:JAVA_HOME = "C:\Program Files\Eclipse Adoptium\jdk-21.0.13.10002-hotspot"
.\gradlew.bat bundleRelease
```

Подписанный файл: `android/app/build/outputs/bundle/release/app-release.aab`. Если `keystore.properties` нет, сборка выйдет неподписанной, и Play её не примет.

### 3. Play Console

- Приложение → создать, пакет `uz.abdulloh.cyberforge`, версия 2.1 (versionCode 2). Каждое следующее обновление: увеличь `versionCode` в `android/app/build.gradle`.
- Включи **Play App Signing** и загрузи AAB во «Внутреннее тестирование», потом в продакшен.
- Обязательные разделы: политика конфиденциальности (URL), «Безопасность данных» (реклама AdMob собирает рекламный ID), возрастной рейтинг (анкета IARC), целевая аудитория, «Содержит рекламу: да».
- Графика: иконка 512×512, баннер 1024×500, минимум 2 скриншота телефона.

## Яндекс Игры

1. [Консоль разработчика](https://games.yandex.ru/console) → игра → «Черновик» → загрузи `cyber-forge-yandex-2.1.zip`.
2. Внутри уже: Яндекс SDK (`/sdk.js`), сигнал готовности (`LoadingAPI.ready`), старт/стоп геймплея (`GameplayAPI`), настоящая реклама вместо тестового окна, пауза звука на время рекламы, сохранение в аккаунт игрока. Скрипта Telegram в этой сборке нет.
3. Заполни: иконка 512×512, обложка 800×470, скриншоты, описание на русском (и английском, если включаешь другие языки), возраст.
4. Отправь на модерацию.

## APK для тестеров (тестовая реклама)

Чтобы раздать APK друзьям и не рисковать аккаунтом AdMob, собери его с тестовой рекламой Google («Test Ad», денег не приносит):

```powershell
npm run android:sync:test
cd android
.\gradlew.bat assembleDebug -PADMOB_APP_ID=ca-app-pub-3940256099942544~3347511713
```

Перед сборкой для Google Play снова запусти обычный `npm run android:sync`, иначе в приложение попадёт тестовая реклама.

## Пересобрать всё заново

```powershell
npm test
npm run build:yandex            # → cyber-forge-yandex.zip
npm run android:sync            # web → Android
cd android; .\gradlew.bat bundleRelease assembleDebug
```
