# Библиотека фичей для будущей системы управления проектами и задачами

Дата: 2026-07-06

Назначение: собрать единый список фичей, из которого позже можно выбирать состав `MVP`, следующих релизов и опциональных модулей (`optional modules`). Это не дорожная карта (`roadmap`), не ТЗ и не обязательный состав работ (`scope`). Фичи собраны из анализа `Jira Software Cloud`, `Linear`, `Productive.io`, локальных проектов `ReqM Automation Askar` и `BakerTilly_BPMS`, отчета глубокого исследования (`deep research report`) и обсуждения текущей целевой модели.

Текущая продуктовая формула: ежедневный UX в стиле `Linear` (`Linear-first daily UX`), управляемость уровня `Jira` (`Jira-grade governance`) и выборочная аналитика в стиле `Productive` (`selective Productive analytics`). Слой AI (`AI Layer`) ранее исключен из основной рекомендации, поэтому AI-фичи ниже оставлены только как справочный список на будущее (`future/optional reference`), а не как часть ядра.

## Источники и обозначения

- `Jira`: рабочие элементы (`work items`), кастомные типы работ (`custom work types`), схемы workflow (`workflow schemes`), доски (`boards`), backlog, планы (`plans`), автоматизация (`automation`), права (`permissions`), отчеты (`reports`).
- `Linear`: быстрый ежедневный UX (`daily UX`), входящий разбор (`triage`), циклы (`cycles`), проекты (`projects`), инициативы (`initiatives`), представления (`views`), обновления (`updates`), клавиатурная навигация (`keyboard-first`).
- `Productive`: вкладки проекта (`project tabs`), разные режимы представления (`multiple layouts`), планирование ресурсов (`resource planning`), бюджеты (`budgets`), учет времени (`time tracking`), прибыльность (`profitability`), формы (`forms`), межпроектные автоматизации (`cross-project automations`).
- `BakerTilly`: модульный монолит (`modular monolith`), RBAC, аудит (`audit`), backend-проверки жизненного цикла (`lifecycle guards`), запросы на согласование (`review requests`), документы (`documents`), уведомления (`notifications`), отчеты (`reports`).
- `ReqM`: версии, черновики (`drafts`), сценарий `review/apply`, локальное зеркало (`local mirror`), проверка расхождений (`drift-check`), структурированные изменения (`structured changes`). AI-часть не входит в ядро текущей рекомендации.
- `Обсуждение`: решения, принятые в этой ветке по Work Item Types, Workflow и Project Stages.

## 1. Организационная структура

### Рабочая область / организация (`Workspace / Organization`)

- Единый контейнер компании или личной рабочей области.
- Настройки пользователей, ролей, интеграций, глобальных справочников и системных политик.
- Источники: Jira, Linear, Productive.

### Команды (`Teams`)

- Команды как владельцы части процессов, задач, циклов/спринтов (`cycles/sprints`) и представлений (`views`).
- У команды могут быть свои представления по умолчанию (`default views`), метки (`labels`), правила уведомлений (`notification rules`) и ритм планирования (`planning cadence`).
- Источники: Linear, Jira.

### Проекты (`Projects`)

- Основной контейнер работ, этапов, epic, задач, документов, отчетов и настроек.
- Проект должен иметь обзор (`overview`): цель, описание, владельца (`owner`), участников, даты (`dates`), статус/здоровье (`status/health`), ссылки (`links`), документы (`documents`).
- Источники: Jira, Linear, Productive, BakerTilly.

### Инициативы / программы (`Initiatives / Programs`)

- Уровень выше проекта для стратегических целей, портфелей или крупных программ.
- Инициатива (`Initiative`) группирует несколько проектов (`projects`) и показывает агрегированный прогресс/здоровье (`aggregate progress/health`).
- Источники: Linear, Jira Advanced Roadmaps.

### Клиенты / компании (`Clients / Companies`)

- Клиенты, контрагенты, организации заинтересованных сторон (`stakeholder organizations`).
- Нужны, если система будет вести клиентские или сервисные проекты.
- Источники: Productive, BakerTilly.
- Статус: опциональный модуль (`optional module`).

## 2. Модель рабочих элементов (`Work Item Model`)

### Рабочий элемент (`Work Item`)

- Базовая единица работы: задача (`Task`), эпик (`Epic`), баг (`Bug`), история (`Story`), запрос (`Request`), подзадача (`Subtask`) или кастомный тип.
- Поля ядра: название (`title`), описание (`description`), тип (`type`), статус (`status`), исполнитель (`assignee`), автор (`reporter`), проект (`project`), приоритет (`priority`), срок (`due date`), метки (`labels`), родитель (`parent`), этап (`stage`), оценки (`estimates`), комментарии (`comments`), вложения (`attachments`), активность (`activity`).
- Источники: Jira, Linear, Productive.

### Кастомные типы рабочих элементов (`Custom Work Item Types`)

- Админ может создавать кастомные типы задач.
- Примеры: `Epic`, `Feature`, `Story`, `Task`, `Bug`, `Subtask`, `Test Case`, `Change Request`, `Service Request`.
- Источники: Jira, обсуждение.

### Трехуровневая иерархия типов (`Three-Level Type Hierarchy`)

- У каждого типа есть уровень иерархии (`hierarchyLevel`): `1`, `2` или `3`.
- Пример:

```text
Уровень 1: Epic, Feature
Уровень 2: Story, Task, Bug, Request
Уровень 3: Subtask, Test Case, Checklist Item
```

- Источник: обсуждение.

### Правила допустимых родителей (`Allowed Parent Rules`)

- Для каждого типа можно указать допустимые родительские типы (`parent types`).
- Пример:

```text
Story -> родитель: Epic
Task -> родитель: Epic, Story
Bug -> родитель: Epic, Story, Task
Subtask -> родитель: Epic, Story, Task, Bug
```

- Источник: обсуждение.

