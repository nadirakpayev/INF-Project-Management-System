# Контекст исследования для собственной системы управления проектами и задачами

Дата сбора: 2026-07-03

Цель: собрать архитектурные и продуктовые паттерны из локальных проектов `ReqM Automation Askar` и `BakerTilly_BPMS`, а также из публичной документации Jira Software Cloud, Linear и Productive.io. Этот документ не является финальным ТЗ. Он фиксирует материал для будущего отдельного проекта Codex, где будет проектироваться и разрабатываться замена текущей Jira Software в части управления проектами и задачами.

Важно: по внешним продуктам доступна только публичная информация. Поэтому ниже "дизайн системы" означает публично наблюдаемую продуктовую модель, доменные сущности, API и архитектурные принципы из официальных источников, а не закрытую внутреннюю реализацию.

## Локальные источники

### ReqM Automation Askar

Использованные файлы:

- `C:\Users\PC\Documents\Codex\ReqM Automation Askar\inf-creatio-anal-agent-main\docs\ARCHITECTURE_E2E.md`
- `C:\Users\PC\Documents\Codex\ReqM Automation Askar\inf-creatio-anal-agent-main\req-portal\docs\ARCHITECTURE.md`
- `C:\Users\PC\Documents\Codex\ReqM Automation Askar\inf-creatio-anal-agent-main\req-portal\docs\alignment_chat_flow.md`
- `C:\Users\PC\Documents\Codex\ReqM Automation Askar\inf-creatio-anal-agent-main\req-portal\docs\admin_panel.md`
- `C:\Users\PC\Documents\Codex\ReqM Automation Askar\inf-creatio-anal-agent-main\req-portal\docs\adr\0004-project-chat-structure-source.md`
- `C:\Users\PC\Documents\Codex\ReqM Automation Askar\inf-creatio-anal-agent-main\req-portal\docs\adr\0005-bdd-scenarios-local-storage.md`
- `C:\Users\PC\Documents\Codex\ReqM Automation Askar\inf-creatio-anal-agent-main\pipelines\analyze_requirement_proposal\README.md`

Суть системы: портал управления требованиями поверх Creatio, где Creatio остается внешним источником правды, а локальный портал добавляет удобную работу с требованиями, шаблонами, версиями, AI-assisted анализом, structured proposal, discussion flow, BDD-сценариями, аудитом и админ-панелью.

Архитектура:

```text
React SPA
  -> FastAPI backend
  -> Redis session store для Creatio cookies
  -> PostgreSQL local mirror, versions, drafts, chats, audit, settings
  -> Hayhooks / Haystack pipelines
  -> Qdrant vector search
  -> OpenAI
  -> Creatio OData / DataService как внешний source of truth
```

Ключевые доменные сущности:

- `requirement`: локальный mirror Creatio-требования.
- `requirement_version`: версионная история описаний, источники версий: `creatio_sync`, `proposal_applied`, `manual_edit`, `discussion_final`.
- `requirement_draft`: локальный draft до push во внешнюю систему.
- `local_requirement_template` и `local_template_version`: локальные шаблоны требований и история шаблонов.
- `discussion_session` и `discussion_message`: alignment/BDD-чаты с LLM и structured history.
- `project_chat_session` и `project_chat_message`: проектный чат с `extra_payload` для proposal/apply flow.
- `project_index_job`: фоновая индексация проекта в Qdrant.
- `audit_event`, `pipeline_call`, `login_event`, `app_user`: аудит, метрики, логины и администрирование.

Паттерны, которые стоит забрать в будущую PM-систему:

1. Локальный mirror внешнего источника с понятной свежестью данных.
   В ReqM отказались от live OData на каждом chat turn и читают структуру проекта из локальной БД. Это дает скорость, устойчивость к сетевым сбоям и снижает нагрузку на внешнюю систему.

1. Версионность как базовая модель работы.
   Любое существенное изменение требования рождает версию с источником изменения. Для PM-системы это применимо к описаниям задач, acceptance criteria, status summaries, project specs и AI-generated changes.

