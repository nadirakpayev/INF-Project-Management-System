# Анализ дизайна систем Jira Software Cloud, Linear и Productive для проектирования замещающей системы управления проектами

## Executive summary

Если цель — заменить текущую Jira Software и при этом не потерять управляемость процессов, то самый сильный вывод исследования такой: **не стоит копировать Jira целиком**. Jira выигрывает там, где нужны глубокая конфигурируемость, сложные схемы прав, развитые Scrum-артефакты и зрелая экосистема. Но именно эта сила часто превращается в UX-долг: пользователи и в G2, и в Capterra регулярно хвалят Jira за гибкость, интеграции и Agile-функции, но одновременно жалуются на перегруженность интерфейса, высокую сложность настройки и тяжелый вход для новых пользователей. citeturn31view0turn31view1turn32view0turn32view1turn32view2

**Linear — лучший референс для повседневного UX ядра**, если вашей основной аудиторией остаются продуктовые и инженерные команды. Его сильные стороны — скоростная навигация, keyboard-first взаимодействие, triage как отдельный входящий слой, хорошие фильтры и минимальная визуальная нагрузка. Но Linear сознательно проще по иерархии и кастомизации, а пользовательские отзывы указывают на ограничения в репортинге, глубине иерархий и части enterprise-настроек. citeturn20view0turn20view1turn20view2turn30view1turn20view5turn31view2turn33search0

**Productive — лучший референс для кросс-функционального и сервисного сценария**, где проект нужно вести вместе с бюджетами, загрузкой людей, прибыльностью, документами и клиентскими коммуникациями. Его ключевой отличитель — связка project management + resource planning + financial visibility в одном продукте. Но эта широта повышает риск «переплатить» сложностью, если вы создаете инструмент прежде всего для delivery-команд разработки, а не для агентств, консалтинга и professional services. citeturn28view1turn24view0turn24view1turn24view5turn26view0turn31view4turn31view5turn34search0turn34search2

Практический вывод для новой системы: **базовую архитектуру интерфейса стоит строить по модели “Linear-first, Jira-grade governance, selective Productive analytics”**. Иначе говоря:  
- повседневный task UX, triage, inbox, фильтры и навигацию брать ближе к Linear;  
- права, рабочие типы, workflow-схемы, Scrum-артефакты и масштабируемость — ближе к Jira;  
- загрузку, финансовые показатели, cross-project automation и executive-level аналитические надстройки — дозированно заимствовать из Productive. citeturn20view0turn21view0turn36view0turn36view1turn22view5turn28view1turn26view3

С точки зрения продуктовой стратегии оптимален **двухконтурный продукт**: быстрый ежедневный контур для исполнителей и product/engineering-команд, плюс более мощный управленческий контур для PM/EM/Heads/Operations. Jira исторически сильна во втором контуре, Linear — в первом, Productive — в операционно-финансовом третьем контуре. Если попытаться смешать всё в одном слое интерфейса, вы воспроизведете главный UX-изъян Jira. citeturn31view0turn32view1turn21view0turn28view1

## Что показывают Jira, Linear и Productive на уровне архитектуры продукта

### Информационная архитектура и модель сущностей

У Jira ядро строится вокруг **work items, boards, backlog, timeline, reports, workflows, work types, fields, permissions schemes и automation**. Atlassian документирует не только пользовательские флоу, но и административную плоскость: work types связываются со space/project schemes, поля — с contexts и screens, а права — с permission schemes и roles. Это очень мощная, но многослойная IA, хорошо масштабируемая для крупных организаций. citeturn23view1turn36view0turn36view1turn22view6turn22view5

У Linear модель заметно суше: **Issue → Team → Cycle / Project → Initiative → Views**. В документации прямо описано, что issue — фундаментальная единица работы, team — первичная организационная единица, cycles — повторяющийся короткий плановый период, projects группируют issues вокруг результата, initiatives стоят уровнем выше и объединяют проекты, а views являются разными способами смотреть на одно и то же underlying work. Это IA с сильным акцентом на минимальную когнитивную цену и быструю навигацию. citeturn20view0

У Productive архитектура шире и ближе к операционной платформе: **projects, tasks, docs, budgets, reports, resourcing, sales/deals, automations, permissions, mobile**. Внутри отдельного проекта есть настраиваемая табовая навигация, а задачи могут отображаться в list/table/board/calendar/timeline/workload-layouts. Это уже не только task manager, а связка project delivery и business operations. citeturn24view0turn28view0turn28view1turn24view4

