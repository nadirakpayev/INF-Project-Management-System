# Выбранные файлы из `agent-skills-main.zip`

Дата отбора: 2026-07-07

Эта подпапка содержит переносимый subset из архива `agent-skills-main.zip`, который полезен для будущего проекта по собственной PM/task management системе.

Исходный архив сохранен рядом:

```text
docs/context/pm-system-handoff/agent-skills-main.zip
```

## Что было в архиве

Архив содержит библиотеку `Agent Skills`: набор skills, commands, agents, references, docs, setup-файлов, hooks и scripts для AI coding agents.

Проверка архива:

- entries: 138;
- unsafe paths: 0;
- общий распакованный размер: около 586 KB;
- архив был распакован во временную папку и проанализирован перед отбором.

## Что скопировано в эту подпапку

Скопирован portable subset:

```text
upstream/
  README.md
  AGENTS.md
  LICENSE
  CONTRIBUTING.md
  plugin.json
  docs/
  skills/
  references/
  agents/
  commands/
```

Не копировались платформенные и служебные части:

- `.claude/`
- `.gemini/`
- `.github/`
- `.claude-plugin/`
- `.opencode/`
- `hooks/`
- `scripts/`

Причина: для нового PM-проекта сейчас нужны методики, skills, references и lifecycle commands, а не установка конкретного plugin runtime.

## Почему это полезно для будущей PM-системы

Эти материалы можно использовать как процессную основу для разработки:

- уточнять идею и требования;
- писать спецификации перед кодом;
- разбивать работу на планы;
- проектировать API и интерфейсы;
- строить frontend;
- писать тесты;
- делать code review;
- закладывать security, observability и performance;
- готовить релизы.

## Рекомендуемый набор skills по этапам

### Discovery и product architecture

- `using-agent-skills`
- `context-engineering`
- `interview-me`
- `idea-refine`
- `spec-driven-development`
- `documentation-and-adrs`

### Архитектура и контракты

- `api-and-interface-design`
- `source-driven-development`
- `documentation-and-adrs`
- `doubt-driven-development`

### Реализация

- `planning-and-task-breakdown`
- `incremental-implementation`
- `test-driven-development`
- `debugging-and-error-recovery`
- `code-simplification`

### Frontend

- `frontend-ui-engineering`
- `browser-testing-with-devtools`
- `accessibility-checklist.md`
- `performance-checklist.md`

### Качество и production-readiness

- `code-review-and-quality`
- `security-and-hardening`
- `observability-and-instrumentation`
- `performance-optimization`
- `ci-cd-and-automation`
- `shipping-and-launch`

### Миграция из Jira и evolution

- `deprecation-and-migration`
- `git-workflow-and-versioning`
- `source-driven-development`

## Важные references

- `upstream/references/definition-of-done.md`
- `upstream/references/testing-patterns.md`
- `upstream/references/security-checklist.md`
- `upstream/references/accessibility-checklist.md`
- `upstream/references/performance-checklist.md`
- `upstream/references/observability-checklist.md`
- `upstream/references/orchestration-patterns.md`

## Полезные agents

- `code-reviewer.md`
- `security-auditor.md`
- `test-engineer.md`
- `web-performance-auditor.md`

Их можно использовать как шаблоны ролей для sub-agent review в будущем проекте.

