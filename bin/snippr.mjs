import { readFile } from "node:fs/promises";
import { resolve } from "node:path";

const apiUrl = (
  process.env.SNIPPR_API_URL ?? "http://localhost:3000"
).replace(/\/+$/, "");

async function requestSnippets(options) {
  const response = await fetch(`${apiUrl}/api/snippets`, options);
  const text = await response.text();

  let result;
  try {
    result = JSON.parse(text);
  } catch {
    throw new Error(`API returned invalid JSON (HTTP ${response.status}).`);
  }

  if (!response.ok || result.success === false) {
    throw new Error(result.error ?? `Request failed (HTTP ${response.status}).`);
  }

  return result;
}

async function main() {
  const [command, filePath, ...extraArgs] = process.argv.slice(2);

  if (command === "get" && !filePath) {
    const result = await requestSnippets();
    console.log(JSON.stringify(result.data, null, 2));
    return;
  }

  if (command === "post" && filePath && extraArgs.length === 0) {
    const fileContents = await readFile(resolve(process.cwd(), filePath), "utf8");
    const snippet = JSON.parse(fileContents);
    const requiredFields = ["title", "description", "code", "language"];

    if (
      !snippet ||
      typeof snippet !== "object" ||
      requiredFields.some((field) => typeof snippet[field] !== "string" || !snippet[field].trim())
    ) {
      throw new Error("JSON must include non-empty title, description, code, and language strings.");
    }

    const result = await requestSnippets({
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(snippet),
    });

    console.log(JSON.stringify(result, null, 2));
    return;
  }

  throw new Error("Usage: npm run snippr -- get | post <snippet.json>");
}

main().catch((error) => {
  console.error(error instanceof Error ? error.message : error);
  process.exitCode = 1;
});
