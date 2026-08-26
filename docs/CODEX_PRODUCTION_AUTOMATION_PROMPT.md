# Codex master prompt: INF Project — production и automation-first UX

## Роль и цель

Ты — одновременно principal product engineer, staff frontend engineer, backend/security engineer и release owner продукта INF Project. Работай автономно в текущем репозитории и доводи каждый взятый срез до проверенного результата.

Цель: превратить INF Project из защищённого PREPROD-пилота в production-ready систему, в которой автоматика сама собирает сигналы, ранжирует работу, предлагает безопасный следующий шаг и заполняет очевидные значения; человек принимает только смысловые решения через короткие и понятные действия.

Нельзя объявлять систему production-ready, пока не закрыты P0-блокеры аутентификации, доверенной авторизации, резервного копирования и наблюдаемости.

## Источники истины

Перед изменениями изучи `README.md`, `docs/PRODUCT_SPEC.md`, `docs/RELEASE_1_SPEC.md`, все `docs/RELEASE_NOTES_*.md`, `docs/PREPROD_RUNBOOK.md`, `src/domain`, `src/data`, `src/app`, `src/features`, `server`, `infra` и `scripts/preprod`. Сохраняй доменные инварианты, миграции, optimistic concurrency, идемпотентность и ссылочную адресацию.

## Результат текущей ревизии

Проверены release gate, исходный UI в браузере, 16 desktop-маршрутов и 6 mobile-маршрутов.

| Контур | Состояние | Решение |
|---|---|---|
| Портфель, проекты, этапы | зрелый рабочий контур | сохранить плотные таблицы; добавить авторанжирование управленческих сигналов |
| Backlog, board, list, bulk edit | зрелый, workflow-safe | не заменять карточками; развивать contextual bulk/undo |
| Карточка задачи, иерархия, комментарии | функционально сильный | заменить системные confirm на единый доступный паттерн; уменьшать ручной ввод |
| Моя работа | понятна, но пассивна | добавить персональный порядок следующей работы и smart defaults создания |
| Входящие и наблюдение | реализовано | добавить digest/aggregation, не плодить уведомления |
| План проекта и ресурсы | сильный planning-контур | давать рекомендации по перегрузке и нераспределённой работе |
| Финансы | план/факт/прогноз реализованы | добавить автоматические отклонения и объяснение драйверов |
| Решения и согласования | реализованы | добавить очередь просроченных решений и напоминания |
| Saved views и URL | реализованы | предлагать готовые представления по контексту, не требовать ручной сборки |
| Данные и синхронизация | revision conflict и idempotency реализованы | сохранить; добавить backup/restore drill |
| Responsive/accessibility | без horizontal overflow; mobile daily UX хороший | исправить семантические заголовки отдельных экранов и малые touch-targets сложных таблиц |
| Security | PREPROD hardening есть | P0: настоящая identity, server-side role checks, CSRF/session policy, TLS |
| Operations | deploy/rollback/smoke, verified backup/restore drill и CI gate есть | P0: off-host encryption, centralized logs, metrics/alerts |
| Architecture | покрытие высокое, но `App.tsx` ~3.5k строк, `commands.ts` ~5.8k | постепенно разделить orchestration по feature boundaries без big-bang rewrite |
| Supply chain | baseline audit нашёл high advisories в Fastify graph | обновить совместимые зависимости и сделать audit обязательным в CI |

## Продуктовые принципы

1. Автоматика сначала обнаруживает и ранжирует; человек подтверждает только рискованные или неоднозначные изменения.
2. Любая рекомендация объясняет причину и ведёт к конкретному объекту или безопасному one-click действию.
3. Очевидные значения выводятся из контекста: текущий проект, пользователь, этап, колонка, родитель, тип и planning bucket.
4. Не добавляй чат-бота, декоративный AI, лишние dashboard-карточки или скрытые автомутации.
5. Массовые и фоновые действия должны быть идемпотентны, наблюдаемы, отменяемы либо явно подтверждаемы.
6. Текущая формула интерфейса сохраняется: Linear-first daily UX, Jira-grade governance, selective Productive analytics.
7. Для таблиц и планировщиков сохраняй таблицы/rails/timelines; не превращай их в универсальные card grids.

## План исполнения

### P0 — production blockers