### Самостоятельные элементы нижних уровней (`Standalone Lower-Level Items`)

- Типы уровня 2 или 3 могут быть самостоятельными, если у типа включен `canBeStandalone`.
- Например `Subtask` может жить внутри родителя (`parent`) или быть самостоятельной задачей в рамках этапа (`stage`).
- Источник: обсуждение.

### Схема типов рабочих элементов (`Work Item Type Scheme`)

- Проект получает набор доступных типов через схему.
- Разные проекты могут использовать разные наборы типов.
- Источник: Jira, обсуждение.

### Проверка смены типа (`Type Change Validation`)

- При смене типа система проверяет, не ломается ли иерархия, маппинг workflow (`workflow mapping`), обязательные поля (`required fields`) и существующие дочерние элементы (`existing children`).
- При невозможной миграции система показывает затронутые элементы (`affected items`).
- Источник: Jira, обсуждение.

## 3. Этапы проекта (`Project Stages`)

### Структура `Project -> Stage -> Epic`

- Этап является плановым контейнером проекта.
- Структура:

```text
Project
  -> Stage 1
      -> Epic 1
      -> Epic 2
  -> Stage 2
      -> Epic 3
      -> Epic 4
```

- Источник: обсуждение.

### Нумерация этапов (`Stage Numbering`)

- Этапы идут как `Stage 1`, `Stage 2`, `Stage 3`, `Stage 4`.
- У этапа (`stage`) есть номер/порядок (`sequence/order`), название (`title`) и описание (`description`).
- Источник: обсуждение.

### Даты этапа (`Stage Dates`)

- У каждого этапа есть дата начала (`start date`) и дата окончания (`end date`).
- Этап задает плановые сроки для набора epic и работ внутри них.
- Источник: обсуждение.

### Несколько epic в одном этапе (`Multiple Epics Per Stage`)

- Один этап (`stage`) может содержать много epic.
- Epic принадлежит одному этапу (`stage`).
- Источник: обсуждение.

### Наследование этапа (`Stage Inheritance`)

- Задачи ниже epic получают этап (`stage`) через цепочку родителей (`parent chain`).
- Если у рабочего элемента (`work item`) есть родитель (`parent`), этап (`stage`) нельзя редактировать напрямую.
- Чтобы переместить задачу в другой этап (`stage`), нужно либо выбрать родителя (`parent`) в другом этапе, либо отвязать задачу от родителя и сделать ее независимой.
- Источник: обсуждение.

### Независимые рабочие элементы в этапе (`Independent Work Items In Stage`)

- Задача без родителя (`parent`) может быть вручную привязана к этапу (`stage`).
- Это нужно для независимых задач, которые относятся к этапу, но не входят в epic.
- Источник: обсуждение.

### Прогресс этапа (`Stage Progress`)

- Прогресс этапа (`stage progress`) считается по epic или по всем рабочим элементам (`work items`) внутри этапа.
- Возможные политики: по количеству завершенных элементов (`done items`), по оценкам (`estimates`), по взвешенному прогрессу epic (`weighted epic progress`).
- Источники: Jira plans, Linear projects, обсуждение.

### Таймлайн этапов (`Stage Timeline`)

- Временная шкала / дорожная карта (`timeline/roadmap`) по этапам проекта.
- Показывает плановые даты, фактический прогресс (`actual progress`), задержки (`delays`), просроченные работы (`overdue work`).
- Источники: Jira timeline, Productive timeline/Gantt, обсуждение.

## 4. Модуль workflow (`Workflow Module`)

### Переиспользуемый workflow (`Reusable Workflow`)

- Workflow является самостоятельной переиспользуемой сущностью.
- Один workflow можно назначить нескольким типам рабочих элементов (`work item types`).
- Пример:

```text
Task -> Standard Delivery Workflow
Story -> Standard Delivery Workflow
Bug -> Bug Fix Workflow
Subtask -> Standard Delivery Workflow
```

- Источники: Jira, обсуждение.

### Схема workflow (`Workflow Scheme`)

- Проект (`Project`) использует схему workflow (`workflow scheme`).
- Схема workflow задает маппинг: `work item type -> workflow`.
- `Epic` может иметь один workflow, `Task` другой, `Bug` третий.
- Источники: Jira workflow schemes, обсуждение.

### Статусы workflow (`Workflow Statuses`)

- Workflow состоит из статусов.
- Каждый статус имеет название (`name`), категорию (`category`), порядок (`order`), цвет (`color`) и описание (`description`).
- Категория статуса (`status category`): `To Do`, `In Progress`, `Done`.
- Источники: Jira, Linear.

### Переходы workflow (`Workflow Transitions`)

- Переходы между статусами.
- Типы переходов:
  - начальный переход (`initial transition`);
  - направленный переход (`directed transition`) `A -> B`;
  - глобальный переход (`global transition`) `Any -> B`.
- Источники: Jira.

### Правила переходов (`Transition Rules`)

- `Restrict`: кто может видеть или выполнить переход.
- `Request input`: какие поля запросить при переходе.
- `Validate`: какие условия должны быть выполнены.
- `Perform actions`: какие действия выполнить после перехода.
- Источники: Jira advanced workflows, BakerTilly lifecycle guards.

### Экраны перехода (`Transition Screens`)

- При переходе можно показать форму: комментарий (`comment`), резолюция (`resolution`), исполнитель (`assignee`), срок (`due date`), обязательные поля (`required fields`).
- Источник: Jira.

### Валидаторы (`Validators`)

- Проверка обязательных полей (`required fields`), прав (`permissions`), блокеров (`blockers`), зависимостей (`dependencies`), открытых дочерних элементов (`open children`), состояния согласования (`approval state`).
- Пример: нельзя закрыть epic, если есть открытые блокирующие задачи (`blocking tasks`).
- Источники: Jira, BakerTilly.

### Действия после перехода (`Post Actions`)

