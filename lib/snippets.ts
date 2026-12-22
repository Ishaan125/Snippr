import { GET as getSnippetsRoute } from "@/app/api/snippets/route";
import { filterSnippetsByQuery } from "@/lib/snippet-search";
import { Redis } from "@upstash/redis";
import { getSupabaseClient } from "@/lib/supabase";
import type { Snippet } from "@/types/snippet";

const POPULAR_SNIPPETS_CACHE_KEY = "popular_snippets";

async function getSnippetRecords(): Promise<Snippet[]> {
  const response = await getSnippetsRoute(new Request("http://localhost/api/snippets"));
  const payload = await response.json();
  const records = payload.data as Array<Record<string, unknown>>;

  return records.map((record) => ({
    id: Number(record.id ?? 0),
    slug: String(record.slug ?? ""),
    title: String(record.title ?? ""),
    description: String(record.description ?? ""),
    language: String(record.language ?? ""),
    code: String(record.code ?? ""),
    featured: Boolean(record.featured ?? false),
  }))
  .filter((snippet) => snippet.slug && snippet.title && snippet.code);
}

async function fetchPopularSnippets(): Promise<Snippet[]> {
  const { data, error } = await getSupabaseClient()
    .from("Snippets")
    .select("id, slug, title, description, language, code, featured")
    .eq("verified", true)
    .eq("featured", true)
    .order("id", { ascending: false });

  if (error) {
    throw new Error(`Failed to fetch popular snippets: ${error.message}`);
  }

  return (data ?? []).map((record) => ({
    id: Number(record.id ?? 0),
    slug: String(record.slug ?? ""),
    title: String(record.title ?? ""),
    description: String(record.description ?? ""),
    language: String(record.language ?? ""),
    code: String(record.code ?? ""),
    featured: Boolean(record.featured ?? false),
  }))
  .filter((snippet) => snippet.slug && snippet.title && snippet.code);
}

function createRedisClient() {
  const url = process.env.UPSTASH_REDIS_REST_URL;
  const token = process.env.UPSTASH_REDIS_REST_TOKEN;

  return url && token ? new Redis({ url, token }) : undefined;
}

export async function getPopularSnippets() {
  const redis = createRedisClient();

  if (redis) {
    try {
      const cachedSnippets = await redis.get<Snippet[]>(POPULAR_SNIPPETS_CACHE_KEY);
      if (Array.isArray(cachedSnippets)) {
        return cachedSnippets;
      }
    } catch (error) {
      console.error("Failed to read popular snippets from Redis:", error);
    }
  }

  const snippets = await fetchPopularSnippets();

  if (redis) {
    try {
      await redis.set(POPULAR_SNIPPETS_CACHE_KEY, snippets);
    } catch (error) {
      console.error("Failed to cache popular snippets in Redis:", error);
    }
  }

  return snippets;
}

export async function searchSnippets(query: string) {
  const snippets = await getSnippetRecords();
  return filterSnippetsByQuery(snippets, query);
}

export async function getSnippetBySlug(slug: string) {
  const snippets = await getSnippetRecords();
  return snippets.find((snippet) => snippet.slug === slug);
}

export async function copyToClipboard(text: string) {
  try {
    await navigator.clipboard.writeText(text);
    return true;
  }
  catch (error) {
    console.error("Failed to copy text to clipboard:", error);
    return false;
  }
}