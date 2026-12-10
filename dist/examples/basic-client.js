"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
const shared_1 = require("./shared");
async function main() {
    const config = (0, shared_1.loadConfig)();
    const client = await (0, shared_1.createClient)(config);
    try {
        console.log(`connected to ${client.getHost()}, server version ${client.getVersion()}`);
        const nodes = await client.execute(`USE \`${config.graph}\` ` +
            "MATCH (v:player) RETURN v.id, v.name, v.score, v.gender, v.rate LIMIT 10");
        (0, shared_1.printResult)(nodes);
        const edges = await client.execute(`USE \`${config.graph}\` ` +
            "MATCH ()-[e:follow]->() RETURN e.followness, e.likeness LIMIT 10");
        (0, shared_1.printResult)(edges);
    }
    finally {
        await client.close();
    }
}
void main().catch((error) => {
    console.error(error);
    process.exitCode = 1;
});
//# sourceMappingURL=basic-client.js.map