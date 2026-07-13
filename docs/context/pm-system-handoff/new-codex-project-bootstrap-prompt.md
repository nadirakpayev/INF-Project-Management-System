# Стартовый prompt для нового Codex-проекта

Ты работаешь в новом Codex-проекте, где будет проектироваться и позже разрабатываться собственная система управления проектами и задачами вместо текущего контура Jira Software.

Перед любыми предложениями, архитектурой, планами или кодом прочитай все файлы из папки:

```text
docs/context/pm-system-handoff/
```

Читать в таком порядке:

1. `README.md`
2. `handoff-brief.md`
3. `pm-system-feature-library.md`
4. `project-management-system-research-context.md`
5. `deep-research-report.md`
6. `agent-skills-archive-analysis.md`
7. `agent-skills-selected/README.md`
8. `agent-skills-selected/skills-index.md`
9. `excalidraw-mcp-runbook.md`
10. `context-index.md`

## Продуктовая формула

Используй как базовую формулу:

```text
Linear-first daily UX + Jira-grade governance + selective Productive analytics
```

Расшифровка:

- ежедневная работа должна быть быстрой, плотной, keyboard-friendly и спокойной, ближе к Linear;
- workflow, типы задач, schemes, governance, permissions, audit и reports должны быть ближе к Jira;
- resource planning, budgets, time tracking, profitability и client operations брать из Productive как optional/future layer;
- AI Layer не включать в core-рекомендацию первой архитектуры.

## Уже принятые решения

1. Workflow строится как в Jira: workflow назначается work item type через workflow scheme.
2. Workflows являются переиспользуемыми.
3. Work Item Types кастомные.
4. Иерархия work item types поддерживает 3 уровня.
5. Lower-level types могут быть standalone, если это разрешено настройкой.
6. Project Stage - плановый контейнер проекта, а не workflow status.
7. Структура планирования: `Project -> Stage -> Epic 1..N`.
8. У stage есть номер, порядок, start date и end date.
9. Epic принадлежит одному stage, но в одном stage может быть много epics.
10. Child work items наследуют stage через parent chain.
11. Если у work item есть parent, stage read-only.
12. Чтобы переместить child item в другой stage, нужно сменить parent или detach from parent.
13. Independent work items без parent могут быть вручную назначены на stage.
14. AI Layer пока не входит в core.

## Что нужно сделать первым

Сначала подготовь архитектурный документ:

```text
docs/context/pm-system-product-architecture-v1.md
```

Документ должен включать:

- цель системы;
- целевую аудиторию и контуры пользователей;
- feature selection из `pm-system-feature-library.md`;
- MVP scope и non-goals;
- доменную модель;
- Workflow model;
- Work Item Type model;
- Project Stage model;
- Boards/Views model;
- Permissions/Audit model;
- Integrations/Migration model;
- рекомендуемый tech stack;
- модульную backend/frontend архитектуру;
- prompt pack для следующих шагов.

Не начинай реализацию кода, пока не будет согласован product architecture и MVP scope.

## Agent Skills

В handoff также есть папка:

```text
docs/context/pm-system-handoff/agent-skills-selected/
```

Используй ее как процессный toolkit, а не как product feature scope.

Особенно полезны:

- `spec-driven-development` для архитектурных спецификаций;
- `planning-and-task-breakdown` для implementation plan;
- `api-and-interface-design` для API и module boundaries;
- `frontend-ui-engineering` для UI;
- `test-driven-development` для логики workflow/permissions/imports;
- `security-and-hardening` для RBAC, auth, integrations;
- `observability-and-instrumentation` для logs/metrics/tracing/audit;
- `code-review-and-quality` для review gates.

## Excalidraw MCP

В handoff есть:

```text
docs/context/pm-system-handoff/excalidraw-mcp-runbook.md
docs/context/pm-system-handoff/excalidraw-mcp-source/
```

Если в новом проекте нужны architecture diagrams, workflow diagrams, domain model sketches или user flows, используй Excalidraw MCP как инструмент визуализации. Сначала прочитай runbook, затем подключи remote MCP или собери local stdio MCP из source snapshot.