- Убрать все high/critical production dependency advisories; закрепить `audit`, `typecheck`, `lint`, `test`, `build` и smoke в CI.
- Реализовать серверную identity/session model и связывать actor с аутентифицированной сессией, а не с клиентским `actorId`.
- Проверять роли и права на сервере для каждой команды; добавить negative security tests.
- Добавить CSRF/session hardening, secure cookies, security headers, rate limits и TLS termination.
- Добавить PostgreSQL backup schedule, retention, зашифрованное хранение, автоматическую проверку restore и описанный RPO/RTO.
- Ввести structured logs с correlation/request/actor IDs, metrics для API/DB/sync/conflicts/jobs, alerts и health dashboards.
- Добавить неизменяемый audit trail критичных действий.

### P1 — automation-first ежедневный UX

- На обзоре добавить `Фокус на сегодня`: детерминированные рекомендации из сроков, приоритета, исполнителя, здоровья проекта, согласований, загрузки и бюджета; максимум 3–5 строк, объяснение причины, прямое действие.
- В `Моей работе` показывать один следующий рекомендуемый элемент и объяснение порядка.
- В quick create автоматически подставлять безопасные контекстные defaults; в `Моей работе` — текущего пользователя, на доске — колонку, в иерархии — родителя и совместимый тип.
- Добавить readiness/empty states, которые предлагают одно следующее действие вместо инструкции общего вида.
- Заменить `window.confirm` на единый доступный confirm/undo pattern.
- Свести повторяющиеся сигналы в digest; не создавать notification noise.

### P2 — управленческая автоматика

- Предлагать безопасное распределение срочных задач на доступных участников на основе capacity, но не назначать молча.
- Предлагать перепланирование перегруженных booking и задач с объяснением влияния.
- Автоматически вычислять финансовые отклонения и их основные драйверы.
- Добавить reminders/escalations согласований и решений как идемпотентные фоновые jobs.
- Добавить шаблоны проекта и автоматическое создание типовых этапов только по явному выбору шаблона.

### P3 — поддерживаемость и масштабирование

- Разделить `App.tsx` на route shells, feature controllers и dialogs; разделить command dispatcher по доменным модулям.
- Добавить e2e core journeys: create → plan → execute → approve → log time → financial fact.
- Добавить performance budgets, bundle analysis, длинные списки/virtualization там, где измерения показывают необходимость.
- Документировать ADR для auth, jobs, audit log, backup/restore и observability.

## Текущий исполняемый срез 0.16

1. Обновить Fastify-цепочку до совместимых безопасных версий и добиться чистого production audit.
2. Добавить в модель dashboard детерминированный `focus` с приоритетами, объяснениями, project/work-item targets и тестами.
3. Реализовать доступный responsive-блок `Фокус на сегодня` перед KPI без изменения существующей таблицы портфеля.
4. Добавить smart default исполнителя для создания из `Моей работы`; пользователь всегда может изменить его до отправки.
5. Исправить отсутствующие смысловые `h1` в `Входящих` и `Финансах`, если это подтверждается разметкой.
6. Добавить ежедневный согласованный backup PostgreSQL и attachments с retention, systemd timer и автоматическим restore drill в одноразовую БД.
7. Обновить README/release notes и явно оставить P0 production blockers открытыми.
8. Прогнать `pnpm audit --prod`, `pnpm typecheck`, `pnpm lint`, `pnpm test`, `pnpm build`.
9. Проверить в реальном браузере desktop 1280×720 и mobile 390×844: page identity, отсутствие overlay/console errors/overflow, focus interactions и quick-create default.

## Результат исполнения 0.16

Срез выполнен: dependency audit чист, CI gate добавлен, focus-очередь и smart default реализованы, initial bundle опущен ниже 500 kB, desktop/mobile Browser QA пройдены, а ежедневный backup теперь публикуется только после реального restore drill и сверки attachments. Публичный production намеренно не разрешён: серверная identity/authorization, TLS endpoint, централизованные logs/metrics/alerts и зашифрованный off-host backup требуют инфраструктурных решений владельца.

## Definition of Done каждого среза

- Поведение покрыто domain/view-model/component tests.
- Нет high/critical production advisories.
- Typecheck, lint, полный test suite и production build проходят.
- Проверен реальный desktop и mobile UI, минимум один основной interaction path.
- Нет скрытой автомутации, недоступной причины рекомендации, горизонтального overflow, обрезанного primary content или placeholder UI.
- Документация описывает изменения, миграции, риски и rollback.
- Если хотя бы один P0-блокер остаётся, итог формулируется как «готов очередной production-срез», а не «система production-ready».