Для собственной системы это означает, что хорошая целевая IA должна быть не «плоской» и не «админ-центричной», а **трехслойной**:  
первый слой — личная работа и inbox;  
второй — командное исполнение и планирование;  
третий — портфель, аналитика, governance, ресурсы и автоматизация. Такой вывод поддерживается сопоставлением модели Linear, Jira и Productive. citeturn20view0turn23view1turn22view8turn28view1

### Визуальные ориентиры и характер интерфейса

Ниже — характерные визуальные паттерны исследуемых систем: у Jira заметны board-first и space/project navigation; у Linear — плотный и темный, но очень иерархичный issue-centric UI; у Productive — проектный board и отдельный слой бюджетной аналитики. citeturn16image10turn18image2turn17image8turn17image0

iturn16image10turn18image2turn17image8turn17image0

Atlassian публикует зрелую дизайн-систему: foundations, tokens, color, spacing, typography и iconography, причем иконки и текстовые токены проектируются с учетом достаточного контраста, а typography tokens — с учетом accessibility. Atlassian также публикует отдельную accessibility-программу и прямо заявляет об accessible components в Atassian Design System. Это самый зрелый и прозрачный из трех исследованных публичных дизайн-подходов. citeturn22view0turn22view2turn22view3turn22view4turn9search3

Linear публично не показывает такой же формализованный design system-слой, но публикует очень сильные материалы о redesign. В официальной статье команда пишет, что переработала sidebar, tabs, headers и panels, чтобы уменьшить visual noise, улучшить visual alignment и усилить hierarchy and density of navigation elements. Отдельно описаны stress tests по environment, appearance и hierarchy, а также поддержка light/dark mode и custom theme generator. citeturn21view0turn21view1turn21view2

Productive публично говорит о redesign заметно проще: цель была сделать навигацию понятнее при росте количества данных; в редизайне были обновлены colors, fonts и shapes, а spacing в таблицах сделали более читаемым. То есть Productive — пример не «визуально культового» интерфейса как Linear, а **прагматичного редизайна системы, которая растет в ширину модулей**. citeturn20view7turn21view4turn21view5

Практический вывод: для новой системы стоит брать **Atlassian-подход к системности**, **Linear-подход к визуальной тишине**, и **Productive-подход к dashboard/data-density для управленческих зон**. citeturn22view0turn21view0turn21view4turn28view1

## Сравнение ключевых флоу и платформенных возможностей

### Сравнительная таблица фич и UX-паттернов