- После перехода можно обновить поля, назначить пользователя, поставить резолюцию (`resolution`), создать уведомление (`notification`), вызвать webhook, записать аудит (`audit`).
- Источники: Jira post-functions, BakerTilly workflow metadata.

### Черновик и публикация workflow (`Workflow Draft / Publish`)

- Активный workflow (`active workflow`) не редактируется напрямую.
- Админ создает черновик (`draft`), валидирует и публикует (`publish`).
- При публикации нужна карта миграции (`migration map`) для существующих рабочих элементов (`existing work items`).
- Источник: Jira, обсуждение.

### Копирование workflow (`Workflow Copy`)

- Возможность скопировать workflow и создать новый вариант.
- Нужна, если один тип задачи похож на другой, но имеет дополнительные статусы или переходы.
- Источник: Jira, обсуждение.

### API доступных переходов (`Available Transitions API`)

- Система должна уметь вернуть список доступных переходов для конкретной задачи и пользователя.
- UI не должен сам вычислять логику прав и условий (`permission/condition logic`).
- Источники: Jira API, BakerTilly backend-owned validation.

### Аудит workflow (`Workflow Audit`)

- Логировать переходы, пользователя-исполнителя (`actor`), предыдущий статус (`previous status`), новый статус (`next status`), переход (`transition`), полезную нагрузку (`payload`) и временную метку (`timestamp`).
- Источники: Jira audit, BakerTilly audit log.

### Миграция workflow из Jira (`Workflow Migration From Jira`)

- Импорт статусов (`statuses`), переходов (`transitions`), схем workflow (`workflow schemes`) и типов задач (`issue types`).
- Сложные валидаторы и post-functions (`validators/post-functions`) импортировать как `unsupported/manual review`.
- Источник: Jira, обсуждение.

## 5. Доски, представления и раскладки (`Boards, Views, Layouts`)

### Доска (`Board View`)

- Доска Kanban/Scrum (`Kanban/Scrum board`) с колонками.
- Колонки мапятся на статусы workflow (`workflow statuses`).
- Источники: Jira, Linear, Productive.

### Маппинг колонок доски (`Board Column Mapping`)

- Доска не равна workflow.
- Несколько статусов workflow (`workflow statuses`) могут попадать в одну колонку.
- Пример: `Review` и `QA` в колонку `Validation`.
- Источник: Jira, обсуждение.

### Список (`List View`)

- Таблично-списочное представление для быстрого просмотра и редактирования.
- Источники: Linear, Productive, Jira.

### Таблица (`Table View`)

- Таблица для насыщенных данных (`data-heavy table`) с колонками, сортировкой (`sorting`), фильтрацией (`filtering`) и inline-редактированием (`inline edit`).
- Источник: Productive.

### Календарь (`Calendar View`)

- Представление рабочих элементов (`work items`) по срокам (`due dates`), датам этапов (`stage dates`) и датам циклов (`cycle dates`).
- Источники: Productive, Jira.

### Таймлайн / дорожная карта (`Timeline / Roadmap View`)

- Временная шкала по этапам (`stages`), epic, контрольным точкам (`milestones`) и зависимостям (`dependencies`).
- Источники: таймлайн/планы Jira (`Jira timeline/plans`), timeline/Gantt в Productive, проекты Linear (`Linear projects`).

### Диаграмма Ганта (`Gantt View`)

- Более строгий таймлайн (`timeline`) с зависимостями, датами начала/конца и анализом, похожим на критический путь (`critical path-like analysis`).
- Источник: Productive.
- Статус: продвинутая фича (`advanced`).

### Представление загрузки (`Workload View`)

- Представление загрузки людей по времени, задачам, оценкам (`estimates`) или бронированиям (`bookings`).
- Источник: Productive.
- Статус: опциональная/продвинутая фича (`optional/advanced`).

### Сохраненные представления (`Saved Views`)

- Пользователь может сохранять фильтры, группировки, сортировки и раскладку (`layout`).
- Представления (`views`) могут быть личными (`private`), командными (`team`), проектными (`project`) или общими (`shared`).
- Источники: Linear, Productive, Jira.

### Быстрые фильтры (`Quick Filters`)

- Быстрые фильтры на доске/списке (`board/list`): мои элементы (`my items`), заблокированные (`blocked`), просроченные (`overdue`), высокий приоритет (`high priority`), без исполнителя (`no assignee`).
- Источник: Jira.

### Дорожки / группировка (`Swimlanes / Grouping`)

- Группировка по исполнителю (`assignee`), epic, этапу (`stage`), приоритету (`priority`), метке (`label`), родителю (`parent`), циклу (`cycle`).
- Источники: Jira, Linear, Productive.

### Настройка карточек (`Card Configuration`)

- Настройка отображаемых полей на карточке доски (`board card`).
- Примеры: исполнитель (`assignee`), приоритет (`priority`), оценка (`estimate`), срок (`due date`), этап (`stage`), метки (`labels`).
- Источник: Jira.

## 6. Входящий поток, triage и backlog (`Intake, Triage, Backlog`)

### Входящий triage-инбокс (`Triage Inbox`)

- Отдельный инбокс (`inbox`) для новых запросов до попадания в backlog.
- Источники: Linear, Productive forms, обсуждение.

### Действия triage (`Triage Actions`)

- Принять (`accept`), отклонить (`decline`), пометить дублем (`duplicate`), объединить (`merge`), отложить (`snooze`), запросить информацию (`request info`), перенести в backlog (`move to backlog`).
- Источник: Linear.

### Входящий поток из разных источников (`Multi-Source Intake`)

- Ручное создание, email, формы (`forms`), Slack/Teams, GitHub/GitLab, импорт из Jira (`Jira import`).
- Источники: Linear, Productive, Jira.

### Формы запросов (`Request Forms`)

- Формы для создания задач или запросов внешними/внутренними пользователями.
- Источник: Productive, Jira Service-like pattern.

