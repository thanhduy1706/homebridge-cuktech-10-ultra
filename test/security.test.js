"use strict";
const { test } = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const { Client } = require("../lib/client");
const { Model } = require("../lib/model");
test("token file permission validation, rotation and missing credentials fail closed", () => {
  const dir = fs.mkdtempSync(path.join(__dirname, "private-test-"));
  const file = path.join(dir, "bearer");
  try {
    fs.writeFileSync(file, "synthetic-token-one", { mode: 0o600 });
    const c = new Client(
      { url: "http://127.0.0.1", tokenFile: file },
      new Model(),
    );
    assert.equal(c.token(), "synthetic-token-one");
    fs.writeFileSync(file, "synthetic-token-two");
    assert.equal(c.token(), "synthetic-token-two");
    fs.chmodSync(file, 0o644);
    assert.throws(() => c.token(), /restricted/);
    const missing = new Client(
      { url: "http://127.0.0.1", tokenEnv: "CUKTECH_NONEXISTENT_TEST_ENV" },
      new Model(),
    );
    assert.throws(() => missing.token(), /credential unavailable/);
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});
test("HTTP remote opt-in and secret-bearing URL rejection", () => {
  for (const url of [
    "http://192.0.2.4",
    "ftp://localhost",
    "http://user:***@localhost",
    "https://example.invalid/?token=synthetic-token",
    "https://example.invalid/#synthetic-token",
  ])
    assert.throws(() => new Client({ url }, new Model()));
  assert.doesNotThrow(
    () =>
      new Client(
        { url: "http://192.0.2.4", allowInsecureHttp: true },
        new Model(),
      ),
  );
});