| Область | Jira Software Cloud | Linear | Productive | Практический вывод |
|---|---|---|---|---|
| Создание и редактирование задач | Создание из board и backlog; bulk edit до 1000 work items; поддержка subtasks и AI suggestions для child items. citeturn23view1turn23view2turn23view0 | Быстрое создание issue; `linear.new`; создание по email; issue-centric workflow. citeturn30view4turn20view0 | Быстрое создание task из Tasks screen; мини-форма, docked/fullscreen; проектно-ориентированная привязка. citeturn28view0 | Для MVP копировать Linear-speed creation, но обязательно добавить Jira-style bulk edit. |
| Бэклог и short-term planning | Backlog — отдельное пространство приоритизации; timeline и sprint reports развиты. citeturn23view1turn22view9turn23view4turn23view5 | Backlog есть как default issues view; cycles — повторяющийся planning period; triage отделяет intake от backlog. citeturn30view7turn20view0turn30view1 | Нет Scrum-first логики; есть несколько task layouts, timeline и workload. citeturn28view0turn28view1 | Для dev-команд нужны backlog + cycles/sprints; triage стоит делать отдельным слоем. |
| Доски и представления | Board + backlog + timeline + reports + estimates/tracking. citeturn23view7turn22view8turn36view2 | Board/list, shared views, display options, grouping, shortcuts. citeturn20view2turn30view5 | List/table/board/calendar/timeline/workload; views можно сохранять и шарить. citeturn28view0turn24view1turn24view9turn28view1 | В новой системе представления должны быть единым механизмом поверх одной модели данных. |
| Roadmap / portfolio | Timeline показывает timing, duration и dependencies; velocity/CFD/burndown развиты. citeturn22view8turn22view9turn23view4turn23view5 | Projects + initiatives + milestones + updates; roadmap встроен в навигацию team pages. citeturn20view0turn29search13turn30view7 | Timeline/Gantt + milestones + profitability/budgets. citeturn28view1 | Разделить roadmap на strategic и delivery-слои. |
| Поиск и фильтры | Quick search, preset filters, field filters, basic/advanced search, JQL; boards ограничены 5000 items. citeturn22view7 | `/` workspace search, видовой search, advanced filters с AND/OR, AI filters. citeturn20view1turn30view5 | Full search по comments/docs/feed и AI Search по natural language. citeturn24view2turn24view7 | Делать двухуровневый поиск: быстрый global search + structured filters, без зависимости от query language в базовом UX. |
| Интеграции | Глубокая экосистема и strong GitHub/Confluence/Slack usage по отзывам. citeturn32view2turn31view0 | Integration Directory; Slack/GitHub/Figma и request intake through Asks. citeturn30view2turn30view3turn29search0turn29search4turn30view6 | Org/personal/task integrations; Jira connection; calendars, Slack, accounting/HR/SSO. citeturn27view2turn24view4 | Интеграции должны быть разделены на delivery, communication и admin/finance domains. |
| Права и governance | Permission schemes, global permissions, roles; отдельная сложная admin-плоскость. citeturn36view0turn22view6 | Roles from admins to guests; simpler governance. citeturn20view4turn15search3 | Permission sets, system/custom sets, granular groups вплоть до budgets, automations, connectors, reports. citeturn27view5turn27view3turn27view2 | Нужна роль-бейзовая модель в ядре и domain-granular permissions только в premium/admin contour. |
| Автоматизации и уведомления | Triggers, conditions, actions; email/notification actions; strong automation builder. citeturn22view5turn10search2 | Inbox + desktop/mobile/Slack/email; triage and agentic automation direction. citeturn20view3turn29search7turn29search22 | When / Check if / Then; Slack, email, task updates; multi-project automations. citeturn26view0turn26view1turn26view2turn26view3 | В новой системе автоматизации должны жить поверх event model, а не быть отдельным модулем. |
| Мобильный UX | Mobile tabs for board/backlog/timeline/reports/settings. citeturn23view3 | Mobile with Home, Inbox, Create, Search; designed for away-from-keyboard work. citeturn30view0turn18image11 | Mobile covers time, tasks, attachments, profitability, notifications, pipeline, contacts. citeturn24view5 | На мобильном нужен не full parity, а сценарный срез: inbox, approval, quick edit, search, comment. |

### Что лучше работает в повседневном UX

Jira очень сильна в сценариях, где нужно много формальной структуры: типы работ, схемы полей, estimation methods, bulk-edit, Scrum-отчеты, timeline и гибкие permission models. Но UX цена этой силы — перегрузка. Даже положительные G2-отзывы регулярно проговаривают, что Jira может быть cluttered, overwhelming и требует аккуратной настройки, иначе instance быстро становится труднообслуживаемым. citeturn23view2turn22view9turn23view5turn36view0turn32view1turn32view2

Linear выигрывает в ежедневной скорости, потому что связывает навигацию, поиск, фильтры, triage и board/list-представления в единый клавиатурный рабочий контур. Показательно, что в docs почти везде есть shortcut-first путь, а в redesign-материале команда прямо говорит о снижении visual noise и повышении hierarchy. Пользователи G2 подтверждают это: чаще всего хвалят clean/fast interface, shortcuts и снижение context switching через Slack/GitHub. citeturn20view1turn20view2turn30view1turn21view0turn31view2

Productive выигрывает не в “developer ergonomics”, а в **операционном обзоре проекта**. Его сила — единая среда, где task management связан с budgets, profitability, workload, docs и automations. Для команд, у которых проект — это не только delivery, но и коммерческая единица, Productive дает более цельную картину, чем и Jira, и Linear. Именно поэтому Capterra и G2-отзывы регулярно подчеркивают all-in-one visibility и связь time/budget/reporting, хотя при этом иногда ругают репортинг за ограниченную гибкость и некоторые UX-сложности. citeturn28view1turn24view0turn24view5turn31view4turn31view5turn34search0turn34search2

## Лучшие и уникальные фичи каждой системы

### Jira Software Cloud

