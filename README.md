# NebulaGraph Node.js SDK for NebulaGraph 5

## ENV

- Node.js 18+
- NebulaGraph 5.x

```bash
npm install
npm run build
```

## Using Client

```ts
import { NebulaClient } from "@vesoft-npm/nebula-nodejs";

const client = await NebulaClient.builder("127.0.0.1:9669,127.0.0.2:9669", "root", "nebula")
  .withConnectTimeoutMills(5000)
  .withRequestTimeoutMills(30000)
  .build();

try {
  const result = await client.execute("USE nba MATCH (v:player) RETURN v.id, v.name");
  if (!result.isSucceeded()) {
    throw new Error(`${result.getErrorCode()}: ${result.getErrorMessage()}`);
  }
  for (const row of result) {
    console.log(row.get("v.id").getValue(), row.get("v.name").asString());
  }
} finally {
  await client.close();
}
```

## Using NebulaPool

```ts
import { NebulaPool } from "@vesoft-npm/nebula-nodejs";

const pool = await NebulaPool.builder("127.0.0.1:9669", "root", "password")
  .withMaxClientSize(10)
  .withMinClientSize(1)
  .withConnectTimeoutMills(5000)
  .withRequestTimeoutMills(30000)
  .withBlockWhenExhausted(true)
  .withMaxWaitMills(60000)
  .withGraph("nba")
  .build();

const client = await pool.getClient();
try {
  const result = await client.execute("MATCH (v) RETURN v LIMIT 10");
  console.log(result.rowSize());
} finally {
  await pool.returnClient(client);
  await pool.close();
}
```

## Streaming query

```ts
const stream = await client.streamingExecute("MATCH (v) RETURN v");
try {
  for await (const row of stream) {
    console.log(row.get(0).getValue());
  }
  if (!stream.isSucceeded()) throw stream.getError();
} finally {
  if (!stream.isDone()) stream.close();
}
```

Only one unconsumed streaming result is allowed per client at a time; the next statement can be executed only after the stream is fully read or close() is called, and the client must not be returned to the connection pool while the stream is still open.

## Using scan

```ts
const nodes = await client.scanNode("nba", "player", {
  properties: ["name", "age"],
  batchSize: 1000,
  // parts: [1, 2],
  // schema: "public",
});

while (nodes.hasNext()) {
  const batch = await nodes.next();
  for (const row of batch.getTableRows()) console.log(row.getValues());
}
```

## TLS / mTLS

```ts
const client = await NebulaClient.builder("graph.example.com:9669", "root", "password")
  .withEnableTls(true)
  .withTlsCa("/path/to/ca.pem")
  .withTlsCert("/path/to/client.cert", "/path/to/client-private.key") //  mTLS
  .build();
```

## How to test

```bash
npm test
```

Unit tests directly construct NebulaGraph 5.x vector batch protocol data to verify decoding and the public API. Integration tests against a real cluster require a valid graphd address and account.

The real-cluster integration tests read credentials from environment variables and never write passwords to files.

```bash
export NEBULA_TEST_HOST="127.0.0.1:9669"
export NEBULA_TEST_USER="root"
export NEBULA_TEST_PASSWORD="your-password"
npm run test:integration
```

## Publish a snapshot

Set a new snapshot version and publish it under the npm `snapshot` tag.

```bash
npm version 5.4.1-snapshot.1 --no-git-tag-version
npm run deploy-snapshot
```

The script runs the unit tests and previews the package contents before publishing.
To run those checks locally, use `npm run deploy-snapshot -- --dry-run`.
Install the latest snapshot with `npm install @vesoft-npm/nebula-nodejs@snapshot`.

## Publish a release

Set the release version with `npm version 5.4.0 --no-git-tag-version` if needed, then run
`npm run deploy-release`. The script accepts stable versions such as `5.4.0`, runs the
unit tests, previews the package, and publishes it under the npm `latest` tag.
To test and preview the package locally, use `npm run deploy-release -- --dry-run`.
