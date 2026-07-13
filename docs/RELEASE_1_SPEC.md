# Inf Project — спецификация первого релиза (R1)

**Версия документа:** 1.0  
**Дата:** 2026-07-11  
**Статус:** источник истины для реализации первого релиза  
**Базовая версия:** интерактивный MVP R0 из `docs/PRODUCT_SPEC.md`  
**Язык интерфейса:** русский  
**Рабочая формула:** `Jira-like delivery control + Productive-like operational visibility + собственная спокойная визуальная система Inf Project`

## 1. Назначение и место релиза

R1 превращает локальный MVP в первый целостный продуктовый релиз, пригодный для реального пилота одного руководителя или небольшой команды в одном браузере. Пользователь должен не только вести задачи, но и видеть, успевает ли проект, сколько работы запланировано и выполнено, где команда перегружена и когда последний раз обновлялось здоровье проекта.

R1 остается локальным релизом. Он не объявляется production-ready многопользовательской системой: данные хранятся в браузере, demo-переключатель ролей не является авторизацией, одновременная работа нескольких пользователей отсутствует.

Этот документ расширяет `docs/PRODUCT_SPEC.md`. При противоречии по непосредственному scope R1 приоритет имеет этот документ. Ранее предложенный в `PRODUCT_SPEC.md` серверный релиз R1 переносится в следующий отдельный этап — Server Foundation; его содержание не отменяется.

### Цель релиза

Дать пользователю единую ежедневную рабочую поверхность, в которой можно:

1. структурировать работу через проекты, этапы, backlog, иерархию и управляемый workflow;
2. принимать решения по проекту по достоверным сигналам: прогресс, просрочки, оценки, затраченное время, остаток и загрузка команды;
3. быстро менять состояние работы через доску, плотный список, массовые действия и подробную карточку;
4. безопасно перенести данные из R0, экспортировать их и восстановить после ошибки;
5. проверить продуктовую модель на реальной работе до инвестиций в backend и совместную работу.

### Неизменяемые принципы

- `Project Stage` и workflow status остаются разными понятиями.
- Backlog остается `planningBucket`, а не пятым статусом.
- Иерархия остается ровно трехуровневой: `Epic -> Task/Bug -> Subtask`.
- Доска, список, backlog, план и обзор являются представлениями одних доменных данных.
- Ручное здоровье проекта не подменяется автоматическим скорингом; система показывает рядом вычисляемые сигналы риска.
- Прогресс по количеству завершенных задач и прогресс по трудозатратам показываются раздельно.
- Новые экраны не используют fake metrics: любое число должно иметь определенный источник и формулу.

## 2. Исходная точка: что уже есть в R0

R1 сохраняет и развивает текущие работающие возможности:

- один workspace, одна команда и demo-пользователи с ролями `ADMIN`, `MANAGER`, `MEMBER`, `VIEWER`;
- проекты, этапы, здоровье и вычисляемый прогресс;
- Epic, Task, Bug, Subtask, parent validation и наследование этапа;
- отдельные `BACKLOG` и `ACTIVE`, четыре workflow-статуса и разрешенные переходы;
- board, list, project overview, «Моя работа», «Все задачи», поиск и фильтры;
- создание, редактирование, архивирование, комментарии и activity;
- drag-and-drop, quick create, клавиатурные команды `/`, `C`, `Esc`;
- адаптивный desktop/mobile интерфейс;
- versioned repository и состояние schema version 1 в ключе `inf-project:r0:domain-state`.

R1 не переписывает эти правила и не создает параллельную модель задач.

## 3. UX-направление

### 3.1. Как сочетаются ориентиры

От Jira берутся:

- высокая информационная плотность без потери иерархии;
- явные issue keys, типы, приоритеты, workflow statuses и быстрые переходы;
- самостоятельный backlog, рабочая доска, плотная таблица и развитая панель фильтров;
- master-detail работа: список или доска остаются в контексте при открытии задачи;
- массовые операции с предварительной проверкой прав и workflow.

От Productive берутся:

- проект как operational hub, а не только контейнер задач;
- спокойные data-heavy экраны, где таблицы, графики и KPI помогают принять решение;
- здоровье проекта и регулярные текстовые обновления;
- оценки, записи времени и сопоставление planned / logged / remaining;
- обзор загрузки людей по неделям и раннее обнаружение перегруза;
- timeline этапов и задач как отдельный плановый слой.

Inf Project сохраняет собственную идентичность:

