# Лабораторна 1 — покроковий гайд: запуск, експерименти, скріншоти

Усі команди — для PowerShell з кореня репозиторію (`D:\NULP\Term_11\SW_Optimization\trackmates`), якщо не сказано інше.
Для кожного етапу: **як запустити → що скрінити → що можна крутити → чого очікувати**.

---

## 0. Підготовка (один раз)

1. **Залежності та збірка**

   ```powershell
   npm install
   npm run build:shared
   npm run build:backend
   ```

2. **`apps/backend/.env`** має існувати (шаблон — `.env.example`), міграції застосовані:

   ```powershell
   npm run migrate:dev -w apps/backend
   ```

3. **Docker Desktop**. Встановлений у `C:\Users\roman\AppData\Local\Programs\DockerDesktop` і не доданий у PATH.
   Запусти Docker Desktop з меню «Пуск» (або один раз додай `...\DockerDesktop\resources\bin` у PATH), потім:

   ```powershell
   docker compose up -d
   ```

   | Сервіс     | Адреса                 | Навіщо                       |
   | ---------- | ---------------------- | ---------------------------- |
   | Jaeger     | http://localhost:16686 | трейси                       |
   | Prometheus | http://localhost:9090  | метрики (Status → Targets)   |
   | Grafana    | http://localhost:3002  | дашборд «TrackMates backend» |

   Зупинити: `docker compose down` (дані Prometheus/Grafana зберігаються у volumes).

4. **Бекенд**. Для звичайної роботи і трейсів — dev-режим:

   ```powershell
   npm run start:dev -w apps/backend
   ```

   Для вимірювань продуктивності краще зібрана версія (без watch, без трейсингу — «чистий» застосунок):

   ```powershell
   npm run start:prof -w apps/backend
   ```

5. **Перевірка**: http://localhost:3001/health і http://localhost:3001/metrics відповідають, у Prometheus → Targets ціль `trackmates-backend` у стані **UP**.

> **Про точність вимірів.** На ноутбуці з Windows абсолютні числа «гуляють» у 2–5 разів (фонові програми, P/E-ядра, енергозбереження).
> Перед вимірами закрий браузер/IDE, підключи зарядку, запускай тест із термінала, який у фокусі.
> **Порівнюй варіанти почергово (A → B → A → B)** і дивись на відношення, а не на абсолютні значення з різних запусків.

---

## 1. Навантажувальний тест (завдання 2: CPU, I/O, memory)

### Запуск

Бекенд запущений (краще `start:prof`), у другому терміналі:

```powershell
npm run load-test -w apps/backend -- --url http://localhost:3001 --label my-run --duration 20
```

Результати — `docs/lab1/results/my-run.md` (таблиці) і `.json`.

### Параметри скрипта

| Параметр        | За замовчуванням | Що змінює                                                                                                          |
| --------------- | ---------------- | ------------------------------------------------------------------------------------------------------------------ |
| `--connections` | 10               | кількість одночасних з'єднань (навантаження)                                                                       |
| `--duration`    | 15               | секунд на кожен сценарій                                                                                           |
| `--scenarios`   | усі              | вибрати: `health,authenticated-user,activities,followings,potential-followings,user-courses,sign-in,upload-avatar` |
| `--users`       | 30               | скільки тестових користувачів створити (більше → більше даних у БД)                                                |
| `--label`       | run-<час>        | ім'я файлу з результатами                                                                                          |

Приклад — тільки два сценарії, сильніше навантаження:

```powershell
npm run load-test -w apps/backend -- --url http://localhost:3001 --scenarios activities,sign-in --connections 50 --duration 15 --label c50
```

### Експерименти

