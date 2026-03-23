# University Programmes MCP server (Node)

This directory contains a minimal Model Context Protocol (MCP) server implemented with the official TypeScript SDK. The server exposes university programmes widgets so you can experiment with UI-bearing tools for educational content in ChatGPT developer mode.

## Prerequisites

- Node.js 18+
- pnpm, npm, or yarn for dependency management

## Install dependencies

```bash
pnpm install
```

If you prefer npm or yarn, adjust the command accordingly.

## Run the server

```bash
pnpm start
```

The script starts an HTTP MCP server with Server-Sent Events (SSE), compatible with the MCP Inspector and ChatGPT connectors.

Default endpoints:

- `GET /sse` (preferred SSE stream endpoint)
- `POST /messages?sessionId=...` (preferred message endpoint)
- `GET /mcp` and `POST /mcp/messages?sessionId=...` (backward-compatible aliases)

Once running you can list the tools and invoke any of the university programme experiences.

Each tool responds with:

- `content`: a short text confirmation about the university programmes widget.
- `structuredContent`: a small JSON payload that echoes the academic field argument, demonstrating how to ship data alongside widgets.
- `_meta.openai/outputTemplate`: metadata that binds the response to the matching Skybridge widget shell.

Feel free to extend the handlers with real data sources, authentication, and persistence.
