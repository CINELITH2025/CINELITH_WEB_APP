import express from "express";
import User from "../models/User.js";
import { protect } from "../middleware/auth.middleware.js";
import { tvdbSearchExpanded } from "../services/tvdb.service.js";
import { rankSearchHits } from "../services/search-rank.service.js";

const router = express.Router();

router.get("/", protect, async (req, res, next) => {
  try {
    const q = (req.query.q || "").trim();
    const excludeId = req.user.id;

    const peopleQuery = q
      ? {
          _id: { $ne: excludeId },
          $or: [
            { name: { $regex: q, $options: "i" } },
            { username: { $regex: q, $options: "i" } }
          ]
        }
      : { _id: { $ne: excludeId } };

    const peopleSelect =
      "name username avatar bio location topGenres topActors topMovies favoriteMovies";

    const [movies, people] = await Promise.all([
      q ? tvdbSearchExpanded(q, { limit: 40 }).then((hits) => rankSearchHits(q, hits, { minScore: 52, limit: 24 })) : Promise.resolve([]),
      User.find(peopleQuery).select(peopleSelect).limit(24).lean()
    ]);

    res.json({
      movies_series: movies || [],
      people
    });
  } catch (err) {
    next(err);
  }
});

export default router;
