import { createClient, formatValue, loadConfig } from "./shared";

async function main(): Promise<void> {
  const config = loadConfig();
  const nodeType = process.env.NEBULA_NODE_TYPE ?? "node_type_player";
  const edgeType = process.env.NEBULA_EDGE_TYPE ?? "edge_type_follow";
  const client = await createClient(config);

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
        console.log(row.getValues().map(formatValue));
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
        console.log(row.getValues().map(formatValue));
      }
    }
  } finally {
    await client.close();
  }
}

void main().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
