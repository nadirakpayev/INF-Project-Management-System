# Inf Project — дизайн-спецификация v1

> Примечание 0.3: правила прежнего `WorkItemDrawer` уточнены спецификацией [Task Focus](./inf-project-release-0.3-task-focus-spec.md). Детали задачи теперь используют единый сеанс в двух оболочках — немодальной боковой панели и модальном диалоге; актуальные концепты находятся рядом с этой спецификацией.

Дата: 2026-07-11  
Статус: концепт принят для реализации первого MVP

## Источники истины

- Desktop: `docs/design/inf-project-desktop-concept-v1.png` — 1536×1024.
- Mobile: `docs/design/inf-project-mobile-concept-v1.png` — 853×1856, композиция рассчитана на CSS viewport около 390×844.

Концепты используются только как визуальная спецификация. Все тексты, controls, карточки, меню и формы реализуются кодом.

## Визуальная идея

Спокойная рабочая поверхность с очень светлым холодным фоном, true-white контентом и тонкой синей линией, которая связывает выбранный проект, вкладку, этап и активную карточку. Интерфейс плотный, но не тесный; структура строится на sidebar, rails, списках и колонках, без вложенных декоративных карточек.

## Color lock

| Token | Значение | Роль |
|---|---:|---|
| `--canvas` | `#ffffff` | основной canvas и drawer |
| `--sidebar` | `#f7f8fb` | sidebar |
| `--board-band` | `#f5f7fb` | колонки доски и тихие зоны |
| `--surface` | `#ffffff` | строки, карточки и inputs |
| `--text` | `#151922` | основной текст |
| `--text-muted` | `#667085` | вторичный текст |
| `--border` | `#e2e6ee` | границы и separators |
| `--border-strong` | `#cfd6e3` | active inputs и hover |
| `--accent` | `#155eef` | primary action и selected state |
| `--accent-soft` | `#e9efff` | выбранный проект/фильтр |
| `--success` | `#16a34a` | done/on-track |
| `--warning` | `#f59e0b` | medium/at-risk |
| `--danger` | `#ef4444` | urgent/high/overdue |

Фон не заменять на кремовый или теплый серый. Градиенты, glows, glassmorphism и цветовые overlays запрещены.

## Типографика

- Семейство: `Inter Variable`, fallback `Segoe UI, Arial, sans-serif`.
- Project title: 24–26 px, 650–700, line-height 1.2.
- Drawer title: 16–18 px, 650.
- Board column title: 13 px, 650.
- Card title: 13 px desktop / 15 px mobile, 500–600.
- UI controls: 12–14 px, 500.
- Metadata/captions: 11–12 px, 450–500.
- Task key: 12 px, 600, accent.
- Размер текста controls всегда задается явно; browser defaults не используются.

## Geometry and spacing

- Desktop sidebar: 216–224 px.
- Desktop drawer: 380–400 px.
- Header: 72–80 px; tab row около 48 px.
- Общий spacing scale: 4, 6, 8, 12, 16, 20, 24, 32 px.
- Radius: 6 px controls, 8 px cards/inputs, 10–12 px modals/drawer sheet.
- Shadows: только drawer/modal и поднятая drag-card; остальное держится на borders.
- Board gap: 8 px; минимальная ширина активной колонки 170 px.

## Container model

- Sidebar — один сплошной rail.
- Header и tabs — горизонтальные bands с separators.
- Stage selector — тонкий segmented rail.
- Filters — открытая toolbar, не card.
- Board columns — мягкие фоновые bands.
- Work item — компактная bordered card.
- Desktop task details — закрепленный правый drawer.
- Mobile task details — bottom sheet.
- Project registry, My Work и Overview продолжают систему строк, таблиц и rails; giant card grid запрещен.

## Component families

