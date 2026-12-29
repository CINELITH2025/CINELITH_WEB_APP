const IGNORED = new Set(["a", "an", "and", "for", "in", "of", "on", "or", "the", "to"]);

const DEVA_CONS = {
  क: "k", ख: "kh", ग: "g", घ: "gh", ङ: "n",
  च: "ch", छ: "chh", ज: "j", झ: "jh", ञ: "n",
  ट: "t", ठ: "th", ड: "d", ढ: "dh", ण: "n",
  त: "t", थ: "th", द: "d", ध: "dh", न: "n",
  प: "p", फ: "ph", ब: "b", भ: "bh", म: "m",
  य: "y", र: "r", ल: "l", व: "v", श: "sh", ष: "sh", स: "s", ह: "h",
  क्ष: "ksh", त्र: "tr", ज्ञ: "gy", श्र: "shr",
  क़: "q", ख़: "kh", ग़: "gh", ज़: "z", ड़: "d", ढ़: "dh", फ़: "f"
};

const DEVA_VOWELS = {
  अ: "a", आ: "aa", इ: "i", ई: "ee", उ: "u", ऊ: "oo", ऋ: "ri",
  ए: "e", ऐ: "ai", ओ: "o", औ: "au"
};

const DEVA_MATRA = {
  "ा": "aa", "ि": "i", "ी": "ee", "ु": "u", "ू": "oo", "ृ": "ri",
  "े": "e", "ै": "ai", "ो": "o", "ौ": "au", "ं": "n", "ँ": "n", "ः": "h"
};

const LATIN_CONS = [
  ["ksh", "क्ष"], ["gy", "ज्ञ"], ["shr", "श्र"], ["chh", "छ"],
  ["kh", "ख"], ["gh", "घ"], ["ch", "च"], ["jh", "झ"],
  ["th", "थ"], ["dh", "ध"], ["ph", "फ"], ["bh", "भ"],
  ["sh", "श"], ["zh", "ष"],
  ["k", "क"], ["g", "ग"], ["c", "क"], ["j", "ज"], ["t", "त"], ["d", "द"],
  ["n", "न"], ["p", "प"], ["b", "ब"], ["m", "म"], ["y", "य"], ["r", "र"],
  ["l", "ल"], ["v", "व"], ["w", "व"], ["s", "स"], ["h", "ह"],
  ["f", "फ"], ["z", "ज"], ["q", "क"], ["x", "क्स"]
];

const LATIN_VOWELS = [
  ["aa", ["आ", "ा"]], ["ee", ["ई", "ी"]], ["ii", ["ई", "ी"]],
  ["oo", ["ऊ", "ू"]], ["uu", ["ऊ", "ू"]], ["ai", ["ऐ", "ै"]], ["au", ["औ", "ौ"]],
  ["a", ["अ", ""]], ["i", ["इ", "ि"]], ["u", ["उ", "ु"]],
  ["e", ["ए", "े"]], ["o", ["ओ", "ो"]]
];

const isLatinLetter = (char) => /[a-z]/i.test(char);
const isDevanagari = (value) => /[\u0900-\u097F]/.test(value);

export const collectSearchNames = (hit = {}) => {
  const names = [
    hit.name,
    hit.title,
    hit.name_translated,
    hit.extended_title,
    ...(Array.isArray(hit.aliases) ? hit.aliases : []),
    ...Object.values(hit.translations || {})
  ];
  return [...new Set(names.map((value) => String(value || "").trim()).filter(Boolean))];
};

export const displaySearchTitle = (hit = {}) =>
  String(hit.translations?.eng || hit.name_translated || hit.name || hit.title || "Untitled").trim();

export const normalizeSearchText = (value) => String(value || "")
  .normalize("NFKD")
  .replace(/[\u0300-\u036f]/g, "")
  .toLowerCase()
  .replace(/[^\p{L}\p{N}]+/gu, " ")
  .trim();

