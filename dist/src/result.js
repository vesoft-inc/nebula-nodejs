"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.StreamingResultSet = exports.ResultSet = exports.ResultRecord = void 0;
const errors_1 = require("./errors");
const decode_1 = require("./decode");
class ResultRecord {
    columnNames;
    columnValues;
    constructor(columnNames, columnValues) {
        this.columnNames = columnNames;
        this.columnValues = columnValues;
    }
    [Symbol.iterator]() {
        return this.columnValues[Symbol.iterator]();
    }
    get(key) {
        const index = typeof key === "number" ? key : this.columnNames.indexOf(key);
        if (index < 0 || index >= this.columnNames.length)
            throw new RangeError(`Cannot get field because '${key}' does not exist`);
        return this.columnValues[index];
    }
    values() {
        return this.columnValues;
    }
    size() {
        return this.columnNames.length;
    }
    contains(columnName) {
        return this.columnNames.includes(columnName);
    }
    toString() {
        return `ColumnName: [${this.columnNames.join(", ")}], Values: [${this.columnValues.join(", ")}]`;
    }
}
exports.ResultRecord = ResultRecord;
class ResultSet {
    response;
    table;
    columns;
    size;
    constructor(response) {
        this.response = response;
        if (!response)
            throw new Error("got null object for server response");
        this.table = new decode_1.ResultTable(response.result);
        this.columns = this.table.getColumnNames();
        this.size = this.table.getTotalNumRecords();
    }
    isSucceeded() {
        return (0, decode_1.text)(this.response.status?.code) === errors_1.ErrorCode.SUCCESSFUL_COMPLETION;
    }
    isEmpty() {
        return this.size === 0n;
    }
    getErrorCode() {
        return (0, decode_1.text)(this.response.status?.code);
    }
    getErrorMessage() {
        return (0, decode_1.text)(this.response.status?.message);
    }
    getLatency() {
        return (0, decode_1.toBigInt)(this.response.summary?.elapsedTime?.totalServerTimeUs);
    }
    getPlanDesc() {
        return (0, decode_1.planInfoFromProto)(this.response.summary?.planInfo);
    }
    getColumnNames() {
        return this.columns;
    }
    rowSize() {
        return this.size;
    }
    hasNext() {
        return this.table.hasNext();
    }
    next() {
        return new ResultRecord(this.columns, this.table.next().values);
    }
    getExtraInfo() {
        return (0, decode_1.extraInfoFromProto)(this.response);
    }
    *[Symbol.iterator]() {
        while (this.hasNext())
            yield this.next();
    }
    toString() {
        return this.isSucceeded()
            ? `ColumnName: [${this.columns.join(", ")}], RowSize: ${this.size}, Latency: ${this.getLatency()}`
            : this.getErrorMessage();
    }
}
exports.ResultSet = ResultSet;
class StreamingResultSet {
    stream;
    release;
    queue = [];
    waiters = [];
    schema;
    current;
    final;
    error;
    done = false;
    closed = false;
    released = false;
    constructor(stream, release) {
        this.stream = stream;
        this.release = release;
        stream.on("data", (value) => this.push({ kind: "data", value }));
        stream.on("error", (error) => this.push({ kind: "error", error }));
        stream.on("end", () => this.push({ kind: "end" }));
    }
    static async create(stream, release) {
        const result = new StreamingResultSet(stream, release);
        await result.readUntilMetadata();
        if (result.error)
            throw result.error;
        return result;
    }
    push(item) {
        const waiter = this.waiters.shift();
        waiter ? waiter(item) : this.queue.push(item);
    }
    receive() {
        const item = this.queue.shift();
        return item ? Promise.resolve(item) : new Promise((resolve) => this.waiters.push(resolve));
    }
    async readUntilMetadata() {
        while (!this.schema && !this.done)
            await this.readResponse();
    }
    async readResponse() {
        if (this.done || this.closed)
            return false;
        const item = await this.receive();
        if (item.kind === "error") {
            this.finish(item.error);
            return false;
        }
        if (item.kind === "end") {
            if (!this.final)
                this.finish(new Error("stream ended before final response; result is incomplete"));
            return false;
        }
        const response = item.value;
        try {
            const kind = response.response ??
                (response.metadata
                    ? "metadata"
                    : response.batch
                        ? "batch"
                        : response.final
                            ? "final"
                            : undefined);
            if (kind === "metadata")
                this.acceptMetadata(response.metadata);
            else if (kind === "batch")
                this.acceptBatch(response.batch);
            else if (kind === "final") {
                this.acceptFinal(response.final);
                return false;
            }
            else
                throw new Error("stream response has no recognized payload");
            return true;
        }
        catch (error) {
            this.finish(error);
            return false;
        }
    }
    acceptMetadata(metadata) {
        if (this.schema || !metadata?.rowType)
            throw new Error("invalid or duplicate streaming metadata");
        const columns = Number(metadata.rowType.numColumns);
        if (columns !== metadata.rowType.columnNames?.length ||
            columns !== metadata.rowType.columnTypes?.length)
            throw new Error("streaming metadata has inconsistent column counts");
        this.schema = new decode_1.ResultSchema(metadata);
    }
    acceptBatch(batch) {
        if (!this.schema || !batch || batch.vectors?.length !== this.schema.columnNames.length)
            throw new Error("streaming batch does not match metadata");
        const rows = Number(batch.vectors[0]?.commonMetaData?.numRecords ?? 0);
        if (!rows)
            throw new Error("stream contains an empty batch");
        for (const vector of batch.vectors)
            if (Number(vector.commonMetaData?.numRecords) !== rows)
                throw new Error("inconsistent streaming vector row counts");
        this.current = new decode_1.ResultTable(undefined, this.schema, batch, BigInt(rows));
    }
    acceptFinal(final) {
        if (!final?.status)
            throw new Error("stream final has no status");
        this.final = final;
        const code = (0, decode_1.text)(final.status.code);
        if (code !== errors_1.ErrorCode.SUCCESSFUL_COMPLETION)
            this.finish(new Error(`server returned ${code}: ${(0, decode_1.text)(final.status.message)}`));
        else
            this.finish();
    }
    finish(error) {
        if (this.done)
            return;
        this.error = error;
        this.done = true;
        if (!this.released) {
            this.released = true;
            this.release();
        }
    }
    async next() {
        while (!this.done || this.current?.hasNext()) {
            if (this.current?.hasNext())
                return {
                    done: false,
                    value: new ResultRecord(this.schema.columnNames, this.current.next().values),
                };
            this.current = undefined;
            if (!(await this.readResponse()))
                break;
        }
        if (this.error)
            throw this.error;
        return { done: true, value: undefined };
    }
    [Symbol.asyncIterator]() {
        return this;
    }
    rowSize() {
        return -1;
    }
    async getColumnNames() {
        await this.readUntilMetadata();
        return this.schema?.columnNames ?? [];
    }
    async getColumnTypes() {
        await this.readUntilMetadata();
        return this.schema?.getColumnTypes() ?? [];
    }
    isSucceeded() {
        return (this.done && !this.error && (0, decode_1.text)(this.final?.status?.code) === errors_1.ErrorCode.SUCCESSFUL_COMPLETION);
    }
    getErrorCode() {
        return this.final?.status ? (0, decode_1.text)(this.final.status.code) : undefined;
    }
    getErrorMessage() {
        return this.final?.status?.message?.length
            ? (0, decode_1.text)(this.final.status.message)
            : (this.error?.message ?? "");
    }
    getError() {
        return this.error;
    }
    getLatency() {
        return (0, decode_1.toBigInt)(this.final?.summary?.elapsedTime?.totalServerTimeUs);
    }
    getPlanDesc() {
        return this.final?.summary ? (0, decode_1.planInfoFromProto)(this.final.summary.planInfo) : undefined;
    }
    getExtraInfo() {
        return (0, decode_1.extraInfoFromProto)({ summary: this.final?.summary, cursor: this.final?.cursor });
    }
    isDone() {
        return this.done;
    }
    close() {
        if (this.closed)
            return;
        this.closed = true;
        this.stream.cancel();
        this.finish(new Error("streaming result was closed"));
    }
}
exports.StreamingResultSet = StreamingResultSet;
//# sourceMappingURL=result.js.map