### Очередь принятых работ (`Backlog`)

- Отдельное пространство принятых работ (`accepted work`), которые еще не запланированы в активный цикл/спринт (`active cycle/sprint`).
- Источник: Jira, Linear.

### Приоритизация backlog (`Backlog Prioritization`)

- Упорядочивание drag-and-drop (`drag-and-drop ordering`), приоритет (`priority`), оценка (`estimate`), метки (`labels`), владелец (`owner`), группировка по epic/stage.
- Источники: Jira, Linear.

### Подготовка backlog (`Backlog Grooming`)

- Массовое редактирование (`bulk edit`), разделение/объединение задач (`split/merge tasks`), назначение исполнителя (`assign`), оценка (`estimate`), перенос в cycle/sprint.
- Источники: Jira, Linear.

## 7. Планирование (`Planning`)

### Циклы / спринты (`Cycles / Sprints`)

- Повторяющийся период планирования (`planning period`) команды.
- Поддержка дат начала/конца (`start/end dates`), состава работ (`scope`), емкости (`capacity`) и переноса незавершенного (`rollover`).
- Источники: Linear cycles, Jira sprints.

### Емкость цикла (`Cycle Capacity`)

- Плановая емкость цикла по команде или людям.
- Источники: Linear, Jira, Productive.

### Оценки (`Estimates`)

- Story points, оценка времени (`time estimate`) или кастомный метод оценки (`custom estimation method`).
- Источник: Jira.

### Перенос незавершенного (`Rollover`)

- Незавершенные рабочие элементы (`work items`) можно переносить в следующий цикл (`cycle`).
- Источник: Linear.

### Зависимости / блокеры (`Dependencies / Blockers`)

- Связи между задачами: блокирует (`blocks`), заблокирована (`is blocked by`), связана (`relates to`), дублирует (`duplicates`), родитель/дочерний элемент (`parent/child`).
- Источники: Jira, Linear, Productive.

### Контрольные точки (`Milestones`)

- Контрольные точки внутри проекта/этапа (`project/stage`).
- Источники: Linear, Productive, Jira.

### Планировочная песочница (`Planning Sandbox`)

- Возможность смоделировать изменения (`changes`) в плане до применения.
- Источник: Jira Advanced Roadmaps.
- Статус: продвинутая фича (`advanced`).

### Планирование релизов (`Release Planning`)

- Привязка рабочих элементов (`work items`) к релизу/версии (`release/version`).
- Источник: Jira.
- Статус: опционально (`optional`), если нужны программные релизы (`software releases`).

## 8. Ежедневный рабочий UX (`Daily Work UX`)

### Моя работа (`My Work`)

- Личная рабочая зона: назначено на меня (`assigned`), создано мной (`created`), отслеживаю (`watching`), срок сегодня (`due today`), просрочено (`overdue`).
- Источники: Linear, Jira, Productive.

### Быстрое создание (`Quick Create`)

- Быстрое создание рабочего элемента (`work item`) из любой зоны.
- Минимальная форма, затем расширенное редактирование.
- Источники: Linear, Productive.

### Командное меню (`Command Menu`)

- Быстрые действия через клавиатурную командную палитру (`keyboard-first command palette`).
- Источник: Linear.

### Горячие клавиши (`Keyboard Shortcuts`)

- Переходы, назначение (`assign`), смена статуса (`status change`), комментарий (`comment`), поиск (`search`), создание (`create`).
- Источник: Linear.

### Редактирование на месте (`Inline Editing`)

- Редактирование полей без перехода в отдельную форму.
- Источники: Linear, Productive.

### Комментарии и упоминания (`Comments and Mentions`)

- Комментарии, упоминания (`mentions`), контекст активности (`activity context`).
- Источники: Jira, Linear, Productive.

### Наблюдатели / подписчики (`Watchers / Subscribers`)

- Подписка на обновления (`updates`) по рабочему элементу/проекту/этапу (`work item/project/stage`).
- Источники: Jira, Linear.

### Вложения (`Attachments`)

- Вложения к рабочим элементам, комментариям и проектам (`work items`, `comments`, `projects`).
- Источники: Jira, Productive, BakerTilly.

### Чек-листы / todo (`Checklists / Todos`)

- Легкие вложенные пункты внутри рабочего элемента (`work item`).
- Источник: Productive.

### Лента активности (`Activity Feed`)

- Лента событий по рабочему элементу, проекту и этапу (`work item`, `project`, `stage`).
- Источники: Jira, Linear, BakerTilly.

### Массовые действия (`Bulk Actions`)

- Массовое изменение исполнителя (`assignee`), статуса (`status`), меток (`labels`), сроков (`due dates`), этапа (`stage`) и цикла (`cycle`).
- Источник: Jira.

## 9. Слой управления проектами (`Project Management Layer`)

### Обзор проекта (`Project Overview`)

- Резюме (`summary`), цели, владелец (`owner`), здоровье проекта (`health`), даты (`dates`), ссылки (`links`), документы (`documents`), ключевые метрики (`key metrics`).
- Источники: Linear projects, Productive projects.

### Вкладки проекта (`Project Tabs`)

- Настраиваемые вкладки проекта: задачи (`tasks`), доска (`board`), документы (`docs`), таймлайн (`timeline`), отчеты (`reports`), бюджет (`budget`), активность (`activity`).
- Источник: Productive.

### Обновления проекта (`Project Updates`)

- Регулярные обновления (`updates`) по здоровью и прогрессу (`health/progress`).
- Источник: Linear project/initiative updates.

### Здоровье проекта (`Project Health`)

- Статусы: по плану (`on track`), есть риск (`at risk`), вне плана (`off track`), на паузе (`paused`), завершено (`done`).
- Источники: Linear, Jira plans.

### Представление для stakeholders (`Stakeholder View`)

- Упрощенный вид для руководителей или внешних участников.
- Источники: Productive, Linear updates.

