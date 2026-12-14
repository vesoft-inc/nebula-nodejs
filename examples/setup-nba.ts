import { createClient, ensureSucceeded, loadConfig, sleep } from "./shared";

// This example changes server state. It mirrors GraphClientExample.java and is idempotent.
async function main(): Promise<void> {
  const config = loadConfig();
  const client = await createClient(config);

  const createGraphType = `
CREATE GRAPH TYPE IF NOT EXISTS graph_type_nba AS {
  NODE TYPE node_type_player (
    LABEL player {
      id INT PRIMARY KEY,
      name STRING,
      score FLOAT,
      gender BOOL,
      rate DOUBLE
    }
  ),
  EDGE TYPE edge_type_follow(node_type_player)-[
    LABEL follow {followness INT, likeness FLOAT64}
  ]->(node_type_player)
}`;

  const createGraph = `CREATE GRAPH IF NOT EXISTS \`${config.graph}\` graph_type_nba`;

  const insertNodes = `
TABLE t{id,name,score,gender,rate} =
  (1,"Tim",87.0,true,7.32),
  (2,"Jerry",95.0,false,4.01),
  (3,"Kyle",100,true,9.99)
USE \`${config.graph}\`
FOR r IN t
INSERT OR IGNORE(
  @node_type_player{id:r.id,name:r.name,score:r.score,gender:r.gender,rate:r.rate}
)`;

  const insertEdges = `
TABLE t{id1,id2,followness,likeness} =
  (1,2,90,66.8),
  (2,3,100,93.35)
USE \`${config.graph}\`
FOR r IN t
OPTIONAL MATCH(src_node) WHERE src_node.id=r.id1
OPTIONAL MATCH(dst_node) WHERE dst_node.id=r.id2
INSERT OR IGNORE (src_node)-[
  @edge_type_follow{followness:r.followness,likeness:r.likeness}
]->(dst_node)`;

  try {
    ensureSucceeded(await client.execute(createGraphType), createGraphType);
    console.log("graph type is ready");

    // DDL propagation is asynchronous on some deployments.
    await sleep(5_000);
    ensureSucceeded(await client.execute(createGraph), createGraph);
    console.log(`graph ${config.graph} is ready`);

    await sleep(5_000);
    ensureSucceeded(await client.execute(insertNodes), insertNodes);
    ensureSucceeded(await client.execute(insertEdges), insertEdges);
    console.log("sample nodes and edges are ready");
  } finally {
    await client.close();
  }
}

void main().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
