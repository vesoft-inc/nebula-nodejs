"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
const src_1 = require("../src");
const shared_1 = require("./shared");
async function main() {
    const config = (0, shared_1.loadConfig)();
    const parallel = (0, shared_1.readPositiveInt)("NEBULA_PARALLEL", 20);
    const maxClients = (0, shared_1.readPositiveInt)("NEBULA_POOL_SIZE", 10);
    const pool = await src_1.NebulaPool.builder(config.address, config.user, config.password)
        .withMaxClientSize(maxClients)
        .withMinClientSize(1)
        .withConnectTimeoutMills(config.connectTimeoutMs)
        .withRequestTimeoutMills(config.requestTimeoutMs)
        .withBlockWhenExhausted(true)
        .withMaxWaitMills(60_000)
        .build();
    let failed = 0;
    try {
        await Promise.all(Array.from({ length: parallel }, async () => {
            let client;
            try {
                client = await pool.getClient();
                const result = await client.execute(`USE \`${config.graph}\` ` +
                    "MATCH ()-[e:follow]->() RETURN e.followness, e.likeness LIMIT 10");
                if (!result.isSucceeded()) {
                    failed++;
                    console.error(result.getErrorCode(), result.getErrorMessage());
                }
            }
            catch (error) {
                failed++;
                console.error(error);
            }
            finally {
                if (client)
                    await pool.returnClient(client);
            }
        }));
        console.log({
            parallel,
            failed,
            active: pool.getActiveSessions(),
            idle: pool.getIdleSessions(),
            waiters: pool.getWaiters(),
        });
    }
    finally {
        await pool.close();
    }
}
void main().catch((error) => {
    console.error(error);
    process.exitCode = 1;
});
//# sourceMappingURL=pool-concurrency.js.map