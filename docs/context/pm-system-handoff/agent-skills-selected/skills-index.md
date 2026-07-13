# Индекс выбранных Agent Skills

Дата: 2026-07-07

Файлы находятся в:

```text
docs/context/pm-system-handoff/agent-skills-selected/upstream/skills/
```

## Skills

| Skill | Зачем нужен в PM-системе |
|---|---|
| `using-agent-skills` | Мета-навык для выбора подходящего skill перед задачей. |
| `context-engineering` | Настройка контекста проекта, правил, handoff-файлов и агентного workflow. |
| `interview-me` | Уточнение требований по одному вопросу за раз, полезно перед выбором MVP. |
| `idea-refine` | Структурное уточнение идеи, альтернативы, trade-offs. |
| `spec-driven-development` | Создание спецификаций перед реализацией. |
| `planning-and-task-breakdown` | Разбивка approved spec на реализационные задачи. |
| `incremental-implementation` | Реализация небольшими проверяемыми slice. |
| `test-driven-development` | TDD для workflow engine, permissions, imports, transitions. |
| `api-and-interface-design` | Проектирование REST/GraphQL API, DTO, module boundaries. |
| `source-driven-development` | Проверка решений по официальной документации framework/library. |
| `frontend-ui-engineering` | UI для boards, lists, workflow editor, stage timeline, dashboards. |
| `browser-testing-with-devtools` | Проверка UI в браузере, console/network/performance/visual checks. |
| `code-review-and-quality` | Code review перед merge. |
| `security-and-hardening` | Auth, RBAC, object-level permissions, integrations, imports. |
| `observability-and-instrumentation` | Logs, metrics, tracing, audit diagnostics. |
| `performance-optimization` | Производительность boards, search, filters, dashboards. |
| `ci-cd-and-automation` | CI/CD, quality gates, test runners. |
| `shipping-and-launch` | Rollout, monitoring, rollback, launch readiness. |
| `debugging-and-error-recovery` | Систематическое расследование багов и test failures. |
| `deprecation-and-migration` | Миграция из Jira и постепенный sunset старых контуров. |
| `documentation-and-adrs` | ADR, архитектурные решения, документация контекстов. |
| `git-workflow-and-versioning` | Branching, commits, releases, changelog. |
| `code-simplification` | Упрощение сложных модулей после роста функциональности. |
| `doubt-driven-development` | Adversarial review сложных решений: workflow engine, permissions, migration. |

## Commands

Файлы находятся в:

```text
upstream/commands/
```

Полезная последовательность для будущего проекта:

1. `spec.toml` - формирование спецификации.
2. `planning.toml` - планирование задач.
3. `build.toml` - incremental implementation.
4. `test.toml` - доказательство работоспособности.
5. `review.toml` - проверка качества.
6. `ship.toml` - release readiness.

## References

Файлы находятся в:

```text
upstream/references/
```

Использовать как чек-листы:

- `definition-of-done.md`
- `testing-patterns.md`
- `security-checklist.md`
- `accessibility-checklist.md`
- `performance-checklist.md`
- `observability-checklist.md`
- `orchestration-patterns.md`

## Что не считать частью PM-продукта

Agent Skills - это процессная библиотека для разработки и управления работой Codex/agents. Это не функциональные требования к PM-системе.

Не смешивать:

- product feature library: `../pm-system-feature-library.md`;
- process/agent library: эта папка `agent-skills-selected/`.

