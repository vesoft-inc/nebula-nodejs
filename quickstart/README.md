# How to run quickstart example

Run these commands from the SDK repository root to build the local dependency first.

```bash
npm install
npm run build

cd quickstart
npm install

NEBULA_ADDRESS="127.0.0.1:9669"
NEBULA_USER="root"
NEBULA_PASSWORD="nebula"
npm start
```