### Гостевой / клиентский доступ (`Guest / Client Access`)

- Ограниченный доступ внешних участников.
- Источники: Productive, Linear guests.
- Статус: опционально (`optional`).

### Шаблоны проектов (`Project Templates`)

- Шаблоны проектов с этапами (`stages`), типами рабочих элементов (`work item types`), workflow и представлениями по умолчанию (`default views`).
- Источники: Productive, Jira.

## 10. Поиск, фильтры и отчеты (`Search, Filters, Reports`)

### Глобальный поиск (`Global Search`)

- Быстрый поиск по рабочим элементам (`work items`), проектам (`projects`), комментариям (`comments`), документам (`docs`) и пользователям (`users`).
- Источники: Jira, Linear, Productive.

### Структурированные фильтры (`Structured Filters`)

- Визуальный конструктор фильтров (`filter builder`) без обязательного query language.
- Поля: статус (`status`), тип (`type`), исполнитель (`assignee`), проект (`project`), этап (`stage`), цикл (`cycle`), приоритет (`priority`), метка (`label`), даты (`dates`).
- Источники: Linear, Productive.

### Продвинутые фильтры (`Advanced Filters`)

- Группы `AND/OR`, вложенные фильтры (`nested filters`), относительные даты (`relative dates`).
- Источники: Linear, Jira.

### Сохраненные фильтры (`Saved Filters`)

- Сохраненные запросы для личного, командного или проектного использования.
- Источник: Jira.

### Язык запросов (`Query Language`)

- Аналог `JQL` для продвинутых пользователей (`power users`).
- Статус: опциональная/продвинутая фича (`optional/advanced`).
- Источник: Jira.

### Дашборды (`Dashboards`)

- Набор виджетов (`widgets`): мои задачи, просроченные (`overdue`), блокеры (`blockers`), прогресс цикла (`cycle progress`), здоровье проекта (`project health`), отчеты (`reports`).
- Источники: Jira, Productive.

### Отчеты по delivery (`Delivery Reports`)

- Скорость (`velocity`), burndown, burnup, cumulative flow diagram, время цикла (`cycle time`), lead time.
- Источник: Jira.

### Отчеты по этапам (`Stage Reports`)

- Отчет по этапу: плановые даты (`plan dates`), прогресс epic (`epic progress`), открыто/готово/заблокировано (`open/done/blocked`), просрочено (`overdue`).
- Источник: обсуждение.

### Портфельные отчеты (`Portfolio Reports`)

- Агрегированное здоровье проектов (`aggregate project health`), прогресс по инициативам (`progress by initiative`), задержки этапов (`stage delays`), загрузка (`workload`).
- Источники: Jira Advanced Roadmaps, Productive, Linear initiatives.

### Сохраненные отчеты (`Saved Reports`)

- Сохраненные отчеты и фильтры отчетов.
- Источник: BakerTilly.

## 11. Автоматизация и события (`Automation and Events`)

### Правила автоматизации (`Automation Rules`)

- Модель: триггер -> условие -> действие (`trigger -> condition -> action`).
- Источники: Jira, Productive, BakerTilly workflow metadata.

### Модель событий (`Event Model`)

- События домена: рабочий элемент создан (`work item created`), статус изменен (`status changed`), назначен исполнитель (`assigned`), добавлен комментарий (`comment added`), этап изменен (`stage changed`), срок просрочен (`due date overdue`).
- Источники: BakerTilly, Jira automation.

### Правила по расписанию (`Scheduled Rules`)

- Правила по расписанию (`cron-like rules`): ежедневная проверка просрочек (`daily overdue scan`), еженедельное резюме (`weekly summary`), напоминания по срокам этапов (`stage deadline reminders`).
- Источник: BakerTilly deadline scanner.

### Межпроектные автоматизации (`Cross-Project Automations`)

- Автоматизации, работающие по нескольким проектам.
- Источник: Productive.
- Статус: продвинутая фича (`advanced`).

### Лог запусков автоматизаций (`Automation Run Log`)

- История запусков: правило (`rule`), входящее событие (`input event`), результат (`result`), ошибки (`errors`), повторные попытки (`retries`).
- Источники: Jira automation, BakerTilly audit.

### Действия через webhook (`Webhook Actions`)

- Вызов внешнего webhook (`external webhook`) при событии или переходе (`transition`).
- Источник: Jira, Linear API/webhooks.

### Идемпотентность и повторы (`Idempotency and Retry`)

- Повторяемые действия (`actions`) не должны создавать дубли.
- Источник: BakerTilly/ReqM architectural lessons.

## 12. Уведомления и мобильный сценарий (`Notifications and Mobile`)

### Инбокс уведомлений (`Notification Inbox`)

- Центр уведомлений внутри приложения.
- Источники: Linear, Jira, Productive, BakerTilly.

### Каналы уведомлений (`Notification Channels`)

- Внутри приложения (`in-app`), email, Slack/Teams, push-уведомления на мобильном (`mobile push`).
- Источники: Jira, Linear, Productive.

### Правила уведомлений (`Notification Rules`)

- Настройки: назначено на меня (`assigned to me`), меня упомянули (`mentioned`), скоро срок (`due soon`), просрочено (`overdue`), заблокировано (`blocked`), обновление проекта (`project update`).
- Источники: Jira, Linear.

### Дайджест (`Digest`)

- Ежедневный/еженедельный/ежемесячный дайджест (`daily/weekly/monthly digest`).
- Источник: BakerTilly monthly digest.

### Сценарный мобильный срез (`Mobile Scenario Slice`)

- Мобильный UI не обязан иметь полный функциональный паритет (`full parity`).
- Приоритет: инбокс (`inbox`), поиск (`search`), комментарий (`comment`), смена статуса (`status change`), согласовать/принять решение (`approve/decide`), быстро создать (`quick create`).
- Источники: Linear mobile, Jira mobile, Productive mobile.

