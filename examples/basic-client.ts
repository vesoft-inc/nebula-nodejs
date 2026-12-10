import { createClient, loadConfig, printResult } from "./shared";

async function main(): Promise<void> {
  const config = loadConfig();
  const client = await createClient(config);

  try {
    console.log(`connected to ${client.getHost()}, server version ${client.getVersion()}`);

    const nodes = await client.execute(
      `USE \`${config.graph}\` ` +
        "MATCH (v:player) RETURN v.id, v.name, v.score, v.gender, v.rate LIMIT 10",
    );
    printResult(nodes);

    const edges = await client.execute(
      `USE \`${config.graph}\` ` +
        "MATCH ()-[e:follow]->() RETURN e.followness, e.likeness LIMIT 10",
    );
    printResult(edges);
  } finally {
    await client.close();
  }
}

void main().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