- русскоязычный copy и принятая доменная терминология;
- светлая холодная палитра, Inter, тонкие границы и минимальные тени;
- один синий accent, семантические цвета только для status, health и риска;
- отсутствие визуального копирования бренда, логотипов, иллюстраций и точного layout сторонних продуктов;
- ежедневные действия находятся на первом уровне, административная сложность скрыта.

### 3.2. Информационная архитектура

Глобальная навигация R1:

```text
Работа
  Моя работа
  Все задачи

Управление
  Проекты
  Загрузка
  Учёт времени

Недавние проекты
  ...
```

Навигация внутри проекта:

```text
Обзор | Доска | Бэклог | Список | План | Время
```

- «Доска» показывает только `ACTIVE` элементы в workflow-колонках.
- «Бэклог» является отдельной поверхностью планирования.
- «План» показывает timeline этапов и датированных рабочих элементов.
- «Время» показывает planned / logged / remaining и журнал записей проекта.
- Этап остается общим фильтром проекта и доступен на доске, в backlog, списке, плане и времени.

### 3.3. Каркас desktop

- Левый sidebar: 232–248 px, группы навигации, недавние проекты и demo-пользователь.
- Верхняя глобальная панель: 56 px, breadcrumb, глобальный поиск/command palette и primary create.
- Заголовок проекта: 72–88 px, название, key, health, владелец, target date и компактное меню.
- Вкладки проекта: sticky band 44 px.
- Filter/action toolbar: sticky band 44–48 px; активные фильтры отображаются removable chips.
- Основная область использует всю доступную ширину и не помещается в декоративную centered-card оболочку.
- Карточка задачи открывается в правом inspector шириной 480 px; пользователь может изменить ширину в диапазоне 420–720 px. На экране уже 1100 px inspector становится overlay.
- Header таблицы, toolbar и названия колонок остаются видимыми при прокрутке своей рабочей области.

### 3.4. Плотность и визуальные правила

- Базовая сетка: 4 px; основные интервалы: 4, 8, 12, 16, 24, 32 px.
- Высота строки таблицы: 40 px в режиме «Компактно», 48 px в режиме «Комфортно».
- Высота обычного control: 32–36 px desktop; touch target не меньше 44 px на touch viewport.
- Radius: 6 px controls, 8 px карточки, 10–12 px dialog/inspector.
- Тени используются только у overlay, dialog, command palette и перетаскиваемой карточки.
- Числа и даты в таблицах выравниваются последовательно; длительности показываются как `2 ч 30 мин`, а не decimal hours.
- Board card показывает key, тип, название, приоритет, исполнителя, срок, estimate и предупреждения; пользователь может скрыть необязательные поля через view settings.
- Empty, loading, error и permission states являются частью layout, а не временным текстом вне экрана.
- Light theme обязателен. Dark theme не блокирует R1.

### 3.5. Основные интерактивные паттерны

- Глобальная команда `Ctrl+K` / `Cmd+K` открывает command palette: переход к проекту/задаче, создание задачи, переход в «Моя работа», «Загрузка» и «Учёт времени».
- `/` по-прежнему фокусирует текущий поиск, `C` открывает quick create, `Esc` закрывает верхний открытый слой.
- Нажатие на задачу открывает inspector без потери scroll, фильтров и выделения.
- URL или внутреннее навигационное состояние сохраняет выбранный раздел, проект, вкладку и задачу так, чтобы reload возвращал пользователя в тот же контекст.
- Массовые действия появляются только после выбора строк и не сдвигают постоянно основной toolbar.
- Изменяющее действие дает optimistic visual feedback только после успешной доменной проверки; ошибка сохраняет исходное состояние и объясняет причину.
- `prefers-reduced-motion` отключает необязательные движения.

## 4. Release scope

### R1-F01. Обновленный app shell и навигация

- Перегруппированная навигация из раздела 3.2.
- Breadcrumb и единый контекстный header.
- Command palette и глобальный поиск.
- Сохранение последнего открытого контекста пользователя.
- Режимы плотности «Компактно» и «Комфортно» как персональная настройка.
- Состояния sidebar: expanded desktop и временный drawer на узком экране.

### R1-F02. Портфель проектов и operational overview

Реестр проектов становится плотной таблицей со столбцами:

- проект и key;
- status;
- health;
- владелец;
- target date;
- завершено задач, %;
- просрочено;
- estimate;
- logged;
- команда с перегрузом;
- последнее обновление.

Project Overview содержит:

- manual health, status, owner, даты и последнее текстовое обновление;
- прогресс по задачам;
- открытые, завершенные, просроченные и due soon элементы;
- planned, logged и remaining time;
- распределение по workflow categories;
- этапы с датами, прогрессом и рисками;
- краткую загрузку команды на текущую неделю;
- список последних project updates и CTA «Опубликовать обновление» для Manager/Admin.

