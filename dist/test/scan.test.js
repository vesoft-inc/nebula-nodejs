"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
const node_test_1 = __importDefault(require("node:test"));
const strict_1 = __importDefault(require("node:assert/strict"));
const src_1 = require("../src");
(0, node_test_1.default)("node scan advances each partition cursor and closes completed sessions", async (t) => {
    const builder = src_1.NebulaClient.builder("localhost:3820", "root");
    const firstPage = 'USE `图` CALL cursor_node_scan("图","user",list["id","姓名"],4,"", 1) RETURN *';
    const lastPage = 'USE `图` CALL cursor_node_scan("图","user",list["id","姓名"],4,"page-2", 1) RETURN *';
    const emptyPart = 'USE `图` CALL cursor_node_scan("图","user",list["id","姓名"],7,"", 1) RETURN *';
    const firstRequests = [];
    const secondRequests = [];
    const closed = [];
    function session(part, requests, cursors) {
        const fake = {
            async execute(statement) {
                requests.push(statement);
                const cursor = cursors.shift();
                strict_1.default.notEqual(cursor, undefined, `unexpected query for partition ${part}`);
                return new src_1.ResultSet({
                    status: { code: Buffer.from("00000") },
                    cursor: Buffer.from(cursor),
                });
            },
            async close() {
                closed.push(part);
            },
        };
        return fake;
    }
    const sessions = [session(4, firstRequests, ["page-2", ""]), session(7, secondRequests, [""])];
    t.mock.method(src_1.NebulaClientBuilder.prototype, "build", async () => {
        const client = sessions.shift();
        strict_1.default.ok(client);
        return client;
    });
    const scan = (await src_1.ScanNodeResultIterator.create({
        kind: "node",
        graph: "图",
        label: "user",
        properties: ["id", "姓名"],
        parts: [4, 7],
        batchSize: 1,
        builder,
    }));
    try {
        strict_1.default.equal(scan.hasNext(), true);
        const first = await scan.next();
        strict_1.default.deepEqual(first.getPropNames(), ["id", "姓名"]);
        strict_1.default.deepEqual(first.results.map((page) => page.getExtraInfo().getCursor()), ["page-2", ""]);
        strict_1.default.equal(scan.hasNext(), true);
        strict_1.default.deepEqual(closed, [7]);
        const last = await scan.next();
        strict_1.default.equal(last.isEmpty(), true);
        strict_1.default.equal(scan.hasNext(), false);
        strict_1.default.deepEqual(firstRequests, [firstPage, lastPage]);
        strict_1.default.deepEqual(secondRequests, [emptyPart]);
        strict_1.default.deepEqual(closed, [7, 4]);
        await strict_1.default.rejects(scan.next(), /iterator has no more data/);
    }
    finally {
        await scan.close();
    }
});
//# sourceMappingURL=scan.test.js.map