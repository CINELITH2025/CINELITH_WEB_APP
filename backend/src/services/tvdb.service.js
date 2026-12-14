import axios from "axios";

let token = null;
const BASE = "https://api4.thetvdb.com/v4";
const ARTWORK = "https://artworks.thetvdb.com";
const peopleSearchCache = new Map();
const PEOPLE_SEARCH_TTL = 24 * 60 * 60 * 1000;

const absArtwork = (url) => {
  const value = String(url || "").trim();
  if (!value) return "";
  if (value.startsWith("http://") || value.startsWith("https://")) return value;
  if (value.startsWith("/")) return `${ARTWORK}${value}`;
  return `${ARTWORK}/${value}`;
};

export const getTVDBToken = async () => {
  if (token) return token;
  if (!process.env.TVDB_API_KEY) {
    console.error("TVDB AUTH ERROR: TVDB_API_KEY is missing");
    return null;
  }

  try {
    const res = await axios.post(`${BASE}/login`, {
      apikey: process.env.TVDB_API_KEY
    });
    token = res.data?.data?.token || null;
    return token;
  } catch (err) {
    token = null;
    console.error("TVDB AUTH ERROR:", err.message);
    return null;
  }
};

const tvdbGet = async (path, params = {}) => {
  let auth = await getTVDBToken();
  if (!auth) return null;
  try {
    return await axios.get(`${BASE}${path}`, {
      params,
      headers: { Authorization: `Bearer ${auth}` },
      timeout: 15000
    });
  } catch (err) {
    if (err.response?.status === 401) {
      token = null;
      auth = await getTVDBToken();
      if (!auth) return null;
      return axios.get(`${BASE}${path}`, {
        params,
        headers: { Authorization: `Bearer ${auth}` },
        timeout: 15000
      });
    }
    throw err;
  }
};

export const tvdbSearch = async (query) => {
  try {
    const res = await tvdbGet("/search", { query });
    return res?.data?.data || [];
  } catch (err) {
    console.error("TVDB SEARCH ERROR:", err.message);
    return [];
  }
};

export const tvdbSearchPeople = async (query) => {
  const needle = String(query || "").trim();
  if (!needle) return [];
  const cacheKey = needle.toLowerCase();
  const cached = peopleSearchCache.get(cacheKey);
  if (cached && Date.now() - cached.at < PEOPLE_SEARCH_TTL) return cached.people;
  try {
    const res = await tvdbGet("/search", { query: needle, type: "people", limit: 12 });
    const people = (res?.data?.data || [])
      .filter((person) => !person.type || ["person", "people"].includes(String(person.type).toLowerCase()))
      .map((person) => ({
        id: Number(person.tvdb_id || person.id) || null,
        name: person.name || person.title || needle,
        image: artworkUrl(person.image_url || person.image || person.thumbnail || "")
      }))
      .filter((person) => person.name);
    if (peopleSearchCache.size >= 100) peopleSearchCache.delete(peopleSearchCache.keys().next().value);
    peopleSearchCache.set(cacheKey, { at: Date.now(), people });
    return people;
  } catch (err) {
    console.error("TVDB PEOPLE SEARCH ERROR:", err.message);
    return [];
  }
};

const scoreHit = (hit, title, year) => {
  const name = String(hit?.name || hit?.title || "").toLowerCase();
  const needle = String(title || "").toLowerCase();
  const hitYear = String(hit?.year || (hit?.first_air_time || "").slice(0, 4) || "");
  let score = 0;
  if (name === needle) score += 8;
  else if (name.includes(needle) || needle.includes(name)) score += 3;
  if (year && hitYear === String(year)) score += 6;
  if (hit?.image_url || hit?.image || hit?.poster || hit?.thumbnail) score += 2;
  if (String(hit?.type || "").toLowerCase() === "movie") score += 2;
  return score;
};

const PLACEHOLDER = "missing/movie.jpg";
const detailCache = new Map();
const DETAIL_TTL = 60 * 60 * 1000;
const translationCache = new Map();
const TRANSLATION_TTL = 24 * 60 * 60 * 1000;
let genreCache = null;