### R1-F03. Самостоятельный backlog

- Backlog больше не является первой колонкой доски.
- Backlog показывает только неархивированные элементы с `planningBucket = BACKLOG`.
- Группировки: «Без группировки», «По этапу», «По Epic».
- Строка показывает key, тип, title, parent, stage, priority, assignee, estimate и due date.
- Поддерживаются quick create, inline смена priority/assignee, раскрытие дочерних элементов и перенос в активную работу.
- Поддерживается multi-select и массовые действия из R1-F06.
- Перенос в `ACTIVE` не меняет status.

### R1-F04. Рабочая доска

- Доска показывает только `ACTIVE` и неархивированные элементы.
- Workflow statuses отображаются четырьмя колонками: «К выполнению», «В работе», «На проверке», «Готово».
- Колонка показывает count; WIP limit в R1 не вводится.
- Карточки поддерживают настройку видимых полей и quick create в колонку.
- Группировки: «Без группировки», «По Epic», «По исполнителю».
- Drag-and-drop использует существующие workflow transitions; недоступный переход блокируется до записи состояния.
- Фильтры, group by и density сохраняются для пользователя.
- Завершенные элементы могут быть свернуты визуально, но не скрываются без явного фильтра.

### R1-F05. Плотный список задач

- Список остается представлением тех же work items и поддерживает все planning buckets.
- Обязательные столбцы: выбор, key/type, title, status, bucket, priority, assignee, stage, start, due, estimate, logged.
- Столбцы можно показывать/скрывать; набор и порядок сохраняются как UI preferences.
- Сортировка поддерживается по key, title, status, priority, assignee, stage, due date, estimate и logged.
- Inline editing доступен для status через разрешенный transition, priority, assignee, start date, due date и estimate.
- Иерархия показывается отступом и раскрытием parent row; дочерний stage отображается read-only.

### R1-F06. Массовые действия

На «Списке» и в «Бэклоге» доступны:

- назначить исполнителя;
- изменить приоритет;
- перенести `BACKLOG <-> ACTIVE`;
- выполнить общий доступный workflow transition;
- архивировать.

Перед применением система валидирует все выбранные элементы. Операция атомарна: если хотя бы один элемент нарушает права, hierarchy или workflow, не меняется ни один элемент, а UI показывает количество и причины конфликтов. Перед массовым архивированием требуется подтверждение.

### R1-F07. Карточка рабочего элемента

Inspector делится на области:

1. header: key, type, title, actions и разрешенный status transition;
2. основное содержание: описание, parent/children и комментарии;
3. property rail: project, stage, assignee, priority, bucket, start, due, estimate, labels;
4. вкладки нижней области: «Комментарии», «Активность», «Время».

Дополнительно:

- logged и remaining отображаются рядом с estimate;
- из вкладки «Время» можно добавить, изменить или удалить разрешенную запись времени;
- inspector сохраняет master-detail контекст и свою ширину;
- на узком экране используется full-height sheet;
- существующие parent/stage/workflow правила действуют без исключений.

### R1-F08. Фильтры и персональные сохраненные представления

- Фильтры: project, stage, type, status, planning bucket, assignee, priority, overdue, due range, estimate presence, text search.
- Активные фильтры комбинируются по `AND`; значения внутри одного multi-select фильтра — по `OR`.
- Любой пользователь, включая Viewer, может сохранить персональное представление. Это персональная настройка, а не изменение рабочих данных.
- Saved view хранит surface, filters, sort, groupBy, density и видимые столбцы/поля.
- Доступны rename, duplicate, set default и delete.
- Shared views, permissions на views и JQL-подобный query language не входят в R1.

### R1-F09. План проекта

- Вкладка «План» показывает горизонтальный timeline этапов в пределах дат проекта.
- Этапы отображаются bars; work items с start/due dates — строками внутри этапа; элемент только с due date показывается milestone marker.
- Zoom: «Недели» и «Месяцы».
- Линия «Сегодня» и просроченные markers имеют доступные текстовые labels.
- Фильтры проекта и этапа применяются к timeline.
- Редактирование дат выполняется через inspector или форму этапа; drag-reschedule на timeline не входит в R1.
- Элементы без дат перечисляются в отдельной компактной группе «Без дат» и не получают выдуманную позицию.

### R1-F10. Оценки и учет времени