export const transliterateToLatin = (value) => {
  const input = String(value || "");
  if (!isDevanagari(input)) return normalizeSearchText(input);
  let out = "";
  for (let i = 0; i < input.length; i += 1) {
    const pair = input.slice(i, i + 2);
    if (DEVA_CONS[pair]) {
      out += DEVA_CONS[pair];
      i += 1;
      continue;
    }
    const char = input[i];
    if (DEVA_CONS[char]) {
      const next = input[i + 1];
      out += DEVA_CONS[char];
      if (!DEVA_MATRA[next] && next !== "्" && DEVA_CONS[next]) out += "a";
      continue;
    }
    if (char === "्") continue;
    if (DEVA_VOWELS[char]) {
      out += DEVA_VOWELS[char];
      continue;
    }
    if (DEVA_MATRA[char]) {
      out += DEVA_MATRA[char];
      continue;
    }
    if (char === " ") out += " ";
  }
  return normalizeSearchText(out);
};

const takeToken = (source, index, table) => {
  for (const [latin, mapped] of table) {
    if (source.startsWith(latin, index)) return { latin, mapped, next: index + latin.length };
  }
  return null;
};

const latinWordToDevanagari = (word) => {
  const source = String(word || "").toLowerCase().replace(/[^a-z]/g, "");
  if (!source) return "";
  let out = "";
  let i = 0;
  let pendingCons = "";
  const flushCons = (vowel) => {
    if (!pendingCons) return;
    out += pendingCons;
    if (vowel) out += vowel[1];
    pendingCons = "";
  };

  while (i < source.length) {
    const vowel = takeToken(source, i, LATIN_VOWELS);
    if (vowel) {
      if (pendingCons) flushCons(vowel.mapped);
      else out += vowel.mapped[0];
      i = vowel.next;
      continue;
    }

    const cons = takeToken(source, i, LATIN_CONS);
    if (!cons) {
      i += 1;
      continue;
    }
    if (source[cons.next] === cons.latin && cons.latin.length === 1 && cons.latin !== "h") {
      i = cons.next;
      continue;
    }

    if ((cons.latin === "n" || cons.latin === "m") && i + 1 < source.length) {
      const nextCons = takeToken(source, i + 1, LATIN_CONS);
      if (nextCons && !["n", "m", "y", "r", "l", "v", "w"].includes(nextCons.latin)) {
        flushCons();
        out += "ं";
        i = cons.next;
        continue;
      }
    }

    flushCons();
    pendingCons = cons.mapped;
    i = cons.next;
  }
  flushCons();
  return out;
};

export const latinToDevanagari = (value) => String(value || "")
  .split(/\s+/)
  .map((word) => latinWordToDevanagari(word) || word)
  .join(" ")
  .trim();

export const expandSearchQueries = (query) => {
  const original = String(query || "").trim();
  if (!original) return [];
  const variants = [original];
  if ([...original].some(isLatinLetter) && !isDevanagari(original)) {
    const hindi = latinToDevanagari(original);
    if (hindi && hindi !== original) variants.push(hindi);
  }
  return [...new Set(variants)];
};

const damerauLevenshtein = (a, b) => {
  const left = String(a || "");
  const right = String(b || "");
  if (left === right) return 0;
  if (!left.length) return right.length;
  if (!right.length) return left.length;
  const rows = left.length + 1;
  const cols = right.length + 1;
  const dist = Array.from({ length: rows }, () => new Array(cols).fill(0));
  for (let i = 0; i < rows; i += 1) dist[i][0] = i;
  for (let j = 0; j < cols; j += 1) dist[0][j] = j;
  for (let i = 1; i < rows; i += 1) {
    for (let j = 1; j < cols; j += 1) {
      const cost = left[i - 1] === right[j - 1] ? 0 : 1;
      dist[i][j] = Math.min(
        dist[i - 1][j] + 1,
        dist[i][j - 1] + 1,
        dist[i - 1][j - 1] + cost
      );
      if (i > 1 && j > 1 && left[i - 1] === right[j - 2] && left[i - 2] === right[j - 1]) {
        dist[i][j] = Math.min(dist[i][j], dist[i - 2][j - 2] + 1);
      }
    }
  }
  return dist[left.length][right.length];
};

const allowedEdits = (term) => {
  if (term.length <= 3) return 0;
  if (term.length <= 6) return 1;
  return 2;
};

const tokensOf = (value) => normalizeSearchText(value).split(/\s+/).filter(Boolean);

