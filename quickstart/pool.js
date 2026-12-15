const { NebulaPool, gqlEscape } = require("@vesoft-npm/nebula-nodejs");
const { loadConfig, ensureSucceeded } = require("./shared");

async function queryPlayer(pool, graph, id) {
  const client = await pool.getClient();
  try {
    const result = await client.execute(`
      USE \`${gqlEscape(graph)}\`
      MATCH (p:player) WHERE p.id = ${id}
      RETURN p.name AS name, p.score AS score
    `);
    ensureSucceeded(result, `Query player ${id}`);
    if (!result.hasNext()) {
      throw new Error(
        `Player ${id} was not found in ${graph}. Run npm start to load the sample data.`,
      );
    }

    const row = result.next();
    return { id, name: row.get("name").asString(), score: row.get("score").getValue() };
  } finally {
    await pool.returnClient(client);
  }
}

async function main() {
  const { address, user, password } = loadConfig();
  const graph = process.env.NEBULA_GRAPH ?? "quickstart_nba";
  const pool = await NebulaPool.builder(address, user, password)
    .withMinClientSize(1)
    .withMaxClientSize(2)
    .withBlockWhenExhausted(true)
    .withMaxWaitMills(10_000)
    .withConnectTimeoutMills(5_000)
    .withRequestTimeoutMills(15_000)
    .build();

  try {
    // Wait for every query to return its client, even if another query fails.
    const results = await Promise.allSettled([1, 2, 3].map((id) => queryPlayer(pool, graph, id)));
    const players = results.map((result) => {
      if (result.status === "rejected") throw result.reason;
      return result.value;
    });
    console.table(players);
    console.log("Pool sessions:", {
      active: pool.getActiveSessions(),
      idle: pool.getIdleSessions(),
    });
  } finally {
    await pool.close();
  }
}

main().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
