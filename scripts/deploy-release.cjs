#!/usr/bin/env node

// npm version <版本号> --no-git-tag-version
// npm run deploy-release

const deploy = require("./deploy.cjs");

deploy({
  script: "deploy-release",
  tag: "latest",
  versionPattern: /^(?:(?:0|[1-9]\d*)\.){2}(?:0|[1-9]\d*)$/,
  exampleVersion: "5.4.0",
});