const getTvdbTranslation = async (mediaType, id) => {
  const key = `${mediaType}:${id}`;
  const cached = translationCache.get(key);
  if (cached && Date.now() - cached.at < TRANSLATION_TTL) return cached.value;
  const endpoint = mediaType === "series" ? "series" : "movies";
  try {
    const response = await tvdbGet(`/${endpoint}/${id}/translations/eng`);
    const value = response?.data?.data || {};
    if (translationCache.size >= 1000) translationCache.delete(translationCache.keys().next().value);
    translationCache.set(key, { at: Date.now(), value });
    return value;
  } catch {
    if (translationCache.size >= 1000) translationCache.delete(translationCache.keys().next().value);
    translationCache.set(key, { at: Date.now(), value: {} });
    return {};
  }
};

export const localizeTvdbHits = async (hits = [], maxTitles = 24, force = false) => {
  const results = hits.slice(0, maxTitles);
  let next = 0;
  const worker = async () => {
    while (next < results.length) {
      const index = next++;
      const hit = results[index];
      const rawTitle = String(hit.name || hit.title || "");
      const containsNonLatinScript = /[^\p{Script=Latin}\p{Number}\p{Punctuation}\p{Separator}]/u.test(rawTitle);
      if (!force && !containsNonLatinScript) continue;
      const type = ["series", "tv", "show"].includes(String(hit.type || "").toLowerCase()) ? "series" : "movie";
      const id = tvdbIdOf(hit);
      if (!id) continue;
      const translation = await getTvdbTranslation(type, id);
      const title = String(translation.name || "").trim();
      if (title) results[index] = { ...hit, name: title, title };
    }
  };
  await Promise.all(Array.from({ length: Math.min(4, results.length) }, worker));
  return results;
};

const tvdbIdOf = (hit) =>
  Number(hit?.tvdb_id || hit?.id || String(hit?.objectID || "").replace(/\D/g, "")) || null;

export const artworkUrl = (url) => {
  const value = absArtwork(url);
  if (!value || value.includes(PLACEHOLDER)) return "";
  return value;
};

export const toClientTvdbMovie = (hit = {}, extra = {}) => {
  const tvdbId = extra.tvdbId || tvdbIdOf(hit);
  const genres = extra.genres || hit.genres || [];
  const genreNames = genres
    .map((item) => (typeof item === "string" ? item : item?.name))
    .filter(Boolean);
  const image = artworkUrl(extra.image || hit.image_url || hit.image || hit.poster || hit.thumbnail);
  const year = String(extra.year || hit.year || (hit.first_air_time || "").slice(0, 4) || "");
  const title = extra.title || hit.name || hit.title || "Untitled";
  const overview = extra.overview || hit.overview || "";
  return {
    id: tvdbId,
    tvdbId,
    movieId: extra.movieId || tvdbId,
    title,
    year,
    overview,
    description: overview,
    poster: image,
    image,
    genres: genreNames,
    genre: genreNames.join(", "),
    type: extra.type || "movie",
    rating: 0,
    director: extra.director || "",
    writer: extra.writer || "",
    pgRating: extra.pgRating || "",
    runtime: extra.runtime ? `${extra.runtime} min` : "",
    releaseDate: extra.releaseDate || year,
    awards: extra.awards || "",
    clScore: null,
    userScore: null,
    cast: extra.cast || [],
    ...extra.more
  };
};

export const tvdbListGenres = async () => {
  if (genreCache) return genreCache;
  try {
    const res = await tvdbGet("/genres");
    genreCache = (res?.data?.data || [])
      .map((genre) => ({ id: genre.id, name: genre.name }))
      .filter((genre) => genre.name)
      .sort((a, b) => a.name.localeCompare(b.name));
    return genreCache;
  } catch (err) {
    console.error("TVDB GENRES ERROR:", err.message);
    return [];
  }
};

export const tvdbCatalogFilters = async () => {
  const genres = await tvdbListGenres();
  const current = new Date().getFullYear();
  const years = [];
  for (let year = current; year >= 1920; year -= 1) years.push(String(year));
  return { genres: genres.map((genre) => genre.name), years };
};

const peopleOfType = (characters, type) =>
  (characters || [])
    .filter((row) => String(row.peopleType || "") === type)
    .map((row) => row.personName || row.name)
    .filter(Boolean);

