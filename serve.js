const http = require("node:http");
const fs = require("node:fs");
const path = require("node:path");

const root = __dirname;
const port = Number(process.env.PORT) || 4173;
const rustBackendUrl = process.env.RUST_BACKEND_URL || "http://127.0.0.1:4174";
const apiCacheTtlMs = 60 * 60 * 1000;
const apiCacheTtlSeconds = apiCacheTtlMs / 1000;
const apiEndpoints = new Map([
  ["/api/items", "https://api.wynncraft.com/v3/item/database?fullResult"],
  ["/api/recipes", "https://api.wynncraft.com/v3/item/recipe/database?full_result"],
  ["/api/ingredients", "https://cdn.wynn.tools/data/latest/ingredients.json"],
]);
const apiResponseCache = new Map();
const apiRequestsInFlight = new Map();
const contentTypes = {
  ".html": "text/html; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".js": "text/javascript; charset=utf-8",
};

async function proxyToRustBackend(request, response) {
  const chunks = [];
  for await (const chunk of request) chunks.push(chunk);
  const body = chunks.length ? Buffer.concat(chunks) : undefined;
  const upstreamUrl = new URL(request.url, rustBackendUrl);
  const headers = { Accept: "application/json" };
  if (request.headers["content-type"]) {
    headers["Content-Type"] = request.headers["content-type"];
  }

  const upstream = await fetch(upstreamUrl, {
    method: request.method,
    headers,
    body,
    signal: AbortSignal.timeout(120000),
  });
  const content = Buffer.from(await upstream.arrayBuffer());
  response.writeHead(upstream.status, {
    "Content-Type": upstream.headers.get("content-type") || "application/json; charset=utf-8",
    "Cache-Control": "no-store",
    "X-Content-Type-Options": "nosniff",
  });
  response.end(content);
}

function getApiResponse(pathname, apiUrl) {
  const cached = apiResponseCache.get(pathname);
  if (cached && cached.expiresAt > Date.now()) {
    return Promise.resolve({ ...cached, cacheStatus: "HIT" });
  }

  const inFlight = apiRequestsInFlight.get(pathname);
  if (inFlight) return inFlight;

  const request = fetch(apiUrl, {
    headers: { Accept: "application/json" },
    signal: AbortSignal.timeout(30000),
  })
    .then(async (upstream) => {
      const content = Buffer.from(await upstream.arrayBuffer());
      const result = {
        status: upstream.status,
        content,
        cacheStatus: "MISS",
      };
      if (upstream.ok) {
        apiResponseCache.set(pathname, {
          ...result,
          expiresAt: Date.now() + apiCacheTtlMs,
        });
      }
      return result;
    })
    .finally(() => apiRequestsInFlight.delete(pathname));
  apiRequestsInFlight.set(pathname, request);
  return request;
}

const server = http.createServer(async (request, response) => {
  let pathname;
  try {
    pathname = decodeURIComponent(new URL(request.url, "http://localhost").pathname);
  } catch {
    response.writeHead(400).end("Bad request");
    return;
  }

  const apiUrl = apiEndpoints.get(pathname);
  if (pathname.startsWith("/api/optimizer/")) {
    try {
      await proxyToRustBackend(request, response);
    } catch (error) {
      const message = error.name === "TimeoutError"
        ? "The Rust optimizer request timed out."
        : "Could not connect to the Rust optimizer.";
      console.error(message, error);
      response.writeHead(error.name === "TimeoutError" ? 504 : 502, {
        "Content-Type": "application/json; charset=utf-8",
        "X-Content-Type-Options": "nosniff",
      });
      response.end(JSON.stringify({ error: message }));
    }
    return;
  }

  if (apiUrl) {
    if (request.method !== "GET") {
      response.writeHead(405, { Allow: "GET" }).end("Method not allowed");
      return;
    }

    try {
      const result = await getApiResponse(pathname, apiUrl);
      response.writeHead(result.status, {
        "Content-Type": "application/json; charset=utf-8",
        "Cache-Control": result.status >= 200 && result.status < 300
          ? `public, max-age=${apiCacheTtlSeconds}`
          : "no-store",
        "X-Data-Cache": result.cacheStatus,
        "X-Content-Type-Options": "nosniff",
      });
      response.end(result.content);
    } catch (error) {
      const message = error.name === "TimeoutError"
        ? "The Wynncraft API request timed out."
        : "Could not connect to the Wynncraft API.";
      console.error(message, error);
      response.writeHead(error.name === "TimeoutError" ? 504 : 502, {
        "Content-Type": "application/json; charset=utf-8",
        "X-Content-Type-Options": "nosniff",
      });
      response.end(JSON.stringify({ error: message }));
    }
    return;
  }

  const requestedPath = pathname === "/" ? "/index.html" : pathname;
  const filePath = path.resolve(root, `.${requestedPath}`);
  if (!filePath.startsWith(`${root}${path.sep}`)) {
    response.writeHead(403).end("Forbidden");
    return;
  }

  fs.readFile(filePath, (error, content) => {
    if (error) {
      response.writeHead(error.code === "ENOENT" ? 404 : 500).end("File unavailable");
      return;
    }

    response.writeHead(200, {
      "Content-Type": contentTypes[path.extname(filePath)] || "application/octet-stream",
      "X-Content-Type-Options": "nosniff",
    });
    response.end(content);
  });
});

server.listen(port, process.env.HOST || "127.0.0.1", () => {
  console.log(`Wynncraft Atlas is running at http://127.0.0.1:${port}`);
});
