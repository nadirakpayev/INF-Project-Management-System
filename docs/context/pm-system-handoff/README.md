# Handoff-пакет: будущая система управления проектами и задачами

Дата сборки: 2026-07-07

Эта папка является переносимым контекстом для отдельного Codex-проекта, в котором будет проектироваться и разрабатываться собственная система управления проектами и задачами вместо текущего контура Jira Software.

## Как использовать в новом Codex-проекте

1. Скопировать всю папку `pm-system-handoff/` в новый проект, например:

```text
<new-project>/docs/context/pm-system-handoff/
```

2. В новом Codex-проекте первым сообщением дать файл:

```text
docs/context/pm-system-handoff/new-codex-project-bootstrap-prompt.md
```

3. Попросить Codex прочитать все файлы из этой папки перед формированием архитектуры, prompt pack, MVP scope или implementation plan.

## Состав папки

| Файл | Назначение |
|---|---|
| `handoff-brief.md` | Краткий briefing по всему потоку работ и принятым решениям. Читать первым. |
| `new-codex-project-bootstrap-prompt.md` | Готовый prompt для старта нового Codex-проекта. |
| `context-index.md` | Карта всех источников, что в них искать и в каком порядке читать. |
| `pm-system-feature-library.md` | Полная библиотека фичей на русском языке с английскими терминами. |
| `project-management-system-research-context.md` | Исследовательский контекст по Jira, Linear, Productive, ReqM, BakerTilly. |
| `deep-research-report.md` | Отдельный deep research report по Jira, Linear, Productive. |
| `agent-skills-main.zip` | Исходный архив Agent Skills, приложенный пользователем. |
| `agent-skills-archive-analysis.md` | Анализ архива и объяснение отбора файлов. |
| `agent-skills-selected/` | Подпапка с выбранными файлами Agent Skills для будущего проекта. |
| `excalidraw-mcp-runbook.md` | Runbook по подключению Excalidraw MCP для архитектурных и workflow-схем. |
| `excalidraw-mcp-source/` | Source snapshot `excalidraw/excalidraw-mcp`, который можно перенести в новый проект. |

## Главная продуктовая формула

```text
Linear-first daily UX
  + Jira-grade governance
  + selective Productive analytics
  - AI Layer в ядре первой архитектуры
```

На русском:

- ежедневная работа должна быть быстрой и спокойной, ближе к Linear;
- workflow, типы задач, схемы прав и управляемость должны быть ближе к Jira;
- ресурсы, бюджеты, time tracking и profitability брать из Productive как optional/future layer;
- AI-фичи пока не включать в основную архитектурную рекомендацию.

## Уже принятые решения

1. Workflow строится как в Jira: workflow назначается типу рабочего элемента через workflow scheme.
2. Workflows переиспользуемые: один workflow можно назначать нескольким work item types.
3. Work Item Types кастомные, а не фиксированные.
4. Иерархия типов рабочих элементов поддерживает 3 уровня.
5. Типы нижних уровней могут быть standalone, если это разрешено настройкой.
6. Project Stage является плановым контейнером проекта, а не workflow status.
7. Структура планирования: `Project -> Stage -> Epic 1..N`.
8. Stage имеет номер, порядок, start date и end date.
9. Epic принадлежит одному stage, но в одном stage может быть много epics.
10. Задачи ниже epic наследуют stage через parent chain.
11. Если у work item есть parent, stage read-only.
12. Чтобы переместить child item в другой stage, нужно перенести его к parent в этом stage или detach from parent.
13. Independent work items без parent могут вручную назначаться на stage.
14. AI Layer исключен из core-рекомендации, но сохранен как future optional reference.

## Что делать следующим шагом в новом проекте

Рекомендуемый следующий артефакт:

```text
docs/context/pm-system-product-architecture-v1.md
```

В нем стоит собрать:

- целевую доменную модель;
- границы MVP;
- feature selection из библиотеки фичей;
- архитектурные модули;
- prompt pack для дальнейшего проектирования;
- открытые вопросы.

## Agent Skills

В папке также лежит дополнительный процессный набор:

```text
agent-skills-selected/
```

Это не product requirements, а набор skills, references, agents и commands, который можно использовать для организации будущей разработки: specification, planning, implementation, testing, review, security, observability и shipping.

## Excalidraw MCP

В handoff добавлен source snapshot и runbook для Excalidraw MCP:

```text
excalidraw-mcp-runbook.md
excalidraw-mcp-source/
```

Использовать для быстрых схем архитектуры, workflow, доменной модели, module boundaries и user flows будущей системы.