- В WorkItem добавляются `plannedStartDate` и `estimateMinutes`.
- Estimate вводится с шагом 15 минут, хранится целым количеством минут и может отсутствовать.
- Time entry содержит пользователя, дату, длительность, проект, опциональную задачу и заметку.
- Запись времени доступна из задачи, глобального раздела «Учёт времени» и вкладки проекта «Время».
- Глобальный экран группирует записи текущего пользователя по дням выбранной недели и показывает недельный итог.
- Project Time показывает записи проекта, фильтры по человеку/задаче/диапазону дат и totals planned/logged/remaining.
- Таймер, approval, billable/non-billable, ставки и табельные блокировки не входят в R1.

### R1-F11. Загрузка команды

- Экран «Загрузка» показывает строки активных участников команды и колонки календарных недель.
- Базовая недельная capacity задается для каждого TeamMember; default для рабочих ролей — 2400 минут, для Viewer — 0.
- В ячейке показываются запланированные remaining minutes и процент capacity.
- Семантика цвета: до 80% — нейтрально, 80–100% — в пределах capacity, более 100% — перегруз; значение и статус доступны не только цветом.
- По клику открывается список задач, сформировавших загрузку.
- Unestimated, unassigned и unscheduled work показываются отдельными warning counters и не растворяются в 0%.
- Manager/Admin может изменить weekly capacity. Member и Viewer только просматривают загрузку.
- Time off, placeholders, разные capacity по неделям и drag allocation не входят в R1.

### R1-F12. Project updates и здоровье

- Manager/Admin может опубликовать короткое обновление проекта с health и текстом.
- Публикация создает неизменяемую запись истории и одновременно обновляет текущий `Project.health`.
- При `PAUSED` health остается `PAUSED`, при `COMPLETED` — `DONE` согласно правилам R0.
- Overview показывает автора, время, health и текст последнего обновления, а также историю.
- Сигналы «есть просрочки», «target date прошла», «команда перегружена», «обновление старше 14 дней» вычисляются отдельно и не меняют health автоматически.

### R1-F13. Переносимость и восстановление данных

- Экспорт полного R1 состояния в JSON.
- Импорт R1 JSON и R0 schema version 1 через preview и подтверждение.
- Перед импортом автоматически создается локальная backup-копия текущего R1 состояния.
- Поврежденное состояние не приводит к белому экрану или тихой потере данных: доступен recovery screen с причиной, скачиванием raw backup и явным восстановлением demo seed.
- Кнопка «Сбросить демо-данные» требует подтверждения и явно предупреждает о замене текущего локального состояния.

## 5. Данные и совместимость с R0

### 5.1. Версии и storage keys

Текущее состояние R0:

- domain schema: `1`;
- envelope version: `1`;
- storage key: `inf-project:r0:domain-state`;
- поддерживается envelope `{ version, savedAt, data }` и раннее raw state без envelope.

Состояние R1:

- domain schema: `2`;
- envelope version: `2`;
- новый storage key: `inf-project:r1:domain-state`;
- UI preferences: `inf-project:r1:ui-preferences:<userId>`.

R0 key не удаляется и не перезаписывается. Это обеспечивает rollback к MVP и защищает исходные данные от клиента, который не понимает schema version 2.

### 5.2. Новые и расширенные сущности

```ts
interface TeamMember {
  // существующие поля
  weeklyCapacityMinutes?: number;
}

interface WorkItem {
  // существующие поля
  plannedStartDate?: IsoDate;
  estimateMinutes?: number;
}

interface TimeEntry extends BaseEntity {
  workspaceId: EntityId;
  projectId: EntityId;
  workItemId?: EntityId;
  userId: EntityId;
  date: IsoDate;
  minutes: number;
  note?: string;
}

interface ProjectUpdate extends BaseEntity {
  projectId: EntityId;
  authorId: EntityId;
  health: ProjectHealth;
  body: string;
  publishedAt: IsoDateTime;
}

interface SavedView extends BaseEntity {
  workspaceId: EntityId;
  ownerId: EntityId;
  projectId?: EntityId;
  name: string;
  surface: "BOARD" | "BACKLOG" | "LIST" | "ALL_TASKS" | "MY_WORK";
  filters: SavedViewFilters;
  sort?: SavedViewSort;
  groupBy?: "NONE" | "STAGE" | "EPIC" | "ASSIGNEE";
  density: "COMPACT" | "COMFORTABLE";
  visibleFields: string[];
  isDefault: boolean;
}
```

В `DomainState` добавляются массивы `timeEntries`, `projectUpdates`, `savedViews`. Activity types расширяются событиями создания/изменения/удаления time entry, публикации project update, изменения estimate/capacity и массовой операции.

