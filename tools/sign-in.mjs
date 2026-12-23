// node tools/sign-in.mjs   gets the bot its CDN key (cdn/MOD_HANDOFF.md, "device login") and writes it to .env.
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

export async function signIn({ base, envFile, fetch = globalThis.fetch, log = console.log,
  wait = ms => new Promise(done => setTimeout(done, ms)) }) {
  const post = (route, body) => fetch(`${base}${route}`, {
    method: "POST", signal: AbortSignal.timeout(30_000),
    ...(body && { headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) }),
  });
  const started = await (await post("/device/start")).json();
  if (!started.deviceId) throw new Error("Could not start sign-in. Try again later.");
  log(`Open ${started.verifyUrl}`);
  log(`Only press Allow if the website shows this code: ${started.code}`);

  for (let waited = 0; waited < started.expiresIn; waited += started.interval) {
    await wait(started.interval * 1000);
    let poll;
    try {
      poll = await (await post("/device/poll", { deviceId: started.deviceId })).json();
    } catch {
      continue;   // a dropped connection isn't an answer
    }
    if (poll.status === "pending" || !poll.status) continue;
    if (poll.status !== "approved") throw new Error(`Sign-in ended: ${poll.status}`);
    const lines = fs.existsSync(envFile) ? fs.readFileSync(envFile, "utf8").split(/\r?\n/) : [];
    const kept = lines.filter(line => line && !line.startsWith("CDN_KEY="));
    fs.writeFileSync(envFile, [...kept, `CDN_KEY=${poll.token}`, ""].join("\n"), { mode: 0o600 });
    log(`Signed in as ${poll.username}. The key is saved in ${envFile}.`);
    return;
  }
  throw new Error("Sign-in ended: expired");
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const envFile = path.join(path.dirname(fileURLToPath(import.meta.url)), "..", ".env");
  const saved = fs.existsSync(envFile) ? /^CDN_BASE_URL=(\S+)/m.exec(fs.readFileSync(envFile, "utf8"))?.[1] : undefined;
  await signIn({ base: (saved ?? "https://cdn.compuch.com").replace(/\/+$/, ""), envFile }).catch(error => {
    console.error(error.message);
    process.exitCode = 1;
  });
}