1. Draft -> review -> apply вместо немедленной записи.
   LLM и пользовательские предложения не должны сразу мутировать основную запись. Нужны preview, diff, подтверждение, apply, audit, idempotency.

1. Drift-check перед записью во внешний источник.
   Перед push система перечитывает актуальное состояние Creatio и ловит конфликт, если кто-то изменил запись снаружи. Для замены Jira это важно для миграционного периода, когда Jira и новая система могут жить параллельно.

1. Structured AI output.
   Pipeline возвращает не свободный текст, а типизированный payload: question, finalDraft, proposal actions, addressed/skipped/unaddressed items, apply status. Это критично для AI-функций в собственной PM-системе.

1. Admin-only настройки модели и аналитика вызовов AI.
   Глобальные AI-настройки, метрики pipeline calls, error-rate и аудит должны быть закрыты для администраторов.

1. Полиморфный owner для draft и persisted entities.
   BDD-сценарии и discussion sessions могут относиться либо к persisted requirement, либо к draft. Для задач это полезно в сценариях "черновик задачи", "импорт из письма", "AI proposal еще не принят".

Ограничения как урок:

- Внешний source of truth усложняет консистентность и требует sync/drift policies.
- AI-pipeline как отдельный сервис дает изоляцию, но увеличивает количество контрактов, timeout rules и error states.
- Локальная БД может отставать от внешней системы, поэтому нужны явные sync triggers и stale markers.

### BakerTilly_BPMS

Использованные файлы:

- `C:\Users\PC\Documents\Codex\BakerTilly_BPMS\design-architecture\architecture_analysis_codex_plan_v3.md`
- `C:\Users\PC\Documents\Codex\BakerTilly_BPMS\app\backend\prisma\schema.prisma`
- `C:\Users\PC\Documents\Codex\BakerTilly_BPMS\AGENTS.md`
- `C:\Users\PC\Documents\Codex\BakerTilly_BPMS\docs\role_access_matrix.md`
- `C:\Users\PC\Documents\Codex\BakerTilly_BPMS\docs\next-iteration-approved-decisions.md`
- `C:\Users\PC\Documents\Codex\BakerTilly_BPMS\docs\demo-data-normalized-schema.md`
- `C:\Users\PC\Documents\Codex\BakerTilly_BPMS\docs\brand-portal-style-notes.md`

Суть системы: внутренний бизнес-архив и CRM/BPMS для проектного архива Baker Tilly. Это не realtime PM-система, но очень полезный пример операционной системы с проектами, клиентами, контактами, документами, согласованиями, уведомлениями, отчетностью, ролями и журналом.

Архитектура:

```text
React + TypeScript + Vite frontend
  -> NestJS modular monolith backend
  -> PostgreSQL
  -> Prisma ORM and migrations
  -> local or S3-compatible DocumentStorageService
  -> protected document preview/download streams
  -> audit log, notifications, reports, deadlines, RBAC
```

Модули backend:

- `auth`, `users`, `roles`, `permissions`, `employees`
- `companies`, `contacts`, `projects`, `contracts`
- `documents`, `review-requests`, `notifications`
- `reports`, `audit-log`, `calendar`, `reference-data`, `admin`

Ключевые доменные сущности:

- `Project`: центральная сущность.
- `Company`, `Contact`, `Employee`: CRM и оргструктура.
- `ProjectCounterparty`, `ProjectContact`, `ProjectEmployeeAssignment`: связи проекта с компаниями, контактами и людьми.
- `ProjectContractProfile`, `Contract`, `ProjectPaymentScheduleItem`, `ProjectDebt`: договоры, платежи, задолженность.
- `ProjectDocument`, `ReviewRequest`: документы и согласования.
- `Notification`, `NotificationDelivery`, `DeadlineScanRun`: уведомления и deadline scanning.
- `SavedReport`, `SavedReportFilter`: сохраненные отчеты и фильтры.
- `AuditLog`: универсальная лента действий.
- `Role`, `Permission`, `UserRole`, `RolePermission`: RBAC.

Паттерны, которые стоит забрать:

1. Модульный монолит как стартовая архитектура.
   Для собственной PM-системы это практичнее, чем микросервисы на старте: проще транзакции, миграции, локальная разработка, аудит и права.

