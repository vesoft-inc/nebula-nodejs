import type { ClientReadableStream } from "@grpc/grpc-js";
import { ColumnType, ExtraInfo, PlanInfoNode, ValueWrapper } from "./data";
import { ErrorCode } from "./errors";
import {
  ResultSchema,
  ResultTable,
  extraInfoFromProto,
  planInfoFromProto,
  text,
  toBigInt,
} from "./decode";

export class ResultRecord implements Iterable<ValueWrapper> {
  constructor(
    private readonly columnNames: string[],
    private readonly columnValues: ValueWrapper[],
  ) {}
  [Symbol.iterator](): Iterator<ValueWrapper> {
    return this.columnValues[Symbol.iterator]();
  }
  get(index: number): ValueWrapper;
  get(columnName: string): ValueWrapper;
  get(key: number | string): ValueWrapper {
    const index = typeof key === "number" ? key : this.columnNames.indexOf(key);
    if (index < 0 || index >= this.columnNames.length)
      throw new RangeError(`Cannot get field because '${key}' does not exist`);
    return this.columnValues[index];
  }
  values(): ValueWrapper[] {
    return this.columnValues;
  }
  size(): number {
    return this.columnNames.length;
  }
  contains(columnName: string): boolean {
    return this.columnNames.includes(columnName);
  }
  toString(): string {
    return `ColumnName: [${this.columnNames.join(", ")}], Values: [${this.columnValues.join(", ")}]`;
  }
}

export class ResultSet implements Iterable<ResultRecord> {
  private readonly table: ResultTable;
  private readonly columns: string[];
  private readonly size: bigint;
  constructor(private readonly response: any) {
    if (!response) throw new Error("got null object for server response");
    this.table = new ResultTable(response.result);
    this.columns = this.table.getColumnNames();
    this.size = this.table.getTotalNumRecords();
  }
  isSucceeded(): boolean {
    return text(this.response.status?.code) === ErrorCode.SUCCESSFUL_COMPLETION;
  }
  isEmpty(): boolean {
    return this.size === 0n;
  }
  getErrorCode(): string {
    return text(this.response.status?.code);
  }
  getErrorMessage(): string {
    return text(this.response.status?.message);
  }
  getLatency(): bigint {
    return toBigInt(this.response.summary?.elapsedTime?.totalServerTimeUs);
  }
  getPlanDesc(): PlanInfoNode {
    return planInfoFromProto(this.response.summary?.planInfo);
  }
  getColumnNames(): string[] {
    return this.columns;
  }
  rowSize(): bigint {
    return this.size;
  }
  hasNext(): boolean {
    return this.table.hasNext();
  }
  next(): ResultRecord {
    return new ResultRecord(this.columns, this.table.next().values);
  }
  getExtraInfo(): ExtraInfo {
    return extraInfoFromProto(this.response);
  }
  *[Symbol.iterator](): Iterator<ResultRecord> {
    while (this.hasNext()) yield this.next();
  }
  toString(): string {
    return this.isSucceeded()
      ? `ColumnName: [${this.columns.join(", ")}], RowSize: ${this.size}, Latency: ${this.getLatency()}`
      : this.getErrorMessage();
  }
}

type StreamItem = { kind: "data"; value: any } | { kind: "error"; error: Error } | { kind: "end" };

