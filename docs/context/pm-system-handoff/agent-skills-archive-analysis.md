# Анализ архива `agent-skills-main.zip`

Дата анализа: 2026-07-07

## Расположение

Архив добавлен в handoff-папку:

```text
docs/context/pm-system-handoff/agent-skills-main.zip
```

Выбранные файлы из архива сложены в:

```text
docs/context/pm-system-handoff/agent-skills-selected/
```

## Проверка архива

- Количество entries: 138.
- Unsafe paths: 0.
- Общий распакованный размер: около 586 KB.
- Архив был распакован во временную папку `%TEMP%\codex-agent-skills-main-analysis`.

## Структура архива

Основные разделы:

- `.claude/` - команды и rules для Claude.
- `.gemini/` - команды для Gemini CLI.
- `.github/` - CI workflow для проверки plugin install.
- `.claude-plugin/` - plugin metadata.
- `.opencode/` - opencode integration.
- `agents/` - роли sub-agents.
- `commands/` - lifecycle commands.
- `docs/` - документация по установке и структуре skills.
- `hooks/` - shell hooks.
- `references/` - engineering checklists и patterns.
- `scripts/` - validation scripts.
- `skills/` - основные SKILL.md.

## Вывод

Архив полезен не как функциональная часть будущей PM-системы, а как process toolkit для разработки этой системы с помощью Codex/agents.

Главная польза для будущего проекта:

- формировать product specs до кода;
- держать контекст и ADR;
- строить work breakdown;
- проектировать API и UI;
- проверять security, accessibility, performance, observability;
- организовать review/test/ship gates.

## Что было отобрано

Отобраны portable материалы:

- `README.md`, `AGENTS.md`, `LICENSE`, `CONTRIBUTING.md`, `plugin.json`;
- `docs/getting-started.md`;
- `docs/skill-anatomy.md`;
- `docs/agents.md`;
- `docs/comparison.md`;
- все `skills/`;
- все `references/`;
- все `agents/`;
- все `commands/`.

Не отбирались платформенные install/runtime директории:

- `.claude/`;
- `.gemini/`;
- `.github/`;
- `.claude-plugin/`;
- `.opencode/`;
- `hooks/`;
- `scripts/`.

Их можно достать из zip позже, если понадобится именно установка plugin/runtime, а не методологический контекст.

