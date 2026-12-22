import assert from "node:assert/strict";
import test, { before, after } from "node:test";
import { readFile } from "node:fs/promises";
import { fileURLToPath } from "node:url";
import { createTestHarness } from "wrangler";

const { version } = JSON.parse(await readFile(new URL("../package.json", import.meta.url), "utf8"));
const server = createTestHarness({
  root: fileURLToPath(new URL("..", import.meta.url)),
  workers: [{ configPath: "dist/server/wrangler.json" }],
});
before(() => server.listen());
after(() => server.close());

// The application no longer uses the starter's development-preview metadata.
for (const route of ["/", "/app"]) test(`renders the current public application at ${route}`, async () => {
  const response = await server.fetch(route, { headers: { accept: "text/html" } });

  assert.equal(response.status, 200);
  assert.match(
    response.headers.get("content-type") ?? "",
    /^text\/html\b/i,
  );
  const html = await response.text();
  assert.match(html, /<html lang="es"/);
  assert.match(html, /Cliente · Reservar/);
  assert.match(html, /Barbero/);
  assert.doesNotMatch(html, /Acceso del barbero|Panel privado|Verificando acceso/);
  assert.match(html, /Ingeniero Owenn Chavarria/);
  assert.ok(html.includes(version));
  assert.match(html, /manifest\.webmanifest/);
  assert.doesNotMatch(html, /Accesos y comisiones|Ventas recientes/);
});
