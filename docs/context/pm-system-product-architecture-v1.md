# Продуктовая архитектура PM-системы v1

Дата: 2026-07-11  
Статус: зафиксировано как исходная архитектура для автономной разработки первого MVP  
Рабочее название продукта: **Inf Project**

## 1. Цель

Создать собственную систему управления проектами и задачами, которая со временем заменит Jira Software в ежедневной работе, но не повторит ее перегруженность.

Продуктовая формула:

```text
Linear-first daily UX
  + Jira-grade governance
  + selective Productive analytics
  - AI Layer в первом ядре
```

Первый результат должен быть не макетом, а локально запускаемым интерактивным приложением, в котором можно создавать и изменять задачи, перемещать их по процессу, переключать представления, фильтровать работу и возвращаться к сохраненному состоянию после перезагрузки.

## 2. Целевые пользователи и контуры

### Первый контур

- владелец продукта или проекта;
- небольшая delivery-команда;
- исполнитель, который ежедневно работает с назначенными задачами;
- менеджер, который смотрит этапы, прогресс и блокеры.

### Будущие контуры

- администратор workflow, типов и прав;
- PMO и руководители портфеля;
- внешние заказчики и наблюдатели;
- ресурсные и финансовые менеджеры.

Для первого MVP принимается рабочее допущение: **один активный локальный demo-user и одна демо-команда**. Активного пользователя можно переключать между seed-users с ролями `ADMIN`, `MANAGER`, `MEMBER`, `VIEWER`, чтобы проверить role-aware UX; это не является security boundary. Архитектура интерфейса и модели данных сохраняет идентификаторы пользователей, membership, команд и workspace, чтобы следующий шаг не требовал переписывания домена.

## 3. Продуктовые принципы

1. Быстрый ежедневный UX важнее ширины административных настроек.
2. Настройка и ежедневная работа живут на разных поверхностях.
3. Один набор рабочих элементов имеет несколько представлений; board, list и timeline не создают отдельные сущности.
4. Backlog и triage — разные понятия. Triage решает, должна ли работа существовать; backlog содержит уже принятую, но еще не запланированную работу.
5. Project Stage — плановый контейнер, а workflow status — состояние исполнения.
6. Важные изменения должны быть проверяемыми и аудируемыми.
7. Realtime, AI, ресурсы и финансы добавляются только после стабилизации tracker core.
8. Opinionated defaults разрешены; конфигурация появляется там, где подтверждена практическая боль.

## 4. MVP v0.1 — кликабельный вертикальный срез

### Входит

- app shell с рабочей областью, проектами и основной навигацией;
- выбор проекта;
- обзор проекта: название, описание, владелец, здоровье и прогресс;
- реестр проектов, создание, редактирование и мягкое архивирование;
- этапы проекта с порядком и датами;
- создание, редактирование и перестановка этапов;
- типы `Epic`, `Task`, `Bug`, `Subtask` с тремя уровнями иерархии;
- рабочие элементы с названием, описанием, типом, статусом, приоритетом, исполнителем, сроком, метками, родителем и этапом;
- доска по статусам;
- компактный список тех же рабочих элементов;
- выбор этапа и быстрые фильтры;
- `My Work` и `All Tasks` поверх тех же данных;
- текстовый поиск по ключу, названию и описанию;
- создание рабочего элемента из любой основной зоны;
- просмотр и редактирование в detail drawer;
- переходы между статусами;
- перемещение карточек между колонками доски;
- локальная персистентность в браузере;
- демо-данные и безопасный сброс к ним;
- локальные комментарии и activity events;
- demo-role switcher и read-only UX для `VIEWER`;
- responsive-срез для просмотра и базовой работы на узком экране;
- базовые focus states, клавиатурная навигация и reduced motion.

### Не входит

- регистрация, login и полноценный RBAC;
- сервер, PostgreSQL, Redis и объектное хранилище;
- многопользовательская синхронизация и realtime;
- конструктор custom work item types;
- workflow builder, draft/publish и migration map;
- cycles/sprints, triage и automation engine;
- attachments, mentions и уведомления как серверные подсистемы;
- Jira import;
- бюджеты, time tracking, resource planning и profitability;
- AI-функции.

Эти исключения относятся только к первому кликабельному срезу, а не к целевому продукту.

## 5. Главный пользовательский сценарий MVP

1. Пользователь открывает приложение и видит активный проект.
2. Переключает этап или выбирает все этапы.
3. Находит задачу поиском или фильтром.
4. Открывает карточку в боковой панели и меняет поля.
5. Переводит задачу в следующий статус или перетаскивает ее на доске.
6. Создает новую задачу минимальной формой.
7. Переключается в список и видит те же данные.
8. Обновляет страницу и убеждается, что изменения сохранились.

## 6. Доменная модель