### 5.3. Детерминированная миграция R0 -> R1

Порядок загрузки:

1. Если R1 key существует и валиден, загружается он.
2. Если R1 key существует, но невалиден, raw payload сохраняется как `inf-project:r1:domain-state:corrupt:<ISO timestamp>` и открывается recovery screen; автоматический fallback к R0 или seed не выполняется.
3. Только если R1 key отсутствует, repository читает `inf-project:r0:domain-state`, принимает envelope v1 или raw schema v1 и выполняет миграцию.
4. Если оба keys отсутствуют, создается новый R1 seed.
5. Все существующие entities, ids, sequences, timestamps, comments, activity, current user и связи сохраняются.
6. `weeklyCapacityMinutes` получает 2400 для `ADMIN`, `MANAGER`, `MEMBER` и 0 для `VIEWER`.
7. `plannedStartDate` и `estimateMinutes` остаются `undefined`; система не придумывает оценки существующей работы.
8. `timeEntries`, `projectUpdates`, `savedViews` создаются пустыми.
9. Результат проходит все schema/invariant checks и только затем атомарно записывается в R1 key.
10. R0 key сохраняется без изменений. Повторная миграция дает эквивалентный результат и не создает дубликатов.

Новый R1 seed сохраняет прежние стабильные ids базовых entities и добавляет демонстрационные estimates, time entries, capacities и project updates. Эти демонстрационные бизнес-данные создаются только при чистом первом запуске или явном reset; они не добавляются поверх мигрированного пользовательского состояния.

### 5.4. Правила новых данных

- `estimateMinutes`: целое число 15–60 000, кратное 15, либо отсутствие значения.
- `plannedStartDate <= dueDate`, если заполнены обе даты.
- Time entry: целое число 1–1440 минут; `date <= today` в локальной временной зоне.
- Сумма time entries одного пользователя за один день не превышает 1440 минут.
- Time entry с `workItemId` обязан ссылаться на work item того же проекта.
- Архивирование work item не удаляет time entries; они остаются в отчетах и помечаются связью с архивным элементом.
- Удаление time entry является hard delete для локального R1, но создает ActivityEvent с before snapshot.
- `weeklyCapacityMinutes`: целое число 0–3600, кратное 30.
- Project update body после trim содержит 1–2000 символов и после публикации не редактируется; исправление публикуется новой записью.
- Saved view name после trim содержит 1–60 символов и уникален для сочетания `ownerId + projectId + surface` без учета регистра.

### 5.5. Формулы

```text
loggedMinutes(workItem) = сумма minutes всех TimeEntry по workItemId
remainingMinutes(workItem) = max(estimateMinutes - loggedMinutes, 0)
```

Если estimate отсутствует, remaining считается неизвестным, а не нулевым.

Project/Stage planned и logged считаются суммой соответствующих work items. Time entries без workItem учитываются в project logged, но не распределяются по stage и не уменьшают remaining конкретной задачи.

Прогресс по задачам продолжает считаться по правилам R0 и подписывается «Завершено задач». Он не заменяется отношением logged / estimate.

`Due soon` означает незавершенный элемент со сроком от today до today + 7 календарных дней включительно. Все сравнения дат и границы недели используют локальную временную зону пользователя; неделя начинается в понедельник и заканчивается в воскресенье.

Расчет загрузки на выбранную неделю:

1. Учитываются неархивированные, незавершенные, назначенные work items с `planningBucket = ACTIVE`, estimate и due date.
2. Остаток распределяется равными целыми минутами по календарным неделям от `max(начала текущей недели, недели plannedStartDate)` до недели due date включительно.
3. Если plannedStartDate отсутствует, используется начало текущей недели.
4. Если due date уже прошла, весь remaining попадает в текущую неделю как overdue load.
5. Остаток от целочисленного деления добавляется начиная с первой недели, чтобы сумма не менялась.
6. `loadPercent = allocatedMinutes / weeklyCapacityMinutes * 100`. При capacity 0 процент не вычисляется; ячейка показывает «Нет capacity».

## 6. Роли и права R1