Главное преимущество Jira — **производственная глубина**. Она позволяет детально настроить work types, hierarchy, schemes, permissions, workflows, board estimation/tracking и отчеты вокруг Scrum/Kanban-процесса. Для крупных компаний это не “сложно ради сложности”, а способ формализовать delivery-модель и управлять ею на масштабе. citeturn36view1turn36view0turn36view2turn22view9turn23view4turn23view5

Уникально сильные элементы Jira, которые стоит брать в новую систему:  
1. **bulk edit и массовые операции**;  
2. **явная административная модель**: roles, schemes, field contexts;  
3. **полноценные delivery-отчеты**: velocity, burndown, CFD;  
4. **timeline/roadmap как отдельный режим работы**;  
5. **индивидуальная пригодность к enterprise governance**. citeturn23view2turn36view0turn36view1turn22view8turn22view9turn23view4turn23view5

Но копировать из Jira не нужно следующее: перегруженную административную терминологию, слишком широкую поверхность настроек в базовом UI, а также зависимость от “правильной конфигурации” как условия удобства. Именно это чаще всего и вызывает негативный пользовательский опыт. citeturn31view0turn32view0turn32view1turn32view2

### Linear

Уникальное преимущество Linear — **операционная скорость с минимальной визуальной энтропией**. Docs и product materials последовательно выстраивают модель, в которой issue — основа, team owns workflow, cycles задают ритм, triage разгружает backlog, а view/filter/search превращают навигацию в почти IDE-подобный опыт. citeturn20view0turn20view1turn20view2turn30view1turn30view5

Лучшие элементы Linear для заимствования:  
1. **Triage как отдельный inbox для нового входящего потока**;  
2. **keyboard-first UX** в основных действиях;  
3. **глобальный и локальный поиск без перегруженного query language в базовом сценарии**;  
4. **shared views и advanced filters как основной способ персонализации**;  
5. **project/initiative updates** как легковесная управленческая коммуникация;  
6. **multi-channel intake** через Slack, email и web forms в Asks. citeturn30view1turn20view1turn30view5turn15search11turn30view6

Ограничения Linear тоже важны. В отзывах регулярно встречаются замечания о том, что отчеты не всегда удобны, кастомизация более ограничена, чем в Jira, а для сложных инициатив не хватает более насыщенной иерархии “epic-like” сущностей. То есть Linear прекрасен как ядро day-to-day flows, но не закрывает автоматически все enterprise и portfolio-запросы. citeturn31view2turn33search0

### Productive

Productive уникален тем, что **проект рассматривается как delivery + ресурсы + деньги + клиентский контур**. Официальные страницы прямо продают связку task management, AI docs, multiple layouts, dependencies/milestones, automations, forms, workloads, profitability и templates. Это особенно ценно для сервисных компаний, agency/consultancy и команд, где PM отвечает не только за “что сделать”, но и за “насколько это рентабельно”. citeturn28view1turn24view0turn24view1turn24view5turn26view0turn26view3

Лучшие элементы Productive для заимствования:  
1. **project tabs как модульная навигация внутри проекта**;  
2. **единый набор layouts** — list/table/board/calendar/timeline/workload;  
3. **cross-project automations**;  
4. **нативная связка tasking и budgets/profitability**;  
5. **AI search и AI assistant поверх внутренних объектов**;  
6. **forms → tasks/email workflow**;  
7. **granular permission sets по доменам платформы**. citeturn24view0turn28view0turn24view9turn26view3turn24view7turn26view4turn24view8turn27view5

Главный риск Productive как референса для замены Jira — не UX-скорость, а **избыточность предметной модели** для чисто продуктово-инженерного use case. Если вашей новой системе не нужны бюджеты, rate cards, invoicing и professional-services операции, заимствовать всё ядро Productive не стоит; лучше брать только модульную табовую архитектуру, workload/pipeline-представления и executive analytics. citeturn24view4turn28view1turn31view5

## Ключевые рекомендации по UX и UI для новой системы

### Что должно стать обязательным

Обязательное ядро новой системы должно включать: **issue/task model, team workflows, backlog, board, cycle/sprint mode, timeline, fast search, advanced filters, comments, docs/attachments, notifications inbox, bulk actions, integrations, role-based permissions и event-based automations**. Этот набор напрямую вытекает из пересечения самых устойчивых и ценных паттернов Jira, Linear и Productive. citeturn20view0turn23view1turn20view2turn22view8turn22view5turn24view1turn24view9