```mermaid
erDiagram
    WORKSPACE ||--o{ TEAM : contains
    WORKSPACE ||--o{ USER : contains
    TEAM ||--o{ PROJECT : owns
    PROJECT ||--o{ STAGE : plans
    PROJECT ||--o{ WORK_ITEM : contains
    PROJECT }o--|| WORK_ITEM_TYPE_SCHEME : uses
    PROJECT }o--|| WORKFLOW_SCHEME : uses
    WORK_ITEM_TYPE_SCHEME ||--o{ WORK_ITEM_TYPE : exposes
    WORKFLOW_SCHEME ||--o{ WORKFLOW_MAPPING : maps
    WORK_ITEM_TYPE ||--o{ WORKFLOW_MAPPING : receives
    WORKFLOW ||--o{ WORKFLOW_MAPPING : provides
    WORKFLOW ||--o{ STATUS : defines
    WORKFLOW ||--o{ TRANSITION : allows
    STAGE ||--o{ WORK_ITEM : scopes
    WORK_ITEM_TYPE ||--o{ WORK_ITEM : classifies
    WORK_ITEM ||--o{ WORK_ITEM : parent_of
    USER ||--o{ WORK_ITEM : assigned_to
```

### Минимальные сущности v0.1

| Сущность | Основные поля |
|---|---|
| `Workspace` | `id`, `name` |
| `Team` | `id`, `workspaceId`, `name`, `key` |
| `User` | `id`, `name`, `email`, `initials`, `color` |
| `WorkspaceMembership` | `workspaceId`, `userId`, `role` (`ADMIN`, `MANAGER`, `MEMBER`, `VIEWER`) |
| `Project` | `id`, `teamId`, `key`, `name`, `summary`, `ownerId`, `status`, `health`, `startDate`, `targetDate`, `archivedAt` |
| `Stage` | `id`, `projectId`, `sequence`, `title`, `description`, `startDate`, `endDate` |
| `WorkItemType` | `id`, `name`, `icon`, `hierarchyLevel`, `canBeStandalone`, `allowedParentTypeIds` |
| `WorkflowStatus` | `id`, `name`, `category`, `order`, `color` |
| `WorkItem` | `id`, `projectId`, `sequence`, `typeId`, `statusId`, `title`, `description`, `priority`, `planningBucket`, `assigneeId`, `reporterId`, `parentId`, `directStageId`, `dueDate`, `labels`, `createdAt`, `updatedAt`, `completedAt`, `archivedAt` |
| `Comment` | `id`, `workItemId`, `authorId`, `body`, `createdAt` |
| `ActivityEvent` | `id`, `actorId`, `entityType`, `entityId`, `action`, `payload`, `createdAt` |

## 7. Неподвижные бизнес-правила

1. Иерархия типов имеет ровно три уровня.
2. Допустимый parent определяется `allowedParentTypeIds`, причем в MVP уровень parent обязан быть строго выше уровня child.
3. Типы уровней 2–3 могут существовать без parent только при `canBeStandalone = true`; преднастроенный `Subtask` не может быть самостоятельным.
4. Epic принадлежит одному stage.
5. Элемент с parent наследует stage через цепочку родителей; поле stage в UI только для чтения.
6. Независимый элемент может получить stage напрямую.
7. Для переноса дочернего элемента в другой stage нужно сменить parent или отвязать элемент.
8. Board column — отображение одного или нескольких workflow statuses, а не сам workflow.
9. Переход статуса выполняется через доменную команду, а не прямую запись поля в UI.
10. В будущем сервер возвращает `availableTransitions`; клиент не вычисляет права сам.

Backlog в v0.1 является отдельным `planningBucket`, а не workflow status. При переносе между `BACKLOG` и `ACTIVE` текущий status сохраняется.

В v0.1 применяется один преднастроенный workflow:

```text
К выполнению -> В работе -> На проверке -> Готово
```

Разрешены обратные переходы между соседними рабочими статусами, возврат из `На проверке` в `В работе`, завершение из любого незавершенного статуса и переоткрытие в `В работе`. Конструктор workflow появится отдельным внедрением.

## 8. Информационная архитектура MVP

```text
App shell
├─ Sidebar
│  ├─ My work
│  ├─ Projects
│  ├─ All tasks
│  └─ Active project shortcuts
├─ Project header
│  ├─ Project identity and health
│  ├─ Search
│  └─ Quick create
├─ Project navigation
│  ├─ Board
│  ├─ List
│  └─ Overview
├─ Stage rail and filters
├─ Main work surface
└─ Work item detail drawer / create modal
```

### Визуальное направление

- плотный, спокойный интерфейс с минимальным визуальным шумом;
- true-white рабочая поверхность, холодные нейтральные оттенки и один насыщенный indigo accent;
- четкая типографическая иерархия, UI chrome 12–14 px, контент 14–16 px;
- боковая навигация и строки важнее декоративных карточек;
- карточки доски компактные, с ограниченным числом метаданных;
- admin-функции не показываются в ежедневном интерфейсе.

## 9. Архитектура реализации

### v0.1

