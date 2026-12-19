import { spawn } from "node:child_process";
import { tmpdir } from "node:os";

export class CopilotUnavailableError extends Error {
  constructor() {
    super("GitHub Copilot CLI is unavailable or not signed in. Try again after signing in.");
    this.name = "CopilotUnavailableError";
  }
}

export function invokeCopilotCli(system: string, user: string): Promise<string> {
  const prompt = `${system}\n\nRequest:\n${user}`;
  return new Promise((resolve, reject) => {
    let output = "";
    let settled = false;
    const child = spawn(
      "copilot",
      [
        "-C", tmpdir(),
        "--no-custom-instructions",
        "--available-tools", "none",
        "--silent",
        "-p", prompt,
      ],
      {
        cwd: tmpdir(),
        windowsHide: true,
        stdio: ["ignore", "pipe", "ignore"],
      },
    );
    const timeout = setTimeout(() => {
      child.kill();
      finish(undefined, new CopilotUnavailableError());
    }, 45000);
    function finish(value?: string, error?: Error) {
      if (settled) return;
      settled = true;
      clearTimeout(timeout);
      if (error) reject(error);
      else resolve(value ?? "");
    }
    child.stdout.on("data", (chunk: Buffer) => {
      if (settled) return;
      if (output.length + chunk.length > 12000) {
        child.kill();
        finish(undefined, new CopilotUnavailableError());
        return;
      }
      output += chunk.toString("utf8");
    });
    child.once("error", () => finish(undefined, new CopilotUnavailableError()));
    child.once("close", (code) => {
      const answer = output.trim();
      if (code !== 0 || !answer) {
        finish(undefined, new CopilotUnavailableError());
        return;
      }
      finish(answer);
    });
  });
}
