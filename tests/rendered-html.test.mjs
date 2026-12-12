import assert from "node:assert/strict";
import test from "node:test";

// The application no longer uses the starter's development-preview metadata.
for (const route of ["/", "/app"]) test(`renders the current public application at ${route}`, async () => {
  const workerUrl = new URL("../dist/server/index.js", import.meta.url);
  workerUrl.searchParams.set("test", `${process.pid}-${Date.now()}`);
  const { default: worker } = await import(workerUrl.href);

  const response = await worker.fetch(
    new Request(`http://localhost${route}`, {
      headers: { accept: "text/html" },
    }),
    {
      ASSETS: {
        fetch: async () => new Response("Not found", { status: 404 }),
      },
    },
    {
      waitUntil() {},
      passThroughOnException() {},
    },
  );

  assert.equal(response.status, 200);
  assert.match(
    response.headers.get("content-type") ?? "",
    /^text\/html\b/i,
  );
  const html = await response.text();
  assert.match(html, /<html lang="es"/);
  assert.match(html, /Cliente · Reservar/);
  assert.match(html, /Barbero/);
  assert.doesNotMatch(html, /Acceso administrativo|Acceso del barbero|Administración/);
  assert.match(html, /Ingeniero Owenn Chavarria/);
  assert.match(html, /2\.0\.0/);
  assert.match(html, /manifest\.webmanifest/);
  assert.doesNotMatch(html, /Accesos y comisiones|Ventas recientes/);
});