С UX-точки зрения обязательны еще три принципа. Во-первых, **разделить intake и execution**: всё входящее сначала попадает в triage/inbox, а только потом — в backlog и активную работу. Во-вторых, **разделить настройку и использование**: большинство configurability должно быть скрыто из повседневных экранов. В-третьих, **одна сущность должна иметь несколько представлений**, а не несколько сущностей под разные режимы. Это подтверждается тем, как Linear и Productive работают с views поверх одной модели, а Jira — с board/backlog/timeline как разными режимами одного пространства работ. citeturn30view1turn20view0turn24view1turn28view0turn23view1turn22view8

### Что должно стать опциональным

Опциональными, а не базовыми, должны быть: **финансовые модули, глубокая иерархия portfolio-level объектов, расширенный AI-assisted reporting, multi-project automation templates, client-facing tabs/access и domain-specific modules вроде CRM/expenses/invoicing**. Эти возможности важны, но они не должны делать базовый продукт тяжелым для инженерных команд. citeturn28view1turn24view4turn26view4

Также опциональным должен быть **query language уровня JQL**. В Jira он силен для power users, но в базовом UX лучше использовать structured filters, preset views и AI/natural-language assist поверх визуального builder. Уже сегодня Linear и Productive показывают рабочие примеры этого направления. citeturn22view7turn30view5turn24view7

### Рекомендации по визуальной системе

Новой системе нужна **дизайн-система с токенами, строгой типографической шкалой, контролем контраста и единым примитивным набором компонентов**. Здесь ориентир — Atlassian. Но визуальный характер интерфейса должен быть ближе к Linear: меньше декоративных акцентов, меньше визуального шума, больше плотности и ясной иерархии навигации. Для data-heavy управленческих экранов, наоборот, полезно брать Productive-подход: более табличные и dashboard-friendly представления с хорошим spacing. citeturn22view0turn22view2turn22view3turn22view4turn21view0turn21view2turn21view4

По accessibility лучший публично задокументированный ориентир — Atlassian. Поэтому в новой системе стоит с самого начала заложить: клавиатурную навигацию, фокус-стейты, screen-reader-friendly structure, семантически корректную типографику, light/dark themes, контрастные токены и компонентные guardrails. Для Linear и Productive в публичных артефактах этого исследования более подробно описаны speed/redesign/readability, но не настолько же явно формализованные accessibility-стандарты; это аргумент в пользу того, чтобы брать Atlassian как baseline по a11y discipline. citeturn22view3turn22view4turn21view1turn21view4

## Предлагаемая архитектура новой системы и приоритеты фич

### ER-схема целевой предметной модели

Ниже — рекомендуемая сущностная модель, собранная как синтез устойчивых сущностей Jira, Linear и Productive: work item/task, workflow/status, team, project, cycle/sprint, initiative, comments/docs, views/filters, automation, permissions, notifications и integrations. citeturn20view0turn36view1turn24view0turn24view1turn22view5turn27view5

```mermaid
erDiagram
    USER ||--o{ NOTIFICATION : receives
    USER }o--o{ TEAM : member_of
    USER }o--o{ VIEW : owns
    USER }o--o{ ROLE_ASSIGNMENT : has

    TEAM ||--o{ WORKFLOW : owns
    TEAM ||--o{ CYCLE : runs
    TEAM ||--o{ ISSUE : owns
    TEAM ||--o{ TRIAGE_QUEUE : uses

    INITIATIVE ||--o{ PROJECT : groups
    PROJECT ||--o{ ISSUE : contains
    PROJECT ||--o{ MILESTONE : has
    PROJECT ||--o{ DOC : contains
    PROJECT ||--o{ TAB : exposes

    CYCLE ||--o{ ISSUE : plans
    WORKFLOW ||--o{ STATUS : defines
    STATUS ||--o{ ISSUE : current_status

    ISSUE ||--o{ COMMENT : has
    ISSUE ||--o{ ATTACHMENT : has
    ISSUE ||--o{ SUBTASK : decomposes
    ISSUE ||--o{ ISSUE_LINK : relates
    ISSUE }o--|| USER : assignee
    ISSUE }o--|| PROJECT : belongs_to

    VIEW ||--o{ FILTER_RULE : uses
    AUTOMATION ||--o{ AUTOMATION_TRIGGER : starts
    AUTOMATION ||--o{ AUTOMATION_ACTION : executes
    AUTOMATION }o--o{ PROJECT : scopes_to
    AUTOMATION }o--o{ TEAM : scopes_to

    INTEGRATION ||--o{ ISSUE : creates_or_syncs
    ROLE ||--o{ PERMISSION : bundles
    ROLE_ASSIGNMENT }o--|| ROLE : maps
```