| Експеримент                     | Як                                                                                                         | Чого очікувати                                                                                                                                |
| ------------------------------- | ---------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------- |
| **Залежність від навантаження** | прогнати `--connections` 1, 10, 50, 100 з однаковим `--label`-префіксом                                    | req/s росте до ~10 з'єднань і далі стоїть (упор в одне ядро), а затримка p99 росте лінійно — класичне насичення (закон Літтла)                |
| **Пул потоків bcrypt**          | перед запуском бекенду: `$env:UV_THREADPOOL_SIZE=8` (потім 12), сценарій `sign-in`                         | `sign-in` req/s має зрости майже пропорційно (4 → 8 потоків ≈ ×2), CPU ≈ 800 %                                                                |
| **Складність bcrypt**           | `SALT_ROUNDS` у `apps/backend/src/libs/modules/encrypt/libs/constants/constants.ts` (10 → 12), перезібрати | кожен +1 раунд ≈ ×2 часу хешування: при 12 вхід ≈ у 4 рази повільніший. Старі паролі продовжують працювати (сіль зберігається в БД)           |
| **Розмір пулу з'єднань БД**     | у `.env`: `DB_POOL_MAX=2`, потім `20`                                                                      | при 2 — у Grafana з'являється `pending` у «DB connection pool», затримка росте; при 20 — різниці майже немає (упор у CPU, не в БД)            |
| **Ціна логування**              | `$env:LOG_FORMAT="pretty"` vs `"json"`; `$env:LOG_LEVEL="warn"` vs `"info"`                                | pretty-формат помітно повільніший під навантаженням; `warn` прибирає запис «Request completed» на кожен запит → кілька % пропускної здатності |
| **Обсяг даних**                 | `--users 300` (або більше)                                                                                 | сценарії `potential-followings`, `followings` сповільнюються — видно, як запити масштабуються з даними                                        |

### Що скрінити

- вивід команди `load-test` у терміналі;
- таблицю з `docs/lab1/results/<label>.md` (відкрити в VS Code → Preview);
- `http://localhost:3001/health` під час навантаження (CPU, heap, event loop).

### Додатково

Періодичний лог стану процесу: у `.env` поставити `RUNTIME_STATS_INTERVAL_MS=5000` — кожні 5 с у лозі запис «Runtime stats».

> Тест створює користувачів `loadtest.user<N>@trackmates.test` (пароль — у `apps/backend/scripts/load-test.ts`) і завантажує аватари — файли тест видаляє сам, а рядки в таблиці `files` залишаються.

---

### Реалістичні дані для тесту (важливо)

Без даних стрічка (`activities`) і курси (`user-courses`) порожні, і тест міряє «порожній» прохід. Наповнення БД:

```powershell
cd apps\backend
# 1. один раз створити тестових користувачів (якщо ще не створені)
npm run load-test -- --url http://localhost:3001 --scenarios health
# 2. наповнити: 50 курсів × 10 розділів, по 5 курсів на користувача, 60 % розділів пройдено
npx tsx scripts/seed-load-data.ts
# прибрати всі тестові курси, активності, лайки й коментарі
npx tsx scripts/seed-load-data.ts --clean
```

| Параметр             | За замовчуванням | Що змінює                                  |
| -------------------- | ---------------- | ------------------------------------------ |
| `--courses`          | 50               | курсів у каталозі                          |
| `--sections`         | 10               | розділів у курсі                           |
| `--courses-per-user` | 5                | курсів у кожного тестового користувача     |
| `--completion`       | 0.6              | частка пройдених розділів (= активності)   |
| `--likes`            | 2                | середня кількість лайків на активність     |
| `--comments`         | 1                | середня кількість коментарів на активність |

Активностей = користувачів × courses-per-user × sections × completion (30 × 5 × 10 × 0,6 = 900).
Скрипт щоразу спочатку видаляє попередні тестові дані, тому його можна запускати повторно з іншими параметрами.

### Експеримент: залежність від обсягу даних

```powershell
npx tsx scripts/seed-load-data.ts --courses-per-user 1 --sections 5 --completion 0.4   # 60 активностей
npm run load-test -- --url http://localhost:3001 --scenarios activities,user-courses --duration 15 --label vol-60
npx tsx scripts/seed-load-data.ts --courses-per-user 20 --sections 10 --completion 0.8  # 4800 активностей
npm run load-test -- --url http://localhost:3001 --scenarios activities,user-courses --duration 15 --label vol-4800
npx tsx scripts/explain-feed.ts 3     # SQL стрічки + EXPLAIN ANALYZE (3 — id loadtest.user0)
```

