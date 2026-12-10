import { formatValue, loadConfig, readPositiveInt, createClient } from "./shared";

async function main(): Promise<void> {
  const config = loadConfig();
  const rowCount = readPositiveInt("NEBULA_STREAM_ROWS", 50_000);
  const client = await createClient(config);

  try {
    const query = `/*+ SET_VAR(exec_batch_size=10000) */ FOR i IN range(0,${rowCount - 1}) RETURN i AS x`;
    const startedAt = Date.now();
    const result = await client.streamingExecute(query);
    let received = 0;

    try {
      console.log(`columns: ${(await result.getColumnNames()).join(", ")}`);
      for await (const row of result) {
        if (received < 5) console.log(formatValue(row.get("x")));
        received++;
      }
      if (!result.isSucceeded()) throw result.getError() ?? new Error(result.getErrorMessage());
    } finally {
      if (!result.isDone()) result.close();
    }

    console.log(`received ${received} rows in ${Date.now() - startedAt} ms`);
  } finally {
    await client.close();
  }
}

void main().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
