const http = require("node:http");
const fs = require("node:fs");
const path = require("node:path");
const base = path.resolve(__dirname, "../dist-web");
const types = {
  ".js": "text/javascript",
  ".html": "text/html",
  ".css": "text/css",
  ".png": "image/png",
  ".svg": "image/svg+xml",
  ".ttf": "font/ttf",
  ".json": "application/json",
};
const server = http.createServer((req, res) => {
  if (req.url === "/favicon.ico") {
    res.writeHead(204);
    res.end();
    return;
  }
  const pathname = new URL(req.url, "http://localhost").pathname;
  const file = path.resolve(
    base,
    "." + (pathname === "/" ? "/index.html" : pathname),
  );
  if (
    !file.startsWith(base + path.sep) ||
    !fs.existsSync(file) ||
    !fs.statSync(file).isFile()
  ) {
    res.writeHead(404);
    res.end();
    return;
  }
  res.setHeader(
    "Content-Type",
    types[path.extname(file)] || "application/octet-stream",
  );
  fs.createReadStream(file).pipe(res);
});
if (require.main === module)
  server.listen(8091, "127.0.0.1", () =>
    console.log("Pace preview at http://127.0.0.1:8091"),
  );
module.exports = server;
