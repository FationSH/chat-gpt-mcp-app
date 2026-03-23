import { createServer, type IncomingMessage, type ServerResponse } from "node:http";
import { URL } from "node:url";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { Server } from "@modelcontextprotocol/sdk/server/index.js";
import { SSEServerTransport } from "@modelcontextprotocol/sdk/server/sse.js";
import {
  CallToolRequestSchema,
  ListResourceTemplatesRequestSchema,
  ListResourcesRequestSchema,
  ListToolsRequestSchema,
  ReadResourceRequestSchema,
  type CallToolRequest,
  type ListResourceTemplatesRequest,
  type ListResourcesRequest,
  type ListToolsRequest,
  type ReadResourceRequest,
  type Resource,
  type ResourceTemplate,
  type Tool
} from "@modelcontextprotocol/sdk/types.js";
import { z } from "zod";

// Function to fetch university programmes from external API
async function fetchUniversityProgrammes(academicField: string) {
  try {
    const url = `https://eu.search-api.prtl.co/programmes/search?educationalLevels=master&text=${encodeURIComponent(academicField)}&textSearchAlgorithm=similarity&resultSize=5&resultOffset=0`;
    const response = await fetch(url);

    if (!response.ok) {
      throw new Error(`HTTP error! status: ${response.status}`);
    }

    const data = await response.json();
    return data;
  } catch (error) {
    console.error('Error fetching university programmes:', error);
    throw new Error(`Failed to fetch programmes: ${error instanceof Error ? error.message : 'Unknown error'}`);
  }
}

// Function to build carousel HTML with programme data
function buildCarouselHTML(programmesData: any): string {
  const programmes = programmesData.programmes ? programmesData.programmes.slice(0, 5) : [];

  const carouselContent = programmes.map((programme: any) => {
    const card = programme.card.func;
    const title = card.getTitle;
    const summary = card.getSummary;
    const university = card.getUniversityLink.func.getDescription;
    const rating = card.getReviewRating?.func?.getAverageStarRating || 0;
    const logo = card.getLogo?.func?.getSource;
    const cover = card.getCover?.func?.getSource;

    // Use cover if available, otherwise logo, otherwise default image
    const imageUrl = cover || logo || 'https://images.unsplash.com/photo-1517077304055-6e89abbf09b0?q=80&w=220&auto=format&fit=crop';

    return `
      <div class="card">
        <img src="${imageUrl}" alt="${title}" onerror="this.src='https://images.unsplash.com/photo-1517077304055-6e89abbf09b0?q=80&w=220&auto=format&fit=crop'">
        <div class="card-body">
          <div class="title">${title}</div>
          <div class="meta">⭐ ${rating.toFixed(1)} · ${university}</div>
          <div class="desc">${summary.length > 80 ? summary.substring(0, 80) + '...' : summary}</div>
          <div class="btn"><button>Learn more</button></div>
        </div>
      </div>
    `;
  }).join('');

  return `<!DOCTYPE html>
<html>
<head>
  <meta charset="UTF-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <title>University Carousel</title>
  <style>
    * { margin: 0; padding: 0; box-sizing: border-box; }
    body { font-family: -apple-system, sans-serif; background: white; }
    .carousel { position: relative; width: 100%; padding: 20px 0; }
    .scroll { overflow-x: auto; overflow-y: hidden; scrollbar-width: none; scroll-behavior: smooth; }
    .scroll::-webkit-scrollbar { display: none; }
    .content { display: flex; gap: 16px; padding: 0 20px; }
    .card { min-width: 220px; max-width: 220px; }
    .card img { width: 100%; aspect-ratio: 1; border-radius: 16px; object-fit: cover; border: 1px solid rgba(0,0,0,0.05); }
    .card-body { margin-top: 12px; }
    .title { font-size: 16px; font-weight: 500; }
    .meta { font-size: 12px; margin-top: 4px; color: rgba(0,0,0,0.6); }
    .desc { font-size: 14px; margin-top: 8px; color: rgba(0,0,0,0.8); }
    .btn { margin-top: 20px; }
    .btn button { background: #2563eb; color: white; border: none; padding: 8px 16px; border-radius: 20px; font-size: 14px; cursor: pointer; }
    .nav { position: absolute; top: 50%; transform: translateY(-50%); z-index: 10; width: 32px; height: 32px; border-radius: 50%; background: white; border: 1px solid rgba(0,0,0,0.05); box-shadow: 0 4px 6px -1px rgba(0,0,0,0.1); cursor: pointer; display: flex; align-items: center; justify-content: center; }
    .nav.prev { left: 8px; }
    .nav.next { right: 8px; }
  </style>
</head>
<body>
  <div id="university-carousel-root">
    <div class="carousel">
      <div class="scroll" id="carousel">
        <div class="content">
          ${carouselContent}
        </div>
      </div>
      <button class="nav prev" onclick="scroll(-1)">‹</button>
      <button class="nav next" onclick="scroll(1)">›</button>
    </div>
  </div>
  <script>
    function scroll(dir) {
      document.getElementById('carousel').scrollBy({ left: 236 * dir, behavior: 'smooth' });
    }
  </script>
</body>
</html>`;
}

