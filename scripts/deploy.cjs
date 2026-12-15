const { spawnSync } = require("node:child_process");
const { version } = require("../package.json");

module.exports = function deploy({ script, tag, versionPattern, exampleVersion }) {
  const args = process.argv.slice(2);
  const dryRun = args.length === 1 && args[0] === "--dry-run";
  const npm = process.env.npm_execpath;
  if (!npm || (args.length && !dryRun)) {
    console.error(`Usage: npm run ${script} [-- --dry-run]`);
    process.exit(1);
  }

  if (!versionPattern.test(version)) {
    console.error(`Expected a version such as ${exampleVersion}, received ${version}`);
    process.exit(1);
  }

  const commands = [["test"], ["pack", "--dry-run"]];
  if (!dryRun) commands.push(["publish", "--access", "public", "--tag", tag]);

  for (const command of commands) {
    const result = spawnSync(process.execPath, [npm, ...command], { stdio: "inherit" });
    if (result.error) {
      console.error(result.error.message);
      process.exit(1);
    }
    if (result.status !== 0) process.exit(result.status ?? 1);
  }
};