### Варианты продуктовой архитектуры

| Вариант | Для кого | Приоритетные фичи | Сложность | Основные риски |
|---|---|---|---|---|
| **MVP** | Малые команды 5–30 человек | Inbox/Triage, task/issue, comments, board, backlog, list, basic filters, quick search, simple roles, Slack/GitHub integration, notifications, mobile quick actions | Низкая–средняя | Недостаточно глубины для миграции сложных Jira-инстансов; риск быстро упереться в отсутствие bulk actions и advanced reports |
| **Инженерный продукт** | Product + Engineering 20–200 | Всё из MVP + cycles/sprints, epics/projects, timeline, bulk edit, estimates, dependencies, velocity/burndown/CFD, richer permissions, workflow builder, API/webhooks | Средняя–высокая | Рост сложности и возврат к “mini-Jira”, если не отделить admin UI от daily UI |
| **Кросс-функциональный продукт** | Product, Design, Ops, Marketing, Support | Всё из инженерного + request intake, forms, docs, shared views, initiative updates, guest/stakeholder access, cross-team roadmaps, lighter custom fields, asynchronous approvals | Высокая | Размывание mental model; перегрузка терминологией и разными процессами в одном интерфейсе |
| **Premium analytics** | Средние и крупные организации 100+ | Всё из кросс-функционального + workload, portfolio analytics, lead/cycle time, utilization, AI report builder, cross-project automations, domain-granular permissions, audit & governance | Высокая | Сильная стоимость поддержки данных и permissions; риск сделать продукт “операционной ERP-доской”, а не PM-системой |

Эта матрица прямо следует из того, какие слои силы у Jira, Linear и Productive разделены по-разному: у Linear сильнее ежедневный контур, у Jira — governance и delivery analytics, у Productive — business/operations analytics. citeturn20view5turn22view9turn23view5turn28view1turn26view3

### Приоритет обязательных и опциональных фич

| Категория | Обязательные | Опциональные |
|---|---|---|
| Навигация и IA | Global search, sidebar, favorites/recent, team/project pages, views | Custom home, dashboards by role |
| Work management | Issue/task, subtask, comments, attachments, backlog, board, list | Rich docs in issue, AI-generated decomposition |
| Planning | Cycles/sprints, estimates, timeline, milestones, dependencies | Multi-level initiatives, release trains |
| Search & filters | Quick search, structured filters, saved views, shareable URLs | Query language уровня JQL, AI filter assistant |
| Governance | Roles, permissions, audit basics, workflow states | Permission schemes depth, field contexts, work item security |
| Integrations | Slack, GitHub/GitLab, calendar, API/webhooks | Support desk, CRM, finance, Figma, AI agents |
| Automation | Event model, triggers/conditions/actions, notification rules | Multi-project templates, AI-generated automations |
| Analytics | Cycle time, burndown, velocity, CFD, workload basics | Profitability, utilization, portfolio health, executive forecasting |

Подход “обязательное vs опциональное” нужен по одной причине: чтобы новая система не воспроизвела избыточную поверхность Jira при первом же релизе. citeturn31view0turn32view1turn21view0turn34search2

## Примерные пользовательские флоу и дорожная карта реализации

### Ключевые пользовательские флоу с wireframe-описаниями

**Флоу входящего запроса** должен объединить лучшие идеи Linear Triage, Productive Forms и Jira workflow discipline: запрос приходит из Slack/email/form, попадает в triage, там получает owner/priority/team, после чего превращается в backlog item или отклоняется. citeturn30view1turn30view6turn24view8turn22view5

```text
[Inbox / Triage]
 ├─ Новый запрос
 │   ├─ Источник: Slack / Email / Form / Manual
 │   ├─ AI/Rules: suggest team, labels, priority
 │   ├─ Actions: Accept / Ask for info / Merge duplicate / Snooze / Decline
 │   └─ CTA: Move to Backlog
```

