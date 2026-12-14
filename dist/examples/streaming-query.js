"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
const shared_1 = require("./shared");
async function main() {
    const config = (0, shared_1.loadConfig)();
    const rowCount = (0, shared_1.readPositiveInt)("NEBULA_STREAM_ROWS", 50_000);
    const client = await (0, shared_1.createClient)(config);
    try {
        const query = `/*+ SET_VAR(exec_batch_size=10000) */ FOR i IN range(0,${rowCount - 1}) RETURN i AS x`;
        const startedAt = Date.now();
        const result = await client.streamingExecute(query);
        let received = 0;
        try {
            console.log(`columns: ${(await result.getColumnNames()).join(", ")}`);
            for await (const row of result) {
                if (received < 5)
                    console.log((0, shared_1.formatValue)(row.get("x")));
                received++;
            }
            if (!result.isSucceeded())
                throw result.getError() ?? new Error(result.getErrorMessage());
        }
        finally {
            if (!result.isDone())
                result.close();
        }
        console.log(`received ${received} rows in ${Date.now() - startedAt} ms`);
    }
    finally {
        await client.close();
    }
}
void main().catch((error) => {
    console.error(error);
    process.exitCode = 1;
});
//# sourceMappingURL=streaming-query.js.map