## 13. Права, governance и аудит (`Permissions, Governance, Audit`)

### Роли (`Roles`)

- Системные роли (`system roles`): администратор (`admin`), владелец (`owner`), менеджер (`manager`), участник (`member`), наблюдатель (`viewer`), гость (`guest`).
- Источники: Jira, Linear, Productive, BakerTilly.

### Права (`Permissions`)

- Читать (`read`), создавать (`create`), редактировать (`edit`), выполнять переходы (`transition`), удалять/архивировать (`delete/archive`), управлять workflow (`manage workflow`), управлять проектом (`manage project`), управлять пользователями (`manage users`), смотреть отчеты (`view reports`).
- Источники: Jira, BakerTilly.

### Схемы прав (`Permission Schemes`)

- Переиспользуемые схемы прав для проектов.
- Источник: Jira.
- Статус: продвинутая фича (`advanced`), но важна для замены Jira (`Jira replacement`).

### Авторизация на уровне объекта (`Object-Level Authorization`)

- Backend проверяет доступ к конкретному объекту, не только роль.
- Источник: BakerTilly.

### Гранулярные права по доменам (`Domain Granular Permissions`)

- Отдельные права (`permissions`) для workflow, автоматизаций (`automations`), бюджетов (`budgets`), отчетов (`reports`), клиентов (`clients`), интеграций (`integrations`).
- Источники: Productive, Jira.

### Журнал аудита (`Audit Log`)

- Логировать переходы жизненного цикла (`lifecycle transitions`), изменения workflow (`workflow edits`), изменения прав (`permission changes`), массовые изменения (`bulk edits`), импорты (`imports`), автоматизации (`automations`).
- Источники: Jira, BakerTilly.

### Маскирование чувствительных данных (`Sensitive Data Masking`)

- Маскировать финансы, клиентские данные или закрытые поля на backend.
- Источник: BakerTilly.
- Статус: обязательная фича, если появляются бюджеты (`budgets`), клиенты (`clients`) или финансы (`finance`).

### Отделение admin-поверхности (`Admin Surface Separation`)

- Конфигурация workflow, типов (`types`) и прав (`permissions`) не должна загромождать ежедневный UX (`daily UX`).
- Источники: Jira lessons, Linear UX.

## 14. Интеграции, API и миграция (`Integrations, API, Migration`)

### Импорт из Jira (`Jira Import`)

- Импорт проектов (`projects`), типов рабочих элементов (`work item types`), статусов (`statuses`), workflow, пользователей (`users`), меток (`labels`), комментариев (`comments`), вложений (`attachments`).
- Источники: Jira, обсуждение.

### Синхронизация переходов с Jira (`Jira Transition Sync`)

- Опциональная односторонняя синхронизация (`optional one-way sync`) на период миграции.
- Требует проверки расхождений (`drift-check`) и отчета о конфликтах (`conflict report`).
- Источник: ReqM local mirror/drift-check pattern.

### Интеграция с GitHub / GitLab (`GitHub / GitLab Integration`)

- Связь с PR, коммитами (`commits`), ветками (`branches`) и статусом деплоя (`deployment status`).
- Источники: Linear, Jira.

### Интеграция со Slack / Teams (`Slack / Teams Integration`)

- Создавать запросы (`create requests`), получать уведомления (`receive notifications`), выполнять triage из чата (`triage from chat`).
- Источники: Linear Asks, Jira, Productive.

### Интеграция с календарем (`Calendar Integration`)

- Сроки задач (`due dates`), даты этапов (`stage dates`), встречи (`meetings`), напоминания (`reminders`).
- Источник: Productive.

### Интеграция с Confluence / Docs (`Confluence / Docs Integration`)

- Связывать страницы (`pages`), проектные спецификации (`project specs`), заметки встреч (`meeting notes`) и решения (`decisions`).
- Источник: Jira/Atlassian ecosystem.

### Входящие задачи из email (`Email Intake`)

- Создание задач из email.
- Источники: Linear, Productive.

### Публичный API (`Public API`)

- REST API для CRUD, переходов (`transitions`), представлений (`views`) и отчетов (`reports`).
- Источники: Jira, Productive.

### API GraphQL (`GraphQL API`)

- Опциональный типизированный гибкий API (`optional typed flexible API`) для сложных клиентов (`clients`).
- Источник: Linear.

### Вебхуки (`Webhooks`)

- Подписки на события для внешних систем.
- Источники: Jira, Linear, Productive.

### Задания импорта (`Import Jobs`)

- Асинхронные задания (`jobs`) с предпросмотром (`preview`), валидацией (`validation`), прогрессом (`progress`), ошибками (`errors`), откатом/отчетом (`rollback/report`).
- Источники: onboarding данных в BakerTilly (`BakerTilly data onboarding`), уроки синхронизации ReqM (`ReqM sync lessons`).

## 15. Документы, согласования и знания (`Documents, Approvals, Knowledge`)

### Хранилище вложений (`Attachments Storage`)

- Файлы хранятся через абстракцию хранилища (`storage abstraction`): локально или в S3-совместимом хранилище (`local/S3-compatible`).
- Источник: BakerTilly.

### Предпросмотр / скачивание документов (`Document Preview / Download`)

- Защищенные backend-потоки (`protected backend streams`) и проверки прав (`permission checks`).
- Источник: BakerTilly.

### Версионирование документов (`Document Versioning`)

- Версии вложений или документов.
- Источники: BakerTilly, ReqM.

### Запросы на согласование (`Approval Requests`)

- Запросы на проверку/согласование.
- Пример flow: создать запрос (`create request`) -> принять решение approve/reject -> обновить связанный документ/рабочий элемент (`linked document/work item`) -> записать аудит (`audit`).
- Источник: BakerTilly review requests.

### Документы проекта (`Project Docs`)