| Действие | Admin | Manager | Member | Viewer |
|---|:---:|:---:|:---:|:---:|
| Читать проекты, задачи, время и загрузку | Да | Да | Да | Да |
| Создавать/редактировать/архивировать проект | Да | Да | Нет | Нет |
| Управлять этапами и health updates | Да | Да | Нет | Нет |
| Создавать и редактировать work items | Да | Да | Да | Нет |
| Выполнять разрешенные transitions | Да | Да | Да | Нет |
| Массово менять work items | Да | Да | Да, в пределах обычных прав | Нет |
| Добавлять комментарии | Да | Да | Да | Нет |
| Добавлять time entry за себя | Да | Да | Да | Нет |
| Изменять/удалять собственный time entry | Да | Да | Да | Нет |
| Изменять/удалять чужой time entry | Да | Да | Нет | Нет |
| Изменять weekly capacity | Да | Да | Нет | Нет |
| Создавать персональные saved views | Да | Да | Да | Да |
| Экспортировать локальный workspace | Да | Да | Нет | Нет |
| Импортировать или сбрасывать весь workspace | Да | Нет | Нет | Нет |
| Переключать demo-пользователя | Да, demo UI | Да, demo UI | Да, demo UI | Да, demo UI |

Viewer может изменять только собственные UI preferences и saved views; рабочие сущности остаются read-only. Как и в R0, эти правила проверяются доменными командами и UI, но не являются security boundary без backend.

## 7. Что не входит в R1

- Backend, database server, registration, auth, SSO, sessions и настоящая object-level authorization.
- Многопользовательская синхронизация, realtime, offline merge и разрешение конфликтов.
- Jira CSV/API import, двусторонняя синхронизация и drift detection; R1 импортирует только собственный R0/R1 JSON.
- Custom field builder, custom work item types, workflow editor, permission schemes и JQL.
- Cycles/sprints, releases, velocity, burndown, CFD и sprint capacity.
- Dependencies/blockers, critical path, cross-project roadmap и portfolio initiatives.
- Shared/public views и публичные ссылки.
- WIP limits, board automation и настраиваемые swimlane expressions.
- Drag-reschedule на timeline.
- Полный Productive-подобный resource planner: bookings, placeholders, time off, weekly capacity calendars и allocation drag-and-drop.
- Таймер, timesheet approval, billable flags, ставки и блокировка закрытых периодов.
- Budgets, services, clients, profitability, invoicing, expenses и financial permissions.
- Attachments, mentions, watchers, notifications, email/Slack/Teams intake и интеграции.
- Неизменяемый серверный audit, centralized logs, backup service и disaster recovery.
- AI assistant, AI search и автоматические изменения данных.
- Dark theme, native mobile app и полная mobile parity для аналитических экранов.

## 8. Acceptance criteria

### R1-AC-01. Первый запуск и R1 seed

- При пустых R0 и R1 keys создается schema version 2 seed без дублирования после reload.
- Seed содержит минимум один проект с estimate, time entries, capacity, project update и задачами с/без дат для демонстрации всех новых экранов.
- Reset создает тот же логически эквивалентный seed, требует подтверждения и не оставляет orphan entities.

### R1-AC-02. Миграция без потери R0

- Given валидный envelope v1 или raw schema v1 в R0 key и отсутствие R1 key, when открывается R1, then все существующие projects, stages, work items, comments, activity, ids и current user доступны в R1.
- R0 key побайтово не меняется.
- Новые массивы пусты, capacity получает defaults, оценки и время не выдумываются.
- Повторный reload не повторяет миграцию и не создает дубликатов.
- Невалидный R0 не перезаписывается; recovery screen позволяет скачать raw value или создать чистый R1 seed.

### R1-AC-03. App shell и навигационный контекст

- На desktop доступны все пункты глобальной и проектной навигации из раздела 3.2.
- `Ctrl+K`/`Cmd+K` открывает command palette; поиск проекта или key/title задачи возвращает релевантный результат без учета регистра.
- После reload восстанавливаются последний раздел, проект, вкладка, выбранная задача и scroll-independent filter state, если referenced entities еще существуют.
- Удаленная или архивированная сущность в сохраненном контексте не ломает экран: используется ближайший валидный fallback.

### R1-AC-04. Визуальная система и плотность

- UI использует одну outline icon family, Inter, холодные neutral surfaces, синий accent и семантические status/health colors.
- Компактный/комфортный режим меняет высоту строк и карточек без скрытия данных и сохраняется для пользователя.
- На viewport 1440x900 видны sidebar, project header, вкладки, toolbar и рабочая поверхность; нет page-level horizontal overflow.
- Sticky bands не перекрывают focus target или открытый popover.

### R1-AC-05. Портфель и overview

- Реестр показывает все поля из R1-F02; totals соответствуют формулам раздела 5.5.
- Overview одного проекта показывает manual health, последнее update, task progress, overdue/due soon, planned/logged/remaining, stages и current-week workload.
- Work item без estimate не прибавляет 0 к planned; он попадает в visible warning count «Без оценки».
- Архивные проекты скрыты по умолчанию и корректно появляются в фильтре архива.

