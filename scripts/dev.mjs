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
const withTunnel = process.argv.includes("--tunnel");
const PG_PORT = 54329;
const BACKEND_PORT = 3000;
const databaseUrl = `postgresql://postgres:postgres@localhost:${PG_PORT}/app_db`;
// The backend is installed with pnpm, so its tools are run through pnpm too: plain "npx" failed with
// MODULE_NOT_FOUND on one machine where "pnpm exec" worked.
const PNPM = "npx -y pnpm@10";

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
  // so run with --tunnel (or set APP_PUBLIC_URL to a public URL) to receive real webhooks.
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
    return true;
  }
  const docker = spawnSync("docker info", { shell: true, stdio: "ignore", timeout: 20_000 });
  if (docker.status !== 0) {
    log("dev", "redis is not running and Docker is not available, so Telegram delivery is off (start Docker Desktop to enable it)");
    return false;
  }
  log("dev", "starting redis in Docker...");
  const up = spawnSync("docker compose -f backend/docker-compose.yaml up -d redis", { cwd: root, shell: true, stdio: "ignore" });
  if (up.status !== 0) {
    log("dev", "could not start redis with docker compose, Telegram delivery is off");
    return false;
  }
  for (let attempt = 0; attempt < 20; attempt++) {
    if (await isPortBusy(REDIS_PORT)) {
      log("dev", `redis is up on port ${REDIS_PORT}`);
      return true;
    }
    await new Promise((resolve) => setTimeout(resolve, 500));
  }
  log("dev", "redis container started but port 6379 is not answering yet");
  return false;
}

/**
 * How to run cloudflared: by name when it is on PATH, otherwise from the folder its Windows installer
 * uses, because a terminal or editor opened before the install does not see the new PATH.
 */
function findCloudflared() {
  const installed = [process.env["ProgramFiles(x86)"], process.env.ProgramFiles]
    .filter(Boolean)
    .map((folder) => `"${join(folder, "cloudflared", "cloudflared.exe")}"`);
  return ["cloudflared", ...installed].find(
    (command) => spawnSync(`${command} --version`, { shell: true, stdio: "ignore" }).status === 0,
  );
}

/**
 * GitHub sends pushes to a public address, which localhost is not. With --tunnel, a free Cloudflare
 * quick tunnel (no account needed) gives the backend one for the length of the run, and repositories
 * connected meanwhile get their webhook there. The address is new on every start.
 * Resolves to the public address, or null when there is none.
 */
async function startTunnel() {
  if (process.env.APP_PUBLIC_URL) {
    log("dev", `tunnel skipped: APP_PUBLIC_URL is already set to ${process.env.APP_PUBLIC_URL}`);
    return process.env.APP_PUBLIC_URL;
  }
  const cloudflared = findCloudflared();
  if (!cloudflared) {
    log("dev", "tunnel skipped: cloudflared is not installed. Install it, open a new terminal and run again:");
    log("dev", "  winget install --id Cloudflare.cloudflared");
    return null;
  }
  log("dev", "opening a tunnel for GitHub webhooks (up to a minute)...");
  const child = spawn(`${cloudflared} tunnel --no-autoupdate --url http://localhost:${BACKEND_PORT}`, { shell: true });
  children.push(child);
  const url = await new Promise((done) => {
    let output = "";
    const timer = setTimeout(() => finish(null), 60_000);
    function finish(value) {
      clearTimeout(timer);
      child.stdout.off("data", read);
      child.stderr.off("data", read);
      done(value);
    }
    function read(data) {
      output += String(data);
      const match = /https:\/\/[a-z0-9-]+\.trycloudflare\.com/.exec(output);
      if (match) finish(match[0]);
    }
    child.stdout.on("data", read);
    child.stderr.on("data", read);
    child.once("exit", () => finish(null));
  });
  if (!url) {
    log("dev", "the tunnel did not open; GitHub commits will arrive through the scheduled check only");
    killTree(child);
    return null;
  }
  // cloudflared is chatty; only its errors are worth showing, and only the first few.
  let shown = 0;
  child.stderr.on("data", (data) => {
    for (const line of String(data).split(/\r?\n/)) {
      if (!/\bERR\b/.test(line) || shown >= 5) continue;
      shown += 1;
      log("tunnel", shown === 5 ? `${line}  (further tunnel errors hidden)` : line);
    }
  });
  child.on("exit", () => {
    if (!stopping) log("dev", "the tunnel closed; GitHub webhooks no longer arrive until the next start");
  });
  return url;
}