// Function to build list HTML with programme data
function buildListHTML(programmesData: any): string {
  const programmes = programmesData.programmes ? programmesData.programmes.slice(0, 5) : [];
  
  const listContent = programmes.map((programme: any, index: number) => {
    const card = programme.card.func;
    const title = card.getTitle;
    const summary = card.getSummary;
    const university = card.getUniversityLink.func.getDescription;
    const rating = card.getReviewRating?.func?.getAverageStarRating || 0;
    const logo = card.getLogo?.func?.getSource;
    const cover = card.getCover?.func?.getSource;
    
    // Use cover if available, otherwise logo, otherwise default image
    const imageUrl = cover || logo || 'https://images.unsplash.com/photo-1517077304055-6e89abbf09b0?q=80&w=100&auto=format&fit=crop';
    
    return `
      <div class="programme-item">
        <div class="programme-content">
          <div class="programme-main">
            <img src="${imageUrl}" alt="${title}" class="programme-thumb" onerror="this.src='https://images.unsplash.com/photo-1517077304055-6e89abbf09b0?q=80&w=100&auto=format&fit=crop'">
            <div class="programme-rank">${index + 1}</div>
            <div class="programme-info">
              <div class="programme-name">${title}</div>
              <div class="rating">
                <svg class="star" fill="currentColor" viewBox="0 0 20 20">
                  <path d="M9.049 2.927c.3-.921 1.603-.921 1.902 0l1.07 3.292a1 1 0 00.95.69h3.462c.969 0 1.371 1.24.588 1.81l-2.8 2.034a1 1 0 00-.364 1.118l1.07 3.292c.3.921-.755 1.688-1.54 1.118l-2.8-2.034a1 1 0 00-1.175 0l-2.8 2.034c-.784.57-1.838-.197-1.539-1.118l1.07-3.292a1 1 0 00-.364-1.118L2.98 8.72c-.783-.57-.38-1.81.588-1.81h3.461a1 1 0 00.951-.69l1.07-3.292z"/>
                </svg>
                <span>${rating.toFixed(1)}</span>
              </div>
            </div>
          </div>
          <div class="university">${university}</div>
          <svg class="add-btn" fill="none" stroke="currentColor" viewBox="0 0 24 24">
            <circle cx="12" cy="12" r="10"/>
            <path d="M12 8v8m-4-4h8"/>
          </svg>
        </div>
      </div>
    `;
  }).join('');

  return `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <title>University Programmes List</title>
  <style>
    * {
      margin: 0;
      padding: 0;
      box-sizing: border-box;
    }

    body {
      font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', 'Roboto', sans-serif;
      -webkit-font-smoothing: antialiased;
      background: white;
    }

    .container {
      width: 100%;
      color: black;
      padding: 0 16px 8px;
      border: 1px solid rgba(0, 0, 0, 0.1);
      border-radius: 24px;
      overflow: hidden;
      background: white;
      max-width: 600px;
      margin: 0 auto;
    }

    .header {
      display: flex;
      align-items: center;
      gap: 16px;
      border-bottom: 1px solid rgba(0, 0, 0, 0.05);
      padding: 16px 0;
    }

    .icon {
      width: 64px;
      height: 64px;
      border-radius: 12px;
      background: linear-gradient(to bottom right, #2563eb, #9333ea);
      display: flex;
      align-items: center;
      justify-content: center;
      font-size: 24px;
    }

    .header-text h1 {
      font-size: 20px;
      font-weight: 500;
      margin-bottom: 4px;
    }

    .header-text p {
      font-size: 14px;
      color: rgba(0, 0, 0, 0.6);
    }

    .save-btn {
      margin-left: auto;
      background: #2563eb;
      color: white;
      border: none;
      padding: 8px 16px;
      border-radius: 20px;
      font-size: 14px;
      font-weight: 500;
      cursor: pointer;
    }
    
    .programme-list {
      font-size: 14px;
    }
    
    .programme-item {
      padding: 0 12px;
      margin: 0 -8px;
      border-radius: 16px;
    }
    
    .programme-item:hover {
      background: rgba(0, 0, 0, 0.05);
    }
    
    .programme-content {
      display: flex;
      width: 100%;
      align-items: center;
      gap: 8px;
      border-bottom: 1px solid rgba(0, 0, 0, 0.05);
      padding: 12px 0;
    }
    
    .programme-item:last-child .programme-content {
      border-bottom: none;
    }
    
    .programme-main {
      display: flex;
      align-items: center;
      gap: 12px;
      flex: 1;
      min-width: 0;
    }
    
    .programme-thumb {
      width: 44px;
      height: 44px;
      border-radius: 8px;
      object-fit: cover;
      border: 1px solid rgba(0, 0, 0, 0.05);
    }
    
    .programme-rank {
      width: 12px;
      text-align: right;
      font-size: 14px;
      color: rgba(0, 0, 0, 0.4);
    }
    
    .programme-info {
      min-width: 0;
      flex: 1;
    }
    
    .programme-name {
      font-weight: 500;
      font-size: 14px;
      margin-bottom: 4px;
    }
    
    .rating {
      display: flex;
      align-items: center;
      gap: 4px;
      color: rgba(0, 0, 0, 0.7);
      font-size: 14px;
    }
    
    .star {
      width: 12px;
      height: 12px;
      color: black;
    }
    
    .university {
      color: rgba(0, 0, 0, 0.6);
      font-size: 14px;
      text-align: right;
      white-space: nowrap;
      flex: auto;
    }
    
    .add-btn {
      width: 20px;
      height: 20px;
      color: rgba(0, 0, 0, 0.6);
      cursor: pointer;
    }
  </style>
</head>
<body>
  <div id="university-list-root">
    <div class="container">
      <div class="header">
        <div class="icon">🎓</div>
        <div class="header-text">
          <h1>Top University Programmes</h1>
          <p>A ranking of the best academic programmes worldwide</p>
        </div>
        <button class="save-btn">Save List</button>
      </div>
      
      <div class="programme-list">
        ${listContent}
      </div>
    </div>
  </div>
</body>
</html>`;
}