const latinForms = (value) => {
  const normalized = normalizeSearchText(value);
  const latin = transliterateToLatin(value);
  return [...new Set([normalized, latin].filter(Boolean))];
};

const tokenScore = (queryTerm, titleTerm) => {
  if (!queryTerm || !titleTerm) return 0;
  if (queryTerm === titleTerm) return 100;
  if (titleTerm.startsWith(queryTerm) || queryTerm.startsWith(titleTerm)) {
    const shorter = Math.min(queryTerm.length, titleTerm.length);
    if (shorter >= 3) return 82;
  }
  const sameStart = queryTerm[0] === titleTerm[0]
    || (queryTerm.length > 1 && titleTerm.length > 1 && queryTerm[0] === titleTerm[1] && queryTerm[1] === titleTerm[0]);
  if (!sameStart) return 0;
  const edits = damerauLevenshtein(queryTerm, titleTerm);
  if (edits <= allowedEdits(queryTerm) || edits <= allowedEdits(titleTerm)) {
    return Math.max(55, 90 - edits * 12);
  }
  return 0;
};

export const scoreSearchText = (query, candidate) => {
  const queryForms = latinForms(query);
  const candidateForms = latinForms(candidate);
  let best = 0;

  for (const q of queryForms) {
    for (const c of candidateForms) {
      if (!q || !c) continue;
      if (q === c) best = Math.max(best, 100);
      else if (c.startsWith(q) || q.startsWith(c)) best = Math.max(best, 88);
      else if (
        c.startsWith(`${q} `) || c.endsWith(` ${q}`) || c.includes(` ${q} `) ||
        q.startsWith(`${c} `) || q.endsWith(` ${c}`) || q.includes(` ${c} `)
      ) best = Math.max(best, 76);

      const qTokens = q.split(/\s+/).filter((term) => term && !IGNORED.has(term));
      const cTokens = c.split(/\s+/).filter(Boolean);
      if (qTokens.length && cTokens.length) {
        const scores = qTokens.map((term) => Math.max(0, ...cTokens.map((titleTerm) => tokenScore(term, titleTerm))));
        if (scores.every((score) => score > 0)) {
          const avg = scores.reduce((sum, score) => sum + score, 0) / scores.length;
          const extraTokens = Math.max(0, cTokens.filter((term) => !IGNORED.has(term)).length - qTokens.length);
          best = Math.max(best, avg - extraTokens * 6);
        }
      }

      const compactQ = q.replace(/\s+/g, "");
      const compactC = c.replace(/\s+/g, "");
      const compactEdits = damerauLevenshtein(compactQ, compactC);
      const compactSameStart = compactQ[0] === compactC[0]
        || (compactQ.length > 1 && compactC.length > 1 && compactQ[0] === compactC[1] && compactQ[1] === compactC[0]);
      if (compactSameStart && compactQ.length >= 4 && compactEdits <= allowedEdits(compactQ) + 1) {
        best = Math.max(best, 84 - compactEdits * 10);
      }
    }
  }
  return best;
};

const isLatinQuery = (query) => /[a-z]/i.test(String(query || "")) && !isDevanagari(query);

export const scoreSearchHit = (query, hit) => {
  const names = collectSearchNames(hit);
  if (!names.length) return 0;
  if (isLatinQuery(query)) {
    const latinNames = names.filter((name) => /[a-z]/i.test(name));
    if (latinNames.length) return Math.max(...latinNames.map((name) => scoreSearchText(query, name)));
  }
  return Math.max(...names.map((name) => scoreSearchText(query, name)));
};

export const matchesSearchQuery = (query, hitOrName) => {
  const score = typeof hitOrName === "string"
    ? scoreSearchText(query, hitOrName)
    : scoreSearchHit(query, hitOrName);
  return score >= 52;
};

export const rankSearchHits = (query, hits = [], { minScore = 52, limit = 40 } = {}) =>
  hits
    .map((hit) => ({ hit, score: scoreSearchHit(query, hit) }))
    .filter((row) => row.score >= minScore)
    .sort((a, b) => b.score - a.score || String(displaySearchTitle(a.hit)).localeCompare(String(displaySearchTitle(b.hit))))
    .slice(0, limit)
    .map((row) => row.hit);
