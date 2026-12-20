import fs from "fs";
import path from "path";
import { fileURLToPath } from "url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const DATA_PATH = path.join(__dirname, "../../data/knn-recommend.json");
const N_MOVIES_TO_RECOMMEND = 10;

let index = null;

export const invalidateRecommendIndex = () => {
  index = null;
};

const loadIndex = () => {
  if (index) return index;
  if (!fs.existsSync(DATA_PATH)) {
    throw new Error("Recommendation index missing. Run backend/scripts/build_knn_recommender.py");
  }
  const raw = JSON.parse(fs.readFileSync(DATA_PATH, "utf8"));
  const byId = new Map();
  const byTitle = [];
  for (const movie of raw.movies || []) {
    byId.set(Number(movie.movieId), movie);
    byTitle.push({
      movieId: Number(movie.movieId),
      title: String(movie.title || "").toLowerCase()
    });
  }
  index = { raw, byId, byTitle };
  return index;
};

const resolvePosterUrl = (url) => {
  if (!url || typeof url !== "string") return "";
  if (url.includes("artworks.thetvdb.com")) return url;
  if (url.includes("image.tmdb.org/t/p/w342")) {
    return url.replace("/t/p/w342", "/t/p/w185");
  }
  return url;
};

const hydrate = (movie, extra = {}) => {
  if (!movie) return null;
  const poster = resolvePosterUrl(movie.poster);
  return {
    movieId: movie.movieId,
    tmdbId: movie.tmdbId,
    tvdbId: movie.tvdbId || null,
    title: movie.title,
    year: movie.year,
    overview: movie.overview,
    poster,
    image: poster || "/images/poster_1.png",
    genres: movie.genres || [],
    ...extra
  };
};

const matchMovie = (query) => {
  const { byTitle, byId } = loadIndex();
  const needle = String(query || "").trim().toLowerCase();
  if (!needle) return null;
  const exact = byTitle.find((item) => item.title === needle);
  if (exact) return byId.get(exact.movieId);
  const contains = byTitle.find((item) => item.title.includes(needle));
  return contains ? byId.get(contains.movieId) : null;
};

export const findCatalogMovie = ({ title, movieId, tvdbId, year } = {}) => {
  const { raw, byId } = loadIndex();
  if (tvdbId != null) {
    const byTvdb = (raw.movies || []).find((movie) => Number(movie.tvdbId) === Number(tvdbId));
    if (byTvdb) return byTvdb;
  }
  if (movieId != null) {
    const byMovieId = byId.get(Number(movieId));
    if (byMovieId) return byMovieId;
  }
  if (title) {
    const needle = String(title).trim().toLowerCase();
    const exact = (raw.movies || []).filter((movie) => String(movie.title || "").trim().toLowerCase() === needle);
    if (year) {
      const matchingYear = exact.find((movie) => String(movie.year || "") === String(year));
      if (matchingYear) return matchingYear;
    }
    if (exact.length) return exact[0];
    return matchMovie(title);
  }
  return null;
};

export const knnIdForTvdb = (tvdbId) => {
  const found = findCatalogMovie({ tvdbId });
  return found ? Number(found.movieId) : null;
};

export const relatedForTvdb = (tvdbId) => {
  const local = findCatalogMovie({ tvdbId });
  if (!local) return [];
  const { raw, byId } = loadIndex();
  return (raw.neighbors[String(local.movieId)] || [])
    .slice(0, 6)
    .map((row) => {
      const neighbor = byId.get(row.movieId);
      if (!neighbor) return null;
      const client = toClientMovie(neighbor);
      return {
        ...client,
        id: neighbor.tvdbId || neighbor.movieId,
        tvdbId: neighbor.tvdbId || null,
        image: resolvePosterUrl(neighbor.poster) || client.image,
        poster: resolvePosterUrl(neighbor.poster) || client.poster
      };
    })
    .filter(Boolean);
};

/** Attach catalog poster + canonical movieId so library clicks open /movie/:id. */
export const hydrateLibraryMovie = (item = {}) => {
  if (!item || typeof item !== "object") return item;
  try {
    const requestedId = item.tvdbId ?? item.movieId ?? item.id;
    if (item.type === "series" || item.type === "tv") {
      const catalogId = item.tvdbId ?? item.id ?? item.movieId;
      return { ...item, id: catalogId, tvdbId: item.tvdbId || null, image: item.image || item.poster || "", poster: item.poster || item.image || "" };
    }

    const title = String(item.title || item.name || "").trim();
    const normalizeTitle = (value) => String(value || "").trim().toLowerCase().replace(/[^a-z0-9]+/g, " ").trim();
    let found = item.tvdbId ? findCatalogMovie({ tvdbId: item.tvdbId }) : null;
    if (found && title && normalizeTitle(found.title) !== normalizeTitle(title)) found = null;
    if (!found && title) {
      const titleMatch = findCatalogMovie({ title, year: item.year });
      if (titleMatch && normalizeTitle(titleMatch.title) === normalizeTitle(title)) found = titleMatch;
    }
    if (!found && !item.tvdbId) {
      const legacyIdMatch = findCatalogMovie({ movieId: requestedId });
      if (legacyIdMatch && (!title || normalizeTitle(legacyIdMatch.title) === normalizeTitle(title))) found = legacyIdMatch;
    }
    if (!found) return { ...item, id: requestedId, image: item.image || item.poster || "", poster: item.poster || item.image || "" };
    return {
      ...item,
      tvdbId: found.tvdbId || null,
      movieId: found.movieId,
      id: found.tvdbId || found.movieId,
      title: found.title || title,
      director: found.director || item.director || "",
      image: resolvePosterUrl(found.poster) || item.image || "",
      poster: resolvePosterUrl(found.poster) || item.poster || item.image || "",
      year: found.year || item.year,
      genres: found.genres || item.genres
    };
  } catch {
    return item;
  }
};

