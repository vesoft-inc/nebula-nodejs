const { NebulaClient } = require("@vesoft-npm/nebula-nodejs");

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

async function main() {
  const { address, user, password } = loadConfig();
  const client = await NebulaClient.builder(address, user, password)
    .withConnectTimeoutMills(5_000)
    .withRequestTimeoutMills(15_000)
    .build();

  try {
    const result = await client.execute("RETURN 1");
    if (!result.isSucceeded()) {
      throw new Error(`query failed (${result.getErrorCode()}): ${result.getErrorMessage()}`);
    }

    const row = result.next();
    const value = row.get(0).asInt();

    console.log("Columns:", result.getColumnNames());
    console.log("Row count:", result.rowSize().toString());
    console.log("Parsed result:", value);
  } finally {
    await client.close();
  }
}

main().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
