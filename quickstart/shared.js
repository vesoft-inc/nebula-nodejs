function loadConfig() {
  const password = process.env.NEBULA_PASSWORD;
  if (!password) {
    throw new Error("Please set the NEBULA_PASSWORD environment variable");
  }

  return {
    address: process.env.NEBULA_ADDRESS ?? "127.0.0.1:9669",
    user: process.env.NEBULA_USER ?? "root",
    password,
  };
}

function ensureSucceeded(result, operation) {
  if (!result.isSucceeded()) {
    throw new Error(`${operation} failed (${result.getErrorCode()}): ${result.getErrorMessage()}`);
  }
}

module.exports = { loadConfig, ensureSucceeded };