```text
React + TypeScript + Vite
  -> feature/domain modules
  -> application store and domain commands
  -> repository interface
  -> browser LocalStorage adapter with schema versioning
```

Рекомендуемая структура:

```text
src/
├─ app/                 # composition, routes, providers
├─ domain/              # entities, invariants, transitions
├─ data/                # seed data and repository adapters
├─ features/
│  ├─ projects/
│  ├─ work-items/
│  ├─ board/
│  ├─ list/
│  └─ search/
├─ components/          # reusable primitives
├─ styles/              # tokens and global styles
└─ test/
```

Доменная логика и storage adapter не должны зависеть от React. Это позволит заменить LocalStorage на API без переписывания компонентов.

### Целевая архитектура после проверки UX

```text
React + TypeScript frontend
  -> NestJS modular monolith
  -> PostgreSQL canonical database
  -> Prisma migrations
  -> Redis for sessions/cache/light queues
  -> S3-compatible attachment storage
  -> background worker
  -> event outbox
  -> PostgreSQL FTS, later Meilisearch/OpenSearch if proven necessary
  -> SSE/WebSocket after core stabilization
```

Backend-модули: `identity`, `workspaces`, `teams`, `projects`, `stages`, `work-items`, `workflows`, `views`, `comments`, `attachments`, `audit`, `notifications`, `imports`, `automation`.

## 10. Права, аудит и безопасность

Для v0.1 роли управляют только видимостью и disabled-state controls в локальном UI; переключатель явно маркируется как демо-механизм. Следующий серверный срез обязан включать:

- backend-owned authorization;
- object-level access checks;
- роли `owner`, `manager`, `member`, `viewer`;
- аудит создания, изменения, перехода статуса, перемещения между stage и удаления;
- отказ от доверия скрытым кнопкам frontend;
- проверку и нормализацию всех входных данных.

## 11. Интеграции и миграция

Jira migration не входит в v0.1. Будущий импорт строится как асинхронный процесс:

```text
upload/connect -> inspect -> map -> validate -> preview -> apply -> report
```

Первые объекты импорта: проекты, типы, статусы, workflow, пользователи, задачи, labels, comments и attachments. Неподдерживаемые validators/post-functions маркируются для ручной проверки.

## 12. Планы внедрений

### Внедрение A — Interactive tracker v0.1

- локальное React-приложение;
- projects/stages/work items;
- board/list/detail/create;
- My Work/All Tasks, search/filters;
- local comments/activity и demo role gating;
- сохранение в браузере;
- тесты доменных правил и критического пользовательского потока.

Критерий выхода: пользователь выполняет главный сценарий из раздела 5 без ручного редактирования файлов.

### Внедрение B — Server foundation v0.2

- NestJS, PostgreSQL, Prisma;
- auth и workspace membership;
- REST API и backend transitions;
- audit log;
- перенос local data через одноразовый import endpoint.

### Внедрение C — Planning v0.3

- backlog как отдельная поверхность;
- cycles/sprints;
- dependencies/blockers;
- project health и updates;
- saved views;
- timeline по stage/epic.

### Внедрение D — Governance v0.4

- custom work item types;
- type schemes;
- reusable workflows и workflow schemes;
- draft/validate/publish;
- migration maps;
- permission schemes.

### Внедрение E — Migration and integrations v0.5

- Jira CSV/API import;
- GitHub/GitLab links;
- Slack/Teams intake and notifications;
- webhooks and public API baseline.

### Внедрение F — Operations v1+

- resource planning;
- time tracking;
- budgets/services/profitability;
- portfolio reporting;
- optional AI proposal/review/apply layer.

## 13. Метрики проверки MVP

- новую задачу можно создать менее чем за 30 секунд;
- статус меняется за одно прямое действие;
- пользователь находит нужную задачу поиском или фильтром за несколько секунд;
- изменения переживают перезагрузку страницы;
- stage inheritance не допускает противоречивого состояния;
- desktop и узкий экран не имеют непреднамеренного page-level переполнения; board использует контролируемый scroll или single-column mobile mode;
- все основные действия доступны с клавиатуры;
- сборка, typecheck, lint и тесты проходят.

## 14. Риски и отложенные решения

| Риск | Решение сейчас |
|---|---|
| Попытка построить всю Jira | Ограничить v0.1 одним вертикальным ежедневным сценарием |
| LocalStorage воспримут как production backend | Явно обозначить adapter и следующий server foundation |
| Слишком сложная иерархия | Реализовать принятые три уровня и валидировать parent/stage |
| Board станет отдельной моделью | Считать board только представлением work items/statuses |
| UI станет перегруженным | Разделять daily и admin surface, держать плотную тихую визуальную систему |
| Будущий backend потребует rewrite | Изолировать domain commands и repository interface от React |

Открытые продуктовые решения, которые следует принимать опытным путем после v0.1: обязательность Scrum/cycles, нужная глубина Jira-совместимости, размер реальной команды, набор ролей, клиентский доступ и приоритет resource/budget layer.