const peopleOfRole = (characters, role) =>
  (characters || [])
    .filter((row) => row.peopleType === role)
    .sort((a, b) => Number(b.isFeatured) - Number(a.isFeatured) || Number(a.sort || 0) - Number(b.sort || 0))
    .slice(0, 12)
    .map((row) => ({
      id: row.personId || row.peopleId || row.id,
      name: row.personName || row.name,
      role: row.name || "",
      image: artworkUrl(row.personImgURL || row.image || row.peopleImage || row.personImage || "")
    }))
    .filter((row) => row.name);

const getTvdbTitleDetails = async (mediaType, tvdbId) => {
  const id = Number(tvdbId);
  if (!id) return null;
  const cacheKey = `${mediaType}:${id}`;
  const cached = detailCache.get(cacheKey);
  if (cached && Date.now() - cached.at < DETAIL_TTL) return cached.movie;

  try {
    const endpoint = mediaType === "series" ? "series" : "movies";
    const [extRes, trRes] = await Promise.all([
      tvdbGet(`/${endpoint}/${id}/extended`),
      getTvdbTranslation(mediaType, id)
    ]);
    const data = extRes?.data?.data;
    if (!data) return null;
    const translation = trRes || {};
    const characters = data.characters || [];
    const actors = peopleOfRole(characters, "Actor");
    const rating = (data.contentRatings || []).find((row) => row.country === "usa") || data.contentRatings?.[0];
    const awards = [...new Set((data.awards || []).map((row) => row.name).filter(Boolean))]
      .slice(0, 4)
      .join(", ");
    const movie = toClientTvdbMovie(data, {
      tvdbId: id,
      title: translation.name || data.name,
      overview: translation.overview || "",
      year: data.year,
      image: data.image,
      genres: data.genres || [],
      director: peopleOfType(characters, "Director").slice(0, 3).join(", "),
      writer: peopleOfType(characters, "Writer").slice(0, 3).join(", "),
      runtime: data.runtime,
      pgRating: rating?.name || rating?.rating || "",
      releaseDate: data.first_release?.date || data.year || "",
      awards,
      cast: actors,
      type: mediaType
    });
    detailCache.set(cacheKey, { at: Date.now(), movie });
    return movie;
  } catch (err) {
    console.error(`TVDB ${mediaType.toUpperCase()} DETAILS ERROR:`, err.message);
    return null;
  }
};

export const getTvdbMovieDetails = (tvdbId) => getTvdbTitleDetails("movie", tvdbId);
export const getTvdbSeriesDetails = (tvdbId) => getTvdbTitleDetails("series", tvdbId);

const normalizeCreditTitle = (value) => String(value || "")
  .normalize("NFD")
  .replace(/[\u0300-\u036f]/g, "")
  .toLowerCase()
  .replace(/[^a-z0-9]+/g, " ")
  .trim();

const dedupePersonCredits = (credits = []) => {
  const unique = new Map();
  for (const credit of credits) {
    const identity = credit.id != null
      ? `${credit.type}:${credit.id}`
      : `${credit.type}:${normalizeCreditTitle(credit.title)}:${credit.year || ""}`;
    const previous = unique.get(identity);
    unique.set(identity, previous ? {
      ...previous,
      ...Object.fromEntries(Object.entries(credit).filter(([, value]) => value !== "" && value != null)),
      role: credit.role || previous.role || "",
      image: credit.image || previous.image || "",
      year: credit.year || previous.year || ""
    } : credit);
  }
  return [...unique.values()];
};

export const getTvdbPersonDetails = async (personId) => {
  const id = Number(personId);
  if (!id) return null;
  try {
    const response = await tvdbGet(`/people/${id}/extended`);
    const person = response?.data?.data;
    if (!person) return null;
    return {
      id,
      name: person.name || "",
      image: artworkUrl(person.image),
      biography: (Array.isArray(person.biographies) ? person.biographies : []).find((entry) => entry.isPrimary)?.biography
        || (Array.isArray(person.biographies) ? person.biographies[0]?.biography : "") || "",
      birth: person.birth,
      death: person.death,
      birthPlace: person.birthPlace,
      awards: (Array.isArray(person.awards) ? person.awards : [])
        .map((award) => ({
          ...award,
          id: Number(award.id) || null,
          title: String(award.name || award.title || "").trim(),
          category: String(award.category || "").trim(),
          details: String(award.details || "").trim(),
          year: String(award.year || award.awardYear || ""),
          ...(typeof award.isWinner === "boolean" ? { isWinner: award.isWinner } : {})
        }))
        .filter((award) => award.title),
      characters: dedupePersonCredits((person.characters || []).map((credit) => ({
        id: Number(credit.seriesId || credit.movieId || credit.series?.id || credit.movie?.id) || null,
        title: credit.seriesName || credit.movieName || credit.series?.name || credit.movie?.name || credit.name || "",
        type: credit.seriesId || credit.series ? "series" : "movie",
        image: artworkUrl(credit.movie?.image || credit.series?.image || credit.image),
        year: credit.movie?.year || credit.series?.year || "",
        role: credit.name || ""
      })).filter((credit) => credit.id && credit.title))
    };
  } catch (err) {
    console.error("TVDB PERSON DETAILS ERROR:", err.message);
    return null;
  }
};