export class StreamingResultSet implements AsyncIterable<ResultRecord> {
  private readonly queue: StreamItem[] = [];
  private readonly waiters: Array<(item: StreamItem) => void> = [];
  private schema?: ResultSchema;
  private current?: ResultTable;
  private final?: any;
  private error?: Error;
  private done = false;
  private closed = false;
  private released = false;
  private constructor(
    private readonly stream: ClientReadableStream<any>,
    private readonly release: () => void,
  ) {
    stream.on("data", (value) => this.push({ kind: "data", value }));
    stream.on("error", (error) => this.push({ kind: "error", error }));
    stream.on("end", () => this.push({ kind: "end" }));
  }
  static async create(
    stream: ClientReadableStream<any>,
    release: () => void,
  ): Promise<StreamingResultSet> {
    const result = new StreamingResultSet(stream, release);
    await result.readUntilMetadata();
    if (result.error) throw result.error;
    return result;
  }
  private push(item: StreamItem): void {
    const waiter = this.waiters.shift();
    waiter ? waiter(item) : this.queue.push(item);
  }
  private receive(): Promise<StreamItem> {
    const item = this.queue.shift();
    return item ? Promise.resolve(item) : new Promise((resolve) => this.waiters.push(resolve));
  }
  private async readUntilMetadata(): Promise<void> {
    while (!this.schema && !this.done) await this.readResponse();
  }
  private async readResponse(): Promise<boolean> {
    if (this.done || this.closed) return false;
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
      const kind =
        response.response ??
        (response.metadata
          ? "metadata"
          : response.batch
            ? "batch"
            : response.final
              ? "final"
              : undefined);
      if (kind === "metadata") this.acceptMetadata(response.metadata);
      else if (kind === "batch") this.acceptBatch(response.batch);
      else if (kind === "final") {
        this.acceptFinal(response.final);
        return false;
      } else throw new Error("stream response has no recognized payload");
      return true;
    } catch (error) {
      this.finish(error as Error);
      return false;
    }
  }
  private acceptMetadata(metadata: any): void {
    if (this.schema || !metadata?.rowType)
      throw new Error("invalid or duplicate streaming metadata");
    const columns = Number(metadata.rowType.numColumns);
    if (
      columns !== metadata.rowType.columnNames?.length ||
      columns !== metadata.rowType.columnTypes?.length
    )
      throw new Error("streaming metadata has inconsistent column counts");
    this.schema = new ResultSchema(metadata);
  }
  private acceptBatch(batch: any): void {
    if (!this.schema || !batch || batch.vectors?.length !== this.schema.columnNames.length)
      throw new Error("streaming batch does not match metadata");
    const rows = Number(batch.vectors[0]?.commonMetaData?.numRecords ?? 0);
    if (!rows) throw new Error("stream contains an empty batch");
    for (const vector of batch.vectors)
      if (Number(vector.commonMetaData?.numRecords) !== rows)
        throw new Error("inconsistent streaming vector row counts");
    this.current = new ResultTable(undefined, this.schema, batch, BigInt(rows));
  }
  private acceptFinal(final: any): void {
    if (!final?.status) throw new Error("stream final has no status");
    this.final = final;
    const code = text(final.status.code);
    if (code !== ErrorCode.SUCCESSFUL_COMPLETION)
      this.finish(new Error(`server returned ${code}: ${text(final.status.message)}`));
    else this.finish();
  }
  private finish(error?: Error): void {
    if (this.done) return;
    this.error = error;
    this.done = true;
    if (!this.released) {
      this.released = true;
      this.release();
    }
  }
  async next(): Promise<IteratorResult<ResultRecord>> {
    while (!this.done || this.current?.hasNext()) {
      if (this.current?.hasNext())
        return {
          done: false,
          value: new ResultRecord(this.schema!.columnNames, this.current.next().values),
        };
      this.current = undefined;
      if (!(await this.readResponse())) break;
    }
    if (this.error) throw this.error;
    return { done: true, value: undefined };
  }
  [Symbol.asyncIterator](): AsyncIterator<ResultRecord> {
    return this;
  }
  rowSize(): number {
    return -1;
  }
  async getColumnNames(): Promise<string[]> {
    await this.readUntilMetadata();
    return this.schema?.columnNames ?? [];
  }
  async getColumnTypes(): Promise<ColumnType[]> {
    await this.readUntilMetadata();
    return this.schema?.getColumnTypes() ?? [];
  }
  isSucceeded(): boolean {
    return (
      this.done && !this.error && text(this.final?.status?.code) === ErrorCode.SUCCESSFUL_COMPLETION
    );
  }
  getErrorCode(): string | undefined {
    return this.final?.status ? text(this.final.status.code) : undefined;
  }
  getErrorMessage(): string {
    return this.final?.status?.message?.length
      ? text(this.final.status.message)
      : (this.error?.message ?? "");
  }
  getError(): Error | undefined {
    return this.error;
  }
  getLatency(): bigint {
    return toBigInt(this.final?.summary?.elapsedTime?.totalServerTimeUs);
  }
  getPlanDesc(): PlanInfoNode | undefined {
    return this.final?.summary ? planInfoFromProto(this.final.summary.planInfo) : undefined;
  }
  getExtraInfo(): ExtraInfo {
    return extraInfoFromProto({ summary: this.final?.summary, cursor: this.final?.cursor });
  }
  isDone(): boolean {
    return this.done;
  }
  close(): void {
    if (this.closed) return;
    this.closed = true;
    this.stream.cancel();
    this.finish(new Error("streaming result was closed"));
  }
}
