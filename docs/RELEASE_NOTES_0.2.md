# Inf Project 0.2 — Local Pilot

**Статус:** готов к локальному пилоту  
**Дата:** 2026-07-13  
**Формат:** single-browser, local-first

## Результат

Версия 0.2 превращает устойчивый task-tracker R0 в цельную ежедневную поверхность с управленческим обзором и защитой локальных данных. Это намеренно не полный R1: релиз не заявляет backend, реальную capacity, time tracking или совместную работу.

## В релизе

- портфельный dashboard с KPI, рисками, проектами и последней активностью;
- самостоятельный backlog; рабочая доска показывает только `ACTIVE`;
- вкладки проекта «План» и «Команда»;
- обзор команды по количеству открытых активных задач с явным предупреждением, что это не трудозатраты;
- сохранение раздела, проекта, вкладки, открытой задачи и фильтров после reload;
- экспорт schema-v1 JSON, preview импорта и backup текущего состояния до замены;
- recovery-предупреждение и скачивание исходного повреждённого payload;
- архивный проект и его дочерняя работа становятся read-only;
- локальная дата обновляется после полуночи без UTC-смещения;
- исправлены мобильный поиск, скрытый sidebar, Viewer create-control и модальная семантика карточки задачи;
- после создания проект открывается на «Обзоре», где доступен следующий шаг — создание этапа.

## Проверки релиза

- `pnpm typecheck`;
- `pnpm lint`;
- `pnpm test` — 46 тестов;
- `pnpm build`;
- browser smoke: dashboard → project → backlog → plan → team → work-item inspector;
- responsive smoke: 390×844, поиск, фильтрация, закрытый sidebar и Viewer read-only;
- console: без ошибок и предупреждений приложения.

## Отложено

- schema v2 и миграция R0 → полный R1;
- estimates, remaining, time entries и недельная capacity в минутах;
- project updates и история health;
- saved/shared views и bulk actions;
- backend auth/RBAC, realtime collaboration, attachments и integrations.
