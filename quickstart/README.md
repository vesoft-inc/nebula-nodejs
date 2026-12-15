# How to run quickstart example

Run these commands from the SDK repository root to build the local dependency first.

```bash
npm install
npm run build

cd quickstart
npm install

export NEBULA_ADDRESS="127.0.0.1:9669"
export NEBULA_USER="root"
export NEBULA_PASSWORD="your-password"
export NEBULA_GRAPH="quickstart_nba"
npm start
```

The example creates the graph type `quickstart_nba_type` and the graph `quickstart_nba`,
inserts three players and two follow edges, then runs node and edge queries, a streaming
query, and node and edge scans. Set `NEBULA_GRAPH` to use a different sample graph name.

Use an account with permission to create graph types and graphs and to insert data.
The sample graph and its data remain available after the run. Re-running the example
reuses them and ignores duplicate records.
