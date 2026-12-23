// Puts examples/ask-a-desk together and serves it on this machine. It asks the live transit
// desk, or another one if you give its address.

import { execFileSync } from "node:child_process";
import { cpSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { listen, serveFile } from "./dev.mjs";
import { ROOT, originsFor } from "./targets.mjs";

const path = (name) => fileURLToPath(new URL(name, ROOT));
const EXAMPLE = "http://127.0.0.1:8130";

export async function startExample(desk = originsFor("live").transit) {
  const out = path("dist/example/");
  rmSync(out, { recursive: true, force: true });
  cpSync(path("examples/ask-a-desk"), out, { recursive: true });
  cpSync(path("vendor/agentify/runtime"), `${out}runtime`, { recursive: true });
  for (const name of ["vocab.js", "when.js"]) cpSync(path(`olpk-spec/${name}`), `${out}olpk/${name}`);
  for (const name of ["hostel_helper.hocon", "agent-manifest.json"]) {
    writeFileSync(out + name, readFileSync(out + name, "utf8").replaceAll(originsFor("live").transit, desk));
  }
  execFileSync(process.execPath, [path("vendor/agentify/scripts/build_network.mjs"), `${out}hostel_helper.hocon`, "--manifest", `${out}agent-manifest.json`]);
  const server = await listen(EXAMPLE, (request) => serveFile(out, new URL(request.url).pathname));
  return { origin: EXAMPLE, close: () => new Promise((done) => server.close(done)) };
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const { origin } = await startExample(process.argv[2]);
  console.log(`${origin}/`);
}