### R1-AC-06. Backlog

- На доске отсутствует backlog-колонка; отдельная вкладка показывает только `BACKLOG`.
- Перевод одного или нескольких элементов в active сохраняет status и немедленно убирает их из backlog.
- Группировки по stage/Epic не создают копий и показывают «Без этапа»/«Без Epic» для соответствующих элементов.
- Quick create из группы подставляет доступный project/stage/parent context и валидирует hierarchy.

### R1-AC-07. Доска и workflow

- Доска показывает только `ACTIVE`, неархивированные элементы, сгруппированные по column/status mapping.
- Разрешенный drag создает один status transition и обновляет карточку, list, activity и progress.
- Недоступный drag не меняет persisted state и показывает русскую причину.
- Group by Epic/assignee сохраняет каждый work item ровно в одной группе, включая «Без Epic»/«Не назначено».

### R1-AC-08. Список, inline edit и bulk actions

- Показ/скрытие и порядок столбцов сохраняются после reload.
- Inline edit проходит через те же domain commands и permission/workflow validation, что inspector.
- Bulk action сначала проверяет весь selection и либо применяет все изменения, либо не применяет ни одного.
- Bulk status action показывает только transition targets, доступные каждому выбранному элементу.
- Bulk archive требует подтверждения с точным количеством элементов.

### R1-AC-09. Карточка задачи

- Inspector содержит все области из R1-F07 и открывается без сброса list/board/backlog context.
- Изменение title, assignee, priority, parent, stage, bucket, start, due и estimate обновляет все представления после сохранения.
- Для child stage остается read-only и наследуется от parent.
- Ширина inspector сохраняется, ограничена 420–720 px и управляется клавиатурно доступным resize handle или альтернативной настройкой.

### R1-AC-10. Фильтры и saved views

- Фильтры соблюдают AND между группами и OR внутри multi-select группы.
- «Сбросить» возвращает surface к явному default state за одно действие.
- Saved view после reload восстанавливает surface, filters, sort, group, density и visible fields.
- Viewer может CRUD только свои saved views и при этом не получает изменяющих controls рабочих сущностей.
- Удаление default view возвращает surface к system default.

### R1-AC-11. План проекта

- Каждый stage с валидными датами имеет bar в правильном временном диапазоне.
- Work item с start/due отображается интервалом, только с due — marker, без дат — только в «Без дат».
- Переключение week/month zoom не меняет данные.
- Today и overdue доступны через текст/tooltip/accessible name, а не только цвет.
- На узком экране timeline использует собственный горизонтальный scroll без page-level overflow.

### R1-AC-12. Оценки и записи времени

- Невалидные estimate, диапазон start/due, future time entry, дневная сумма более 24 часов и cross-project link блокируются русским field error.
- Создание, изменение и удаление разрешенной time entry немедленно обновляет work item, Project Time, global Time, overview и workload-related remaining.
- Member не может изменить чужую запись; Manager/Admin может.
- Архивирование work item не удаляет time entries.
- Logged может превышать estimate; remaining при этом равен 0, а overrun показывается отдельно.

### R1-AC-13. Загрузка команды

- Для контрольного участника с capacity 2400 минут и allocation 3000 минут UI показывает 125% и статус «Перегруз».
- Задача без planned start распределяется с текущей недели; overdue remaining полностью попадает в текущую неделю.
- Сумма распределенных минут по неделям точно равна remaining work item.
- Unestimated, unassigned и unscheduled counts совпадают с исходными work items и раскрываются в список.
- При capacity 0 UI показывает «Нет capacity» и не выводит `Infinity`, `NaN` или 0%.

### R1-AC-14. Project updates и health

- Manager/Admin публикует непустой update; он появляется первым в истории с actor, timestamp и health.
- Публикация обновляет `Project.health`, кроме обязательных сочетаний `PAUSED/PAUSED` и `COMPLETED/DONE`.
- Опубликованный update нельзя редактировать или удалить через UI.
- Риск-сигналы вычисляются независимо и не изменяют manual health.
- Update старше 14 полных календарных дней помечается как требующий обновления.

### R1-AC-15. Роли

- Все actions из матрицы раздела 6 проверяются и UI, и domain command layer.
- Viewer не видит create/edit/drag/comment/time-entry controls, но может менять свои UI preferences/saved views.
- Member не видит project/stage/capacity/update management и не может вызвать эти commands напрямую через приложение.
- Role switcher остается явно помечен как demo и не называется входом или авторизацией.