- Документы проекта, спецификации (`specs`), ссылки (`links`), решения (`decisions`).
- Источники: Linear projects, Productive docs.

### Журнал решений (`Decision Log`)

- Отдельная история ключевых решений проекта.
- Источники: аудит BakerTilly (`BakerTilly audit`), обновления Linear (`Linear updates`), типовая потребность PM-систем (`common PM need`).

## 16. Ресурсы, время, бюджеты и клиентский контур (`Resource, Time, Budget, Client Operations`)

Эти фичи относятся к опциональному слою в стиле `Productive` (`optional Productive-like layer`). Они не должны перегружать первое ядро замены Jira (`Jira replacement core`).

### Планировщик ресурсов (`Resource Planner`)

- Планирование загрузки людей по проектам, services, задачам (`tasks`) и отсутствиям (`time off`).
- Источник: Productive.

### Емкость и доступность (`Capacity and Availability`)

- Доступность сотрудников, placeholders и плановое распределение (`planned allocation`).
- Источник: Productive.

### Записи времени (`Time Entries`)

- Учет фактически потраченного времени.
- Источник: Productive.

### Согласование времени (`Time Approval`)

- Подтверждение/коррекция табелей времени (`timesheets`).
- Источник: Productive.

### Бюджеты (`Budgets`)

- Бюджеты проекта или этапа/фазы (`stage/phase`).
- Источник: Productive.

### Сервисный слой (`Services`)

- Слой между задачами, временем, бюджетом и биллингом (`billing`).
- Источник: Productive.

### Прибыльность (`Profitability`)

- Маржинальность, burn, видимость выручки/затрат (`revenue/cost visibility`).
- Источник: Productive.

### Счета и расходы (`Invoicing / Expenses`)

- Счета, расходы, заказы на закупку (`purchase orders`).
- Источник: Productive.
- Статус: не для ядра MVP (`core MVP`).

### Клиентский CRM (`Client CRM`)

- Компании, контакты, контакты заинтересованных сторон (`stakeholder contacts`).
- Источники: Productive, BakerTilly.

## 17. AI и умные фичи (`AI and Smart Features`)

AI-фичи включены в библиотеку только как справочный блок (`reference`) из исследованных систем. По текущему решению слой AI (`AI Layer`) убран из основной архитектурной рекомендации.

### AI-поиск (`AI Search`)

- Поиск на естественном языке (`natural-language search`) по задачам, документам и комментариям.
- Источник: Productive.
- Статус: будущая опциональная фича (`future optional`).

### AI-ассистент (`AI Assistant`)

- Помощник поверх внутренних объектов.
- Источники: Productive, ReqM.
- Статус: будущая опциональная фича (`future optional`).

### AI-предложение / проверка / применение (`AI Proposal / Review / Apply`)

- AI готовит предложение, пользователь проверяет и применяет.
- Источник: ReqM.
- Статус: будущая опциональная фича (`future optional`).

### AI-черновики отчетов (`AI Report Drafting`)

- Черновики отчетов и обновлений проекта (`project updates`).
- Источник: Productive, обновления в стиле Linear (`Linear-like updates`).
- Статус: будущая опциональная фича (`future optional`).

### AI-подсказки для triage (`AI Triage Suggestions`)

- Предложить команду (`team`), тип (`type`), приоритет (`priority`), дубль (`duplicate`), метки (`labels`).
- Источники: направление развития Linear/Productive (`Linear/Productive direction`), структурированный вывод ReqM (`ReqM structured output`).
- Статус: будущая опциональная фича (`future optional`).

## 18. UI, дизайн-система и доступность (`UI, Design System, Accessibility`)

### Плотный и спокойный ежедневный UI (`Dense, Quiet Daily UI`)

- Минимальный визуальный шум, быстрые действия (`actions`), высокая плотность информации.
- Источник: Linear.

### Управленческий UI для насыщенных данных (`Data-Heavy Management UI`)

- Табличные и удобные для дашбордов (`dashboard-friendly`) экраны для отчетов, ресурсов и бюджетов (`budgets`).
- Источник: Productive.

### Дизайн-токены (`Design Tokens`)

- Цвета, отступы (`spacing`), типографика (`typography`), границы (`borders`), тени (`shadows`), состояния (`states`).
- Источник: Atlassian Design System.

### Базовая доступность (`Accessibility Baseline`)

- Клавиатурная навигация (`keyboard navigation`), состояния фокуса (`focus states`), контраст (`contrast`), семантическая структура (`semantic structure`), поддержка screen reader (`screen-reader support`).
- Источник: Atlassian.

### Светлая/темная темы (`Light/Dark Themes`)

- Темы и стабильные токены контраста (`contrast tokens`).
- Источник: Linear, Atlassian.

### Библиотека компонентов (`Component Library`)

- Кнопки (`buttons`), икон-кнопки (`icon buttons`), таблицы (`tables`), боковые панели (`sidebars`), модальные окна (`modals`), формы (`forms`), бейджи статусов (`status badges`), панели инструментов (`toolbars`), фильтры (`filters`), карточки (`cards`).
- Источники: Atlassian, Productive, Linear.

### Интерфейс с учетом ролей (`Role-Aware UI`)

- UI показывает только доступные действия (`actions`), но backend остается источником истины (`source of truth`).
- Источник: BakerTilly.

## 19. Платформенные фичи и надежность (`Platform and Reliability Features`)

### Модульный монолит (`Modular Monolith`)

- Стартовая архитектура: один backend с четкими модулями.
- Источник: BakerTilly.

### Журнал исходящих событий (`Event outbox`)

- Надежная публикация событий для уведомлений (`notifications`), webhooks, realtime-обновлений и автоматизации (`automation`).
- Источники: уроки BakerTilly (`BakerTilly lessons`), событийные поверхности Jira/Linear (`Jira/Linear event surfaces`).

### Фоновые workers (`Background Workers`)