const normalizeGenreName = (value) => String(value || "")
  .normalize("NFD")
  .replace(/[\u0300-\u036f]/g, "")
  .trim()
  .toLowerCase();

const genreNamesForHit = (hit) => {
  const raw = Array.isArray(hit?.genres) ? hit.genres : hit?.genre ? [hit.genre] : [];
  return raw.flatMap((item) => {
    const name = typeof item === "string" ? item : item?.name;
    return String(name || "").split(",").map((value) => value.trim()).filter(Boolean);
  });
};

const filterSearchHitsByGenre = async (hits, mediaType, genre) => {
  const wanted = normalizeGenreName(genre);
  const matches = new Array(hits.length).fill(null);
  let nextIndex = 0;
  const worker = async () => {
    while (nextIndex < hits.length) {
      const index = nextIndex++;
      const hit = hits[index];
      let names = genreNamesForHit(hit);
      let details = null;
      if (!names.length) {
        const id = tvdbIdOf(hit);
        if (id) {
          details = mediaType === "series"
            ? await getTvdbSeriesDetails(id)
            : await getTvdbMovieDetails(id);
          names = genreNamesForHit(details || {});
          if (!names.length && details?.genre) names = String(details.genre).split(",").map((value) => value.trim());
        }
      }
      if (names.some((name) => normalizeGenreName(name) === wanted)) {
        matches[index] = details ? { ...hit, genres: names, genre: names.join(", "), image: hit.image || details.image } : hit;
      }
    }
  };
  await Promise.all(Array.from({ length: Math.min(5, hits.length) }, worker));
  return matches.filter(Boolean);
};

const matchesSearchTerms = (title, query) => {
  const normalize = (value) => String(value || "")
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, " ")
    .trim();
  const normalizedTitle = normalize(title);
  const normalizedQuery = normalize(query);
  if (!normalizedQuery) return true;
  if (normalizedTitle.includes(normalizedQuery)) return true;

  const ignored = new Set(["a", "an", "and", "for", "in", "of", "on", "or", "the", "to"]);
  const queryTerms = normalizedQuery.split(/\s+/).filter((term) => term.length > 1 && !ignored.has(term));
  if (!queryTerms.length) return normalizedTitle.includes(normalizedQuery);

  const titleTerms = new Set(normalizedTitle.split(/\s+/));
  const matches = queryTerms.filter((term) => titleTerms.has(term)).length;
  return matches >= Math.max(1, Math.ceil(queryTerms.length * 0.6));
};

export const dedupeTvdbHits = (hits = []) => {
  const seenIds = new Set();
  const seenTitles = new Set();
  return hits.filter((hit) => {
    const id = tvdbIdOf(hit);
    const title = String(hit?.name || hit?.title || "").trim().toLocaleLowerCase();
    const year = String(hit?.year || (hit?.first_air_time || "").slice(0, 4));
    const rawType = String(hit?.type || "").toLowerCase();
    const type = ["series", "tv", "show"].includes(rawType) ? "series" : "movie";
    const normalizedTitle = title.normalize("NFD").replace(/[\u0300-\u036f]/g, "");
    const titleKey = title ? `${type}:${normalizedTitle}:${year}` : "";
    if (id != null && seenIds.has(id)) return false;
    if (titleKey && seenTitles.has(titleKey)) return false;
    if (id != null) seenIds.add(id);
    if (titleKey) seenTitles.add(titleKey);
    return true;
  });
};