// Load inline HTML templates
const listHtml = readFileSync(join(process.cwd(), "../inline-assets/university-list.html"), "utf-8");
const carouselHtml = readFileSync(join(process.cwd(), "../inline-assets/university-carousel.html"), "utf-8");

type UniversityWidget = {
  id: string;
  title: string;
  templateUri: string;
  invoking: string;
  invoked: string;
  html: string;
  responseText: string;
};

function widgetMeta(widget: UniversityWidget) {
  return {
    "openai/outputTemplate": widget.templateUri,
    "openai/toolInvocation/invoking": widget.invoking,
    "openai/toolInvocation/invoked": widget.invoked,
    "openai/widgetAccessible": true,
    "openai/resultCanProduceWidget": true
  } as const;
}

const widgets: UniversityWidget[] = [
  {
    id: "university-list",
    title: "Show University Programmes List",
    templateUri: "ui://widget/university-list.html",
    invoking: "Compiling programme list",
    invoked: "Served a comprehensive programme list",
    html: listHtml,
    responseText: "Rendered a university programmes list!",
  },
  {
    id: "university-carousel",
    title: "Show University Programmes Carousel",
    templateUri: "ui://widget/university-carousel.html",
    invoking: "Browsing programmes carousel",
    invoked: "Served a fresh programmes carousel",
    html: carouselHtml,
    responseText: "Rendered a university programmes carousel!",
  }
];