- Импорты (`imports`), уведомления (`notifications`), дедлайны (`deadlines`), запуски автоматизаций (`automation runs`), отчеты (`reports`).
- Источник: BakerTilly.

### Индексация поиска (`Search Indexing`)

- Сначала полнотекстовый поиск PostgreSQL (`PostgreSQL full-text`), позже Meilisearch/OpenSearch при необходимости.
- Источник: проектная рекомендация.

### Лента изменений в реальном времени (`Realtime Change Feed`)

- WebSocket/SSE для live-обновлений (`live updates`).
- Источник: Linear.
- Статус: более поздняя фаза (`later phase`).

### Бэкап / восстановление (`Backup / Restore`)

- Бэкапы, тренировочные восстановления (`restore drills`), безопасность миграций (`migration safety`).
- Источник: подготовка BakerTilly к production (`BakerTilly production readiness`).

### Наблюдаемость (`Observability`)

- Логи (`logs`), метрики (`metrics`), трассировка (`tracing`), диагностика аудита (`audit diagnostics`).
- Источники: облачные практики Atlassian (`Atlassian cloud practices`), hardening в BakerTilly.

### Ограничения запросов и защита от злоупотреблений (`Rate Limits and Abuse Guards`)

- Защита API, импортов (`imports`), автоматизации (`automation`) и поиска (`search`).
- Источник: архитектурные и security-ревью BakerTilly (`BakerTilly architecture/security reviews`).

## 20. Группы фичей для будущего выбора (`Candidate Feature Buckets`)

### Кандидаты в ядро (`Core Candidate`)

- Рабочая область (`Workspace`), пользователи (`users`), роли (`roles`), команды (`teams`).
- Проекты (`Projects`).
- Кастомные типы рабочих элементов (`Custom Work Item Types`).
- Трехуровневая иерархия типов (`three-level type hierarchy`).
- Схема типов рабочих элементов (`Work Item Type Scheme`).
- Этапы проекта (`Project Stages`): `Project -> Stage -> Epic`.
- Даты и прогресс этапов (`stage dates and progress`).
- Переиспользуемый workflow (`Reusable Workflow`).
- Схема workflow (`Workflow Scheme`): `type -> workflow`.
- Статусы, переходы и правила переходов (`statuses`, `transitions`, `transition rules`).
- Представления доска/список (`board/list`).
- Backlog.
- Комментарии (`comments`), вложения (`attachments`), метки (`labels`), приоритеты (`priorities`).
- Поиск и структурированные фильтры (`search and structured filters`).
- Журнал аудита (`audit log`).
- Уведомления (`notifications`).
- Базовый импорт из Jira (`Jira import baseline`).

### Сильные кандидаты на следующий релиз (`Strong Next Candidate`)

- Triage-инбокс (`Triage inbox`).
- Циклы/спринты (`cycles/sprints`).
- Сохраненные представления (`saved views`).
- Таймлайн/дорожная карта (`timeline/roadmap`).
- Зависимости/блокеры (`dependencies/blockers`).
- Массовые действия (`bulk actions`).
- Обновления проекта и здоровье (`project updates and health`).
- Правила автоматизации (`automation rules`).
- Черновик/публикация workflow и карты миграции (`workflow draft/publish and migration maps`).
- Дашборды и delivery-отчеты (`dashboards and delivery reports`).
- Интеграции Slack/GitHub/GitLab.

### Продвинутые кандидаты (`Advanced Candidate`)

- Схемы прав (`permission schemes`).
- Язык запросов (`query language`).
- Gantt.
- Планировочная песочница (`planning sandbox`).
- Портфельная/initiative-отчетность (`portfolio/initiative reporting`).
- Межпроектные автоматизации (`cross-project automations`).
- Публичный API/webhooks.
- Realtime-лента изменений (`realtime change feed`).
- Гостевой/клиентский доступ (`guest/client access`).

### Опциональные кандидаты в стиле Productive (`Optional Productive-Like Candidate`)

- Клиенты/компании (`clients/companies`).
- Планировщик ресурсов (`resource planner`).
- Емкость/доступность (`capacity/availability`).
- Записи времени (`time entries`).
- Бюджеты (`budgets`).
- Services.
- Прибыльность (`profitability`).
- Счета/расходы (`invoicing/expenses`).

### Будущие AI-кандидаты (`Future AI Candidate`)

- AI-поиск (`AI search`).
- AI-ассистент (`AI assistant`).
- AI-предложение/проверка/применение (`AI proposal/review/apply`).
- AI-подсказки для triage (`AI triage suggestions`).
- AI-черновики отчетов (`AI report drafts`).

## 21. Уже принятые проектные решения (`Current Design Decisions`)

1. Workflow строится как в Jira: workflow назначается типу рабочего элемента (`work item type`) через схему workflow (`workflow scheme`).
2. Workflows являются переиспользуемыми и могут назначаться нескольким типам рабочих элементов.
3. Типы рабочих элементов (`work item types`) кастомные, а не фиксированные.
4. Иерархия типов рабочих элементов поддерживает три уровня.
5. Типы нижнего уровня могут быть самостоятельными, если это разрешено настройкой.
6. Этапы проекта (`project stages`) являются плановыми контейнерами, а не статусами workflow.
7. Структура этапов: `Project -> Stage -> Epic 1..N`.
8. У этапа (`stage`) есть даты начала/окончания и порядок.
9. Задачи ниже epic наследуют этап (`stage`) через цепочку родителей (`parent chain`).
10. Если у рабочего элемента есть родитель (`parent`), поле stage только для чтения (`read-only`).
11. Чтобы переместить дочерний элемент в другой этап, пользователь должен перенести его к родителю в этом этапе или отвязать от родителя (`detach from parent`).
12. Независимые рабочие элементы без родителя могут быть вручную назначены на этап.
13. Слой AI (`AI Layer`) не входит в текущую рекомендацию по ядру системы.