1. Реестр -> карточка -> связанные данные -> история -> действия.
   Это хороший общий UX-паттерн для проектов, задач, клиентов, документов и пользователей.

1. Backend authorization как единственный источник правды.
   Ролевая навигация на frontend только UX. Реальные ограничения должны жить в сервисах backend.

1. Финансовые и чувствительные поля маскируются на backend.
   Для PM-системы это применимо к бюджетам, ставкам, клиентским документам, закрытым проектам, HR/capacity данным.

1. Универсальный audit log с visibility levels.
   События логируются по всем ключевым сущностям. Разные роли видят разные уровни детализации.

1. DocumentStorageService abstraction.
   Локальное хранилище и S3-compatible adapter под одной бизнес-логикой. Для задач это нужно для вложений, протоколов, спецификаций, экспортов.

1. Deadline scanner и dedupe notifications.
   PM-система должна иметь не только задачи, но и надежные напоминания: due dates, overdue, stuck approvals, SLA, cycle close, stale project updates.

1. Сохраненные отчеты и фильтры.
   Для замены Jira нужны не только доски, но и сохраненные представления: "мои блокеры", "ожидает клиента", "просрочено", "без ответственного", "по проекту X".

Ограничения как урок:

- BakerTilly не проектировался как realtime issue tracker, поэтому его модель документов/финансов сильнее, чем модель разработки.
- Полный BPMS scope быстро разрастается. Для будущей PM-системы стоит отделить core issue tracking от resource/budget/finance модулей.
- Сложный RBAC требует тестов на каждый чувствительный endpoint, иначе frontend легко создает ложное чувство безопасности.

## Внешние источники

### Jira Software Cloud

Официальные источники:

- [What is a work item?](https://support.atlassian.com/jira-software-cloud/docs/what-is-a-work-item/)
- [Configure a company-managed board](https://support.atlassian.com/jira-software-cloud/docs/configure-a-company-managed-board/)
- [Configure columns](https://support.atlassian.com/jira-software-cloud/docs/configure-columns/)
- [Enable the backlog](https://support.atlassian.com/jira-software-cloud/docs/enable-the-backlog/)
- [Advanced planning guide in Jira](https://www.atlassian.com/software/jira/guides/advanced-roadmaps/overview)
- [Configure custom hierarchy levels](https://support.atlassian.com/jira-software-cloud/docs/configure-custom-hierarchy-levels-in-advanced-roadmaps/)
- [Create automation flows in Jira](https://support.atlassian.com/cloud-automation/docs/create-and-edit-jira-automation-rules/)
- [Best practices for workflows in Jira](https://support.atlassian.com/jira-software-cloud/docs/best-practices-for-workflows-in-jira/)
- [Jira Cloud platform REST API](https://developer.atlassian.com/cloud/jira/platform/rest/v2/)
- [Atlassian Cloud architecture and operational practices](https://www.atlassian.com/trust/reliability/cloud-architecture-and-operational-practices)

Публичная продуктовая модель:

- Site / workspace: контейнер организации и продуктов.
- Space / project: область работы команды или бизнес-процесса.
- Work item: базовая единица работы, ранее чаще называлась issue. Может быть story, bug, task, leave request или кастомный work type.
- Work type hierarchy: subtask ниже story/task/bug, epic выше, в Premium/Enterprise можно добавлять уровни выше epic для инициатив и программ.
- Workflow: набор statuses и transitions. Board columns являются отображением workflow statuses.
- Board: Scrum или Kanban доска, с columns, swimlanes, quick filters, card fields/colors.
- Backlog: отдельная область приоритизации будущей работы.
- Plans / Advanced Roadmaps: cross-team planning поверх boards, spaces и filters. Поддерживает capacity, dependencies, scenarios, releases, summary, saved views.
- Automation: flow из trigger, conditions и actions. Есть шаблоны, Rovo-assisted creation, smart values, webhooks.
- Search/API: REST API, JQL, filters, dashboards, audit records, custom fields, issue attachments/comments.

Архитектурные паттерны Atlassian Cloud:

- AWS, multi-AZ, RDS backups, data residency.
- Multi-tenant microservice architecture.
- Shared platform services: identity, media, editor, commerce, routing, logging, tracing, analytics.
- Tenant Context Service для logical isolation.
- Service-level least privilege: отдельные microservices имеют собственные data stores и доступ через API.

Что забрать:

- Гибкую иерархию work types, но не начинать с полной Jira-конфигурируемости.
- Mapping statuses -> board columns как отдельный слой представления.
- Backlog как отдельная область, а не просто статус "todo".
- Saved filters/views как базовый объект.
- Automation engine в форме trigger -> condition -> action.
- Roadmap/planning sandbox, где можно моделировать сценарий до записи в основную систему.
- Явные permission schemes и audit records.

Что не копировать в первом MVP:

- Чрезмерную конфигурируемость схем полей, workflow schemes, screen schemes и permission schemes.
- Многоуровневую enterprise-иерархию до появления реальной потребности.
- Сложную marketplace/app архитектуру до стабилизации core.

### Linear

Официальные источники:

- [Concepts](https://linear.app/docs/conceptual-model)
- [Projects](https://linear.app/docs/projects)
- [Initiatives](https://linear.app/docs/initiatives)
- [Triage](https://linear.app/docs/triage)
- [Cycles](https://linear.app/docs/use-cycles)
- [Project milestones](https://linear.app/docs/project-milestones)
- [Initiative and Project updates](https://linear.app/docs/initiative-and-project-updates)
- [API and Webhooks](https://linear.app/docs/api-and-webhooks)
- [Linear Developers](https://linear.app/developers)
- [Scaling the Linear Sync Engine](https://linear.app/now/scaling-the-linear-sync-engine)
- [Linear Method](https://linear.app/method/introduction)

Публичная продуктовая модель:

- Workspace: контейнер компании.
- Team: основная организационная единица. У команды свои workflow statuses, triage process, labels, cycles.
- Issue: базовая единица работы. Принадлежит team, имеет workflow status, assignee, project, cycle, labels, priority, comments.
- Workflow: team-specific ordered statuses.
- Triage: inbox для новых work items из интеграций или других команд. Действия: accept, duplicate, decline, snooze, request more info.
- Project: набор issues вокруг результата. Имеет overview, summary, properties, documents/links, detailed description, milestones.
- Initiative: группирует projects вокруг company objectives.
- Cycle: повторяющийся planning period команды, похожий на sprint, но не привязан к release. Есть rollover, auto-add, capacity.
- Views: сохраненные фильтрованные представления issues или projects, включая contextual project views.
- Updates: structured reports по project/initiative health and progress.
- API: GraphQL API, та же API используется внутренними приложениями Linear; webhooks для data changes; mutations наблюдаются realtime клиентами.
- Sync engine: Linear публично говорит о realtime sync engine, который формирует API и UX вокруг быстрой синхронизации.

Что забрать:

- Opinionated модель вместо бесконечной Jira-конфигурации.
- Team как владелец workflow и planning cadence.
- Triage inbox как отдельный слой приема входящих задач.
- Cycles с rollover и capacity как более простой sprint-подход.
- Initiatives -> Projects -> Issues как чистая стратегическая иерархия.
- Project overview с brief/spec, milestones, links, docs и health updates.
- Быстрый UI, keyboard-first actions, command menu, сохраненные views.
- GraphQL или typed API для гибкой выборки данных в будущем.
- Webhooks/events как first-class integration surface.

Что не копировать без проверки:

- Полный realtime/local-first sync engine с первого релиза. Это дорого в разработке и тестировании.
- Жесткое правило "issue only one project" может не подойти, если нужны cross-project tasks или shared initiatives.
- Слишком engineering-oriented UX может быть неудобен для бизнес-пользователей, клиентов и PMO.

### Productive.io

Официальные источники:

- [What is a Project?](https://help.productive.io/en/articles/9583781-what-is-a-project)
- [Tasks API](https://developer.productive.io/reference/resources/tasks)
- [Resource Planner](https://help.productive.io/en/articles/2179625-what-is-the-resource-planner)
- [Time Entries API](https://developer.productive.io/reference/resources/time-entries)
- [Budgets Help Center](https://help.productive.io/en/collections/38802-budgets)
- [Productive API Documentation](https://developer.productive.io/reference)
- [Productive project management](https://productive.io/project-management/)
- [Product updates 2026](https://productive.io/product-updates/)

Публичная продуктовая модель:

- Company / client company: клиентская организация.
- Project: верхний контейнер работы и целей.
- Folder -> task list -> task -> subtasks -> todos: иерархия организации задач.
- Budget / Deal: финансовый контур проекта, может быть несколько budgets для фаз.
- Service: единица планирования, трекинга времени, биллинга и invoicing.
- Time entry: spent time for a person, может относиться к service и опционально task.
- Resource planner: bookings людей на services/tasks/time off, capacity, availability, placeholders, планирование на месяцы вперед.
- Layouts: list, board, table, calendar, timeline, Gantt.
- API: JSON:API, X-Auth-Token, X-Organization-Id, домены Projects, Tasks, Time Tracking, Financials, Invoicing, Resource Management, CRM, Reporting, Docs & Forms.
- AI 2026: Agents, Skills, Connectors, MCP server, AI Assistant, AI time tracking, report intelligence, smart search.

Что забрать:

- Проект как соединение delivery, budget, resource allocation и profitability.
- Services как отдельный слой между tasks, time tracking, budget и invoices.
- Resource bookings с capacity и availability.
- Project/task layouts: board, list, table, calendar, timeline, Gantt.
- Task hierarchy с folders и task lists для больших проектов.
- Time entries, approval, budget burn и profitability как optional module.
- AI assistant как cross-module operator, но только с permissions и approval.

Что не копировать в первом MVP:

- Полный PSA/ERP scope: invoicing, revenue recognition, purchase orders, expenses.
- Сложные финансовые модели до подтверждения, что будущая система должна управлять бюджетами, а не только задачами.
- Слишком глубокую task hierarchy, если основная боль сейчас в Jira task/project management.

## Сравнение паттернов

| Источник | Сильная сторона | Риск при копировании | Практичный вывод |
|---|---|---|---|
| ReqM Automation Askar | AI-assisted workflow, drafts, versions, local mirror, drift-check | Сложность интеграций и sync policies | Использовать для AI, импортов, approval/apply и миграции из Jira |
| BakerTilly_BPMS | Модульный монолит, RBAC, audit, документы, отчеты, workflow согласований | BPMS scope может разрастись быстрее core PM | Взять архитектурный каркас и security discipline |
| Jira Software Cloud | Гибкие work items, workflow, boards, backlog, plans, automation | Over-configured система становится тяжелой | Взять model primitives, но ограничить admin surface |
| Linear | Простая opinionated модель, speed, triage, cycles, initiatives, updates | Не все бизнес/PMO сценарии помещаются в engineering-first модель | Взять UX и продуктовую дисциплину для MVP |
| Productive.io | Связка tasks + budgets + resources + time + profitability | Можно преждевременно построить PSA вместо Jira replacement | Вынести budgets/resources во второй слой |

## Возможные варианты целевой системы

### Вариант A. Lean Jira + Linear replacement

Рекомендация для первого самостоятельного продукта.

Идея: построить собственный issue/project tracker с ядром Linear по простоте и скоростью, но с нужными Jira-like настройками для workflow, backlog, boards, custom views и migration. Productive-like ресурсы и бюджеты оставить optional modules.

Первый состав:

- Workspaces, users, roles, teams.
- Team-specific workflows.
- Work items: task, bug, story, epic, custom lightweight types.
- Projects with overview/spec, milestones, health, updates.
- Initiatives above projects.
- Backlog, triage, cycles.
- Board/list/table/timeline views.
- Labels, priorities, dependencies, blockers.
- Comments, attachments, activity feed.
- Saved filters/views.
- Audit log and role-based access.
- Jira import and optional one-way sync during transition.

Плюсы:

- Закрывает главную цель: заменить Jira в проектном и task management контуре.
- Не перегружает MVP финансами и PSA.
- Можно быстро получить usable продукт.
- Хорошо сочетается с будущим AI assistant.

Минусы:

- Ресурсное планирование и бюджеты будут не сразу.
- Нужно заранее продумать migration model из Jira.

### Вариант B. Jira-like configurable platform

Идея: сразу строить платформу с custom fields, custom workflows, schemes, permissions, automation, advanced roadmap.

Плюсы:

- Максимальная гибкость.
- Проще заменить сложные Jira-проекты один к одному.

Минусы:

- Долго, дорого, высокий риск построить "вторую Jira" со всеми ее сложностями.
- Нужен сильный admin UX.
- Высокие требования к тестированию workflow engine и permission model.

Когда выбирать:

- Если текущая Jira heavily customized.
- Если нужна много-командная enterprise-модель с разными схемами процессов.

### Вариант C. Productive-like operational project system

Идея: строить не только task tracker, но и операционную систему delivery: проекты, задачи, бюджеты, ставки, time tracking, resource planning, utilization, profitability.

Плюсы:

- Очень сильная управленческая ценность для сервисных компаний.
- Дает ответ не только "что делаем", но и "кто занят", "сколько стоит", "где маржинальность".

Минусы:

- Это уже PSA/BPMS, а не просто замена Jira.
- Появляются финансы, approvals, role masking, ставки, time approvals.

Когда выбирать:

- Если новая система должна управлять не только задачами, но и ресурсами, бюджетами и коммерческой эффективностью проектов.

### Вариант D. Linear-like realtime/local-first system

Идея: сразу делать быстрый realtime продукт с client-side cache, change stream, optimistic mutations и sync engine.

Плюсы:

- Лучший UX по скорости.
- Хорошо для команд, где задачи меняются постоянно и нужна мгновенная синхронизация.

Минусы:

- Самая дорогая техническая часть.
- Сложные конфликты, offline, migrations, permissions на client cache.

Когда выбирать:

- Если скорость и realtime collaboration являются главным конкурентным отличием.
- Если есть ресурс строить sync engine как отдельную платформенную инвестицию.

## Рекомендуемая стартовая архитектура

Оптимальный первый вариант: модульный монолит с event/outbox архитектурой и возможностью добавить realtime позже.

```text
React + TypeScript frontend
  -> Backend API (NestJS или FastAPI)
  -> PostgreSQL as canonical DB
  -> Redis for cache, sessions, rate limits, lightweight queues
  -> Object storage for attachments
  -> Search index later: PostgreSQL FTS first, OpenSearch/Meilisearch later if needed
  -> Background worker for notifications, imports, automation, AI jobs
  -> Event outbox for audit, webhooks, realtime notifications
  -> WebSocket/SSE change feed after core stabilizes
```

Выбор stack:

- Если приоритет business app, RBAC, CRUD, Prisma schema, TS end-to-end: NestJS + Prisma + PostgreSQL, как в BakerTilly.
- Если приоритет AI, Python pipelines, document processing, data tools: FastAPI + SQLAlchemy + PostgreSQL, как в ReqM.
- Компромисс: основной продукт на NestJS, AI worker/pipelines на Python. Для будущей PM-системы это выглядит наиболее сбалансированно.

## Минимальная доменная модель для MVP

```text
Workspace
User
Role
Permission
Team
TeamMember

Workflow
WorkflowStatus
WorkflowTransition

WorkItem
WorkItemType
WorkItemStatusHistory
WorkItemDependency
WorkItemLabel
Comment
Attachment
ActivityEvent

Project
ProjectMilestone
ProjectUpdate
Initiative
Cycle

View
ViewFilter
BoardColumnMapping

TriageItem
AutomationRule
AutomationRun

IntegrationConnection
ExternalLink
WebhookEvent
ImportJob

AuditLog
Notification
NotificationDelivery
```

Optional modules after MVP:

```text
Client / Company
Service
Budget
ResourceBooking
TimeEntry
Approval
Report
SavedReport
AIProposal
AIActionRun
```

## Core workflows to prototype first

1. Create work item from UI.
2. Intake/triage from manual input, email, Slack/Telegram/GitHub/Jira import later.
3. Move work item across workflow.
4. Backlog -> cycle planning.
5. Project -> milestones -> issues.
6. Initiative -> projects.
7. Saved view -> board/list/table.
8. Project update with health.
9. Automation rule: trigger -> condition -> action.
10. AI proposal: draft actions -> preview diff -> approve/apply.
11. Jira import: project, issue types, statuses, users, labels, comments, attachments if available.

## Product principles for the future system

1. Opinionated defaults, configurable where pain is proven.
   Start with Linear-like default workflows, then allow lightweight customization.

1. Tasks are not the whole product.
   Project context, milestones, updates, dependencies, documents and decisions matter as much as task cards.

1. Backlog and triage are separate concepts.
   Triage is for deciding whether incoming work should exist. Backlog is for already accepted work that is not scheduled yet.

1. Views are first-class.
   A user should be able to save any useful slice: by project, owner, blocker, client, status, cycle, milestone, priority, stale update.

1. AI never silently mutates important data.
   AI can draft, classify, suggest, summarize and prepare actions. Mutations require permissions, preview and approval unless explicitly configured for low-risk automation.

1. Audit is not an afterthought.
   Every lifecycle transition, permission change, bulk edit, import, automation run and AI apply must be traceable.

1. Realtime is a phase, not a prerequisite.
   Begin with fast server-rendered API responses and polling where acceptable. Add event outbox and WebSocket/SSE before attempting full local-first sync.

## Recommended phased path

### Phase 0. Discovery and migration inventory

- Export current Jira projects, issue types, statuses, workflows, fields, boards, filters, automations, permissions.
- Identify which Jira features are truly used.
- Decide if budgets/resources are MVP or later.
- Define target users: personal PM, internal team, client-facing projects, developers, PMO.

### Phase 1. Core tracker MVP

- Auth, users, roles, teams.
- Projects, work items, workflow statuses, board/list views.
- Backlog, labels, priorities, assignees, due dates.
- Comments, attachments, activity, audit.
- Basic import from Jira CSV/API.

### Phase 2. Planning layer

- Initiatives, milestones, cycles.
- Triage inbox.
- Saved views and dashboards.
- Dependencies/blockers.
- Project health updates.

### Phase 3. Automation and AI

- Automation engine: trigger, condition, action, run log.
- AI proposals with preview/apply.
- Meeting/protocol/task extraction integration from current `Inf Automation` work.
- Summary generation and stale-project detection.

### Phase 4. Operational modules

- Clients/companies if needed.
- Resource booking, time entries, budget/service model if Productive-like scope is confirmed.
- Reports, saved reports, exports.

### Phase 5. Realtime and ecosystem

- WebSocket/SSE change feed.
- Webhooks.
- Public API.
- Optional GraphQL.
- More robust sync engine only if realtime collaboration becomes a proven differentiator.

## Open questions for the future product spec

1. Замена Jira должна быть только для личной/малой команды или для всей компании?
2. Нужны ли scrum/cycles/sprints, kanban, или оба режима?
3. Нужны ли клиенты, договоры, бюджеты, time tracking и resource planning в MVP?
4. Нужно ли клиентское пространство, где внешние пользователи видят задачи/статусы?
5. Будет ли Jira жить параллельно на переходном этапе, или нужен one-time migration?
6. Какие Jira custom fields, workflows, filters и automations реально используются сейчас?
7. Какие AI-сценарии обязательны: протоколы -> задачи, triage, auto-summary, due-date suggestions, report generation, risk detection?
8. Нужна ли работа offline/realtime, или достаточно быстрых views и уведомлений?

## Первичная рекомендация

Для следующего проекта Codex стоит начинать с варианта A: Lean Jira + Linear replacement на модульном монолите. Взять из BakerTilly безопасность, RBAC, аудит и модульность; из ReqM взять AI proposal/apply, версии и drift-check; из Jira взять work item/workflow/board/backlog/automation primitives; из Linear взять triage/cycles/projects/initiatives/views/updates и быстрый UX; из Productive взять resource/budget слой как отдельный future module, а не как обязательный MVP.

