import test from "node:test";
import assert from "node:assert/strict";
import { NebulaClient, NebulaPool } from "../src";

const host = process.env.NEBULA_TEST_HOST;
const user = process.env.NEBULA_TEST_USER;
const password = process.env.NEBULA_TEST_PASSWORD;
const enabled = Boolean(host && user && password);

test(
  "real graphd: auth, execute, 64-bit, list, streaming, and pool",
  { skip: !enabled },
  async () => {
    const client = await NebulaClient.builder(host!, user!, password!)
      .withConnectTimeoutMills(5000)
      .withRequestTimeoutMills(15000)
      .build();
    try {
      const scalar = await client.execute("RETURN 1 AS n");
      assert.equal(scalar.isSucceeded(), true);
      assert.equal(scalar.next().get("n").asInt(), 1);

      const long = await client.execute("RETURN 9223372036854775807 AS n");
      assert.equal(long.next().get("n").asLong(), 9223372036854775807n);

      const list = await client.execute("RETURN [1,2,3] AS xs");
      assert.deepEqual(
        list
          .next()
          .get("xs")
          .asList()
          .map((v) => v.asInt()),
        [1, 2, 3],
      );

      const stream = await client.streamingExecute("RETURN 7 AS n");
      const values: number[] = [];
      for await (const row of stream) values.push(row.get("n").asInt());
      assert.deepEqual(values, [7]);
      assert.equal(stream.isSucceeded(), true);
    } finally {
      await client.close();
    }

    const pool = await NebulaPool.builder(host!, user!, password!)
      .withMinClientSize(1)
      .withMaxClientSize(2)
      .withBlockWhenExhausted(true)
      .withMaxWaitMills(60_000)
      .withConnectTimeoutMills(5000)
      .withRequestTimeoutMills(15000)
      .build();
    try {
      const values = await Promise.all(
        Array.from({ length: 4 }, async (_, index) => {
          const pooled = await pool.getClient();
          try {
            return (await pooled.execute(`RETURN ${index} AS n`)).next().get("n").asInt();
          } finally {
            await pool.returnClient(pooled);
          }
        }),
      );
      assert.deepEqual(values, [0, 1, 2, 3]);
      assert.equal(pool.getActiveSessions(), 0);
      assert.ok(pool.getIdleSessions() <= 2);
    } finally {
      await pool.close();
    }
  },
);
