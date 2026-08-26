# INF Project 0.16.0 — automation-first production slice

## Итог релиза

Релиз начинает переход от пассивного набора экранов к объяснимому операционному помощнику. Система сама анализирует уже имеющиеся данные и выводит максимум три ближайших действия; пользователь остаётся владельцем решения, а скрытых автомутаций нет.

## В релизе

- новый блок `Фокус на сегодня` на обзоре портфеля;
- детерминированное ранжирование срочных задач без исполнителя, просрочек, рисков проекта и ближайших личных сроков;
- у каждой рекомендации есть причина, контекст проекта/исполнителя и прямая ссылка на задачу или проект;
- раскрываемое объяснение алгоритма и явная гарантия, что система ничего не меняет без действия пользователя;
- responsive-представление focus-очереди без горизонтального scroll и с 44 px touch actions на mobile;
- создание задачи из `Моей работы` подставляет текущего пользователя как исполнителя и явно показывает этот smart default до отправки;
- Fastify обновлён до 5.12.1, `@fastify/helmet` до 13.1.1, `@fastify/rate-limit` до 11.2.0, `esbuild` до 0.28.2;
- доверие к `X-Forwarded-*` теперь требует и допустимый hop count, и приватный адрес proxy; публичный direct peer не может подменить rate-limit identity;
- добавлена единая команда полного release gate `pnpm verify`;
- добавлен ежедневный systemd timer согласованного PostgreSQL + attachments backup с retention и lifecycle lock;
- каждая копия до публикации автоматически восстанавливается в одноразовый PostgreSQL и полностью сверяет attachment metadata, размер и SHA-256;
- installer транзакционно устанавливает backup command/service/timer, а deploy создаёт закрытые backup-каталоги и безопасные defaults;
- командные пачки логируются структурированно по request/actor/revision/result без доменного payload; process-level PostgreSQL/startup errors также JSON-совместимы;
- тяжёлые и редкие экраны ресурсов, доски, настроек, деталей, финансовых диалогов, портфельного обзора и проектных диалогов загружаются отдельными chunks; основной production chunk уменьшен с 680,10 до 495,69 kB и больше не превышает порог Vite;
- production/automation master prompt и ревизия продуктовых контуров сохранены в `docs/CODEX_PRODUCTION_AUTOMATION_PROMPT.md`;
- desktop и mobile design-концепции сохранены в `docs/design/release-0.16-automation-*-concept.png`.

## Совместимость данных

- `schemaVersion` не меняется;
- новых доменных сущностей и миграции PostgreSQL нет;
- рекомендации вычисляются на клиенте из текущего подтверждённого состояния;
- API-контракты команд и optimistic concurrency не меняются.

## Осознанные production-блокеры

0.16 — проверенный production-срез, но не разрешение на публичный production. До настоящего production остаются обязательными:

- аутентификация и server-bound identity;
- доверенная серверная проверка ролей и прав;
- защищённый инфраструктурный audit log;
- зашифрованное off-host хранилище для уже реализованных verified backups;
- централизованные structured logs, metrics и alerts;
- TLS и закрытая CI/CD promotion policy.

До закрытия этих пунктов систему можно публиковать только внутри офисной/VPN-сети по действующей PREPROD-модели.

## Release gate

- `pnpm audit --prod` — без известных уязвимостей;
- `pnpm typecheck`;
- `pnpm lint`;
- `pnpm test` — 461 тест в 65 test files;
- `pnpm build`;
- Browser QA desktop 1280×720 и mobile 390×844;
- проверка открытия рекомендации и smart default в quick create;
- проверка console health, отсутствия framework overlay и horizontal overflow.
