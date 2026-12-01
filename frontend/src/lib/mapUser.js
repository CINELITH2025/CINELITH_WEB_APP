export const toBackendMovieType = (type) =>
  type === "tv" || type === "series" ? "series" : "movie";

export const toBackendMovie = (movie) => ({
  tvdbId: Number(movie.tvdbId) || 0,
  title: movie.title || movie.name,
  type: toBackendMovieType(movie.type),
  image: movie.image || movie.poster || ""
});

export const toBackendActor = (actor) => {
  if (typeof actor === "string") return { name: actor };
  return {
    name: actor.name,
    ...(actor.tvdbId ? { tvdbId: Number(actor.tvdbId) } : {})
  };
};

export const mapMovie = (movie = {}) => {
  const id = Number(movie.tvdbId || movie.movieId || movie.id) || movie.id;
  return {
    id,
    tvdbId: id,
    movieId: id,
    title: movie.title || movie.name || "Untitled",
    type: movie.type === "series" ? "tv" : movie.type || "movie",
    year: movie.year || "",
    genre: movie.genre || (movie.genres || []).join(", "),
    rating: movie.rating,
    image: movie.image || movie.poster || "",
    poster: movie.poster || movie.image || "",
    director: movie.director,
    cast: movie.cast
  };
};

export const resolveAvatarUrl = (value) => {
  if (!value) return "/images/actor_1.png";
  if (!value.startsWith("/api/")) return value;
  const configuredApi = import.meta.env.VITE_API_URL || "";
  const origin = /^https?:\/\//i.test(configuredApi)
    ? configuredApi.replace(/\/api\/?$/, "").replace(/\/+$/, "")
    : "";
  return `${origin}${value}`;
};

export const mapUser = (raw) => {
  if (!raw) return null;

  const friends = (raw.friends || []).map((friend) =>
    typeof friend === "object"
      ? {
          _id: String(friend._id),
          name: friend.name,
          email: friend.email,
          avatar: resolveAvatarUrl(friend.avatar),
          bio: friend.bio || ""
        }
      : { _id: String(friend), name: "Cinephile", avatar: "/images/actor_1.png" }
  );

  const username = raw.username
    ? raw.username.startsWith("@")
      ? raw.username
      : `@${raw.username}`
    : `@${String(raw.name || "cinephile").toLowerCase().replace(/\s+/g, "_")}`;

  return {
    _id: String(raw._id),
    name: raw.name,
    email: raw.email,
    username,
    bio: raw.bio || "",
    avatar: resolveAvatarUrl(raw.avatar),
    hasUploadedAvatar: Boolean(raw.avatarFileId),
    location: raw.location || "",
    onboardingCompleted: Boolean(raw.onboardingCompleted),
    favoriteMovies: (raw.favoriteMovies?.length ? raw.favoriteMovies : raw.topMovies || []).map(mapMovie),
    topMovies: (raw.topMovies || []).map(mapMovie),
    watchlist: (raw.watchlist || []).map(mapMovie),
    watchedMovies: (raw.recentlyViewed || []).map(mapMovie),
    favoriteActors: (raw.topActors || []).map((actor) => actor.name || actor),
    favoriteGenres: raw.topGenres || [],
    topGenres: raw.topGenres || [],
    ratings: (raw.ratings || []).map((rating) => {
      const movie = mapMovie(rating);
      return {
        id: movie.id,
        tvdbId: movie.id,
        title: movie.title,
        rating: rating.rating,
        image: movie.image
      };
    }),
    reviews: (raw.reviews || []).map((review) => {
      const movie = mapMovie(review);
      return {
        id: movie.id,
        movieId: movie.id,
        title: movie.title,
        text: review.content || review.text || "",
        date: review.createdAt || review.date,
        rating: review.rating,
        image: movie.image
      };
    }),
    customLists: (raw.collections || []).map((collection) => ({
      id: collection._id,
      name: collection.name,
      movies: (collection.movies || []).map(mapMovie)
    })),
    cinephileScore: Number(raw.cinephileScore) || 0,
    cinephileLevel: raw.cinephileLevel || "Newcomer",
    cinephileBreakdown: raw.cinephileBreakdown || {
      wa: 0, eg: 0, ac: 0, rq: 0, dv: 0, ct: 0, cr: 0
    },
    streak: raw.streak || 0,
    friends,
    following: (raw.following || []).map((item) => String(item._id || item)),
    followers: (raw.followers || []).map((item) => String(item._id || item)),
    unreadCount: raw.unreadCount || 0
  };
};

export const mapPerson = (person) => ({
  _id: String(person._id),
  name: person.name,
  handle: person.username
    ? person.username.startsWith("@")
      ? person.username
      : `@${person.username}`
    : `@${String(person.name || "user").toLowerCase().replace(/\s+/g, "_")}`,
  role: "Cinephile",
  genres: person.topGenres || [],
  actors: (person.topActors || []).map((actor) => actor.name || actor),
  movies: (person.topMovies || person.favoriteMovies || []).map((movie) => movie.title || movie),
  bio: person.bio || "Cinephile on CINELITH.",
  followers: 0,
  avatar: resolveAvatarUrl(person.avatar),
  isPrivate: false,
  location: person.location || ""
});

export const formatCinephileScore = (score) => {
  const value = Number(score);
  return Number.isFinite(value) ? value.toFixed(1) : "0.0";
};

export const mapChatMessage = (msg, myId) => ({
  senderId: String(msg.senderId),
  senderName: msg.senderName,
  sender: String(msg.senderId) === String(myId) ? "You" : msg.senderName,
  text: msg.text,
  share: msg.share || null,
  timestamp: msg.createdAt
});
