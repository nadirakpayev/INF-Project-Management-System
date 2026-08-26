# Bank Project demo data

Этот пакет создаёт в INF Project отдельный демонстрационный проект `BANK` из
санитизированного снимка локального workspace Bank ReqM и Jira-проекта KPTL.
Существующие проекты и задачи не изменяются.

## Состав

- `kptl-issues-2026-08-26.json` — 270 Jira-задач со структурой
  Epic → Task / Business Task → Sub-task, статусами, приоритетами, сроками,
  компонентами и ответственными;
- `project-context-2026-08-26.json` — паспорт проекта, пять этапов, восемь
  решений, семь управленческих gate/risk задач, восемь demo-профилей и PROD
  readiness checklist;
- `scripts/demo/import-bank-project.mjs` — additive/idempotent importer для
  server-side Domain Commands API.

Jira-комментарии, вложения, account IDs, реальные e-mail, credentials, токены,
приватные адреса и сырые персональные выборки намеренно исключены.

## Проверка и импорт

По умолчанию команда выполняет только dry-run:

```bash
node scripts/demo/import-bank-project.mjs --base-url http://server:8081
```

Применение требует двух явных флагов:

```bash
node scripts/demo/import-bank-project.mjs \
  --base-url http://server:8081 \
  --apply \
  --confirm BANK
```

Importer использует детерминированные ID, проверяет отсутствие конфликта ключа
`BANK`, находит активного администратора workspace, строит зависимости до
отправки и разбивает план на пакеты не более 50 команд. Повторный запуск после
успеха возвращает `totalCommands: 0`; после частичного сбоя он добавляет только
отсутствующие сущности.

Перед применением к общему контуру нужно создать проверенный backup и записать
исходную revision. После импорта следует проверить проект, число Jira-задач,
этапы, решения и чек-лист через `/api/state` и пользовательский интерфейс.

## Проверка пакета

```bash
pnpm exec vitest run scripts/demo/import-bank-project.test.mjs
pnpm verify
```

Тесты проверяют полный размер снимка, уникальность ключей, порядок создания
родителей и потомков, раскладку ключевых эпиков по этапам, лимит API-пакета и
идемпотентный повторный запуск.
