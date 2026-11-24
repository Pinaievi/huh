import { spawn, spawnSync } from "node:child_process";
import { existsSync } from "node:fs";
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

const backendEnv = {
  ...process.env,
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

function start(tag, command, cwd, env = process.env) {
  const child = spawn(command, { cwd, env, shell: true });
  child.stdout.on("data", (data) => {
    const lines = String(data).split("\n");
    log(tag, lines.filter((line) => !NOISE.test(line)).join("\n"));
  });
  child.stderr.on("data", (data) => log(tag, data));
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

function isPortBusy(port) {
  return new Promise((done) => {
    const server = net.createServer();
    server.once("error", () => done(true));
    server.once("listening", () => server.close(() => done(false)));
    server.listen(port);
  });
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

  const backend = start("backend", "npx nest start --watch", backendDir, backendEnv);
  backend.stdout.on("data", (data) => {
    if (String(data).includes("successfully started")) {
      log("dev", "backend is ready");
    }
  });

  start("frontend", "npm run dev -- --strictPort", frontendDir, {
    ...process.env,
    BACKEND_URL: `http://localhost:${BACKEND_PORT}`,
  });

  if (withBot && existsSync(join(notifierDir, "config", ".env"))) {
    start("bot", "python main.py", notifierDir);
  } else if (withBot) {
    log("dev", "bot skipped: notifier/config/.env not found (copy config/.env.example)");
  }

  log("dev", "open http://localhost:5173  (Ctrl+C stops everything)");
}

main().catch((error) => {
  console.error(error);
  void shutdown(1);
});