**Флоу планирования цикла/спринта** должен быть двухпанельным: слева backlog и filters, справа current cycle/sprint capacity + timeline hints + risks. Jira здесь дает нужную глубину отчетной логики, Linear — хорошую cadence-модель, Productive — полезный шаблон для workload overlay. citeturn23view1turn22view9turn20view0turn28view1

```text
[Planning]
 ├─ Левая панель: Backlog + filters + saved views
 ├─ Центр: Selected items
 ├─ Правая панель:
 │   ├─ Sprint/Cycle scope
 │   ├─ Estimation summary
 │   ├─ Dependency warnings
 │   └─ Capacity / workload
 └─ CTA: Start cycle / Publish plan
```

**Флоу ежедневной работы исполнителя** должен быть предельно коротким: My issues, Inbox, Search, Quick create, keyboard actions, comment/update, no admin terms on screen. Это почти целиком урок Linear, который стоит сохранить. citeturn29search10turn20view1turn20view2turn30view0

```text
[My Work]
 ├─ Tabs: Assigned | Created | Watching | Today
 ├─ Commands: change status / assign / add comment / snooze / link PR
 ├─ Mini panel: subtasks, blockers, recent activity
 └─ CTA: Complete / Move / Request review
```

### Roadmap реализации

Ниже — реалистичный этапный план. Он построен так, чтобы сначала выпустить быстрый replacement core для Jira day-to-day work, а затем постепенно наращивать отчетность, governance и кросс-функциональные модули. Приоритетность отражает исследованные trade-offs между скоростью Linear, глубиной Jira и шириной Productive. citeturn21view0turn22view5turn28view1

```mermaid
timeline
    title Этапы реализации новой системы
    section Основа
      Модель сущностей и роли : Issue/Task, Team, Project, Status, basic roles
      Навигация и базовые views : Sidebar, My Work, Search, Board, List
      Импорт из Jira : mapping work types, statuses, assignees, comments
    section Delivery core
      Backlog и Cycles/Sprints : backlog, planning pane, estimation
      Triage и Inbox : multi-source intake, routing, duplicate merge
      Интеграции : Slack, GitHub/GitLab, webhooks, API
    section Управление
      Timeline и dependencies : roadmap, milestones, blockers
      Reports : velocity, burndown, CFD, cycle time
      Bulk actions и workflow builder : mass edit, automation basics
    section Расширение
      Shared views и stakeholder updates : saved views, project health updates
      Workload и portfolio analytics : utilization, capacity, portfolio health
      Premium governance : audit, granular permissions, advanced automation
```

Рекомендованный порядок поставки по размеру команды выглядит так:  
для малых команд критичнее быстрый core и легкая миграция из Jira;  
для средних — backlog/cycles/reports + integrations;  
для крупных — governance, portfolio, audit, permission granularity и automation fabric. Это полностью соответствует тому, где Jira, Linear и Productive показывают свои реальные сильные стороны. citeturn31view1turn20view5turn27view5

### Полезные официальные визуальные и видео-референсы

Для визуального аудита особенно полезны официальные материалы: demo Atlassian по новому board/backlog, официальный onboarding/session по миграции в Linear, а для Productive — официальный YouTube-канал и базовое welcome-demo. Эти источники хороши именно как “живой” слой поверх документации, чтобы увидеть плотность интерфейса, поведение панелей и сценарии переходов. citeturn35search2turn35search3turn35search0turn35search8

## Открытые вопросы и ограничения

В публично доступных материалах Atlassian заметно лучше, чем Linear и Productive, документирует accessibility и системные дизайн-решения. Для Linear и Productive в рамках этого исследования были доступны сильные официальные материалы по продуктовым флоу, redesign и feature docs, но не столь же формализованные публичные accessibility-гайды. Поэтому при проектировании собственной системы безопаснее считать **Atlassian baseline-референсом по a11y**, а Linear и Productive — референсами по UX-скорости и модульности соответственно. citeturn22view4turn29search5turn19search0

Неуточненными остаются ваши организационные ограничения: размер будущего продукта, обязательность financial/resource layers, целевой горизонт миграции из Jira и допустимая степень enterprise-governance в первой версии. До их уточнения наиболее рационален путь: **release сначала как “Linear-grade replacement for Jira daily work”, затем расширение в сторону Jira-level governance и selective Productive-style analytics**. Этот путь дает наибольшую вероятность реальной замены Jira без повторения ее UX-издержек. citeturn31view0turn31view2turn28view1