/**
 * The bot's @name, asked from Telegram with its token, so the site can open the bot with one click.
 * The token goes only to Telegram and is never printed.
 */
async function telegramBotName(token) {
  try {
    const response = await fetch(`https://api.telegram.org/bot${token}/getMe`, { signal: AbortSignal.timeout(10_000) });
    const body = await response.json().catch(() => null);
    if (body?.ok && body.result?.username) return { name: body.result.username };
    return {
      error:
        response.status === 401 || response.status === 404
          ? "Telegram does not accept the bot token in notifier/config/.env (API_KEY); copy it again from @BotFather"
          : `Telegram answered ${response.status} when asked about the bot`,
    };
  } catch {
    return { error: "could not reach Telegram to check the bot token" };
  }
}

/** The bot's Python packages, installed on the first run. False when the bot cannot start. */
function ensureBotPackages() {
  if (spawnSync("python --version", { shell: true, stdio: "ignore" }).status !== 0) {
    log("dev", "bot skipped: Python is not installed or not on PATH (https://www.python.org, tick \"Add to PATH\")");
    return false;
  }
  const probe = spawnSync('python -c "import aiogram, aiohttp, dotenv"', { cwd: notifierDir, shell: true, stdio: "ignore" });
  if (probe.status === 0) return true;
  log("dev", "installing the bot's Python packages (first run only)...");
  const install = spawnSync("python -m pip install -r requirements.txt", { cwd: notifierDir, shell: true, stdio: "inherit" });
  if (install.status !== 0) {
    log("dev", "bot skipped: could not install its packages (see the lines above)");
    return false;
  }
  return true;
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
  run("install", `${PNPM} install --frozen-lockfile --ignore-scripts`, backendDir);
  run("install", `${PNPM} exec prisma generate`, backendDir, backendEnv);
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

  run("migrate", `${PNPM} exec prisma migrate deploy`, backendDir, backendEnv);

  const redisUp = await ensureRedis();

  const publicUrl = withTunnel ? await startTunnel() : process.env.APP_PUBLIC_URL || null;
  if (publicUrl) backendEnv.APP_PUBLIC_URL = publicUrl;

  let botName = process.env.VITE_TELEGRAM_BOT_USERNAME || null;
  if (botEnv.API_KEY && !botName) {
    const bot = await telegramBotName(botEnv.API_KEY);
    if (bot.name) botName = bot.name;
    else log("dev", `telegram: ${bot.error}`);
  }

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
      // Vite passes VITE_ variables to the site: the "Open the bot" button needs the bot's name.
      ...(botName ? { VITE_TELEGRAM_BOT_USERNAME: botName } : {}),
    });
    printSummary();
    log("dev", "open http://localhost:5173  (Ctrl+C stops everything)");
  };

  const botRunning = withBot && existsSync(join(notifierDir, "config", ".env")) && ensureBotPackages();

  // What works in this run, said once where it is easy to find.
  const printSummary = () => {
    const telegram = !botEnv.API_KEY
      ? "off: no bot token in notifier/config/.env"
      : !botName
        ? "off: the bot token was not accepted (see above)"
        : !botRunning
          ? `bot @${botName} is not running, so linking a Telegram account does not work`
          : redisUp
            ? `on, bot @${botName}`
            : `bot @${botName} runs, but without Redis (Docker) messages are not delivered`;
    const github = publicUrl
      ? `webhooks go to ${publicUrl}`
      : "no public address: new commits arrive only through the scheduled check (npm run dev:tunnel fixes that)";
    log("dev", `Telegram: ${telegram}`);
    log("dev", `GitHub:   ${github}`);
    if (withTunnel && publicUrl) {
      log("dev", "          the address is new on every start: reconnect repositories connected in an earlier run");
    }
  };

  log("dev", "waiting for the backend to compile and start (up to a minute)...");
  const backend = start("backend", `${PNPM} exec nest start --watch`, backendDir, backendEnv);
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

  if (botRunning) {
    start("bot", "python main.py", notifierDir);
  } else if (withBot && !existsSync(join(notifierDir, "config", ".env"))) {
    log("dev", "bot skipped: notifier/config/.env not found (copy config/.env.example)");
  }
}

main().catch((error) => {
  console.error(error);
  void shutdown(1);
});
