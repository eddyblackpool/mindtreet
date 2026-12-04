import test from "node:test";
import assert from "node:assert/strict";
import { sameOrigin } from "../lib/access";

test("browser saves accept the public host when Next uses an internal hostname", () => {
  const request = new Request("http://0.0.0.0:3000/api/map", {
    headers: { host: "localhost:3000", origin: "http://localhost:3000" },
  });
  assert.equal(sameOrigin(request), true);
});

test("save origin checks reject foreign hosts and protocols", () => {
  for (const origin of ["http://evil.example", "https://localhost:3000", "null"]) {
    assert.equal(sameOrigin(new Request("http://0.0.0.0:3000/api/map", {
      headers: { host: "localhost:3000", origin },
    })), false);
  }
});
