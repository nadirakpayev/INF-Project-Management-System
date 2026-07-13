# Briefing по потоку работ: собственная PM/task management система

Дата: 2026-07-07

## Цель потока

Собрать исследовательский и продуктовый контекст для будущей собственной системы управления проектами и задачами, которая должна заменить текущую Jira Software в части project/task management.

Разработка самой системы будет происходить в отдельном Codex-проекте. Текущий проект использовался для сбора информации, анализа паттернов и фиксации начальных продуктово-архитектурных решений.

## Источники, которые были использованы

Локальные проекты:

- `ReqM Automation Askar`
- `BakerTilly_BPMS`

Внешние продукты:

- Jira Software Cloud
- Linear
- Productive.io

Дополнительный файл:

- `C:\Users\PC\Downloads\deep-research-report.md`

## Ключевой вывод исследования

Не нужно копировать Jira целиком. Целевая модель должна взять:

- из Linear: быстрый daily UX, triage, cycles, views, keyboard-first навигацию, project updates;
- из Jira: work item types, workflow schemes, boards, backlog, permission/governance модель, delivery reports, automation;
- из Productive: project tabs, resource planning, budgets, workload, time tracking, profitability как optional/future layer;
- из BakerTilly: modular monolith, RBAC, backend-owned authorization, audit log, lifecycle guards, review requests, notifications;
- из ReqM: версии, local mirror, drift-check, draft/review/apply паттерны. AI-часть пока не входит в ядро.

## Текущая продуктовая формула

```text
Linear-first daily UX + Jira-grade governance + selective Productive analytics
```

Без AI Layer в core-рекомендации.

## Основная доменная рамка

```text
Workspace / Organization
  -> Teams
  -> Projects
      -> Project Stages
          -> Epics
              -> Tasks / Stories / Bugs / Subtasks / Custom Work Items
```

Параллельно:

```text
Project
  -> Work Item Type Scheme
  -> Workflow Scheme
  -> Board/View configuration
  -> Project Stage plan
```

## Work Item Types

Принята модель кастомных типов рабочих элементов:

- типы не фиксированы;
- админ может создавать custom work item types;
- у каждого типа есть hierarchy level: 1, 2 или 3;
- lower-level types могут быть standalone;
- для каждого типа задаются allowed parent types;
- типы подключаются к проекту через Work Item Type Scheme.

Пример:

```text
Level 1: Epic, Feature
Level 2: Story, Task, Bug, Request
Level 3: Subtask, Test Case, Checklist Item
```

## Workflow

Принята Jira-like модель:

```text
Workflow Scheme:
  Epic -> Epic Workflow
  Story -> Standard Delivery Workflow
  Task -> Standard Delivery Workflow
  Bug -> Bug Fix Workflow
  Subtask -> Standard Delivery Workflow
```

Правила:

- workflow является переиспользуемой сущностью;
- один workflow можно назначить нескольким work item types;
- workflow состоит из statuses и transitions;
- transitions могут иметь restrict/request input/validate/perform actions;
- активный workflow не редактируется напрямую: нужен draft -> validate -> publish;
- при публикации изменений нужна migration map для existing work items;
- UI не должен сам считать доступность переходов, backend должен отдавать available transitions.

## Project Stages

Project Stage не является workflow status.

Stage - это плановый контейнер проекта:

- Stage 1, Stage 2, Stage 3;
- у каждого stage есть start date и end date;
- в одном stage может быть много epics;
- epic принадлежит одному stage;
- stage задает календарную рамку для набора epic и связанных работ.

Принята структура:

```text
Project
  -> Stage 1
      -> Epic 1
      -> Epic 2
  -> Stage 2
      -> Epic 3
      -> Epic 4
```

Правила наследования:

- задачи ниже epic наследуют stage через parent chain;
- если у work item есть parent, stage нельзя редактировать напрямую;
- чтобы переместить child item в другой stage, нужно перенести его к parent в другом stage или detach from parent;
- independent work items без parent могут быть вручную назначены на stage.

## AI Layer

AI-фичи пока исключены из основной рекомендации.

В библиотеке фичей они сохранены как future optional:

- AI search;
- AI assistant;
- AI proposal/review/apply;
- AI triage suggestions;
- AI report drafts.

## Рекомендуемый следующий шаг

В новом Codex-проекте сначала создать документ:

```text
docs/context/pm-system-product-architecture-v1.md
```

Он должен собрать:

- целевую архитектуру продукта;
- выбранный MVP scope;
- выбранные фичи из `pm-system-feature-library.md`;
- доменную модель;
- модульную архитектуру backend/frontend;
- список prompt-файлов для дальнейшего проектирования.

