import express from "express";
import mongoose from "mongoose";
import { protect } from "../middleware/auth.middleware.js";
import MovieComment from "../models/MovieComment.js";
import User from "../models/User.js";
import {
  findCatalogMovie,
  knnIdForTvdb,
  relatedForTvdb
} from "../services/recommend.service.js";
import { resolvePoster } from "../services/poster.service.js";
import {
  getTvdbHomeCatalog,
  getTvdbMovieDetails,
  getTvdbSeriesDetails,
  getTvdbPersonDetails,
  tvdbMatchMovie,
  toClientTvdbMovie,
  tvdbSearch,
  dedupeTvdbHits,
  listTvdbMovies,
  tvdbSearchPeople,
  tvdbCatalogFilters,
  localizeTvdbHits
} from "../services/tvdb.service.js";
import { attachScores, attachScoresMany } from "../services/rating.service.js";
import { applyStreak, refreshCinephileScore } from "../services/cinephile-score.service.js";

const router = express.Router();

const withKnnScores = async (movies) => {
  const mapped = (movies || []).map((movie) => ({
    ...movie,
    movieId: knnIdForTvdb(movie.tvdbId) || movie.movieId || movie.tvdbId
  }));
  return attachScoresMany(mapped);
};

router.get("/home", async (_req, res) => {
  try {
    const home = await getTvdbHomeCatalog();
    res.json({
      trending: await withKnnScores(home.trending),
      classics: await withKnnScores(home.classics)
    });
  } catch (err) {
    res.status(503).json({ message: err.message || "TVDB catalog unavailable" });
  }
});

router.get("/filters", async (_req, res) => {
  try {
    res.json(await tvdbCatalogFilters());
  } catch (err) {
    res.status(503).json({ message: err.message || "TVDB catalog unavailable" });
  }
});

router.get("/search", async (req, res) => {
  const query = String(req.query.q || "").trim();
  if (!query) return res.json({ titles: [], people: [] });
  const normalize = (value) => String(value || "").normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().replace(/[^a-z0-9]+/g, " ").trim();
  const terms = normalize(query).split(/\s+/).filter(Boolean);
  const matchesQuery = (value) => {
    const nameTerms = normalize(value).split(/\s+/).filter(Boolean);
    return terms.length > 0 && terms.every((term) => nameTerms.includes(term));
  };
  try {
    const [hits, people] = await Promise.all([tvdbSearch(query), tvdbSearchPeople(query)]);
    const titleHits = dedupeTvdbHits(hits.filter((hit) => ["movie", "series", "tv", "show"].includes(String(hit.type || "").toLowerCase())));
    const localizedTitleHits = await localizeTvdbHits(titleHits, 12, true);
    const titles = localizedTitleHits.filter((hit) => matchesQuery(hit.name || hit.title))
      .map((hit) => ({
        ...toClientTvdbMovie(hit, { type: ["series", "tv", "show"].includes(String(hit.type || "").toLowerCase()) ? "series" : "movie" }),
        type: ["series", "tv", "show"].includes(String(hit.type || "").toLowerCase()) ? "series" : "movie"
      }));
    res.json({ titles, people: people.filter((person) => matchesQuery(person.name)) });
  } catch (err) {
    res.status(503).json({ message: err.message || "Catalog search unavailable" });
  }
});

router.get("/people/:id", async (req, res) => {
  try {
    const person = await getTvdbPersonDetails(req.params.id);
    if (!person) return res.status(404).json({ message: "Person not found" });
    res.json(person);
  } catch (err) {
    res.status(503).json({ message: err.message || "TVDB person unavailable" });
  }
});

router.get("/people", async (req, res) => {
  const query = String(req.query.q || "").trim();
  if (!query) return res.json({ people: [] });
  res.json({ people: await tvdbSearchPeople(query) });
});

