type SearchableSnippet = {
  title: string;
  description: string;
  language: string;
  code: string;
};

export function filterSnippetsByQuery<T extends SearchableSnippet>(snippets: T[], query: string): T[] {
  const normalizedQuery = query.trim().toLowerCase();

  if (!normalizedQuery) {
    return snippets;
  }

  return snippets.filter((snippet) => {
    const haystack = [snippet.title, snippet.description, snippet.language, snippet.code]
      .join(" ").toLowerCase();
    return haystack.includes(normalizedQuery);
  });
}