### R1-AC-16. Export, import и recovery

- Export создает файл `inf-project-r1-YYYY-MM-DD.json` с envelope version, schema version, exportedAt и полным domain state.
- Import до подтверждения показывает schema и counts основных entities и не меняет repository.
- Невалидный import перечисляет ошибки и не меняет текущие данные.
- Валидный import создает backup текущего R1, заменяет state атомарно и проходит integrity check после reload.
- R0 JSON проходит тот же migration path, что автоматическая миграция.

### R1-AC-17. Responsive и mobile

- >=1280 px доступны полный sidebar, таблицы, board и resizable inspector.
- 768–1279 px sidebar становится drawer, inspector — overlay; board/timeline scroll остаются внутри рабочей области.
- 390x844 поддерживает навигацию, поиск, quick create, «Моя работа», board single-column, backlog/list cards, открытие/редактирование задачи и запись времени.
- Workload и timeline на mobile предоставляют читаемое summary и drill-down; desktop parity их плотных таблиц не требуется.
- Touch targets не меньше 44x44 px.

### R1-AC-18. Доступность и клавиатура

- Все основные действия достижимы с клавиатуры; focus indicator видим на каждом интерактивном элементе.
- Icon buttons имеют accessible names, inputs — programmatic labels, errors связаны с полями.
- Dialog, palette и overlay inspector удерживают focus; после закрытия focus возвращается trigger.
- Контраст основного текста, controls, focus и semantic badges соответствует WCAG AA.
- `prefers-reduced-motion` отключает необязательные transition/drag animations.

### R1-AC-19. Устойчивость и производительность

- Typecheck, lint, unit/integration tests и production build проходят без ошибок.
- Domain tests покрывают миграцию, time rules, workload distribution, atomic bulk actions, roles и существующие hierarchy/workflow invariants.
- На контрольном seed из 500 work items фильтр/сортировка не блокирует UI более чем на 150 мс в production build на целевой dev-машине; измерение и окружение фиксируются в release notes.
- Smoke flow выполняется без uncaught exceptions и console errors: migrate/reset -> открыть проект -> создать задачу -> оценить -> вывести из backlog -> изменить status -> записать время -> открыть workload -> export -> reload.
- Повреждение одного persisted payload не приводит к silent reset или потере raw данных.

## 9. Release slices и gates

### Slice A — Data safety

- schema v2;
- новые entities и инварианты;
- R0 migration;
- export/import/recovery;
- unit tests миграции и расчетов.

Gate: существующий R0 state открывается в R1 без потери и остается пригодным для rollback.

### Slice B — Visual foundation

- новый shell, navigation, header, tokens и density;
- command palette;
- responsive master-detail;
- project tabs и состояния экранов.

Gate: desktop/mobile browser QA подтверждает структуру, отсутствие overflow и доступность основного маршрута.

### Slice C — Jira-strength daily work

- отдельный backlog;
- обновленные board/list/inspector;
- saved views;
- inline и atomic bulk actions.

Gate: одно и то же изменение консистентно видно во всех surfaces и переживает reload.

### Slice D — Productive-strength visibility

- project overview и updates;
- plan/timeline;
- estimates/time;
- workload.

Gate: все operational metrics воспроизводятся из seed вручную по формулам раздела 5.5.

### Slice E — Release hardening

- role audit;
- keyboard/accessibility audit;
- 500-item performance fixture;
- desktop/tablet/mobile visual QA;
- regression tests R0 rules;
- release notes и обновленный README.

Gate: выполнены R1-AC-01…R1-AC-19, критические дефекты отсутствуют, ограничения локального релиза явно видны пользователю.

## 10. Definition of Done

R1 готов, когда:

1. выполнены все acceptance criteria R1-AC-01…R1-AC-19;
2. данные текущего R0 пользователя мигрируют без потери и R0 key остается неизменным;
3. все новые числа на Overview, Time и Workload подтверждаются тестами формул;
4. основной daily flow и operational flow проходят на desktop и mobile без console errors;
5. Viewer остается read-only для рабочих данных, а Member не получает manager actions;
6. импорт, поврежденное состояние и недоступный LocalStorage имеют явный recovery path;
7. README описывает запуск, хранение, миграцию, экспорт/import, demo-роли, time/workload formulas и reset;
8. release notes фиксируют известные ограничения: local-only, no auth, no collaboration, no finance;
9. интерфейс узнаваем как Inf Project и использует Jira/Productive только как функциональные ориентиры, без визуального или брендового клонирования.
