const { setTimeout: delay } = require("node:timers/promises");
const { NebulaClient, gqlEscape } = require("@vesoft-npm/nebula-nodejs");

const graph = process.env.NEBULA_GRAPH ?? "quickstart_nba";
const graphName = `\`${gqlEscape(graph)}\``;
const graphType = `\`${gqlEscape(`${graph}_type`)}\``;

function loadConfig() {
  const password = process.env.NEBULA_PASSWORD;
  if (!password) {
    throw new Error("Please set the NEBULA_PASSWORD environment variable");
  }

  return {
    address: process.env.NEBULA_ADDRESS ?? "127.0.0.1:9669",
    user: process.env.NEBULA_USER ?? "root",
    password,
  };
}

function ensureSucceeded(result, operation) {
  if (!result.isSucceeded()) {
    throw new Error(`${operation} failed (${result.getErrorCode()}): ${result.getErrorMessage()}`);
  }
}

async function execute(client, operation, statement) {
  const result = await client.execute(statement);
  ensureSucceeded(result, operation);
  return result;
}

async function createGraphType(client) {
  await execute(
    client,
    "Create graph type",
    `
    CREATE GRAPH TYPE IF NOT EXISTS ${graphType} AS {
      NODE TYPE node_type_player (
        LABEL player {id INT PRIMARY KEY, name STRING, score FLOAT, gender BOOL, rate DOUBLE}
      ),
      EDGE TYPE edge_type_follow(node_type_player)-[
        LABEL follow {followness INT, likeness FLOAT64}
      ]->(node_type_player)
    }
  `,
  );
  console.log(`Graph type ready: ${graphType}`);
}

async function createGraph(client) {
  await execute(
    client,
    "Create graph",
    `CREATE GRAPH IF NOT EXISTS ${graphName} TYPED ${graphType}`,
  );
  console.log(`Graph ready: ${graphName}`);
}

async function insertData(client) {
  await execute(
    client,
    "Insert players",
    `
    TABLE players{id,name,score,gender,rate} =
      (1,"Tim",87.0,true,7.32),
      (2,"Jerry",95.0,false,4.01),
      (3,"Kyle",100.0,true,9.99)
    USE ${graphName}
    FOR r IN players
    INSERT OR IGNORE (
      @node_type_player{id:r.id,name:r.name,score:r.score,gender:r.gender,rate:r.rate}
    )
  `,
  );
  await execute(
    client,
    "Insert follows",
    `
    TABLE follows{srcId,dstId,followness,likeness} = (1,2,90,66.8),(2,3,100,93.35)
    USE ${graphName}
    FOR r IN follows
    MATCH (src@node_type_player) WHERE src.id = r.srcId
    MATCH (dst@node_type_player) WHERE dst.id = r.dstId
    INSERT OR IGNORE (src)-[
      @edge_type_follow{followness:r.followness,likeness:r.likeness}
    ]->(dst)
  `,
  );
  console.log("Sample players and follows inserted");
}

async function query(client) {
  const players = await execute(
    client,
    "Query players",
    `
    USE ${graphName}
    MATCH (p:player)
    RETURN p.id AS id, p.name AS name, p.score AS score, p.gender AS gender, p.rate AS rate
    ORDER BY id
  `,
  );
  const follows = await execute(
    client,
    "Query follows",
    `
    USE ${graphName}
    MATCH (src:player)-[e:follow]->(dst:player)
    RETURN src.name AS src, dst.name AS dst, e.followness AS followness, e.likeness AS likeness
    ORDER BY src, dst
  `,
  );
  for (const [label, result] of [
    ["Players", players],
    ["Follows", follows],
  ]) {
    console.log(`\n${label} (${result.rowSize()} rows)`);
    console.log(result.getColumnNames().join("\t"));
    for (const row of result) console.log(row.values().map(String).join("\t"));
  }
}

async function streamingQuery(client) {
  const result = await client.streamingExecute(
    "/*+ SET_VAR(exec_batch_size=10) */ FOR i IN range(0,24) RETURN i AS x",
  );
  try {
    console.log(`\nStreaming query: ${(await result.getColumnNames()).join(", ")}`);
    let count = 0;
    for await (const row of result) {
      if (count < 5) console.log(row.get("x").toString());
      count++;
    }
    ensureSucceeded(result, "Streaming query");
    console.log(`Received ${count} rows (printed first 5)`);
  } finally {
    if (!result.isDone()) result.close();
  }
}

async function printScan(label, iterator) {
  let count = 0;
  try {
    console.log(`\n${label}`);
    while (iterator.hasNext()) {
      const batch = await iterator.next();
      if (batch.isEmpty()) continue;
      if (count === 0) console.log(`Properties: ${batch.getPropNames().join(", ")}`);
      for (const row of batch.getTableRows()) {
        console.log(row.getValues().map(String).join("\t"));
        count++;
      }
    }
    console.log(`Scanned ${count} rows`);
  } finally {
    await iterator.close();
  }
}

async function scanNode(client) {
  await printScan("Node scan", await client.scanNode(graph, "node_type_player", { batchSize: 2 }));
}

async function scanEdge(client) {
  await printScan("Edge scan", await client.scanEdge(graph, "edge_type_follow", { batchSize: 2 }));
}

async function main() {
  const { address, user, password } = loadConfig();
  const client = await NebulaClient.builder(address, user, password)
    .withConnectTimeoutMills(5_000)
    .withRequestTimeoutMills(15_000)
    .build();

  try {
    await createGraphType(client);
    // Give graph metadata time to propagate before the next statement.
    await delay(5_000);
    await createGraph(client);
    await delay(5_000);
    await insertData(client);
    await query(client);
    await streamingQuery(client);
    await scanNode(client);
    await scanEdge(client);
  } finally {
    await client.close();
  }
}

main().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