1. `AppShell`: desktop sidebar, mobile top/bottom bars, main canvas.
2. `SidebarNav`: outline icons 18 px, selected row с accent-soft background и синей точкой.
3. `ProjectHeader`: project identity, health, search, primary create и demo-role switcher.
4. `ProjectTabs`: underline selected state.
5. `StageRail`: segmented selector, горизонтальный scroll на узком экране.
6. `FilterToolbar`: preset filters и expanded filter popover.
7. `BoardColumn`: title, count, add button, droppable band.
8. `WorkItemCard`: key, title, priority, assignee, optional due date.
9. `WorkItemRow`: list/mobile вариант той же информации.
10. `WorkItemDetails`: единый title/status/properties/comments/activity-сеанс в оболочках side panel и dialog.
11. `QuickCreateDialog`: короткая форма title/project с progressive disclosure.
12. `ProjectDialog` и `StageDialog`: те же input/label/button primitives.
13. `RoleSwitcher`: демо-контроль с явной пометкой, что это не security boundary.

## Icon inventory

Использовать одну outline-систему `lucide-react`, stroke width около 1.7–2 px:

- `SquareCheckBig` — My Work;
- `Folder`, `FolderKanban` — Projects/project;
- `ListTodo` — All Tasks;
- `Search`, `Plus`, `X`, `MoreVertical` — global controls;
- `SlidersHorizontal`, `Filter`, `ChevronDown` — filters/selectors;
- `ArrowUp`, `ArrowDown`, `Minus` — priority;
- `CalendarDays`, `UserRound`, `Tag`, `Link2`, `LockKeyhole` — task fields;
- `MessageCircle`, `Paperclip` — task activity counters;
- `Settings`, `RotateCcw`, `Trash2` — utilities.

Plain-text glyphs вместо icons не использовать.

## Interaction states

- Hover: только небольшое усиление border/background.
- Focus: контрастное 2 px accent outline с offset.
- Selected card: accent border, без тяжелой тени.
- Dragging: чуть приподнятая карта и исходная placeholder-зона.
- Disabled/inherited stage: muted surface, lock icon и короткое пояснение.
- Viewer: controls отсутствуют или явно disabled; role switcher объясняет demo-режим.
- Motion: 120–180 ms для drawer, sheet, hover и drag; при `prefers-reduced-motion` отключается.

## Allowed above-the-fold copy

Desktop:

- `Inf Project`
- `Моя работа`
- `Проекты`
- `Все задачи`
- `Запуск PM-системы`
- `По плану`
- `Поиск проектов и задач…`
- `Создать`
- `Доска`
- `Список`
- `Обзор`
- `Все этапы`
- `Этап 1 · Основа`
- `Этап 2 · Планирование`
- `Этап 3 · Пилот`
- `Все`
- `Мои`
- `Высокий приоритет`
- `Просрочено`
- `Бэклог`
- `К выполнению`
- `В работе`
- `На проверке`
- `Готово`

Drawer fields:

- `Статус`
- `Тип`
- `Приоритет`
- `Исполнитель`
- `Этап`
- `Срок`
- `Родитель`
- `Метки`
- `Описание`
- `Активность`

Дополнительные экраны могут использовать copy из `docs/PRODUCT_SPEC.md`, но не добавляют маркетинговые слоганы, fake metrics или административную терминологию в daily surface.

## Responsive rules

- До 1100 px drawer становится overlay.
- До 900 px sidebar скрывается в menu drawer; task board может горизонтально scroll.
- На мобильном показывается одна выбранная status-колонка как вертикальный список, а status selector переключает колонку.
- Mobile detail открывается bottom sheet примерно на 65–75% высоты.
- Bottom navigation: `Моя работа`, `Проекты`, `Все задачи`.
- Touch targets не меньше 44×44 px.

## Media treatment

Центральных raster assets в продукте нет. Аватары в MVP — code-native initials на спокойном цветном фоне. Концепт не содержит overlays, masks или hero media; ничего из этого не добавлять.

## Допустимые отклонения

- Системные данные и относительные даты берутся из `docs/PRODUCT_SPEC.md`, поэтому конкретные названия seed-задач могут отличаться от изображения.
- Слово `Входящие` на концепте заменяется на `Все задачи`: triage/inbox не входит в R0.
- Колонки `Запланировано` и `Проверка` на концепте реализуются каноническими названиями `К выполнению` и `На проверке`.
- Placeholder `Поиск задач…` расширяется до `Поиск проектов и задач…` в соответствии с Product Spec.
- На реальном desktop viewport шириной меньше 1536 px часть колонок может прокручиваться горизонтально.
- В мобильной реализации browser/system status bar не воспроизводится.

Других визуальных отклонений до QA не запланировано.
