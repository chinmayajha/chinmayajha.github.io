---
title: Chinmay Jha MCP server and search for AI agents
description: How an AI agent reads chinmayjha.com, with Markdown pages, a search address and a read-only MCP server.
---
Everything here is public and read-only. There is no account and no key.

## Markdown

Each page has a Markdown copy. Add `.md` to the address, or send `Accept: text/markdown`.

```sh
curl https://chinmayjha.com/about.md
curl -H 'Accept: text/markdown' https://chinmayjha.com/
```

- [llms.txt](https://chinmayjha.com/llms.txt) lists the pages.
- [llms-full.txt](https://chinmayjha.com/llms-full.txt) has all of them in one file.

## Search

```sh
curl 'https://chinmayjha.com/.well-known/search?q=mcp+server'
```

The answer is Markdown, with the best matching sections and their addresses. The [OpenAPI file](https://chinmayjha.com/openapi.json) describes it.

## MCP server

The address is `https://chinmayjha.com/mcp`, over Streamable HTTP.

```sh
claude mcp add --transport http chinmay-jha https://chinmayjha.com/mcp
```

For other clients:

```json
{ "mcpServers": { "chinmay-jha": { "type": "http", "url": "https://chinmayjha.com/mcp" } } }
```

| Tool | Input | Result |
|---|---|---|
| `search` | `query` | Sections about Chinmay Jha that match the words |
| `fetch` | `id`, such as `about` or `projects` | The full page in Markdown |
| `list_pull_requests` | `project`, optional | Merged open-source pull requests, with links |

## Limits

The search address and the MCP server share a limit of 120 requests each minute for one IP address. Over the limit, the answer is status 429 with `Retry-After`.
