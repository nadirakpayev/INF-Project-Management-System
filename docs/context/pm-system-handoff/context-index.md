# Индекс контекста для нового Codex-проекта

Дата: 2026-07-07

## Рекомендуемый порядок чтения

1. `README.md`
2. `handoff-brief.md`
3. `pm-system-feature-library.md`
4. `project-management-system-research-context.md`
5. `deep-research-report.md`
6. `agent-skills-archive-analysis.md`
7. `agent-skills-selected/README.md`
8. `agent-skills-selected/skills-index.md`
9. `excalidraw-mcp-runbook.md`
10. `new-codex-project-bootstrap-prompt.md`

## Файлы

### `handoff-brief.md`

Краткая выжимка всего потока работ:

- цель;
- источники;
- ключевая продуктовая формула;
- принятые решения;
- Work Item Types;
- Workflow;
- Project Stages;
- AI Layer как non-core.

Использовать как быстрый briefing перед любым новым проектированием.

### `pm-system-feature-library.md`

Главный файл для выбора фичей.

Содержит библиотеку фичей на русском языке с английскими терминами:

- организационная структура;
- Work Item Model;
- Project Stages;
- Workflow Module;
- Boards/Views/Layouts;
- Intake/Triage/Backlog;
- Planning;
- Daily Work UX;
- Project Management Layer;
- Search/Filters/Reports;
- Automation/Events;
- Notifications/Mobile;
- Permissions/Governance/Audit;
- Integrations/API/Migration;
- Documents/Approvals/Knowledge;
- Resource/Time/Budget/Client Operations;
- AI future optional;
- UI/Design System/Accessibility;
- Platform/Reliability;
- candidate buckets.

Использовать как основу для выбора MVP, v1, v2 и optional modules.

### `project-management-system-research-context.md`

Исследовательский контекст по источникам:

- `ReqM Automation Askar`;
- `BakerTilly_BPMS`;
- Jira Software Cloud;
- Linear;
- Productive.io.

Содержит сравнение паттернов, варианты целевой системы, рекомендуемую стартовую архитектуру и минимальную доменную модель.

### `deep-research-report.md`

Отдельный deep research report.

Ценность файла:

- подтверждает формулу `Linear-first daily UX + Jira-grade governance + selective Productive analytics`;
- дает сравнительную таблицу Jira/Linear/Productive;
- содержит UX/UI рекомендации;
- описывает ER-схему и roadmap-идеи;
- фиксирует открытые вопросы и ограничения.

### `new-codex-project-bootstrap-prompt.md`

Готовый prompt, который можно вставить в новый Codex-проект.

Он говорит Codex:

- какие файлы прочитать;
- какую продуктовую формулу использовать;
- какие решения уже приняты;
- что AI Layer пока не является core;
- какой первый архитектурный документ нужно подготовить.

### `agent-skills-main.zip`

Исходный архив, приложенный пользователем.

Хранится в handoff-папке как первоисточник, чтобы при необходимости можно было восстановить полный набор plugin/runtime файлов.

### `agent-skills-archive-analysis.md`

Краткий анализ архива:

- структура;
- проверка безопасности путей;
- что было отобрано;
- что не было отобрано;
- зачем это нужно будущему проекту.

### `agent-skills-selected/`

Выбранный portable subset из архива.

Внутри:

- `README.md`;
- `skills-index.md`;
- `upstream/skills/`;
- `upstream/references/`;
- `upstream/agents/`;
- `upstream/commands/`;
- ключевые upstream docs.

Использовать как process toolkit для будущего проекта, отдельно от product feature library.

### `excalidraw-mcp-runbook.md`

Runbook по подключению Excalidraw MCP.

Содержит:

- upstream source и commit;
- local stdio MCP config;
- remote MCP config;
- build commands;
- проверенные tool names;
- объяснение, как перенести source в новый Codex-проект.

Использовать, когда нужно быстро делать схемы architecture, workflow, domain model, module boundaries и user flows.

### `excalidraw-mcp-source/`

Source snapshot `excalidraw/excalidraw-mcp`.

Можно скопировать в новый проект как:

```text
<new-project>/tools/excalidraw-mcp/
```

Затем собрать через `pnpm install --frozen-lockfile` и `pnpm run build`.

## Важное ограничение

Эта папка является handoff-контекстом, а не финальным ТЗ.

Следующий проект должен сначала сделать feature selection и архитектурный документ, а не сразу писать код.
