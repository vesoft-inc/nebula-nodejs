import test from "node:test";
import assert from "node:assert/strict";
import { NebulaClient, NebulaClientBuilder, ResultSet, ScanNodeResultIterator } from "../src";

test("node scan advances each partition cursor and closes completed sessions", async (t) => {
  const builder = NebulaClient.builder("localhost:3820", "root");
  const firstPage =
    'USE `图` CALL cursor_node_scan("图","user",list["id","姓名"],4,"", 1) RETURN *';
  const lastPage =
    'USE `图` CALL cursor_node_scan("图","user",list["id","姓名"],4,"page-2", 1) RETURN *';
  const emptyPart =
    'USE `图` CALL cursor_node_scan("图","user",list["id","姓名"],7,"", 1) RETURN *';
  const firstRequests: string[] = [];
  const secondRequests: string[] = [];
  const closed: number[] = [];
  function session(part: number, requests: string[], cursors: string[]) {
    const fake: Pick<NebulaClient, "execute" | "close"> = {
      async execute(statement) {
        requests.push(statement);
        const cursor = cursors.shift();
        assert.notEqual(cursor, undefined, `unexpected query for partition ${part}`);
        return new ResultSet({
          status: { code: Buffer.from("00000") },
          cursor: Buffer.from(cursor!),
        });
      },
      async close() {
        closed.push(part);
      },
    };
    return fake as NebulaClient;
  }
  const sessions = [session(4, firstRequests, ["page-2", ""]), session(7, secondRequests, [""])];
  t.mock.method(NebulaClientBuilder.prototype, "build", async () => {
    const client = sessions.shift();
    assert.ok(client);
    return client;
  });

  const scan = (await ScanNodeResultIterator.create({
    kind: "node",
    graph: "图",
    label: "user",
    properties: ["id", "姓名"],
    parts: [4, 7],
    batchSize: 1,
    builder,
  })) as ScanNodeResultIterator;
  try {
    assert.equal(scan.hasNext(), true);
    const first = await scan.next();
    assert.deepEqual(first.getPropNames(), ["id", "姓名"]);
    assert.deepEqual(
      first.results.map((page) => page.getExtraInfo().getCursor()),
      ["page-2", ""],
    );
    assert.equal(scan.hasNext(), true);
    assert.deepEqual(closed, [7]);

    const last = await scan.next();
    assert.equal(last.isEmpty(), true);
    assert.equal(scan.hasNext(), false);
    assert.deepEqual(firstRequests, [firstPage, lastPage]);
    assert.deepEqual(secondRequests, [emptyPart]);
    assert.deepEqual(closed, [7, 4]);
    await assert.rejects(scan.next(), /iterator has no more data/);
  } finally {
    await scan.close();
  }
});
