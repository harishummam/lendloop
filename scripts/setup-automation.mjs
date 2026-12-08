// Starts n8n and Mailpit, loads credentials and workflows into n8n, and gives
// Convex the matching secrets. Safe to run again: existing secrets are kept.
import { execFileSync } from "node:child_process";
import { randomBytes } from "node:crypto";
import { existsSync, readFileSync, readdirSync, writeFileSync } from "node:fs";

const ENV_FILE = ".env.n8n";

if (!existsSync(ENV_FILE)) {
  const secret = () => randomBytes(32).toString("hex");
  writeFileSync(
    ENV_FILE,
    [
      `N8N_ENCRYPTION_KEY=${secret()}`,
      `CONVEX_TO_N8N_SECRET=${secret()}`,
      `N8N_TO_CONVEX_SECRET=${secret()}`,
      "# How Convex reaches n8n, and how n8n (inside Docker) reaches Convex.",
      "N8N_WEBHOOK_URL=http://127.0.0.1:5678/webhook/loan-event",
      "CONVEX_SITE_URL=http://host.docker.internal:3211",
      "",
    ].join("\n"),
    { mode: 0o600 },
  );
  console.log(`Created ${ENV_FILE} with new random secrets`);
}

const env = Object.fromEntries(
  readFileSync(ENV_FILE, "utf8")
    .split("\n")
    .filter((line) => /^[A-Z]/.test(line))
    .map((line) => {
      const at = line.indexOf("=");
      return [line.slice(0, at), line.slice(at + 1).trim()];
    }),
);

const compose = (args, input) =>
  execFileSync("docker", ["compose", "--env-file", ENV_FILE, ...args], {
    input,
    stdio: [input ? "pipe" : "ignore", "inherit", "inherit"],
  });

/**
 * Runs n8n commands in a one-off container while the server is stopped, so
 * the two never compete for the SQLite database. Input arrives on stdin and
 * never touches the disk outside that container, which is deleted afterwards.
 */
const n8nCli = (command, data) =>
  compose(
    ["run", "--rm", "--no-deps", "-T", "--entrypoint", "sh", "n8n", "-c", command],
    data && JSON.stringify(data),
  );
const importInto = (what, data) =>
  n8nCli(`cat > /tmp/import.json && n8n import:${what} --input=/tmp/import.json`, data);

compose(["stop", "n8n"]);

importInto("credentials", [
  {
    id: "lendloopToConvex",
    name: "LendLoop: sign requests to Convex",
    type: "crypto",
    data: { hmacSecret: env.N8N_TO_CONVEX_SECRET },
  },
  {
    id: "lendloopFromConvex",
    name: "LendLoop: verify requests from Convex",
    type: "crypto",
    data: { hmacSecret: env.CONVEX_TO_N8N_SECRET },
  },
  {
    id: "lendloopSmtp",
    name: "LendLoop: SMTP",
    type: "smtp",
    data: { host: "mailpit", port: 1025, secure: false, disableStartTls: true },
  },
]);

const workflows = readdirSync("n8n/workflows").map((file) =>
  JSON.parse(readFileSync(`n8n/workflows/${file}`, "utf8")),
);
for (const node of workflows.flatMap((w) => w.nodes)) {
  if (node.name !== "Config") continue;
  for (const field of node.parameters.assignments.assignments) {
    if (field.name === "convexSiteUrl") field.value = env.CONVEX_SITE_URL;
  }
}
importInto("workflow", workflows);
n8nCli(
  workflows.map(({ id }) => `n8n publish:workflow --id=${id}`).join(" && "),
);
compose(["up", "-d", "--wait"]);

for (const name of [
  "N8N_WEBHOOK_URL",
  "CONVEX_TO_N8N_SECRET",
  "N8N_TO_CONVEX_SECRET",
]) {
  // Passed through stdin so secrets don't show up in the process list.
  execFileSync("npx", ["convex", "env", "set", name], {
    input: env[name],
    stdio: ["pipe", "inherit", "inherit"],
  });
}

console.log("\nReady. n8n: http://localhost:5678  Inbox: http://localhost:8025");
