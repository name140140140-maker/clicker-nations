# Pixel Lands — що змінилось

Стару гру Clicker Nations видалено й замінено новою — **Pixel Lands**. Геймплей і правила взято з прототипу `zahoplennia.html`; дизайн, код і сервер написано заново.

## Підсумок

- **Коротка гра** (5 хв, мала карта, 3 боти, без клікера) — правила, ціни, дохід і боти як у прототипі (`shared/config.js`, `shared/sim.js`).
- **Світ** — велика спільна карта (240×96), стан на сервері у Supabase чанками; Power дає лише клікер; клієнт надсилає тільки наміри, сервер усе перевіряє.
- **Потік**: мова (порядок за `language_code` Telegram) → нікнейм (порожнє = ім'я з Telegram) → меню (лідерборд справа вгорі, кнопки ніка й мови) → режими.
- **Дизайн**: яскрава піксельна пісочниця, дизайн-система (токени, піксельні кнопки/панелі/модалки), власний піксельний шрифт, власні піксельні SVG-іконки без емодзі, світла й темна теми Telegram, мінікарта, пауза, налаштування звуку й вібрації.
- Функцій Vercel тепер **4** (`game`, `support-cron`, `support-setup`, `support-webhook`) — було 12; нових функцій не додавав, серверна логіка лежить у `api/_game/*`.

## Що видалено

Усе, що належало старій грі (повний перелік файлів — у додатку):

- новини, економіка, банк, дрони, віруси й пандемія, дипломатія, старі війни, сезони й Battle Pass (Premium Pass на Telegram Stars: `create-invoice`, `webhook`, `webhook-setup`, `admin-price`), повтори карти, адмін-екрани (`whoami`), сповіщення про війни (`notify-war`), дрони (`drone-cleanup`, `drone-share`);
- стара карта на MapLibre з областями й містами; залежності `maplibre-gl`, `@turf/turf`, `topojson-*`, а також невикористані `lucide-react`, `@supabase/supabase-js` та інші;
- `public/data` і `public/img` (великі набори даних і картинки старої гри), скрипти їх генерації, старі тести, `REPORT.md`, застарілі `SECURITY.md` і `COPILOT_PROMPT.md` (замість них — нові), застарілий `package-lock.json` (дивись рішення №15).

## Що додано

`shared/` (правила, карти, симуляція), `api/_game/` (профіль, світ, клікер, база, пам'ять для тестів), `src/` (клієнт на канвасі без бібліотек), `supabase/migrations/` (2 файли), `public/fonts/`, `scripts/build-fonts.py`, 68 тестів у `tests/`, нові `README.md`, `SECURITY.md`, `.env.example`.

## Рішення, які я ухвалив (і чому)

1. **Карти.** Режим «Світ» використовує карту `world` 240×96 із прототипу; у короткій грі — 7 регіональних карт (Європа, Азія, Африка, Океанія, Південна й Північна Америка, Антарктида). У прототипі `world` теж була в списку короткої гри, але ТЗ каже «мала карта» для короткої гри й «велика» для «Світу», тому вона лише у «Світі».
2. **Час партії — 300 с**, як `CFG.time` у прототипі (вкладається в «до 10 хв»). Значення — в `shared/config.js`.
3. **Мертвий код прототипу не переносив**: `shield`, `rush`, `cd` ніколи не вмикались і не впливали на гру.
4. **Власник клітинки** — число: `0` нічия, `1…65535` id гравця (однаково в короткій грі, в прогнозі клієнта й на сервері).
5. **Захоплення — послідовне**: порядок клітинок у мазку важливий (наступна може стати сусідньою до щойно взятої), як `brush` у прототипі. Ціна: місто 100 → ворожа 20 → гора 15 → вільна 5 (місто дорожче навіть якщо чуже).
6. **Морські переправи пораховані заздалегідь і вшиті в дані карт** (той самий жадібний алгоритм «найближчий острів до вже з'єднаного»). Так карта світу будується за ~30 мс, а не секунди на слабкому телефоні; клієнт і сервер мають однакові сусідства.
7. **Крим — Україна.** Перевірив усі карти, де він є (Європа, Азія, Світ): уся суша півострова вже належала Україні; виправив по одній відірваній клітинці «Росії» біля західного краю Криму (Європа, Світ). Є тест `maps.test.mjs`.
8. **Клікер «Світу».** Рівень залежить від кількості тапів (10 рівнів: Power за тап 1→15, запас енергії 100→200, відновлення 2→5/с). Один тап коштує 1 енергії, тож швидше за відновлення Power не накрутити. У «Світі» Power береться **лише з тапів** (як у ТЗ), без пасивного доходу; міста — просто дорогі стратегічні клітинки.
9. **Старт у «Світі»:** 12 клітинок у вибраній країні (або «будь-де»), не впритул до чужих; якщо країна зайнята — в іншій; якщо вільного місця немає — відповідь 409.
10. **Чанки 40×32** (18 штук для карти 240×96), власники — Uint16 у base64. Зміна пишеться RPC `pl_world_commit` в одній транзакції (Power + чанки + подія) з перевіркою версій; паралельні запити одного гравця не можуть витратити Power двічі (тест).
11. **Опитування 2,5 с з дельтами** (`pl_world_log`, історія 15 хв; якщо в історії дірка — повний знімок). **Realtime не додавав**: дельти дешеві, одна REST-функція, менше рухомих частин; журнал подій уже готовий для переходу на Realtime.
12. **Сезони.** Усе прив'язане до `world_id`; у `pl_world_meta` вже є `season`, `status`, `starts_at`, `ends_at`. Новий сезон = новий `world_id` + чанки + зміна `CFG.world.worldId`.
13. **Лідерборд перемог — серверний** (`pl_leaderboard`). Коротка гра йде на клієнті, тому сервер приймає результат лише з квитком `game-start`, збігом карти та правдоподібним часом (20–900 с). Рішучий чит це не зупинить (див. «Відомі обмеження»).
14. **Бот підтримки залишив без змін** (`support-*.js`, cron): це окрема інфраструктура, не гра. Він ще шукає в `kv_store` старі записи гравців для контексту — якщо їх немає, просто пропускає. В налаштуваннях з'явилась кнопка «Підтримка», якщо задано `VITE_SUPPORT_BOT_USERNAME`. З `api/_security.js` прибрав невикористану `adminIds()` (там був жорстко прописаний Telegram ID).
15. **`package-lock.json` не включено**: старий застарів (інші залежності), а згенерувати правильний без мережі я не міг. `npm install` створить новий — закоміть його.
16. **Залежності:** лишились `react`, `react-dom`, `vite`, `@vitejs/plugin-react`. Сервер ходить у Supabase через `fetch` (PostgREST + RPC), як і раніше, тому `@supabase/supabase-js` не потрібен.
17. **Шрифти без CDN.** Заголовки — власний піксельний шрифт 5×7 (згенерований `scripts/build-fonts.py`, включно з українською й російською кирилицею), текст — підмножина Fira Sans (OFL 1.1, ліцензія лежить поруч). Розміри піксельного шрифту кратні 10px, щоб пікселі лягали на цілі пікселі екрана.
18. **Telegram:** `themeParams` → CSS-змінні (поверхні й текст беруть кольори Telegram, світла/темна тема), safe-area (системна + Telegram), нативна `BackButton`, `HapticFeedback` на захопленні, `expand()`, `disableVerticalSwipes()`, підтвердження закриття під час короткої гри.
19. **Мазок пальцем стартує з короткою затримкою (80 мс)**, щоб перший палець щипка-масштабування не захоплював клітинку, поки ще немає другого. (Знайшов E2E-тестом.)
20. **CSP** у `vercel.json` звужено: без Google Fonts, protomaps, ipwho.is і Supabase у `connect-src` — клієнт тепер ходить лише на власне `/api`.

## Що потрібно зробити вручну

0. **Міграції Supabase вже застосовано** до проєкту `zrpwgavfploiaqrqpcvv` (перша спроба впиралась у підтвердження доступу, друга пройшла): `pixel_lands_schema` і `pixel_lands_world_seed`. Я перевірив результат запитами:
   - створено 4 таблиці `pl_*` і 2 функції; світ `main`: **18 чанків**, `seq = 0`, довжина чанка 3416 (base64 без переносів);
   - RLS увімкнено на всіх `pl_*`; для `anon` і `authenticated` немає ні доступу до таблиць, ні `execute` на функціях, `service_role` — є;
   - **функціональний тест SQL на справжньому Postgres** (у транзакції, яку я навмисно відкотив — у базі нічого не лишилось): `pl_world_commit` повернув `{ok:true, seq:1, ver:1}` для коректного запису, `conflict:"player"` для застарілої версії гравця, `conflict:"chunk"` для застарілої версії чанка, а запис без події не збільшив `seq`; `pl_leaderboard` правильно впорядкував гравців за перемогами й партіями й порахував місце гравця;
   - після тесту: 0 гравців, 0 рядків журналу, `seq = 0`, версії чанків 0;
   - Supabase-advisor для нових таблиць показує лише INFO «RLS увімкнено, політик немає» — так задумано (ходить тільки сервер через `service_role`).
   Файли в `supabase/migrations/` ідемпотентні: якщо колись запустиш `npx supabase db push`, він просто повторить `create … if not exists`/`create or replace` (версії міграцій у журналі Supabase мають власні мітки часу).
   Побічне спостереження (не моє, не чіпав): advisor також показує WARN про розширення `pg_net` у схемі `public` і про функцію `public.kv_guard_players()`, яку може виконувати `anon`.
1. **Старе завдання pg_cron** для дронів: у Supabase SQL Editor виконай `select cron.unschedule('drone-replays-cleanup');` (якщо воно є) — ендпоінта `drone-cleanup` більше немає. Бакет Storage `drone-replays` і старі дані `kv_store` можна видалити пізніше; я їх не чіпав.
2. **Webhook основного бота.** Стару функцію `/api/webhook` (Telegram Stars) видалено. Якщо в бота ще виставлений webhook на неї, виклич `https://api.telegram.org/bot<BOT_TOKEN>/deleteWebhook`. Токена я не бачив і не використовував.
3. **Змінні Vercel**, які більше не потрібні: `WEBAPP_URL`, `TELEGRAM_WEBHOOK_SECRET`, `ADMIN_TELEGRAM_IDS`. Потрібні: `BOT_TOKEN`, `SUPABASE_SERVICE_KEY`, `CRON_SECRET`, `SUPPORT_*` (див. `.env.example`). Нічого в `.env` я не змінював і доступу до Vercel не використовував.

## Як перевірити гру

1. `npm install && npm test && npm run build`.
2. Задеплой (або `npx vercel dev`) і відкрий гру через бота в Telegram.
3. **Потік:** мова (перша кнопка — мова Telegram) → «ОК» → нікнейм (порожнє + «ОК» = ім'я з Telegram) → меню.
4. **Коротка гра:** «Коротка гра» → карта й країна → «Грати» → «Атакувати» → води пальцем по клітинках поруч зі своїми (підсвічені, видно ціни); вимкнений режим лише рухає карту, два пальці масштабують; пауза, мінікарта.
5. **Світ:** «Світ» → вибір країни → тапай по кристалу (Power росте, енергія витрачається) → «Атакувати» й малюй по сусідніх клітинках. Другий гравець бачить твої зміни за 2–3 с. Вимкни інтернет на кілька секунд — захоплення дочекаються зв'язку й відправляться.
6. Лідерборд оновлюється після перемоги в короткій грі (потрібна партія ≥ 20 с).

## Що перевірено, а що ні

**Перевірено:**
- `node --test`: **68 тестів проходять** (правила захоплення й ціни, карти й Крим, симуляція й боти, клікер, чанки, спавн, i18n, серверна валідація «Світу» й профілю, інтеграція клієнта з сервером, іконки).
- Клієнт зібрано **esbuild** з тих самих джерел (імпорти, JSX, CSS) і пройдено в **Chromium (Playwright, 390×844 і малі екрани 360×640 / 320×568)** із підробленим Telegram WebApp, справжніми серверними обробниками й підписом initData: мова → нік → меню → коротка гра (малювання, пауза, кінець партії) → «Світ» (join, клікер, захоплення, двоє гравців, розрив зв'язку й відновлення) → профіль на іншому пристрої, темна й світла теми, BackButton, масштаб двома пальцями. Помилок у консолі немає.
- Витрати на CPU: створення карти світу ≈ 52 мс, кадр ≈ 0,03 мс (змінюються лише змінені клітинки), крок симуляції ≈ 0,2 мс.
- **SQL у справжньому Supabase**: міграції застосовано, функції `pl_world_commit` і `pl_leaderboard` випробувано (див. пункт 0 вище).
- Скрипти з `COPILOT_PROMPT.md` (кроки 1–4) прогнано на копії старого репозиторію з підкинутими `.env`, `.devcontainer`, `.github`: видаляється 161 застарілий файл, захищене лишається, дерево після оновлення збігається з архівом, 68 тестів проходять.

**НЕ перевірено (чесно):**
- `npm install` і `npm run build` (Vite) — у пісочниці немає мережі, тож запускай їх сам (або Copilot за `COPILOT_PROMPT.md`). Конфіг Vite мінімальний, але реальної збірки Vite я не бачив.
- Серверний код проти **справжнього** PostgREST (`api/_game/db.js`): його перевірено лише проти пам'яті-імітації з тією ж семантикою; SQL-функції, на які він спирається, випробувано на справжній базі. Тож першого реального запиту варто доглянути (Vercel → Logs).
- Робота у справжньому Telegram на телефоні та реальний fps на слабкому пристрої (міряв лише десктопний Chromium без GPU).

## Відомі обмеження

- Результат короткої гри не можна перевірити на сервері (гра на клієнті): лідерборд перемог захищений квитком і часовими межами, але не від рішучого чита.
- Ліміти швидкості — у межах одного інстансу serverless-функції.
- Ключ `initData` дійсний 24 години: якщо Mini App відкритий довше, запити «Світу» перестануть проходити, поки гру не перевідкриють.
- Гравців у «Світі» до 65 535 (id власника — Uint16); при потребі розширюється до Uint32.

## Додаток: повний перелік видалених файлів (162)

```
# (корінь) (3)
COPILOT_PROMPT.md
REPORT.md
package-lock.json
# api (24)
api/_game/admin-map-send.js
api/_game/admin-pandemic.js
api/_game/admin-player.js
api/_game/admin-season-reset.js
api/_game/admin-tg-notify.js
api/_game/admin-tv-timer.js
api/_game/bank.js
api/_game/claim-season-reward.js
api/_game/kv.js
api/_game/leader.js
api/_game/mapdata.js
api/_game/notify-war-event.js
api/_game/progress.js
api/_game/publicPlayer.js
api/_game/pwrStore.js
api/_game/state.js
api/admin-price.js
api/create-invoice.js
api/drone-cleanup.js
api/drone-share.js
api/notify-war.js
api/webhook-setup.js
api/webhook.js
api/whoami.js
# dist (1)
dist/index.html
# public (53)
public/data/biomes.json
public/data/cities.json
public/data/decor.json
public/data/region-owners.json
public/data/world-regions-index.json
public/data/world-regions.geojson
public/data/world-regions/world-regions-000.geojson
public/data/world-regions/world-regions-001.geojson
public/data/world-topology-lite.json
public/data/world-topology.json
public/img/avatar-crown-pillow.webp
public/img/avatar-donkey.webp
public/img/avatar-king-crowned.webp
public/img/avatar-knight-banner.webp
public/img/avatar-knight-blue.webp
public/img/avatar-knight-gold.webp
public/img/avatar-lion-warlord.webp
public/img/avatar-prince.webp
public/img/avatar-sword.webp
public/img/avatar-wanderer.webp
public/img/avatar-warrior.webp
public/img/badge-icon-blue1.webp
public/img/badge-icon-blue2.webp
public/img/badge-icon-blue3.webp
public/img/badge-icon-bronze1.webp
public/img/badge-icon-bronze2.webp
public/img/badge-icon-bronze3.webp
public/img/badge-icon-gold1.webp
public/img/badge-icon-gold2.webp
public/img/badge-icon-gold3.webp
public/img/badge-icon-purple1.webp
public/img/badge-icon-purple2.webp
public/img/badge-icon-purple3.webp
public/img/badge-icon-silver1.webp
public/img/badge-icon-silver2.webp
public/img/badge-icon-silver3.webp
public/img/banner-campfire.jpg
public/img/banner-cliffside.jpg
public/img/banner-grand-castle.jpg
public/img/banner-kings-view.jpg
public/img/banner-march.jpg
public/img/banner-meadow.jpg
public/img/bg-1cb01a84.jpg
public/img/bg-f12dcba3.jpg
public/img/blocked-bg.webp
public/img/globy-idle-img.jpg
public/img/globy-point-img.jpg
public/img/globy-present-img.jpg
public/img/globy-wave-img.jpg
public/img/globy-wave2-img.jpg
public/img/maintenance-bg.webp
public/img/season-banner-img.jpg
public/img/shop-banner-img.jpg
# scripts (7)
scripts/build-cities.mjs
scripts/build-region-owners.mjs
scripts/build-topology.mjs
scripts/fetch-regions.mjs
scripts/repair-regions.mjs
scripts/repair-topology.mjs
scripts/simplify-topology.mjs
# src (64)
src/DroneGame.jsx
src/LoadingScreen.jsx
src/MaintenanceScreen.jsx
src/NewsBroadcast.jsx
src/NewsPaper.jsx
src/SniperGame.jsx
src/TerritoryMap.jsx
src/achievements.js
src/app/shared.jsx
src/bank.js
src/changelog.js
src/clicker/ClickerScreen.jsx
src/clicker/Planet.jsx
src/clicker/clicker.css
src/clicker/combo.js
src/clicker/fx.js
src/clicker/progress.js
src/core/feel.js
src/core/gameApi.js
src/core/schedulerCore.js
src/core/store.js
src/core/storeCore.js
src/core/ticker.js
src/countryGeo.js
src/cureCost.js
src/droneModels.js
src/droneStrike.js
src/fakeNews.js
src/features.js
src/map/README.md
src/map/cities.js
src/map/colors.js
src/map/dataUrls.js
src/map/exportImage.js
src/map/geo.js
src/map/geoLabels.js
src/map/regionsModel.js
src/map/replay.js
src/map/textures.js
src/nations.js
src/pandemic.js
src/population.js
src/powerApi.js
src/progressData.js
src/realCountries.js
src/replayShare.js
src/screens/AdminPlayersView.jsx
src/screens/AntarcticaCard.jsx
src/screens/DiplomacyPanel.jsx
src/screens/HQScreen.jsx
src/screens/LeaderboardScreen.jsx
src/screens/MailScreen.jsx
src/screens/MapReplayModal.jsx
src/screens/MapScreen.jsx
src/screens/OnboardingScreen.jsx
src/screens/ProfileScreen.jsx
src/screens/SeasonScreen.jsx
src/screens/SettingsScreen.jsx
src/screens/TutorialModal.jsx
src/styles/legacy.css
src/styles/theme-c.css
src/supabaseStorage.js
src/virusStats.js
src/worldEvents.js
# tests (10)
tests/clicker.test.mjs
tests/droneStrike.test.mjs
tests/fakeNews.test.mjs
tests/gameApi.test.mjs
tests/publicPlayer.test.mjs
tests/pure.test.mjs
tests/regionsModel.test.mjs
tests/scheduler.test.mjs
tests/store.test.mjs
tests/topology.test.mjs
```