router.get("/poster/:id", async (req, res) => {
  try {
    const result = await resolvePoster(req.params.id);
    res.set("Cache-Control", "public, max-age=86400");
    if (result.type === "url") {
      return res.redirect(result.value);
    }
    res.type("image/svg+xml").send(result.value);
  } catch (err) {
    res.status(404).type("image/svg+xml").send(
      `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 400 600"><rect width="400" height="600" fill="#08060d"/></svg>`
    );
  }
});

router.get("/movies", async (req, res) => {
  try {
    const result = await listTvdbMovies({
      q: req.query.q,
      type: req.query.type,
      genre: req.query.genre,
      year: req.query.year,
      sort: req.query.sort,
      limit: req.query.limit,
      offset: req.query.offset
    });
    const movies = await withKnnScores(result.movies);
    if (req.query.sort === "rating") {
      movies.sort((a, b) => (b.clScore || 0) - (a.clScore || 0));
    } else if (req.query.sort === "year") {
      movies.sort((a, b) => Number(b.year || 0) - Number(a.year || 0));
    }
    res.json({ ...result, movies });
  } catch (err) {
    res.status(503).json({ message: err.message || "TVDB catalog unavailable" });
  }
});

router.get("/series/:id", async (req, res) => {
  try {
    const series = await getTvdbSeriesDetails(req.params.id);
    if (!series) return res.status(404).json({ message: "Series not found" });
    const scored = await attachScores({ ...series, movieId: series.tvdbId });
    scored.related = [];
    res.json(scored);
  } catch (err) {
    res.status(503).json({ message: err.message || "TVDB catalog unavailable" });
  }
});

router.get("/movies/:id", async (req, res) => {
  try {
    const source = String(req.query.source || "").toLowerCase();
    let local = null;
    let tvdbId;

    if (source === "tvdb") {
      tvdbId = req.params.id;
      local = findCatalogMovie({ tvdbId });
    } else if (source === "ml") {
      local = findCatalogMovie({ movieId: req.params.id });
      if (!local) return res.status(404).json({ message: "Movie not found in the ratings catalog" });
      tvdbId = local.tvdbId;
      if (!tvdbId) {
        const match = await tvdbMatchMovie(local.title, local.year);
        tvdbId = match?.tvdbId || null;
      }
      if (!tvdbId) return res.status(404).json({ message: "No matching TVDB movie was found" });
    } else {
      const byTvdb = findCatalogMovie({ tvdbId: req.params.id });
      const byMl = findCatalogMovie({ movieId: req.params.id });
      local = byTvdb || byMl;
      tvdbId = byTvdb ? req.params.id : local?.tvdbId || req.params.id;
    }

    const movie = await getTvdbMovieDetails(tvdbId);
    if (!movie) return res.status(404).json({ message: "Movie not found" });
    const knnMovieId = knnIdForTvdb(movie.tvdbId) || local?.movieId;
    const scored = await attachScores({ ...movie, movieId: knnMovieId || movie.tvdbId });
    scored.related = await withKnnScores(relatedForTvdb(movie.tvdbId));
    res.json(scored);
  } catch (err) {
    res.status(503).json({ message: err.message || "TVDB catalog unavailable" });
  }
});

const serializeComment = (comment) => ({
  id: String(comment._id),
  user: comment.userName,
  userId: comment.userId ? String(comment.userId) : null,
  avatar: comment.avatar,
  text: comment.text,
  likes: comment.likes || 0,
  likedBy: (comment.likedBy || []).map(String),
  time: comment.createdAt,
  parentId: comment.parentId ? String(comment.parentId) : null,
  replies: []
});

const nestComments = (rows) => {
  const items = rows.map(serializeComment);
  const replies = new Map();
  for (const item of items) {
    if (!item.parentId) continue;
    if (!replies.has(item.parentId)) replies.set(item.parentId, []);
    replies.get(item.parentId).push(item);
  }
  return items
    .filter((item) => !item.parentId)
    .map((item) => ({
      ...item,
      replies: (replies.get(item.id) || []).sort(
        (a, b) => new Date(a.time) - new Date(b.time)
      )
    }));
};

