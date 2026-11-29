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

### Перед публикацией: реклама (блокер)

В Android-сборке не установлен AdMob, поэтому вместо рекламы показывается **тестовое окно** с таймером. В таком виде в Play выпускать нельзя.

1. Заведи приложение в [AdMob](https://admob.google.com), создай два блока: вознаграждаемый и межстраничный.
2. `npm i @capacitor-community/admob`, затем `npx cap sync android`.
3. В `src/services/adBridge.js` замени тестовые ID Google в `ADMOB_IDS` на свои.
4. В `android/app/src/main/AndroidManifest.xml` добавь свой App ID AdMob (`com.google.android.gms.ads.APPLICATION_ID`).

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

## Пересобрать всё заново

```powershell
npm test
npm run build:yandex            # → cyber-forge-yandex.zip
npm run android:sync            # web → Android
cd android; .\gradlew.bat bundleRelease assembleDebug
```