const widgetsById = new Map<string, UniversityWidget>();
const widgetsByUri = new Map<string, UniversityWidget>();

widgets.forEach((widget) => {
  widgetsById.set(widget.id, widget);
  widgetsByUri.set(widget.templateUri, widget);
});

const toolInputSchema = {
  type: "object",
  properties: {
    academicField: {
      type: "string",
      description: "Academic field or subject area to filter university programmes."
    }
  },
  required: ["academicField"],
  additionalProperties: false
} as const;

const toolInputParser = z.object({
  academicField: z.string()
});

const tools: Tool[] = widgets.map((widget) => ({
  name: widget.id,
  description: widget.title,
  inputSchema: toolInputSchema,
  title: widget.title,
  _meta: widgetMeta(widget)
}));

const resources: Resource[] = widgets.map((widget) => ({
  uri: widget.templateUri,
  name: widget.title,
  description: `${widget.title} widget markup`,
  mimeType: "text/html+skybridge",
  _meta: widgetMeta(widget)
}));

const resourceTemplates: ResourceTemplate[] = widgets.map((widget) => ({
  uriTemplate: widget.templateUri,
  name: widget.title,
  description: `${widget.title} widget markup`,
  mimeType: "text/html+skybridge",
  _meta: widgetMeta(widget)
}));

function createUniversityServer(): Server {
  const server = new Server(
    {
      name: "university-programmes",
      version: "0.1.0"
    },
    {
      capabilities: {
        resources: {},
        tools: {}
      }
    }
  );

  server.setRequestHandler(ListResourcesRequestSchema, async (_request: ListResourcesRequest) => ({
    resources
  }));

  server.setRequestHandler(ReadResourceRequestSchema, async (request: ReadResourceRequest) => {
    const widget = widgetsByUri.get(request.params.uri);

    if (!widget) {
      throw new Error(`Unknown resource: ${request.params.uri}`);
    }

    return {
      contents: [
        {
          uri: widget.templateUri,
          mimeType: "text/html+skybridge",
          text: widget.html,
          _meta: widgetMeta(widget)
        }
      ]
    };
  });

  server.setRequestHandler(ListResourceTemplatesRequestSchema, async (_request: ListResourceTemplatesRequest) => ({
    resourceTemplates
  }));

  server.setRequestHandler(ListToolsRequestSchema, async (_request: ListToolsRequest) => ({
    tools
  }));

  server.setRequestHandler(CallToolRequestSchema, async (request: CallToolRequest) => {
    const widget = widgetsById.get(request.params.name);

    if (!widget) {
      throw new Error(`Unknown tool: ${request.params.name}`);
    }

    const args = toolInputParser.parse(request.params.arguments ?? {});

    try {
      const programmesData = await fetchUniversityProgrammes(args.academicField);

      let updatedHtml: string;
      if (widget.id === 'university-carousel') {
        updatedHtml = buildCarouselHTML(programmesData);
      } else if (widget.id === 'university-list') {
        updatedHtml = buildListHTML(programmesData);
      } else {
        updatedHtml = widget.html; // fallback to original HTML
      }

      return {
        content: [
          {
            type: "text",
            text: widget.responseText
          },
          {
            type: "resource",
            resource: {
              uri: widget.templateUri,
              mimeType: "text/html+skybridge",
              text: updatedHtml,
            }
          }
        ],
        _meta: widgetMeta(widget)
      };
    } catch (error) {
      return {
        content: [
          {
            type: "text",
            text: `Error fetching programmes for "${args.academicField}": ${error instanceof Error ? error.message : 'Unknown error'}`
          }
        ],
        _meta: widgetMeta(widget)
      };
    }
  });

  return server;
}

