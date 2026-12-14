import { ColumnType, ExtraInfo, PlanInfoNode, ValueWrapper } from "./data";
export type ByteOrder = "LE" | "BE";
export interface DataType {
    type: ColumnType;
    valueType?: DataType;
    keyType?: DataType;
    fieldTypes?: Map<string, DataType>;
    graphTypes?: Map<number, Map<number, Map<string, DataType>>>;
    dataTypes?: DataType[];
    dim?: number;
}
export declare class BytesReader {
    private readonly data;
    private position;
    constructor(data: Buffer);
    read(length: number): Buffer;
    readSizedString(order: ByteOrder): string;
    get remaining(): number;
}
export declare class ValueTypeParser {
    private readonly order;
    constructor(order: ByteOrder);
    getDataType(reader: BytesReader): DataType;
    private decodeValueType;
    private readGraphTypes;
}
interface ElementSchema {
    name: string;
    labels: string[];
}
interface GraphSchema {
    name: string;
    nodes: Map<number, ElementSchema>;
    edges: Map<number, ElementSchema>;
}
export declare class ResultSchema {
    readonly byteOrder: ByteOrder;
    readonly graphSchemas: Map<number, GraphSchema>;
    readonly timeZoneOffset: number;
    readonly columnNames: string[];
    readonly columnDataTypes: DataType[];
    constructor(metadata: any);
    getColumnNames(): string[];
    getColumnTypes(): ColumnType[];
}
export declare class Row {
    readonly values: ValueWrapper[];
    constructor(values?: ValueWrapper[]);
    getValues(): ValueWrapper[];
}
export declare class ResultTable {
    readonly schema?: ResultSchema;
    readonly totalNumRecords: bigint;
    private readonly batches;
    private readonly parser?;
    private batchIndex;
    private rowIndex;
    private current?;
    constructor(table?: any, schema?: ResultSchema, batch?: any, batchRecords?: bigint);
    getColumnNames(): string[];
    getTotalNumRecords(): bigint;
    hasNext(): boolean;
    next(): Row;
    private bind;
    private currentRowCount;
}
export declare function asBuffer(value: unknown): Buffer;
export declare function text(value: unknown): string;
export declare function toBigInt(value: unknown): bigint;
export declare function planInfoFromProto(p: any): PlanInfoNode;
export declare function extraInfoFromProto(response: any): ExtraInfo;
export {};