export const searchRecommendCatalog = (query = "", limit = 24) => {
  const { raw } = loadIndex();
  const needle = String(query || "").trim().toLowerCase();
  const movies = raw.movies || [];
  const filtered = needle
    ? movies.filter((movie) => String(movie.title || "").toLowerCase().includes(needle))
    : movies;
  return filtered.slice(0, limit).map((movie) => hydrate(movie));
};

/** Same contract as untitled0.py get_movie_recommendation(movie_name). */
export const recommendFromMovie = ({ title, movieId } = {}, limit = N_MOVIES_TO_RECOMMEND) => {
  const { raw, byId } = loadIndex();
  let movie = null;
  if (movieId != null) movie = byId.get(Number(movieId));
  if (!movie && title) movie = matchMovie(title);

  if (!movie) {
    return { movie: null, message: "No movies found. Please check your input", recommendations: [] };
  }

  const rows = raw.neighbors[String(movie.movieId)] || [];
  if (!rows.length) {
    return { movie: hydrate(movie), message: "Not enough reviews", recommendations: [] };
  }

  const recommendations = rows
    .slice(0, limit)
    .map((row) => hydrate(byId.get(row.movieId), { distance: row.distance }))
    .filter(Boolean);

  return { movie: hydrate(movie), message: null, recommendations };
};

export const toClientMovie = (movie) => {
  if (!movie) return null;
  const hydrated = hydrate(movie);
  return {
    ...hydrated,
    id: hydrated.movieId,
    genre: (hydrated.genres || []).join(", "),
    description: hydrated.overview || "",
    type: "movie",
    rating: 0,
    director: "",
    pgRating: "",
    runtime: "",
    releaseDate: hydrated.year || "",
    awards: "",
    writer: "",
    clScore: null,
    userScore: null,
    cast: []
  };
};

export const listCatalogMovies = ({ q = "", genre = "", year = "", sort = "popular", limit = 40, offset = 0 } = {}) => {
  const { raw } = loadIndex();
  const needle = String(q || "").trim().toLowerCase();
  const genreNeedle = String(genre || "").trim().toLowerCase();
  let movies = (raw.movies || []).filter((movie) => {
    if (needle && !String(movie.title || "").toLowerCase().includes(needle)) return false;
    if (genreNeedle && !(movie.genres || []).some((item) => String(item).toLowerCase() === genreNeedle)) return false;
    if (year && String(movie.year) !== String(year)) return false;
    return true;
  });

  if (sort === "year") movies.sort((a, b) => Number(b.year || 0) - Number(a.year || 0));
  else if (sort === "alpha") movies.sort((a, b) => String(a.title).localeCompare(String(b.title)));
  else movies.sort((a, b) => Number(b.year || 0) - Number(a.year || 0));

  const total = movies.length;
  movies = movies.slice(Number(offset) || 0, (Number(offset) || 0) + (Number(limit) || 40));
  return { total, movies: movies.map(toClientMovie) };
};

export const getCatalogFilters = () => {
  const { raw } = loadIndex();
  const genres = new Set();
  const years = new Set();
  for (const movie of raw.movies || []) {
    (movie.genres || []).forEach((genre) => genres.add(genre));
    if (movie.year) years.add(String(movie.year));
  }
  return {
    genres: [...genres].sort(),
    years: [...years].sort((a, b) => Number(b) - Number(a))
  };
};

export const getCatalogMovie = (movieId) => {
  const { raw, byId } = loadIndex();
  const movie =
    findCatalogMovie({ tvdbId: movieId }) ||
    byId.get(Number(movieId));
  if (!movie) return null;
  const related = (raw.neighbors[String(movie.movieId)] || [])
    .slice(0, 6)
    .map((row) => toClientMovie(byId.get(row.movieId)))
    .filter(Boolean);
  return { ...toClientMovie(movie), related };
};

export const getHomeCatalog = () => {
  const { raw } = loadIndex();
  const movies = (raw.movies || []).map(toClientMovie);
  const trending = [...movies].sort((a, b) => Number(b.year || 0) - Number(a.year || 0)).slice(0, 10);
  const classics = movies.filter((movie) => Number(movie.year) > 0 && Number(movie.year) < 2000).slice(0, 10);
  return { trending, classics };
};