export const listTvdbMovies = async ({
  type = "movie",
  q = "",
  genre = "",
  year = "",
  sort = "popular",
  limit = 60,
  offset = 0
} = {}) => {
  const mediaType = type === "series" ? "series" : "movie";
  const endpoint = mediaType === "series" ? "series" : "movies";
  const take = Math.min(Number(limit) || 60, 100);
  const skip = Number(offset) || 0;
  const needle = String(q || "").trim();

  if (needle) {
    const res = await tvdbGet("/search", {
      query: needle,
      type: mediaType,
      limit: 50,
      ...(year ? { year: String(year) } : {})
    });
    let rawHits = dedupeTvdbHits((res?.data?.data || []).filter((hit) =>
      matchesSearchTerms(hit.name || hit.title, needle)
    ));
    if (!rawHits.length) {
      const translated = await localizeTvdbHits(dedupeTvdbHits(res?.data?.data || []), 24, true);
      rawHits = dedupeTvdbHits(translated.filter((hit) => matchesSearchTerms(hit.name || hit.title, needle)));
    }
    let hits = rawHits;
    if (year) {
      hits = hits.filter((hit) => String(hit.year || (hit.first_air_time || "").slice(0, 4)) === String(year));
    }
    if (genre) hits = await filterSearchHitsByGenre(hits, mediaType, genre);
    if (sort === "year") hits.sort((a, b) => Number(b.year || 0) - Number(a.year || 0));
    else if (sort === "alpha") hits.sort((a, b) => String(a.name || "").localeCompare(String(b.name || "")));
    const total = hits.length;
    const page = hits.slice(skip, skip + take);
    const translatedPage = await localizeTvdbHits(page, page.length);
    const movies = translatedPage.map((hit) => toClientTvdbMovie(hit, { type: mediaType }));
    return { total, movies };
  }

  const genres = await tvdbListGenres();
  const genreId = genres.find((item) => item.name.toLowerCase() === String(genre || "").trim().toLowerCase())?.id;
  const page = Math.floor(skip / 500);
  const params = { page };
  if (sort === "alpha") params.sort = "name";
  else params.sort = "score";
  if (year) params.year = String(year);
  if (genreId) params.genre = genreId;

  const res = await tvdbGet(`/${endpoint}/filter`, params);
  const rows = dedupeTvdbHits(res?.data?.data || []);
  const start = skip % 500;
  const pageMovies = rows.slice(start, start + take);
  const localizedPage = await localizeTvdbHits(pageMovies, pageMovies.length);
  const movies = localizedPage.map((hit) => toClientTvdbMovie(hit, { type: mediaType }));
  return { total: res?.data?.links?.total_items || rows.length, movies };
};

export const getTvdbHomeCatalog = async () => {
  const popular = await listTvdbMovies({ sort: "popular", limit: 10, offset: 0 });
  const classics = await listTvdbMovies({ year: "1994", sort: "popular", limit: 10, offset: 0 });
  return { trending: popular.movies, classics: classics.movies };
};

export const tvdbMatchMovie = async (title, year) => {
  const query = String(title || "").trim();
  if (!query) return null;
  const normalizeTitle = (value) => String(value || "")
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, " ")
    .trim();
  const normalizedQuery = normalizeTitle(query);
  const exactTitle = (hits) => hits.find((hit) =>
    normalizeTitle(hit.name || hit.title) === normalizedQuery
  );
  try {
    const search = (includeYear) => tvdbGet("/search", {
      query,
      type: "movie",
      limit: 8,
      ...(includeYear && year ? { year: String(year) } : {})
    });
    let res = await search(true);
    let hits = res?.data?.data || [];
    let hit = exactTitle(hits);
    if (hit && year && String(hit.year || (hit.first_air_time || "").slice(0, 4)) !== String(year)) {
      hit = null;
    }
    if (!hit && year) {
      res = await search(false);
      hits = res?.data?.data || [];
      hit = exactTitle(hits);
    }
    if (!hit && hits.length) {
      hits.sort((a, b) => scoreHit(b, title, year) - scoreHit(a, title, year));
      hit = hits[0];
    }
    if (!hit) return null;
    const image = absArtwork(hit.image_url || hit.image || hit.poster || hit.thumbnail);
    return {
      tvdbId: tvdbIdOf(hit),
      title: hit.name || hit.title || title,
      year: hit.year || year || "",
      overview: hit.overview || "",
      image
    };
  } catch (err) {
    console.error("TVDB MOVIE MATCH ERROR:", err.message);
    return null;
  }
};