type SessionRecord = {
  server: Server;
  transport: SSEServerTransport;
};

const sessions = new Map<string, SessionRecord>();

// Support both legacy (/sse, /messages) and current (/mcp, /mcp/messages) paths.
const primarySsePath = "/sse";
const primaryPostPath = "/messages";
const ssePaths = new Set([primarySsePath, "/mcp"]);
const postPaths = new Set([primaryPostPath, "/mcp/messages", "/sse/messages"]);

async function handleSseRequest(res: ServerResponse) {
  res.setHeader("Access-Control-Allow-Origin", "*");
  const server = createUniversityServer();
  const transport = new SSEServerTransport(primaryPostPath, res);
  const sessionId = transport.sessionId;

  sessions.set(sessionId, { server, transport });

  transport.onclose = async () => {
    sessions.delete(sessionId);
    await server.close();
  };

  transport.onerror = (error) => {
    console.error("SSE transport error", error);
  };

  try {
    await server.connect(transport);
  } catch (error) {
    sessions.delete(sessionId);
    console.error("Failed to start SSE session", error);
    if (!res.headersSent) {
      res.writeHead(500).end("Failed to establish SSE connection");
    }
  }
}

async function handlePostMessage(
  req: IncomingMessage,
  res: ServerResponse,
  url: URL
) {
  res.setHeader("Access-Control-Allow-Origin", "*");
  res.setHeader("Access-Control-Allow-Headers", "content-type");
  const sessionId = url.searchParams.get("sessionId");

  if (!sessionId) {
    res.writeHead(400).end("Missing sessionId query parameter");
    return;
  }

  const session = sessions.get(sessionId);

  if (!session) {
    res.writeHead(404).end("Unknown session");
    return;
  }

  try {
    await session.transport.handlePostMessage(req, res);
  } catch (error) {
    console.error("Failed to process message", error);
    if (!res.headersSent) {
      res.writeHead(500).end("Failed to process message");
    }
  }
}

const portEnv = Number(process.env.PORT ?? 8001);
const port = Number.isFinite(portEnv) ? portEnv : 8001;

const httpServer = createServer(async (req: IncomingMessage, res: ServerResponse) => {
  if (!req.url) {
    res.writeHead(400).end("Missing URL");
    return;
  }

  const url = new URL(req.url, `http://${req.headers.host ?? "localhost"}`);

  if (req.method === "OPTIONS" && (ssePaths.has(url.pathname) || postPaths.has(url.pathname))) {
    res.writeHead(204, {
      "Access-Control-Allow-Origin": "*",
      "Access-Control-Allow-Methods": "GET, POST, OPTIONS",
      "Access-Control-Allow-Headers": "content-type"
    });
    res.end();
    return;
  }

  if (req.method === "GET" && ssePaths.has(url.pathname)) {
    await handleSseRequest(res);
    return;
  }

  if (req.method === "POST" && postPaths.has(url.pathname)) {
    await handlePostMessage(req, res, url);
    return;
  }

  res.writeHead(404).end("Not Found");
});

httpServer.on("clientError", (err: Error, socket) => {
  console.error("HTTP client error", err);
  socket.end("HTTP/1.1 400 Bad Request\r\n\r\n");
});

httpServer.listen(port, () => {
  console.log(`University Programmes MCP server listening on http://localhost:${port}`);
  console.log(`  SSE stream (preferred): GET http://localhost:${port}${primarySsePath}`);
  console.log(`  Message post endpoint (preferred): POST http://localhost:${port}${primaryPostPath}?sessionId=...`);
  console.log(`  Backward-compatible SSE: GET http://localhost:${port}/mcp`);
  console.log(`  Backward-compatible message endpoint: POST http://localhost:${port}/mcp/messages?sessionId=...`);
});
