import test from "node:test";
import assert from "node:assert/strict";
import { readPushRpcResponse } from "../lib/push-rpc.ts";

test("saving or removing a subscription accepts successful empty RPC responses", async () => {
  for (const status of [200, 201, 204]) {
    assert.equal(await readPushRpcResponse(new Response(null, {status})), null);
  }
  assert.equal(await readPushRpcResponse(new Response(" \n ")), null);
});

test("subscription status false stays false and the public key remains a string", async () => {
  for (const value of [false, true, null, "public-vapid-key"]) {
    assert.equal(await readPushRpcResponse(new Response(JSON.stringify(value))), value);
  }
});

test("an error without JSON cannot be mistaken for successful enrollment", async () => {
  await assert.rejects(readPushRpcResponse(new Response(null, {status: 403})), /autorizar/);
  await assert.rejects(readPushRpcResponse(new Response("<html>Error</html>", {status: 503})), /actualizar/);
});

test("malformed nonempty replies produce a readable error instead of a raw JSON exception", async () => {
  await assert.rejects(readPushRpcResponse(new Response('{"truncated":')), error => {
    assert.equal(error instanceof SyntaxError, false);
    assert.match(error.message, /respuesta de notificaciones/);
    assert.doesNotMatch(error.message, /Unexpected end|JSON input/);
    return true;
  });
});
