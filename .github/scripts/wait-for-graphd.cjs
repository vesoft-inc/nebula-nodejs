const assert = require("node:assert/strict");
const { setTimeout: delay } = require("node:timers/promises");
const { NebulaClient } = require("../../dist/src");

const {
  NEBULA_TEST_HOST,
  NEBULA_TEST_TLS_HOST,
  NEBULA_TEST_USER,
  NEBULA_TEST_PASSWORD,
  NEBULA_TEST_TLS_CA,
  NEBULA_TEST_TLS_CERT,
  NEBULA_TEST_TLS_KEY,
} = process.env;

async function waitForGraphd(name, address, tls = false) {
  assert.ok(address && NEBULA_TEST_USER && NEBULA_TEST_PASSWORD, `Missing settings for ${name}`);
  const builder = NebulaClient.builder(address, NEBULA_TEST_USER, NEBULA_TEST_PASSWORD)
    .withConnectTimeoutMills(5000)
    .withRequestTimeoutMills(5000);
  if (tls) {
    assert.ok(
      NEBULA_TEST_TLS_CA && NEBULA_TEST_TLS_CERT && NEBULA_TEST_TLS_KEY,
      "Missing mTLS certificates",
    );
    builder
      .withEnableTls(true)
      .withTlsCa(NEBULA_TEST_TLS_CA)
      .withTlsCert(NEBULA_TEST_TLS_CERT, NEBULA_TEST_TLS_KEY);
  }

  const deadline = Date.now() + 120_000;
  while (true) {
    let client;
    try {
      client = await builder.build();
      const result = await client.execute("CALL show_partitions() RETURN *");
      assert.ok(result.isSucceeded(), result.getErrorMessage());
      assert.ok(
        [...result].some((row) => row.get("partition_id").asInt() > 0),
        "No data partitions available",
      );
      console.log(`${name} at ${address} is ready`);
      return;
    } catch (error) {
      console.log(`${name} at ${address} is unavailable: ${error.message}`);
      if (Date.now() >= deadline) throw new Error(`${name} did not become ready`, { cause: error });
    } finally {
      await client?.close();
    }
    await delay(3000);
  }
}

Promise.allSettled([
  waitForGraphd("plain graphd", NEBULA_TEST_HOST),
  waitForGraphd("mTLS graphd", NEBULA_TEST_TLS_HOST, true),
]).then((results) => {
  for (const result of results) {
    if (result.status === "rejected") {
      console.error(result.reason);
      process.exitCode = 1;
    }
  }
});
