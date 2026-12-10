"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
const node_test_1 = __importDefault(require("node:test"));
const strict_1 = __importDefault(require("node:assert/strict"));
const src_1 = require("../src");
const host = process.env.NEBULA_TEST_HOST;
const user = process.env.NEBULA_TEST_USER;
const password = process.env.NEBULA_TEST_PASSWORD;
const enabled = Boolean(host && user && password);
(0, node_test_1.default)("real graphd: auth, execute, 64-bit, list, streaming, and pool", { skip: !enabled }, async () => {
    const client = await src_1.NebulaClient.builder(host, user, password)
        .withConnectTimeoutMills(5000)
        .withRequestTimeoutMills(15000)
        .build();
    try {
        const scalar = await client.execute("RETURN 1 AS n");
        strict_1.default.equal(scalar.isSucceeded(), true);
        strict_1.default.equal(scalar.next().get("n").asInt(), 1);
        const long = await client.execute("RETURN 9223372036854775807 AS n");
        strict_1.default.equal(long.next().get("n").asLong(), 9223372036854775807n);
        const list = await client.execute("RETURN [1,2,3] AS xs");
        strict_1.default.deepEqual(list
            .next()
            .get("xs")
            .asList()
            .map((v) => v.asInt()), [1, 2, 3]);
        const stream = await client.streamingExecute("RETURN 7 AS n");
        const values = [];
        for await (const row of stream)
            values.push(row.get("n").asInt());
        strict_1.default.deepEqual(values, [7]);
        strict_1.default.equal(stream.isSucceeded(), true);
    }
    finally {
        await client.close();
    }
    const pool = await src_1.NebulaPool.builder(host, user, password)
        .withMinClientSize(1)
        .withMaxClientSize(2)
        .withBlockWhenExhausted(true)
        .withMaxWaitMills(60_000)
        .withConnectTimeoutMills(5000)
        .withRequestTimeoutMills(15000)
        .build();
    try {
        const values = await Promise.all(Array.from({ length: 4 }, async (_, index) => {
            const pooled = await pool.getClient();
            try {
                return (await pooled.execute(`RETURN ${index} AS n`)).next().get("n").asInt();
            }
            finally {
                await pool.returnClient(pooled);
            }
        }));
        strict_1.default.deepEqual(values, [0, 1, 2, 3]);
        strict_1.default.equal(pool.getActiveSessions(), 0);
        strict_1.default.ok(pool.getIdleSessions() <= 2);
    }
    finally {
        await pool.close();
    }
});
//# sourceMappingURL=integration.test.js.map