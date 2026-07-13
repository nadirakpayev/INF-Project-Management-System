# Excalidraw MCP: Codex Usage

Source: https://github.com/excalidraw/excalidraw-mcp

Local copy details:

- upstream commit: `157aa23ceb1976008aadc89eb05e3444060f09d6`
- package version: `0.3.2`
- copied for project use on: `2026-07-07`
- local entrypoint: `dist/index.js`
- build status: `pnpm install --frozen-lockfile` and `pnpm run build` completed successfully

Use from an MCP client with local stdio:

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

Remote MCP alternative:

```json
{
  "mcpServers": {
    "excalidraw": {
      "url": "https://mcp.excalidraw.com"
    }
  }
}
```

Rebuild locally:

```powershell
cd "C:\Users\PC\Documents\Inf Project Management System\tools\excalidraw-mcp"
pnpm install --frozen-lockfile
pnpm run build
```

If pnpm reports `ERR_PNPM_IGNORED_BUILDS`, run:

```powershell
pnpm approve-builds --all
pnpm install --frozen-lockfile
pnpm run build
```

Primary tools in this checked version:

- `read_me`: returns the Excalidraw element format reference and usage tips.
- `create_view`: renders an Excalidraw diagram from a JSON array string of Excalidraw elements.

Widget/internal helper tools in `src/server.ts` include `export_to_excalidraw`, `save_checkpoint`, and `read_checkpoint`; they are intended for app/widget flows, not as the main user-facing prompt interface.
