"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
const shared_1 = require("./shared");
async function main() {
    const config = (0, shared_1.loadConfig)();
    const nodeType = process.env.NEBULA_NODE_TYPE ?? "node_type_player";
    const edgeType = process.env.NEBULA_EDGE_TYPE ?? "edge_type_follow";
    const client = await (0, shared_1.createClient)(config);
    try {
        const nodes = await client.scanNode(config.graph, nodeType, { batchSize: 1_000 });
        let printedNodeColumns = false;
        while (nodes.hasNext()) {
            const batch = await nodes.next();
            if (!printedNodeColumns) {
                console.log(`node properties: ${batch.getPropNames().join(", ")}`);
                printedNodeColumns = true;
            }
            for (const row of batch.getTableRows()) {
                console.log(row.getValues().map(shared_1.formatValue));
            }
        }
        const edges = await client.scanEdge(config.graph, edgeType, { batchSize: 1_000 });
        let printedEdgeColumns = false;
        while (edges.hasNext()) {
            const batch = await edges.next();
            if (!printedEdgeColumns) {
                console.log(`edge properties: ${batch.getPropNames().join(", ")}`);
                printedEdgeColumns = true;
            }
            for (const row of batch.getTableRows()) {
                console.log(row.getValues().map(shared_1.formatValue));
            }
        }
    }
    finally {
        await client.close();
    }
}
void main().catch((error) => {
    console.error(error);
    process.exitCode = 1;
});
//# sourceMappingURL=scan.js.map