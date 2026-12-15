#!/usr/bin/env node

// npm version 5.0.0-snapshot.1 --no-git-tag-version
// npm run deploy-snapshot

const deploy = require("./deploy.cjs");

deploy({
  script: "deploy-snapshot",
  tag: "snapshot",
  versionPattern: /^(?:(?:0|[1-9]\d*)\.){2}(?:0|[1-9]\d*)-snapshot\.(?:0|[1-9]\d*)$/,
  exampleVersion: "5.4.1-snapshot.1",
});