router.get("/movies/:id/comments", async (req, res, next) => {
  try {
    const movieId = Number(req.params.id);
    if (!Number.isSafeInteger(movieId) || movieId <= 0) {
      return res.status(400).json({ message: "A valid movie ID is required" });
    }
    if (mongoose.connection.readyState !== 1) {
      return res.status(503).json({ message: "Discussion is temporarily unavailable" });
    }
    const comments = await MovieComment.find({ movieId })
      .sort({ createdAt: -1 })
      .limit(200)
      .lean();
    const authorIds = [...new Set(comments.map((comment) => String(comment.userId)).filter(mongoose.isValidObjectId))];
    const authors = await User.find({ _id: { $in: authorIds } }).select("_id avatar").lean();
    const avatarByUserId = new Map(authors.map((author) => [String(author._id), author.avatar || "/images/avatar-placeholder.svg"]));
    const currentAvatars = comments.map((comment) => {
      const userId = String(comment.userId);
      const savedAvatar = String(comment.avatar || "");
      return {
        ...comment,
        avatar: avatarByUserId.get(userId) || (savedAvatar.startsWith("/api/users/avatar/")
          ? "/images/avatar-placeholder.svg"
          : savedAvatar || "/images/avatar-placeholder.svg")
      };
    });
    res.json({ comments: nestComments(currentAvatars) });
  } catch (err) {
    next(err);
  }
});

router.post("/movies/:id/comments", protect, async (req, res, next) => {
  try {
    const movieId = Number(req.params.id);
    if (!Number.isSafeInteger(movieId) || movieId <= 0) {
      return res.status(400).json({ message: "A valid movie ID is required" });
    }
    const text = String(req.body.text || "").trim();
    const parentId = req.body.parentId || null;
    if (!text) return res.status(400).json({ message: "text required" });
    if (text.length > 2000) return res.status(400).json({ message: "Reviews must be 2,000 characters or fewer" });
    if (parentId) {
      if (!mongoose.isValidObjectId(parentId)) {
        return res.status(400).json({ message: "A valid parent review is required" });
      }
      const parent = await MovieComment.findById(parentId);
      if (!parent || Number(parent.movieId) !== movieId) {
        return res.status(404).json({ message: "Parent review not found" });
      }
      if (parent.parentId) return res.status(400).json({ message: "Replies can only be added to a review" });
    }
    const author = await User.findById(req.user.id).select("name avatar");
    const comment = await MovieComment.create({
      movieId,
      userId: req.user.id,
      userName: author?.name || "Cinephile",
      avatar: author?.avatar || "/images/avatar-placeholder.svg",
      text,
      parentId
    });
    const scorer = await User.findById(req.user.id);
    if (scorer) {
      applyStreak(scorer);
      await refreshCinephileScore(scorer).catch(() => null);
    }
    res.status(201).json(serializeComment(comment));
  } catch (err) {
    next(err);
  }
});

router.post("/movies/:id/comments/:commentId/like", protect, async (req, res, next) => {
  try {
    const movieId = Number(req.params.id);
    if (!Number.isSafeInteger(movieId) || movieId <= 0) {
      return res.status(400).json({ message: "A valid movie ID is required" });
    }
    if (!mongoose.isValidObjectId(req.params.commentId)) {
      return res.status(400).json({ message: "A valid review ID is required" });
    }
    const comment = await MovieComment.findOne({
      _id: req.params.commentId,
      movieId
    });
    if (!comment) return res.status(404).json({ message: "Review not found" });

    const userId = String(req.user.id);
    const liked = comment.likedBy.some((id) => String(id) === userId);
    if (liked) {
      comment.likedBy = comment.likedBy.filter((id) => String(id) !== userId);
      comment.likes = Math.max(0, (comment.likes || 0) - 1);
    } else {
      comment.likedBy.push(req.user.id);
      comment.likes = (comment.likes || 0) + 1;
    }
    await comment.save();
    const author = await User.findById(comment.userId).select("avatar").lean();
    res.json(serializeComment({ ...comment.toObject(), avatar: author?.avatar || "/images/avatar-placeholder.svg" }));
  } catch (err) {
    next(err);
  }
});

export default router;
