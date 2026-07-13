# Excalidraw MCP: runbook для handoff

Источник: https://github.com/excalidraw/excalidraw-mcp

## Что добавлено

В handoff-пакет добавлен source snapshot Excalidraw MCP:

```text
docs/context/pm-system-handoff/excalidraw-mcp-source/
```

В текущем проекте добавлена рабочая локальная копия:

```text
C:/Users/PC/Documents/Inf Project Management System/tools/excalidraw-mcp/
```

Проверенная версия:

- upstream commit: `157aa23ceb1976008aadc89eb05e3444060f09d6`
- package version: `0.3.2`
- upstream `v0.3.2` tag: `a617657e56337bf195a27612b9d595e539e35c55`
- локальная сборка в текущем проекте: успешна, entrypoint `dist/index.js` создан

Важно: текущий source snapshot имеет `package.json` в корне репозитория. В README upstream может встречаться старый пример `cd excalidraw-mcp-app`; для этой копии нужно заходить прямо в папку `excalidraw-mcp`.

## Зачем это будущему проекту

Excalidraw MCP можно использовать для быстрых hand-drawn схем:

- product architecture diagrams;
- workflow/state diagrams;
- domain model sketches;
- module boundary diagrams;
- user flow / project flow diagrams;
- объясняющие схемы для prompt packs и architecture docs.

## Быстрый вариант: remote MCP

Если MCP-клиент поддерживает remote URL, можно подключить официальный endpoint:

```json
{
  "mcpServers": {
    "excalidraw": {
      "url": "https://mcp.excalidraw.com"
    }
  }
}
```

## Локальный вариант: stdio MCP

В текущем проекте локальный MCP уже собран. Конфигурация:

```json
{
  "mcpServers": {
    "excalidraw": {
      "command": "node",
      "args": [
        "C:/Users/PC/Documents/Inf Project Management System/tools/excalidraw-mcp/dist/index.js",
        "--stdio"
      ]
    }
  }
}
```

Для нового Codex-проекта:

1. Скопировать папку:

```text
docs/context/pm-system-handoff/excalidraw-mcp-source/
```

в:

```text
<new-project>/tools/excalidraw-mcp/
```

2. Собрать:

```powershell
cd "<new-project>\tools\excalidraw-mcp"
pnpm install --frozen-lockfile
pnpm run build
```

3. Если pnpm остановится на build approval:

```powershell
pnpm approve-builds --all
pnpm install --frozen-lockfile
pnpm run build
```

4. Подключить MCP client к:

```text
<new-project>/tools/excalidraw-mcp/dist/index.js --stdio
```

## Проверенные tool names

По `manifest.json` и `src/server.ts` в этой версии:

- `read_me`: возвращает справочник формата Excalidraw elements, палитры и советы.
- `create_view`: строит Excalidraw-диаграмму из JSON array string.

Внутренние helper tools для app/widget flow:

- `export_to_excalidraw`;
- `save_checkpoint`;
- `read_checkpoint`.

Для обычной работы с диаграммами сначала вызывать `read_me`, затем `create_view`.

## Команды обслуживания

```powershell
cd "C:\Users\PC\Documents\Inf Project Management System\tools\excalidraw-mcp"
pnpm run build
```

Проверка entrypoint:

```powershell
Test-Path "C:\Users\PC\Documents\Inf Project Management System\tools\excalidraw-mcp\dist\index.js"
```