Очікування: стрічка ≈ 600 → ≈ 60 req/s, CPU бекенду падає (чекає на PostgreSQL), у `EXPLAIN` — `Seq Scan on activity_likes` / `comments` у SubPlan-ах.
Після експерименту поверни базовий обсяг: `npx tsx scripts/seed-load-data.ts`.

---

## 2. Логування (завдання 3)

### Запуск і перевірка

```powershell
curl.exe -i -H "x-request-id: my-test-1" http://localhost:3001/api/v1/users/1
```

У відповіді — `x-request-id: my-test-1` і `x-trace-id: ...`, у лозі бекенду — запис «Request completed» з тим самим `reqId` і `trace_id`.

### Що крутити (`apps/backend/.env`)

| Змінна                      | Значення                            | Ефект                                                         |
| --------------------------- | ----------------------------------- | ------------------------------------------------------------- |
| `LOG_LEVEL`                 | `debug` / `info` / `warn` / `error` | `debug` показує ще й реєстрацію маршрутів і запити до статики |
| `LOG_FORMAT`                | `pretty` / `json`                   | читабельно для людини / для машин (ELK, Loki)                 |
| `LOG_FILE`                  | наприклад `logs/backend.log`        | дублює JSON-логи у файл                                       |
| `RUNTIME_STATS_INTERVAL_MS` | `5000`                              | періодичний запис CPU / пам'яті / event loop                  |

Пошук у файлі логів (PowerShell):

```powershell
Select-String -Path apps\backend\logs\backend.log -Pattern '"statusCode":5'
```

### Що скрінити

- відповідь із заголовками `x-request-id` / `x-trace-id` і відповідний рядок логу.

### Де в коді

- логер: `apps/backend/src/libs/modules/logger/base-logger.module.ts`
- запис на кожен запит, `x-request-id`, обробка помилок: `apps/backend/src/libs/modules/server-application/base-server-application.ts` (`initRequestLogging`, `initErrorHandler`)

---

## 3. Трейсинг (завдання 3)

### Запуск

