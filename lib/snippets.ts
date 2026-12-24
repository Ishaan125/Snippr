import { filterSnippetsByQuery } from "@/lib/snippet-search";
import { Redis } from "@upstash/redis";
import { getSupabaseClient } from "@/lib/supabase";
import type { Snippet } from "@/types/snippet";
import{ NextResponse } from "next/server";

const POPULAR_SNIPPETS_CACHE_KEY = "popular_snippets";

export async function getSnippetsRoute(request: Request) {
  try {
    const supabase = getSupabaseClient();
    const searchParams = new URL(request.url).searchParams;
    const slug = searchParams.get("slug");
    const searchQuery = searchParams.get("q");

    if (slug !== null && !slug.trim()) {
      return NextResponse.json({ success: false, error: "Slug cannot be empty." }, { status: 400 });
    }

    if (searchQuery !== null && !searchQuery.trim()) {
      return NextResponse.json({ success: false, error: "Search query cannot be empty." }, { status: 400 });
    }

    if (slug && searchQuery !== null) {
      return NextResponse.json({ success: false, error: "Use either slug or q, not both." }, { status: 400 });
    }

    let query = supabase.from("Snippets").select("*").order("id", { ascending: false }).eq("verified", true);

    if (slug) {
      query = query.eq("slug", slug).limit(1);
    }

    const { data, error } = await query;

    if (error) {
      return NextResponse.json({ success: false, error: error.message }, { status: 500 });
    }

    if (slug && !data?.length) {
      return NextResponse.json({ success: false, error: "Snippet not found." }, { status: 404 });
    }

    const snippets = data ?? [];
    return NextResponse.json({
      success: true,
      data: searchQuery ? filterSnippetsByQuery(snippets, searchQuery) : snippets,
    });
  }
  catch (error) {
    return NextResponse.json(
      {
        success: false,
        error: error instanceof Error ? error.message : "Unknown error",
        hint: typeof error === "object" && error !== null && "hint" in error ? error.hint : null,
      },
      { status: 500 }
    );
  }
}

async function getSnippetRecords(featuredOnly = false): Promise<Snippet[]> {
  let query = getSupabaseClient()
    .from("Snippets")
    .select("id, slug, title, description, language, code, featured")
    .eq("verified", true)
    .order("id", { ascending: false });

  if (featuredOnly) {
    query = query.eq("featured", true);
  }

  const { data, error } = await query;

  if (error) {
    throw new Error(`Failed to fetch snippets: ${error.message}`);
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

  const snippets = await getSnippetRecords(true);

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
