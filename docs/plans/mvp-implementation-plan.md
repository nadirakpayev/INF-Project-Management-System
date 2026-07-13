# План реализации Inf Project MVP

Дата: 2026-07-11  
Связанная архитектура: `docs/context/pm-system-product-architecture-v1.md`

## Результат итерации

Локально запускаемое приложение, в котором пользователь может открыть демо-проект, работать с этапами и задачами на доске или в списке, создавать и редактировать задачи, перемещать их по workflow, искать и фильтровать, а затем продолжить работу после перезагрузки.

## Инкремент 1. Основа и дизайн

- [ ] Сгенерировать полный desktop-концепт основного экрана.
- [ ] Сгенерировать responsive/mobile-концепт ключевого сценария.
- [ ] Зафиксировать дизайн-токены, типографику, компоненты и разрешенный copy.
- [ ] Инициализировать React + Vite + TypeScript.
- [ ] Настроить lint, tests и базовую структуру модулей.

Критерий приемки: приложение собирается и показывает app shell, соответствующий концепту.

## Инкремент 2. Домен и данные

- [ ] Описать типы `Project`, `Stage`, `WorkItemType`, `WorkflowStatus`, `WorkItem`, `User`.
- [ ] Реализовать чистые функции stage inheritance и parent validation.
- [ ] Реализовать команды создания, изменения и перехода статуса.
- [ ] Реализовать проекты/этапы, role-aware permissions, comments/activity и расчеты overdue/progress.
- [ ] Добавить versioned LocalStorage repository.
- [ ] Подготовить реалистичные seed data.

Критерий приемки: доменные тесты ловят недопустимого parent и противоречивый stage, а сохраненное состояние восстанавливается.

## Инкремент 3. Основная поверхность

- [ ] Sidebar и project header.
- [ ] Project registry, My Work и All Tasks.
- [ ] Stage rail.
- [ ] Board с колонками статусов.
- [ ] List view поверх тех же данных.
- [ ] Quick filters и поиск.
- [ ] Пустые состояния без декоративного filler.

Критерий приемки: все seed work items отображаются консистентно в board и list.

## Инкремент 4. Интерактивность

- [ ] Create work item modal.
- [ ] Detail drawer с редактированием.
- [ ] Status transitions.
- [ ] Drag-and-drop между колонками.
- [ ] Project/stage/view switching.
- [ ] Project CRUD/archive, stage CRUD/reorder и demo role switcher.
- [ ] Backlog как `planningBucket`: фильтр и действие `BACKLOG ↔ ACTIVE` без смены workflow status.
- [ ] Локальные comments/activity в detail drawer.
- [ ] Reset demo data с подтверждением.

Критерий приемки: главный сценарий архитектуры выполняется end-to-end, изменения видны сразу и сохраняются.

## Инкремент 5. Качество

- [ ] Unit tests доменных правил и reducer/store.
- [ ] Component/integration tests критического пути.
- [ ] Typecheck, lint, production build.
- [ ] Desktop browser QA.
- [ ] Mobile browser QA: single-column board; tablet horizontal board scroll; без page-level overflow.
- [ ] Проверка keyboard focus и reduced motion.
- [ ] Сравнение концепта и реализации через screenshots + `view_image`.
- [ ] Исправление всех материальных расхождений.

Критерий приемки: тесты и сборка проходят; нет clipped content, inert controls, overflow или потери данных; визуальная реализация соответствует принятому концепту.

## После MVP

1. Собрать опыт использования и список friction points.
2. Приоритизировать изменения в daily UX.
3. Поднять server foundation только после стабилизации модели взаимодействия.
4. Перенести данные через repository contract, не меняя UI-компоненты.