Docker-стек запущений, бекенд у dev-режимі (`npm run start:dev -w apps/backend`) — трейси летять у Jaeger автоматично.
Зроби кілька запитів (відкрий фронтенд `npm run start:dev -w apps/frontend` → http://localhost:3000 і поклікай, або запусти `load-test`).
Jaeger → Service `trackmates-backend` → **Find Traces** → відкрий будь-який трейс.

Знайти трейс конкретного запиту: скопіюй `x-trace-id` з відповіді і встав у поле «Lookup by Trace ID».

### Що крутити (`.env` або `$env:` перед запуском)

| Змінна                                            | Значення                           | Ефект                                                        |
| ------------------------------------------------- | ---------------------------------- | ------------------------------------------------------------ |
| `OTEL_SDK_DISABLED`                               | `true`                             | повністю вимкнути трейсинг                                   |
| `OTEL_TRACES_EXPORTER`                            | `otlp` / `console` / `none`        | у Jaeger / у консоль / створювати спани, але нікуди не слати |
| `OTEL_TRACES_SAMPLER` + `OTEL_TRACES_SAMPLER_ARG` | `parentbased_traceidratio` + `0.1` | зберігати лише 10 % трейсів                                  |
| `OTEL_SERVICE_NAME`                               | будь-яке ім'я                      | назва сервісу в Jaeger                                       |

### Експерименти

| Експеримент               | Як                                                                                                                                                                                                               | Чого очікувати                                                                             |
| ------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------ |
| **Ціна трейсингу**        | `npm run start:prof -w apps/backend` (без трейсингу) vs `npm run start:prof:tracing -w apps/backend` (з трейсингом, бажано `$env:OTEL_TRACES_EXPORTER="none"` або запущений Jaeger), однакові сценарії почергово | −15…−17 % req/s на ендпоінтах з БД                                                         |
| **Експорт у «нікуди»**    | зупинити Jaeger (`docker compose stop jaeger`), `OTEL_TRACES_EXPORTER=otlp`                                                                                                                                      | продуктивність падає в рази — невдалі спроби відправки; тому без колектора ставлять `none` |
| **Холодний старт**        | перезапусти бекенд і відкрий трейс найпершого запиту                                                                                                                                                             | 6 зайвих спанів `pg.query … information_schema.columns` — ORM вантажить метадані таблиць   |
| **Вартість авторизації**  | трейс будь-якого захищеного запиту                                                                                                                                                                               | у спані `onRequest` (плагін авторизації) — окремий SQL-запит користувача на кожен запит    |
| **Розподілений трейсинг** | запит, що йде у зовнішній API: пошук курсів edX у фронтенді (Add course)                                                                                                                                         | у трейсі з'являється вихідний HTTP-спан до `courses.edx.org` із заголовком `traceparent`   |

### Що скрінити

- Jaeger Search зі списком трейсів;
- відкритий трейс (бажано холодний старт або запит зі зовнішнім API);
- опційно: System Architecture / Deep Dependency Graph.

### Де в коді

- `apps/backend/src/instrumentation.ts` — які інструментації увімкнені, ігноровані шляхи, налаштування pg.

---

## 4. Профілювання (завдання 4)

### Автоматичний режим (рекомендовано)

Спочатку `npm run build:backend`. Потім з `apps/backend`:

```powershell
cd apps\backend
npm run profile -- --mode cpu --scenarios activities --duration 15 --label cpu-activities
```

Скрипт сам запускає бекенд на порту 3101 під профайлером, дає навантаження, зупиняє й пише в `docs/lab1/profiles/`:
`cpu-activities.cpuprofile` + `cpu-activities-summary.md` (топ пакетів і функцій за CPU).

| Параметр      | Значення                                |
| ------------- | --------------------------------------- |
| `--mode`      | `cpu` або `heap` (пам'ять)              |
| `--tracing`   | увімкнути OpenTelemetry під час профілю |
| `--scenarios` | ті самі сценарії, що в load-test        |
| `--duration`  | секунд на сценарій                      |
| `--label`     | ім'я файлів                             |

### Перегляд профілю (для скріншотів)

- **Chrome**: F12 → вкладка **Performance** → кнопка «Load profile» → вибрати `.cpuprofile` → вкладка Bottom-Up / Call Tree / flame chart;
- **https://www.speedscope.app** → перетягнути файл → режими Time Order / Left Heavy / Sandwich (дуже наочно);
- heap-профіль: Chrome F12 → **Memory** → Load → `.heapprofile`.

### Експерименти

| Експеримент                 | Команда                                                               | На що дивитись                                                                |
| --------------------------- | --------------------------------------------------------------------- | ----------------------------------------------------------------------------- |
| Порівняти ендпоінти         | `--scenarios authenticated-user`, потім `activities`, потім `sign-in` | у `sign-in` основний потік простоює (bcrypt у пулі), у решти — objection/knex |
| Вплив трейсингу на CPU      | той самий сценарій з `--tracing` і без                                | пакети `@opentelemetry/*` у топі                                              |
| Пам'ять                     | `--mode heap --scenarios activities,upload-avatar`                    | що утримується після навантаження (витоки)                                    |
| Мікробенчмарк БД            | `npx tsx scripts/db-benchmark.ts 3 1000` (3 — id користувача)         | сирий SQL vs knex vs objection `withGraphJoined`                              |
| Статистика БД і план запиту | `npx tsx scripts/db-diagnostics.ts 3`                                 | розміри таблиць, seq_scan, `EXPLAIN ANALYZE`                                  |

Ручний режим (без скрипта): `npm run profile:cpu` → дати навантаження → **Ctrl+C** → файл у `apps/backend/profiles/`.
Або `npm run profile:inspect` → у Chrome відкрити `chrome://inspect` → «Open dedicated DevTools for Node» → Profiler → Record.

### Експеримент з оптимізацією (найцікавіший для звіту)

Головна знахідка — плагін авторизації на кожен запит робить важкий ORM-запит. Можна перевірити ефект кешу.
У `apps/backend/src/libs/plugins/authorization/authorization.plugin.ts` замінити рядок
`const user = await userService.findById(userId);` на кеш на 30 секунд:

```text
// на рівні модуля (над const authorization = ...)
const userCache = new Map<
  number,
  { expiresAt: number; user: UserAuthResponseDto }
>();
const USER_CACHE_TTL_MS = 30_000;

// всередині хука замість findById:
const cached = userCache.get(userId);
let user = cached && cached.expiresAt > Date.now() ? cached.user : null;

if (!user) {
  user = await userService.findById(userId);
  if (user) {
    userCache.set(userId, { expiresAt: Date.now() + USER_CACHE_TTL_MS, user });
  }
}
```

(імпорт: `import { type UserAuthResponseDto } from "~/modules/users/users.js";`)

Перезібрати (`npm run build:backend`) і прогнати `--scenarios authenticated-user,activities` до/після.
Очікування: `authenticated-user` — у рази швидше, `activities` — помітно швидше; у трейсі зникає SQL-спан в `onRequest`.
Мінус (написати у звіті): зміни прав/підписки застосовуються із затримкою до 30 с. Після експерименту зміни можна відкотити (`git checkout -- apps/backend/src/libs/plugins/authorization/authorization.plugin.ts`).

### Експеримент з індексами (найбільший ефект — стрічка)

Створити міграцію `npm run migrate:dev:make -w apps/backend -- add_feed_indexes` і в ній:

```text
await knex.schema.alterTable("activity_likes", (table) => table.index(["activity_id"]));
await knex.schema.alterTable("comments", (table) => table.index(["activity_id"]));
await knex.schema.alterTable("activities", (table) => table.index(["user_id", "updated_at"]));
await knex.schema.alterTable("user_details", (table) => table.index(["user_id"]));
await knex.schema.alterTable("users_to_groups", (table) => table.index(["user_id"]));
```

(у `down` — відповідні `table.dropIndex([...])`).
`npm run migrate:dev -w apps/backend`, наповнити 4800 активностей і порівняти `load-test --scenarios activities` та `explain-feed.ts` до/після:
у плані `Seq Scan` у SubPlan-ах має змінитися на `Index Only Scan` / `Index Scan`, req/s стрічки — помітно зрости.
Відкотити: `npm run migrate:dev:down -w apps/backend`.

---

## 5. Метрики: Prometheus + Grafana (завдання 8)

### Запуск

Docker-стек + бекенд на 3001 (будь-який режим). Grafana → Dashboards → TrackMates → **TrackMates backend**,
вгорі праворуч часовий діапазон (Last 15 minutes) і автооновлення 5s. Під час перегляду запусти `load-test`.

### Що можна крутити

- **Свої запити**: Grafana → Explore → Prometheus, наприклад:
  - `sum by (route) (rate(trackmates_http_request_duration_seconds_count[1m]))` — RPS за маршрутом;
  - `histogram_quantile(0.95, sum by (le, route) (rate(trackmates_http_request_duration_seconds_bucket[1m])))` — p95 за маршрутом;
  - `trackmates_db_pool_connections` — пул з'єднань;
  - `rate(trackmates_nodejs_gc_duration_seconds_sum[1m])` — час GC.
- **Панелі**: змінити на дашборді й зберегти (Save) — збережеться у Grafana. Щоб зміни були в репозиторії — Share → Export → JSON і замінити `observability/grafana/dashboards/trackmates-backend.json`.
- **Частота збору**: `scrape_interval` у `observability/prometheus/prometheus.yml` (зараз 5s), після зміни `docker compose restart prometheus`.
- **Свої метрики в коді**: `apps/backend/src/libs/modules/metrics/metrics.module.ts` (наприклад, лічильник логінів), підключення — `base-server-application.ts` (`initMetrics`).

### Експерименти, які гарно виглядають на дашборді

- `DB_POOL_MAX=2` + load-test → «DB connection pool»: з'являється `pending`, росте latency;
- `--connections 100` → «Event loop lag» і p99 ростуть;
- сценарій `upload-avatar` → ріст пам'яті й GC;
- зупинити БД / вказати неправильний пароль → «Error rate (5xx)» і `/health` = degraded.

### Що скрінити

- Prometheus → Status → Target health (UP);
- дашборд Grafana під навантаженням (весь або 2–3 цікаві панелі крупно);
- Explore з власним запитом.

---

## 6. Аналіз коду: SonarQube Cloud (завдання 5)

### Налаштування (один раз)

1. https://sonarcloud.io → Log in with GitHub → «+» → Analyze new project → вибрати `trackmates`.
2. У проєкті: **Administration → Analysis Method → вимкнути Automatic Analysis** (аналіз іде з CI).
3. **My Account → Security** → згенерувати токен.
4. GitHub → репозиторій → Settings → Secrets and variables → Actions:
   - **Secrets**: `SONAR_TOKEN` = токен;
   - **Variables**: `SONAR_ORGANIZATION` = ключ організації, `SONAR_PROJECT_KEY` = ключ проєкту (видно в Information проєкту на SonarCloud).
5. GitHub → Actions → Continuous Integration → **Run workflow** (або будь-який push).

### Що скрінити

- Overview проєкту (Bugs, Vulnerabilities, Security Hotspots, Code Smells, Coverage, Duplications, Quality Gate);
- вкладка Issues з відкритим зауваженням ReDoS (`super-linear-regex`);
- Security Hotspots.

### Що можна крутити

- **Що аналізувати**: `sonar-project.properties` (`sonar.sources`, `sonar.exclusions`, шляхи до покриття).
- **Quality Gate**: SonarCloud → Organization → Quality Gates (наприклад, вимагати покриття нового коду ≥ 50 %).
- **Експеримент**: виправити одне зауваження (наприклад, спростити regex у `packages/shared/src/modules/users/libs/validation-schemas/user-sign-up.validation-schema.ts`), закомітити → у SonarCloud кількість issues зменшиться, видно історію в Activity.
- **Покриття**: дописати тест → покриття в SonarCloud зросте.

---

## 7. `.editorconfig` (завдання 6)

```powershell
npm run check:editorconfig
```

**Експеримент для скріншота**: в будь-якому `.ts` файлі зроби відступ пробілами або додай пробіли в кінці рядка → запусти перевірку → вона покаже файл і рядок → поверни як було.
Правила — у `.editorconfig`, сам скрипт перевірки — `scripts/check-editorconfig.js`.
Форматування Prettier: `npm run check:format` (перевірити), `npm run format` (виправити).

---

## 8. Trivy (завдання 7)

Docker Desktop запущений.

```powershell
docker build -t trackmates:lab1 .

# сканування репозиторію: залежності, секрети, конфігурація
docker run --rm -v trivy-cache:/root/.cache/ -v "${PWD}:/repo:ro" aquasec/trivy:0.76.2 fs --scanners vuln,secret,misconfig --skip-dirs "**/node_modules" --skip-files "apps/backend/.env" --skip-files "apps/frontend/.env" /repo

# сканування образу
docker run --rm -v trivy-cache:/root/.cache/ -v //var/run/docker.sock:/var/run/docker.sock aquasec/trivy:0.76.2 image trackmates:lab1
```

> `--skip-files .env` — щоб сканер секретів не вивів у звіт твій пароль від БД.

### Що можна крутити

| Параметр / експеримент                                                                                                                                                 | Ефект                                                                                                                                                                                                                                                                               |
| ---------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `--severity HIGH,CRITICAL`                                                                                                                                             | показати лише серйозні                                                                                                                                                                                                                                                              |
| `--ignore-unfixed`                                                                                                                                                     | лише ті, для яких є виправлення                                                                                                                                                                                                                                                     |
| `--format json -o trivy.json`                                                                                                                                          | машиночитний звіт                                                                                                                                                                                                                                                                   |
| **До/після виправлення**: у `Dockerfile` закоментувати блок `RUN apk upgrade ... rm -rf /usr/local/lib/node_modules/npm ...`, зібрати з тегом `:before` і просканувати | повернуться ~34 вразливості, з них 6 HIGH (npm, OpenSSL)                                                                                                                                                                                                                            |
| **Інший базовий образ**: `docker build --build-arg NODE_VERSION=24-bookworm-slim -t trackmates:debian .`                                                               | Debian-образ — більше системних пакетів, інша кількість CVE; хороше порівняння alpine vs debian. **Увага:** у Debian немає `apk`, тому для цього експерименту в Dockerfile заміни `apk upgrade --no-cache` на `apt-get update && apt-get -y upgrade && rm -rf /var/lib/apt/lists/*` |
| **Секрет для демонстрації**: створити файл `test-secret.txt` з рядком на зразок AWS-ключа `AKIA` + 16 символів → `trivy fs` знайде його як Secret → **видалити файл**  | демонстрація сканера секретів (не комітити!)                                                                                                                                                                                                                                        |

### Що скрінити

- Report Summary `trivy fs`;
- `trivy image` до і після виправлення (або таблиця з job Summary у GitHub Actions).

---

## 9. CI у GitHub Actions (завдання 9)

https://github.com/roman-kh122/trackmates/actions → workflow **Continuous Integration**.

- запуск: будь-який push у `main` або кнопка **Run workflow**;
- jobs: **Build and test** → **Code analysis (SonarQube Cloud)** + **Vulnerability scan (Trivy)**;
- результати Trivy: відкрити job → **Summary**, а також артефакт `trivy-reports`;
- покриття тестами: артефакт `coverage`.

### Експерименти

- **Зламаний тест**: в будь-якому `*.test.ts` змінити очікуване значення → push → job Build and test червоний → повернути;
- **Блокування Trivy**: CI падає, якщо в образі є CRITICAL з виправленням — можна тимчасово змінити `severity: CRITICAL` на `HIGH,CRITICAL` в останньому кроці `.github/workflows/ci.yml`, щоб побачити, як пайплайн блокується;
- **Порушення .editorconfig** → крок «Check .editorconfig» падає.

Локально те саме, що робить CI:

```powershell
npm run check:editorconfig
npm run build:shared; npm run build:backend; npm run build:frontend
npm run test:coverage
```

### Що скрінити

- список прогонів у Actions;
- відкритий прогін з усіма зеленими jobs (граф jobs);
- Summary з таблицею Trivy.

---

## 10. C4-діаграми (завдання 10)

```powershell
npm run docs:diagrams
```

Генерує PNG/SVG у `docs/architecture/`. Самі діаграми описані кодом у `scripts/render-diagrams.js`
(функції `node(...)`, `edge(...)`, `boundary(...)`): можна додати елемент, змінити підписи, кольори (`Color`) і перегенерувати.

---

## Корисні шпаргалки

| Що                          | Команда / адреса                                              |
| --------------------------- | ------------------------------------------------------------- |
| стан процесу                | http://localhost:3001/health                                  |
| метрики                     | http://localhost:3001/metrics                                 |
| Swagger (API)               | http://localhost:3001/v1/documentation                        |
| тести                       | `npm test` / `npm run test:coverage`                          |
| вільний порт 3001 зайнятий? | `Get-NetTCPConnection -LocalPort 3001`                        |
| логи контейнерів            | `docker compose logs -f grafana` (або `prometheus`, `jaeger`) |
| зупинити все в Docker       | `docker compose down`                                         |
