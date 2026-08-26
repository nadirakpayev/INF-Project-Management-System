# INF Project 0.16.1

Patch release для PREPROD backup verification.

Тег: `v0.16.1-preprod.1`.

## Исправление

- restore-verified backup больше не экспортирует восстановленный JSONB state
  через PostgreSQL `COPY` text format;
- проверочный state читается через raw unaligned `psql SELECT state::text`,
  поэтому escaped quotes и backslashes из пользовательских описаний не
  искажаются до `json.loads`;
- добавлен regression check с Jira smart-link-подобной строкой, кавычками,
  переносом строки и Windows-style backslash.

## Причина

`COPY ... TO stdout` применяет text-format escaping и удваивает обратные
слэши. Для JSONB с `\"` это меняло поток перед проверкой вложений и приводило
к `JSONDecodeError`, хотя состояние в PostgreSQL и API оставалось валидным.

## Проверка

```bash
bash -n scripts/preprod/backup.sh scripts/preprod/test-backup-json-export.sh
bash scripts/preprod/test-backup-json-export.sh
pnpm verify
```

После deploy обязательны:

1. успешный `smoke-test.sh`;
2. ручной запуск `inf-project-preprod-backup.service`;
3. строка `Verified backup ... created successfully`;
4. сохранность revision и проекта `BANK` после остановки/запуска API.
