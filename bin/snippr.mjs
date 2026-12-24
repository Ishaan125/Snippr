#!/usr/bin/env node

import { readFile } from "node:fs/promises";
import { resolve } from "node:path";

const apiUrl = (
  process.env.SNIPPR_API_URL ?? "http://localhost:3000"
).replace(/\/+$/, "");

async function requestSnippets(url = `${apiUrl}/api/snippets`, options) {
  const response = await fetch(url, options);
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
  const [command, ...args] = process.argv.slice(2);

  if (command === "get") {
    const url = new URL(`${apiUrl}/api/snippets`);
    let outputSingleSnippet = false;

    if (args[0] === "--search") {
      if (args.length !== 2 || !args[1].trim()) {
        throw new Error("Usage: npm run snippr -- get --search <query>");
      }

      url.searchParams.set("q", args[1]);
    } else if (args.length === 1) {
      url.searchParams.set("slug", args[0]);
      outputSingleSnippet = true;
    } else if (args.length > 0) {
      throw new Error("Usage: npm run snippr -- get [slug] | get --search <query>");
    }

    const result = await requestSnippets(url.toString());
    console.log(JSON.stringify(outputSingleSnippet ? result.data[0] : result.data, null, 2));
    return;
  }

  const [filePath, ...extraArgs] = args;

  if (command === "post" && filePath && extraArgs.length === 0) {
    const fileContents = await readFile(resolve(process.cwd(), filePath), "utf8");
    const snippet = JSON.parse(fileContents);
    const requiredFields = ["title", "description", "code", "language"];

    if (!snippet || typeof snippet !== "object" ||
      requiredFields.some((field) => typeof snippet[field] !== "string" || !snippet[field].trim())
    ) {
      throw new Error("JSON must include non-empty title, description, code, and language strings.");
    }

    const result = await requestSnippets(`${apiUrl}/api/snippets`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(snippet),
    });

    console.log(JSON.stringify(result, null, 2));
    return;
  }

  throw new Error("Usage: npm run snippr -- get [slug] | get --search <query> | post <snippet.json>");
}

main().catch((error) => {
  console.error(error instanceof Error ? error.message : error);
  process.exitCode = 1;
});
