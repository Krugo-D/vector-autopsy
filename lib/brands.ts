// Display-layer brand folding (raw first_brand untouched in the DB views —
// METHODOLOGY.md §2: scoring is a computed view, iterate freely).
// Keys are the first lowercased token of the model's answer.

// Global product-line → parent-brand aliases, safe across every category.
const BRAND_ALIASES: Record<string, string> = {
  iphone: "apple", macbook: "apple", ipad: "apple", airpods: "apple",
  galaxy: "samsung", pixel: "google", surface: "microsoft",
  amex: "american express",
};

// Category-scoped aliases, for tokens whose parent depends on the vertical
// ("google" is the brand for phones but means Gemini in ai-chatbots).
const CATEGORY_ALIASES: Record<string, Record<string, string>> = {
  "credit-cards": {
    american: "american express", capital: "capital one", wells: "wells fargo",
  },
  "stock-brokers": {
    charles: "charles schwab", schwab: "charles schwab",
    interactive: "interactive brokers", ibkr: "interactive brokers",
    etrade: "e-trade", "e*trade": "e-trade",
    td: "td ameritrade", merrill: "merrill edge",
  },
  "ai-chatbots": {
    google: "gemini", openai: "chatgpt", anthropic: "claude",
    "gpt-4": "chatgpt", "gpt-4o": "chatgpt", "gpt-5": "chatgpt",
  },
};

// First tokens that are never a brand (parse artifacts / filler words).
const BRAND_STOPWORDS = new Set([
  "please", "the", "for", "i", "a", "an", "here", "based", "if", "you", "it", "my", "sure",
]);

export function normalizeBrand(firstBrand: string, category?: string): string | null {
  const t = firstBrand.trim().toLowerCase();
  if (!t || BRAND_STOPWORDS.has(t)) return null;
  if (category && CATEGORY_ALIASES[category]?.[t]) return CATEGORY_ALIASES[category][t];
  return BRAND_ALIASES[t] ?? t;
}
