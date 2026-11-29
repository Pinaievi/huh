import { spawn, spawnSync } from "node:child_process";
import { existsSync, readFileSync } from "node:fs";
import net from "node:net";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const root = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const backendDir = join(root, "backend");
const frontendDir = join(root, "frontend");
const notifierDir = join(root, "notifier");
const pgDir = process.env.DEV_DATA_DIR ? resolve(process.env.DEV_DATA_DIR) : join(root, ".dev", "postgres");

const withBot = !process.argv.includes("--no-bot");
const PG_PORT = 54329;
const BACKEND_PORT = 3000;
const databaseUrl = `postgresql://postgres:postgres@localhost:${PG_PORT}/app_db`;

// The bot and the backend share one Telegram bot: the backend needs its token to answer in the chat
// (and to send reminders), and the same webhook secret the bot sends along with a link code.
function readEnvFile(path) {
  if (!existsSync(path)) return {};
  const values = {};
  for (const line of readFileSync(path, "utf8").split(/\r?\n/)) {
    const match = /^\s*([A-Za-z_][A-Za-z0-9_]*)\s*=\s*(.*?)\s*$/.exec(line);
    if (match) values[match[1]] = match[2].replace(/^(["'])(.*)\1$/, "$2");
  }
  return values;
}

const botEnv = readEnvFile(join(notifierDir, "config", ".env"));

const backendEnv = {
  ...process.env,
  ...(botEnv.API_KEY && !process.env.TELEGRAM_BOT_TOKEN ? { TELEGRAM_BOT_TOKEN: botEnv.API_KEY } : {}),
  ...(botEnv.TELEGRAM_WEBHOOK_SECRET && !process.env.TELEGRAM_WEBHOOK_SECRET
    ? { TELEGRAM_WEBHOOK_SECRET: botEnv.TELEGRAM_WEBHOOK_SECRET }
    : {}),
  DATABASE_URL: databaseUrl,
  JWT_SECRET: "dev-only-secret",
  NODE_ENV: "development",
  PORT: String(BACKEND_PORT),
  // GitHub integration. Dev-only key (32 zero-ish bytes, base64); GitHub cannot reach localhost,
  // so set APP_PUBLIC_URL to a tunnel URL if you want to receive real webhooks.
  TOKEN_ENCRYPTION_KEY: process.env.TOKEN_ENCRYPTION_KEY || Buffer.alloc(32, "synchro-dev").toString("base64"),
  APP_PUBLIC_URL: process.env.APP_PUBLIC_URL || `http://localhost:${BACKEND_PORT}`,
};

const children = [];
let pg = null;
let stopping = false;

function log(tag, text) {
  for (const line of String(text).split(/\r?\n/)) {
    if (line.trim()) console.log(`[${tag}] ${line}`);
  }
}

function run(tag, command, cwd, env = process.env) {
  log("dev", `${tag}: ${command}`);
  const result = spawnSync(command, { cwd, env, shell: true, stdio: "inherit" });
  if (result.status !== 0) {
    throw new Error(`"${command}" failed in ${cwd}`);
  }
}

const NOISE = /"context":"(RouterExplorer|InstanceLoader|RoutesResolver|NestFactory)"/;

/**
 * Without Redis, the notification queue (bullmq) prints a long AggregateError every few hundred
 * milliseconds. Those blocks start with "AggregateError [ECONNREFUSED]" and end with a lone "}".
 * Blocks that mention port 6379 are replaced by one hint; anything else is passed through.
 */
function redisNoiseFilter() {
  let block = null;
  let hinted = false;
  return (line) => {
    if (block === null && /^\s*AggregateError \[ECONNREFUSED\]/.test(line)) block = [];
    if (block === null) return [line];
    block.push(line);
    if (!/^\}\s*$/.test(line)) return [];
    const lines = block;
    block = null;
    if (!lines.some((entry) => /port: 6379\b/.test(entry))) return lines;
    if (hinted) return [];
    hinted = true;
    return [
      "Redis is not running on localhost:6379, so Telegram delivery is off (notifications on the site still work).",
      "To turn it on: docker compose -f backend/docker-compose.yaml up -d redis",
    ];
  };
}

function start(tag, command, cwd, env = process.env) {
  const child = spawn(command, { cwd, env, shell: true });
  const filter = tag === "backend" ? redisNoiseFilter() : (line) => [line];
  const print = (data, skipNoise) => {
    const lines = String(data).split(/\r?\n/);
    const kept = lines.filter((line) => !(skipNoise && NOISE.test(line))).flatMap((line) => filter(line));
    if (kept.length > 0) log(tag, kept.join("\n"));
  };
  child.stdout.on("data", (data) => print(data, true));
  child.stderr.on("data", (data) => print(data, false));
  child.on("exit", (code) => {
    if (!stopping) {
      log("dev", `${tag} exited with code ${code}`);
    }
  });
  children.push(child);
  return child;
}

function killTree(child) {
  if (child.exitCode !== null) return;
  if (process.platform === "win32") {
    spawnSync(`taskkill /pid ${child.pid} /T /F`, { shell: true, stdio: "ignore" });
  } else {
    child.kill("SIGTERM");
  }
}

async function shutdown(code = 0) {
  if (stopping) return;
  stopping = true;
  log("dev", "stopping...");
  children.forEach(killTree);
  if (pg) {
    try {
      await pg.stop();
    } catch (error) {
      log("dev", `postgres stop: ${error.message}`);
    }
  }
  process.exit(code);
}

process.on("SIGINT", () => void shutdown());
process.on("SIGTERM", () => void shutdown());

const PORTS = [PG_PORT, BACKEND_PORT, 5173, 8080];
const REDIS_PORT = 6379;
// How long to wait for the backend before starting the frontend anyway.
const BACKEND_WAIT_MS = 180_000;

function isPortBusy(port) {
  return new Promise((done) => {
    const server = net.createServer();
    server.once("error", () => done(true));
    server.once("listening", () => server.close(() => done(false)));
    server.listen(port);
  });
}

/**
 * Redis carries the Telegram delivery queue. Start it in Docker when it is not running yet.
 * Never fatal: without Redis the site still works, only Telegram delivery is off.
 */
async function ensureRedis() {
  if (await isPortBusy(REDIS_PORT)) {
    log("dev", `redis is already running on port ${REDIS_PORT}`);
    return;
  }
  const docker = spawnSync("docker info", { shell: true, stdio: "ignore", timeout: 20_000 });
  if (docker.status !== 0) {
    log("dev", "redis is not running and Docker is not available, so Telegram delivery is off (start Docker Desktop to enable it)");
    return;
  }
  log("dev", "starting redis in Docker...");
  const up = spawnSync("docker compose -f backend/docker-compose.yaml up -d redis", { cwd: root, shell: true, stdio: "ignore" });
  if (up.status !== 0) {
    log("dev", "could not start redis with docker compose, Telegram delivery is off");
    return;
  }
  for (let attempt = 0; attempt < 20; attempt++) {
    if (await isPortBusy(REDIS_PORT)) {
      log("dev", `redis is up on port ${REDIS_PORT}`);
      return;
    }
    await new Promise((resolve) => setTimeout(resolve, 500));
  }
  log("dev", "redis container started but port 6379 is not answering yet");
}

function stopLeftovers() {
  if (process.platform !== "win32") {
    console.log(`Free the ports yourself: ${PORTS.join(", ")}`);
    return;
  }
  const command = `foreach ($p in ${PORTS.join(",")}) { Get-NetTCPConnection -LocalPort $p -State Listen -ErrorAction SilentlyContinue | ForEach-Object { Stop-Process -Id $_.OwningProcess -Force -ErrorAction SilentlyContinue } }`;
  spawnSync("powershell", ["-NoProfile", "-Command", command], { stdio: "inherit" });
  console.log("Stopped anything listening on ports " + PORTS.join(", "));
}

async function main() {
  if (process.argv.includes("--stop")) {
    stopLeftovers();
    process.exit(0);
  }

  for (const port of PORTS) {
    if (port === 8080 && !withBot) continue;
    if (await isPortBusy(port)) {
      throw new Error(
        `Port ${port} is already in use. A previous run may still be going: run "npm run stop" and try again.`,
      );
    }
  }

  if (!existsSync(join(root, "node_modules", "embedded-postgres"))) {
    run("install", "npm install", root);
  }
  // Every run, not only the first: a pull or merge can add packages and change the Prisma schema.
  // Both commands are quick when nothing changed.
  run("install", "npx -y pnpm@10 install --frozen-lockfile --ignore-scripts", backendDir);
  run("install", "npx prisma generate", backendDir, backendEnv);
  if (!existsSync(join(frontendDir, "node_modules"))) {
    run("install", "npm install", frontendDir);
  }

  const { default: EmbeddedPostgres } = await import("embedded-postgres");
  pg = new EmbeddedPostgres({
    databaseDir: pgDir,
    user: "postgres",
    password: "postgres",
    port: PG_PORT,
    persistent: true,
    onLog: () => {},
    onError: (message) => log("postgres", message),
  });

  if (!existsSync(join(pgDir, "PG_VERSION"))) {
    log("dev", "creating the database (first run only)...");
    await pg.initialise();
  }
  await pg.start();
  try {
    await pg.createDatabase("app_db");
  } catch {
    // already exists
  }
  log("dev", `postgres is up on port ${PG_PORT}`);

  run("migrate", "npx prisma migrate deploy", backendDir, backendEnv);

  await ensureRedis();

  // The frontend starts only once the backend answers; before that every request would fail with
  // ECONNREFUSED and look like a bug. Compiling takes up to a minute.
  let frontendStarted = false;
  let waitTimer = null;
  const startFrontend = () => {
    if (frontendStarted || stopping) return;
    frontendStarted = true;
    clearTimeout(waitTimer);
    start("frontend", "npm run dev -- --strictPort", frontendDir, {
      ...process.env,
      BACKEND_URL: `http://localhost:${BACKEND_PORT}`,
    });
    log("dev", "open http://localhost:5173  (Ctrl+C stops everything)");
  };

  log("dev", "waiting for the backend to compile and start (up to a minute)...");
  const backend = start("backend", "npx nest start --watch", backendDir, backendEnv);
  backend.stdout.on("data", (data) => {
    if (String(data).includes("successfully started")) {
      log("dev", "backend is ready");
      startFrontend();
    }
  });
  waitTimer = setTimeout(() => {
    if (frontendStarted) return;
    log("dev", "the backend has not started after 3 minutes, check the [backend] lines above; starting the frontend anyway");
    startFrontend();
  }, BACKEND_WAIT_MS);

  if (withBot && existsSync(join(notifierDir, "config", ".env"))) {
    start("bot", "python main.py", notifierDir);
  } else if (withBot) {
    log("dev", "bot skipped: notifier/config/.env not found (copy config/.env.example)");
  }
}

main().catch((error) => {
  console.error(error);
  void shutdown(1);
});
