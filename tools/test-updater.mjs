import { spawn } from "node:child_process";
import { createReadStream, readFileSync } from "node:fs";
import { createServer } from "node:http";
import { basename } from "node:path";

const { version } = JSON.parse(readFileSync("package.json", "utf8"));
const installer = process.argv[2] || `src-tauri/target/release/bundle/nsis/DB Editor F1 Manager_${version}_x64-setup.exe`;
const signature = readFileSync(installer + ".sig", "utf8").trim();

// Serve the signed bundle on loopback only. No signing key or GitHub token needed.
const server = createServer((req, res) => {
  if (req.url === "/setup.exe") {
    res.setHeader("Content-Type", "application/octet-stream");
    createReadStream(installer).on("error", () => res.destroy()).pipe(res);
    return;
  }
  if (req.url !== "/latest.json") {
    res.writeHead(404).end();
    return;
  }
  const url = `http://127.0.0.1:${server.address().port}/setup.exe`;
  res.setHeader("Content-Type", "application/json");
  res.end(JSON.stringify({ version, platforms: { "windows-x86_64": { signature, url } } }));
});

server.listen(0, "127.0.0.1", () => {
  console.log("Testing", basename(installer));
  const cargo = spawn("cargo", ["run", "--locked", "--example", "check_update", "--", String(server.address().port)], {
    cwd: "src-tauri", stdio: "inherit"
  });
  cargo.on("error", console.error);
  cargo.on("close", code => {
    server.close();
    process.exitCode = code ?? 1;
  });
});
