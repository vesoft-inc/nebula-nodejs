"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.NebulaPool = exports.NebulaPoolBuilder = void 0;
const client_1 = require("./client");
class NebulaPoolBuilder {
    userName;
    password;
    addresses;
    authOptions = {};
    maxClientSize = 10;
    minClientSize = 1;
    connectTimeoutMills = 3000;
    requestTimeoutMills = 0;
    serverPingTimeoutMills = 1000;
    healthCheckTimeMills = 300_000;
    testOnBorrow = true;
    lifo = true;
    blockWhenExhausted = false;
    maxWaitMills = Number.MAX_SAFE_INTEGER;
    idleEvictScheduleMills = -1;
    minEvictableIdleTimeMillis = 1_800_000;
    strictlyServerHealthy = false;
    maxLifeTimeMs = Number.MAX_SAFE_INTEGER;
    graph;
    schema;
    parameters = new Map();
    sessionConfigs = new Map();
    preStatements = [];
    scanParallel = 10;
    enableTls = false;
    disableVerifyServerCert = false;
    tlsCa;
    tlsCert;
    tlsKey;
    constructor(addresses, userName, password) {
        this.userName = userName;
        this.password = password;
        this.addresses = typeof addresses === "string" ? (0, client_1.parseAddresses)(addresses) : [...addresses];
    }
    withAuthOptions(value) {
        Object.assign(this.authOptions, value);
        return this;
    }
    withMaxClientSize(value) {
        if (value < 1)
            throw new RangeError("maxClientSize cannot be less than 1");
        this.maxClientSize = value;
        return this;
    }
    withMinClientSize(value) {
        if (value < 0)
            throw new RangeError("minClientSize cannot be less than 0");
        this.minClientSize = value;
        return this;
    }
    withConnectTimeoutMills(value) {
        this.connectTimeoutMills = value;
        return this;
    }
    withRequestTimeoutMills(value) {
        this.requestTimeoutMills = value;
        return this;
    }
    withServerPingTimeoutMills(value) {
        this.serverPingTimeoutMills = value < 0 ? 600_000 : Math.min(value, 600_000);
        return this;
    }
    withHealthCheckTimeMills(value) {
        this.healthCheckTimeMills = Math.max(0, value);
        return this;
    }
    withBlockWhenExhausted(value) {
        this.blockWhenExhausted = value;
        return this;
    }
    withTestOnBorrow(value) {
        this.testOnBorrow = value;
        return this;
    }
    withMaxWaitMills(value) {
        this.maxWaitMills = value <= 0 ? Number.MAX_SAFE_INTEGER : value;
        return this;
    }
    withIdleEvictScheduleMills(value) {
        this.idleEvictScheduleMills = value;
        return this;
    }
    withMinEvictableIdleTimeMillis(value) {
        this.minEvictableIdleTimeMillis = value;
        return this;
    }
    withLifo(value) {
        this.lifo = value;
        return this;
    }
    withStrictlyServerHealthy(value) {
        this.strictlyServerHealthy = value;
        return this;
    }
    withMaxLifeTimeMs(value) {
        this.maxLifeTimeMs = value <= 0 ? Number.MAX_SAFE_INTEGER : value;
        return this;
    }
    withGraph(value) {
        this.graph = value;
        return this;
    }
    withTimeZone(value) {
        this.sessionConfigs.set("timezone", JSON.stringify(value));
        return this;
    }
    withSchema(value) {
        this.schema = value;
        return this;
    }
    withParameters(value) {
        this.parameters = value instanceof Map ? new Map(value) : new Map(Object.entries(value));
        return this;
    }
    addParameter(name, value) {
        this.parameters.set(name, value);
        return this;
    }
    withDateFormat(value) {
        if (value)
            this.sessionConfigs.set("date_format", JSON.stringify(value));
        return this;
    }
    withLocalDatetimeFormat(value) {
        if (value)
            this.sessionConfigs.set("local_datetime_format", JSON.stringify(value));
        return this;
    }
    withZonedDatetimeFormat(value) {
        if (value)
            this.sessionConfigs.set("zoned_datetime_format", JSON.stringify(value));
        return this;
    }
    withLocalTimeFormat(value) {
        if (value)
            this.sessionConfigs.set("local_time_format", JSON.stringify(value));
        return this;
    }
    withZonedTimeFormat(value) {
        if (value)
            this.sessionConfigs.set("zoned_time_format", JSON.stringify(value));
        return this;
    }
    withSessionConfigs(value) {
        for (const [k, v] of value instanceof Map ? value : Object.entries(value))
            this.sessionConfigs.set(k, v);
        return this;
    }
    withPreStatements(value) {
        this.preStatements.push(...value);
        return this;
    }
    withScanParallel(value) {
        this.scanParallel = value;
        return this;
    }
    withEnableTls(value) {
        this.enableTls = value;
        return this;
    }
    withDisableVerifyServerCert(value) {
        this.disableVerifyServerCert = value;
        return this;
    }
    withTlsCa(value) {
        this.tlsCa = value;
        return this;
    }
    withTlsCert(cert, key) {
        this.tlsCert = cert;
        this.tlsKey = key;
        return this;
    }
    async build() {
        if (this.minClientSize > this.maxClientSize)
            throw new RangeError("minClientSize cannot exceed maxClientSize");
        if (this.password != null)
            this.authOptions.password = this.password;
        const pool = new NebulaPool(this);
        await pool.initialize();
        return pool;
    }
    clientBuilder(addresses = this.addresses) {
        const b = client_1.NebulaClient.builder(addresses, this.userName)
            .withAuthOptions(this.authOptions)
            .withConnectTimeoutMills(this.connectTimeoutMills)
            .withRequestTimeoutMills(this.requestTimeoutMills)
            .withScanParallel(this.scanParallel)
            .withEnableTls(this.enableTls)
            .withDisableVerifyServerCert(this.disableVerifyServerCert);
        if (this.tlsCa)
            b.withTlsCa(this.tlsCa);
        if (this.tlsCert && this.tlsKey)
            b.withTlsCert(this.tlsCert, this.tlsKey);
        return b;
    }
}
exports.NebulaPoolBuilder = NebulaPoolBuilder;
class NebulaPool {
    config;
    idle = [];
    active = new Set();
    waiters = [];
    created = 0;
    creating = 0;
    addressIndex = 0;
    closed = false;
    maintenance;
    constructor(config) {
        this.config = config;
    }
    static builder(addresses, userName, password) {
        return new NebulaPoolBuilder(addresses, userName, password);
    }
    async initialize() {
        const health = await Promise.all(this.config.addresses.map(async (address) => {
            try {
                const client = await this.config.clientBuilder([address]).build();
                await client.close();
                return true;
            }
            catch {
                return false;
            }
        }));
        if (this.config.strictlyServerHealthy ? health.some((ok) => !ok) : health.every((ok) => !ok))
            throw new Error("No server host is available");
        for (let i = 0; i < this.config.minClientSize; i++)
            this.idle.push({ client: await this.createClient(), idleSince: Date.now() });
        const interval = this.config.healthCheckTimeMills > 0
            ? this.config.healthCheckTimeMills
            : this.config.idleEvictScheduleMills;
        if (interval > 0) {
            this.maintenance = setInterval(() => void this.maintain(), interval);
            this.maintenance.unref();
        }
    }
    async getClient() {
        if (this.closed)
            throw new Error("NebulaPool is closed");
        while (this.idle.length) {
            const entry = this.config.lifo ? this.idle.pop() : this.idle.shift();
            if (this.validLife(entry.client) &&
                (!this.config.testOnBorrow || (await entry.client.ping(this.config.serverPingTimeoutMills)))) {
                this.active.add(entry.client);
                return entry.client;
            }
            await this.destroy(entry.client);
        }
        if (this.created + this.creating < this.config.maxClientSize) {
            const client = await this.createClient();
            if (this.closed) {
                await this.destroy(client);
                throw new Error("NebulaPool is closed");
            }
            this.active.add(client);
            return client;
        }
        if (!this.config.blockWhenExhausted)
            throw new Error("NebulaPool exhausted");
        return new Promise((resolve, reject) => {
            const waiter = { resolve, reject };
            if (Number.isFinite(this.config.maxWaitMills) &&
                this.config.maxWaitMills < Number.MAX_SAFE_INTEGER)
                waiter.timer = setTimeout(() => {
                    const index = this.waiters.indexOf(waiter);
                    if (index >= 0)
                        this.waiters.splice(index, 1);
                    reject(new Error(`Timeout waiting for a client after ${this.config.maxWaitMills}ms`));
                }, this.config.maxWaitMills);
            this.waiters.push(waiter);
        });
    }
    async returnClient(client) {
        if (!this.active.delete(client))
            throw new Error("client does not belong to the active pool");
        if (client.hasActiveStreamingResult()) {
            this.active.add(client);
            throw new Error("the client has an unread streaming result; consume or close it first");
        }
        if (this.closed || client.isClosed() || !this.validLife(client)) {
            await this.destroy(client);
            return;
        }
        const waiter = this.waiters.shift();
        if (waiter) {
            if (waiter.timer)
                clearTimeout(waiter.timer);
            this.active.add(client);
            waiter.resolve(client);
        }
        else
            this.idle.push({ client, idleSince: Date.now() });
    }
    async close() {
        if (this.closed)
            return;
        this.closed = true;
        if (this.maintenance)
            clearInterval(this.maintenance);
        for (const waiter of this.waiters.splice(0)) {
            if (waiter.timer)
                clearTimeout(waiter.timer);
            waiter.reject(new Error("NebulaPool is closed"));
        }
        const clients = [...this.idle.map((x) => x.client), ...this.active];
        this.idle.length = 0;
        this.active.clear();
        await Promise.all(clients.map((c) => this.destroy(c)));
    }
    getActiveSessions() {
        return this.active.size;
    }
    getIdleSessions() {
        return this.idle.length;
    }
    getWaiters() {
        return this.waiters.length;
    }
    async createClient() {
        if (this.created + this.creating >= this.config.maxClientSize) {
            throw new Error("NebulaPool exhausted");
        }
        this.creating++;
        let lastError;
        try {
            for (let tries = 0; tries < this.config.addresses.length; tries++) {
                const address = this.config.addresses[this.addressIndex++ % this.config.addresses.length];
                let client;
                try {
                    client = await this.config.clientBuilder([address]).build();
                    await this.prepare(client);
                    this.created++;
                    return client;
                }
                catch (error) {
                    if (client)
                        await client.close();
                    lastError = error;
                }
            }
            throw lastError ?? new Error("No server host is available");
        }
        finally {
            this.creating--;
        }
    }
    async prepare(client) {
        const statements = [];
        if (this.config.schema)
            statements.push(`SESSION SET SCHEMA \`${this.config.schema.replace(/`/g, "\\`")}\``);
        if (this.config.graph)
            statements.push(`SESSION SET GRAPH ${JSON.stringify(this.config.graph)}`);
        for (const [k, v] of this.config.sessionConfigs)
            statements.push(`SESSION SET ${k}=${v}`);
        if (this.config.parameters.size)
            statements.push(`SESSION SET VALUE ${[...this.config.parameters].map(([k, v]) => `$${k}=${v}`).join(",")}`);
        statements.push(...this.config.preStatements);
        for (const statement of statements) {
            const result = await client.execute(statement);
            if (!result.isSucceeded()) {
                throw new Error(`${statement} failed: ${result.getErrorMessage()}`);
            }
        }
    }
    validLife(client) {
        return Date.now() - client.getCreateTime() < this.config.maxLifeTimeMs;
    }
    async destroy(client) {
        try {
            await client.close();
        }
        finally {
            this.created = Math.max(0, this.created - 1);
        }
    }
    async maintain() {
        const now = Date.now();
        for (let i = this.idle.length - 1; i >= 0; i--) {
            const item = this.idle[i];
            const expired = !this.validLife(item.client) ||
                (this.config.minEvictableIdleTimeMillis > 0 &&
                    now - item.idleSince >= this.config.minEvictableIdleTimeMillis);
            const unhealthy = this.config.healthCheckTimeMills > 0 &&
                !(await item.client.ping(this.config.serverPingTimeoutMills));
            if ((expired || unhealthy) && this.idle.length > this.config.minClientSize) {
                this.idle.splice(i, 1);
                await this.destroy(item.client);
            }
        }
        while (!this.closed && this.created + this.creating < this.config.minClientSize)
            this.idle.push({ client: await this.createClient(), idleSince: Date.now() });
    }
}
exports.NebulaPool = NebulaPool;
//# sourceMappingURL=pool.js.map