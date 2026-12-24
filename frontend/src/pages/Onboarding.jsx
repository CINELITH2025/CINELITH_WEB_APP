import { useState, useEffect, useMemo, useRef } from 'react';
import { useNavigate } from 'react-router-dom';
import useUserStore from '../store/useUserStore';
import { Search, Check, Bookmark } from 'lucide-react';
import Logo from '../components/ui/Logo';
import MoviePoster from '../components/ui/MoviePoster';

const titleKey = (movie) => {
  const type = movie?.type === "series" || movie?.type === "tv" ? "series" : "movie";
  const id = Number(movie?.tvdbId) || Number(movie?.id) || Number(movie?.movieId);
  return `${type}:${id || movie?.title || movie?.name || ""}`;
};

const ActorPhoto = ({ actor }) => {
  const [failed, setFailed] = useState(false);
  const initials = actor.name.split(/\s+/).map((part) => part[0]).slice(0, 2).join("").toUpperCase();

  if (!actor.image || failed) {
    return (
      <div className="w-full h-full rounded-full bg-gradient-to-br from-[#F5BF26]/30 to-violet-500/30 flex items-center justify-center text-white text-2xl font-black" aria-label={`${actor.name} photo unavailable`}>
        {initials}
      </div>
    );
  }

  return <img src={actor.image} alt={actor.name} onError={() => setFailed(true)} className="w-full h-full object-cover object-top rounded-full" />;
};

const Onboarding = () => {
  const navigate = useNavigate();
  const saveOnboarding = useUserStore((state) => state.saveOnboarding);
  const searchRecommendMovies = useUserStore((state) => state.searchRecommendMovies);
  const searchCatalogPeople = useUserStore((state) => state.searchCatalogPeople);
  const fetchCatalog = useUserStore((state) => state.fetchCatalog);
  const fetchCatalogFilters = useUserStore((state) => state.fetchCatalogFilters);
  const watchedBrowseOffset = useRef(0);
  const user = useUserStore((state) => state.user);
  const [catalogMovies, setCatalogMovies] = useState([]);
  const [catalogActors, setCatalogActors] = useState([]);
  const [catalogGenres, setCatalogGenres] = useState([]);
  const [genresError, setGenresError] = useState("");

  const [currentStep, setCurrentStep] = useState(1);
  const [favoriteMovies, setFavoriteMovies] = useState([]);
  const [watchlist, setWatchlist] = useState([]);
  const [watchedMovies, setWatchedMovies] = useState([]);
  const [favoriteActors, setFavoriteActors] = useState([]);
  const [favoriteGenres, setFavoriteGenres] = useState([]);
  const [searchQuery, setSearchQuery] = useState('');
  const [loadingComplete, setLoadingComplete] = useState(false);
  const [onboardingSaveError, setOnboardingSaveError] = useState("");
  const [isSavingOnboarding, setIsSavingOnboarding] = useState(false);
  const [loaderMessageIndex, setLoaderMessageIndex] = useState(0);

  const loaderMessages = [
    "Analyzing your cinema taste...",
    "Building your taste graph...",
    "Looking for similar cinephiles...",
    "Generating your custom dashboard...",
    "Ready!"
  ];

  // Redirect if not logged in
  useEffect(() => {
    if (!user) {
      navigate('/auth');
    }
  }, [user, navigate]);

  // Loader Message rotation logic
  useEffect(() => {
    if (currentStep === 5) {
      const interval = setInterval(() => {
        setLoaderMessageIndex((prev) => {
          if (prev < loaderMessages.length - 1) {
            return prev + 1;
          } else {
            clearInterval(interval);
            setLoadingComplete(true);
            return prev;
          }
        });
      }, 800);
      return () => clearInterval(interval);
    }
  }, [currentStep, loaderMessages.length]);

  // Once loading completes, save to Zustand and redirect to dashboard
  useEffect(() => {
    if (loadingComplete) {
      const persist = async () => {
        setIsSavingOnboarding(true);
        setOnboardingSaveError("");
        try {
          const favoriteKeys = new Set(favoriteMovies.map(titleKey));
          const assumedWatched = new Map(
            [...favoriteMovies, ...watchedMovies].map((movie) => [titleKey(movie), movie])
          );
          const savedWatchlist = watchlist.filter((movie) => !favoriteKeys.has(titleKey(movie)));
          await saveOnboarding(favoriteMovies, savedWatchlist, [...assumedWatched.values()], favoriteActors, favoriteGenres);
          navigate('/dashboard');
        } catch (err) {
          setOnboardingSaveError(err.response?.data?.message || err.message || "Could not save your onboarding choices. Please try again.");
          setLoadingComplete(false);
        } finally {
          setIsSavingOnboarding(false);
        }
      };
      persist();
    }
  }, [loadingComplete, navigate, saveOnboarding, favoriteMovies, watchlist, watchedMovies, favoriteActors, favoriteGenres]);

  useEffect(() => {
    if (currentStep !== 1 && currentStep !== 2) return undefined;
    let cancelled = false;
    const timer = setTimeout(() => {
      const loadMovies = async () => {
        try {
          if (currentStep === 2 && !searchQuery.trim()) {
            const data = await fetchCatalog({
              q: "",
              type: "movie",
              sort: "popular",
              limit: 28,
              offset: watchedBrowseOffset.current
            });
            const favoriteKeys = new Set(favoriteMovies.map(titleKey));
            const pool = (data.movies || []).filter((movie) => !favoriteKeys.has(titleKey(movie)));
            for (let i = pool.length - 1; i > 0; i -= 1) {
              const j = Math.floor(Math.random() * (i + 1));
              [pool[i], pool[j]] = [pool[j], pool[i]];
            }
            if (!cancelled) setCatalogMovies(pool);
            return;
          }
          const movies = await searchRecommendMovies(searchQuery);
          const favoriteKeys = new Set(favoriteMovies.map(titleKey));
          if (!cancelled) setCatalogMovies(movies.filter((movie) => !favoriteKeys.has(titleKey(movie))));
        } catch {
          if (!cancelled) setCatalogMovies([]);
        }
      };
      loadMovies();
    }, 200);
    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [searchQuery, searchRecommendMovies, fetchCatalog, currentStep, favoriteMovies]);

  useEffect(() => {
    if (currentStep !== 3) return;
    let cancelled = false;
    const timer = setTimeout(() => {
      const query = searchQuery.trim();
      if (!query) {
        setCatalogActors([]);
        return;
      }
      searchCatalogPeople(query).then((people) => {
        if (!cancelled) setCatalogActors(people);
      }).catch(() => {
        if (!cancelled) setCatalogActors([]);
      });
    }, 180);
    return () => { cancelled = true; clearTimeout(timer); };
  }, [currentStep, searchQuery, searchCatalogPeople]);

  useEffect(() => {
    if (currentStep !== 4) return;
    let cancelled = false;
    fetchCatalogFilters().then((filters) => {
      if (!cancelled) {
        setCatalogGenres(filters.genres || []);
        setGenresError("");
      }
    }).catch(() => {
      if (!cancelled) {
        setCatalogGenres([]);
        setGenresError("Could not load genres from the catalog. Please try again later.");
      }
    });
    return () => { cancelled = true; };
  }, [currentStep, fetchCatalogFilters]);

  const filteredCatalog = catalogMovies;

  const watchedCatalog = useMemo(() => {
    const seen = new Set();
    const merged = [];
    catalogMovies.forEach((movie) => {
      const key = titleKey(movie);
      if (!key || seen.has(key)) return;
      seen.add(key);
      merged.push(movie);
    });
    return merged;
  }, [catalogMovies]);

  const assumedWatchedCount = useMemo(
    () => new Set([...favoriteMovies, ...watchedMovies].map(titleKey)).size,
    [favoriteMovies, watchedMovies]
  );

  // Filter Catalog Actors
  const filteredActors = catalogActors;

  const toggleFavoriteMovie = (movie) => {
    if (favoriteMovies.some(m => m.id === movie.id)) {
      setFavoriteMovies(favoriteMovies.filter(m => m.id !== movie.id));
    } else if (favoriteMovies.length < 5) {
      setFavoriteMovies([...favoriteMovies, movie]);
    }
  };

  const toggleFavoriteActor = (actorName) => {
    if (favoriteActors.includes(actorName)) {
      setFavoriteActors(favoriteActors.filter(name => name !== actorName));
    } else if (favoriteActors.length < 5) {
      setFavoriteActors([...favoriteActors, actorName]);
    }
  };

  const toggleGenre = (genre) => {
    if (favoriteGenres.includes(genre)) {
      setFavoriteGenres(favoriteGenres.filter(g => g !== genre));
    } else if (favoriteGenres.length < 5) {
      setFavoriteGenres([...favoriteGenres, genre]);
    }
  };

  const toggleWatched = (movie) => {
    if (watchedMovies.some(m => m.id === movie.id)) {
      setWatchedMovies(watchedMovies.filter(m => m.id !== movie.id));
    } else {
      setWatchedMovies([...watchedMovies, movie]);
      // Remove from watchlist if marked watched
      setWatchlist(watchlist.filter(m => m.id !== movie.id));
    }
  };

  const toggleWatchlist = (movie) => {
    if (watchlist.some(m => m.id === movie.id)) {
      setWatchlist(watchlist.filter(m => m.id !== movie.id));
    } else {
      setWatchlist([...watchlist, movie]);
      // Remove from watched if added to watchlist
      setWatchedMovies(watchedMovies.filter(m => m.id !== movie.id));
    }
  };

  const handleNext = () => {
    if (currentStep === 1) {
      watchedBrowseOffset.current = Math.floor(Math.random() * 280);
    }
    setCurrentStep(currentStep + 1);
    setSearchQuery('');
  };

  const handleBack = () => {
    if (currentStep > 1) {
      setCurrentStep(currentStep - 1);
      setSearchQuery('');
    }
  };

  return (
    <div className="min-h-screen bg-[#08060d] text-white flex flex-col justify-between font-sans">

      {/* Upper Navigation Indicator bar */}
      {currentStep < 5 && (
        <header className="w-full border-b border-white/5 py-4 px-6 bg-black/40 backdrop-blur-md sticky top-0 z-40">
          <div className="max-w-[1200px] mx-auto flex items-center justify-between">
            <div className="flex items-center gap-2">
              <Logo className="h-5 w-auto" />
              <span className="text-sm font-black tracking-wider border-l border-white/20 pl-3">ONBOARDING</span>
            </div>

            <div className="flex items-center gap-2">
              {[1, 2, 3, 4].map((step) => (
                <div
                  key={step}
                  className={`w-8 h-2 rounded-full transition-all duration-300 ${
                    currentStep === step
                      ? 'bg-[#F5BF26] w-12'
                      : currentStep > step
                        ? 'bg-[#F5BF26]/40'
                        : 'bg-white/10'
                  }`}
                />
              ))}
            </div>
          </div>
        </header>
      )}

      {/* Main Content Area */}
      <main className="flex-1 w-full max-w-[1000px] mx-auto py-10 px-6 flex flex-col justify-center">

        {/* STEP 1: TOP 5 FAVORITE MOVIES */}
        {currentStep === 1 && (
          <div className="flex flex-col gap-6">
            <div className="text-center md:text-left">
              <span className="text-[#F5BF26] text-xs font-black uppercase tracking-widest">Step 1 of 4</span>
              <h1 className="text-3xl md:text-4xl font-black text-white mt-1">What are your top 5 favorite movies?</h1>
              <p className="text-sm text-gray-400 mt-2">Selecting exactly 5 helps us match you with similar cinephiles.</p>
            </div>

            <div className="relative group w-full max-w-md">
              <Search className="absolute left-4 top-1/2 -translate-y-1/2 w-4 h-4 text-gray-500 group-focus-within:text-[#F5BF26] transition-colors" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Search movies by title or director..."
                className="w-full pl-11 pr-4 py-3.5 rounded-xl bg-white/5 border border-white/10 focus:outline-none focus:border-[#F5BF26]/40 focus:bg-white/10 transition-all text-sm text-white placeholder:text-gray-600"
              />
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-5 gap-6 mt-2 max-h-[420px] overflow-y-auto pr-2 custom-scrollbar">
              {filteredCatalog.map((movie) => {
                const isSelected = favoriteMovies.some(m => m.id === movie.id);
                return (
                  <div
                    key={movie.id}
                    onClick={() => toggleFavoriteMovie(movie)}
                    className={`flex flex-col group cursor-pointer border rounded-2xl p-2 bg-white/[0.02] transition-all duration-300 ${
                      isSelected
                        ? 'border-[#F5BF26] bg-[#F5BF26]/5 shadow-[0_0_24px_rgba(245,191,38,0.28)] scale-[1.02]'
                        : 'border-white/10 hover:border-white/20'
                    }`}
                  >
                    <div className="relative aspect-[2/3] rounded-xl overflow-hidden mb-3 bg-white/5">
                      <img src={movie.image} alt={movie.title} className="w-full h-full object-cover" />
                      {isSelected && (
                        <div className="absolute inset-0 bg-black/60 backdrop-blur-xs flex items-center justify-center">
                          <div className="w-10 h-10 rounded-full bg-[#F5BF26] flex items-center justify-center text-black">
                            <Check className="w-5 h-5" strokeWidth={3} />
                          </div>
                        </div>
                      )}
                    </div>
                    <span className="font-bold text-xs truncate text-white leading-tight">{movie.title}</span>
                    <span className="text-[10px] text-gray-500 mt-1">{movie.year}</span>
                  </div>
                );
              })}
            </div>

            <div className="mt-8 flex items-center justify-between border-t border-white/5 pt-6">
              <span className="text-xs text-gray-500 font-semibold">
                Selected: <span className="text-white font-bold">{favoriteMovies.length} / 5</span>
              </span>
              <button
                disabled={favoriteMovies.length !== 5}
                onClick={handleNext}
                className="px-8 py-3.5 rounded-xl bg-[#F5BF26] hover:bg-[#F5BF26] disabled:bg-white/5 text-black disabled:text-gray-500 font-black text-sm transition-all cursor-pointer shadow-lg"
              >
                Next Step
              </button>
            </div>
          </div>
        )}

        {/* STEP 2: MOVIES WATCHED / WATCHLIST */}
        {currentStep === 2 && (
          <div className="flex flex-col gap-6">
            <div className="text-center md:text-left">
              <span className="text-[#F5BF26] text-xs font-black uppercase tracking-widest">Step 2 of 4</span>
              <h1 className="text-3xl md:text-4xl font-black text-white mt-1">Which of these have you watched?</h1>
              <p className="text-sm text-gray-400 mt-2">Search for a title or pick from a random mix. Mark Watched or add to Watchlist.</p>
            </div>

            <div className="relative group w-full max-w-md">
              <Search className="absolute left-4 top-1/2 -translate-y-1/2 w-4 h-4 text-gray-500 group-focus-within:text-[#F5BF26] transition-colors" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Search movies you've watched..."
                className="w-full pl-11 pr-4 py-3.5 rounded-xl bg-white/5 border border-white/10 focus:outline-none focus:border-[#F5BF26]/40 focus:bg-white/10 transition-all text-sm text-white placeholder:text-gray-600"
              />
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 gap-6 mt-2 max-h-[420px] overflow-y-auto pr-2 custom-scrollbar">
              {watchedCatalog.map((movie) => {
                const isWatched = watchedMovies.some(m => m.id === movie.id);
                const isWatchlist = watchlist.some(m => m.id === movie.id);
                return (
                  <div
                    key={movie.id}
                    className={`flex flex-col border rounded-2xl p-3 bg-white/[0.02] transition-all duration-300 ${
                      isWatched
                        ? 'border-emerald-500/50 bg-emerald-500/5'
                        : isWatchlist
                          ? 'border-[#F5BF26]/50 bg-[#F5BF26]/5'
                          : 'border-white/10'
                    }`}
                  >
                    <div className="relative aspect-[2/3] overflow-hidden mb-3 bg-white/5">
                      <MoviePoster src={movie.image || movie.poster} alt={movie.title} id={movie.id} className="w-full h-full object-cover" />
                      {isWatched && (
                        <div className="absolute inset-0 bg-black/60 backdrop-blur-xs flex items-center justify-center">
                          <span className="text-xs font-black tracking-widest text-emerald-400 border border-emerald-400/40 bg-emerald-500/10 px-3 py-1.5 rounded-full uppercase">Watched</span>
                        </div>
                      )}
                      {isWatchlist && (
                        <div className="absolute inset-0 bg-black/60 backdrop-blur-xs flex items-center justify-center">
                          <span className="text-xs font-black tracking-widest text-[#F5BF26] border border-[#F5BF26]/40 bg-[#F5BF26]/10 px-3 py-1.5 rounded-full uppercase">Watchlist</span>
                        </div>
                      )}
                    </div>

                    <span className="font-bold text-xs truncate text-white leading-tight mb-2">{movie.title}</span>

                    <div className="flex gap-2 mt-auto">
                      <button
                        onClick={() => toggleWatched(movie)}
                        className={`flex-1 py-2 rounded-lg font-bold text-[10px] uppercase transition-all tracking-wider cursor-pointer ${
                          isWatched
                            ? 'bg-emerald-500 text-black'
                            : 'bg-white/5 text-gray-300 hover:bg-white/10'
                        }`}
                      >
                        Watched
                      </button>
                      <button
                        onClick={() => toggleWatchlist(movie)}
                        className={`py-2 px-2.5 rounded-lg transition-all cursor-pointer ${
                          isWatchlist
                            ? 'bg-[#F5BF26] text-black'
                            : 'bg-white/5 text-gray-300 hover:bg-white/10'
                        }`}
                        title="Add to Watchlist"
                      >
                        <Bookmark className="w-3.5 h-3.5 fill-current" />
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
            {watchedCatalog.length === 0 && (
              <p className="text-sm text-gray-500">Search for a movie or wait for a random mix to load.</p>
            )}

            <div className="mt-8 flex items-center justify-between border-t border-white/5 pt-6">
              <button
                onClick={handleBack}
                className="px-6 py-3.5 rounded-xl border border-white/10 text-gray-300 hover:bg-white/5 font-bold text-sm transition-all cursor-pointer"
              >
                Back
              </button>

              <div className="flex gap-4 text-xs font-semibold text-gray-400">
                <span>Watched: <span className="text-white font-bold">{assumedWatchedCount}</span></span>
                <span>Watchlist: <span className="text-white font-bold">{watchlist.length}</span></span>
              </div>

              <button
                onClick={handleNext}
                className="px-8 py-3.5 rounded-xl bg-[#F5BF26] hover:bg-[#F5BF26] text-black font-black text-sm transition-all cursor-pointer shadow-lg"
              >
                Next Step
              </button>
            </div>
          </div>
        )}

        {/* STEP 3: TOP 5 FAVORITE ACTORS */}
        {currentStep === 3 && (
          <div className="flex flex-col gap-6">
            <div className="text-center md:text-left">
              <span className="text-[#F5BF26] text-xs font-black uppercase tracking-widest">Step 3 of 4</span>
              <h1 className="text-3xl md:text-4xl font-black text-white mt-1">Select your top 5 favorite actors</h1>
              <p className="text-sm text-gray-400 mt-2">Choose exactly 5 stars who always make a movie worth watching.</p>
            </div>

            <div className="relative group w-full max-w-md">
              <Search className="absolute left-4 top-1/2 -translate-y-1/2 w-4 h-4 text-gray-500 group-focus-within:text-[#F5BF26] transition-colors" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Search actors..."
                className="w-full pl-11 pr-4 py-3.5 rounded-xl bg-white/5 border border-white/10 focus:outline-none focus:border-[#F5BF26]/40 focus:bg-white/10 transition-all text-sm text-white placeholder:text-gray-600"
              />
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-4 gap-6 mt-2 max-h-[400px] overflow-y-auto pr-2 custom-scrollbar">
              {filteredActors.map((actor) => {
                const isSelected = favoriteActors.includes(actor.name);
                return (
                  <div
                    key={`${actor.id}-${actor.image || "no-image"}`}
                    onClick={() => toggleFavoriteActor(actor.name)}
                    className={`flex flex-col items-center p-4 rounded-2xl cursor-pointer bg-white/[0.01] border transition-all duration-300 ${
                      isSelected
                        ? 'border-[#F5BF26] bg-[#F5BF26]/5'
                        : 'border-white/5 hover:border-white/10'
                    }`}
                  >
                    <div className={`w-20 h-20 rounded-full overflow-hidden mb-3 border-2 transition-all p-1 bg-white/5 relative ${
                      isSelected ? 'border-[#F5BF26]' : 'border-transparent'
                    }`}>
                      <ActorPhoto actor={actor} />
                      {isSelected && (
                        <div className="absolute inset-0 bg-[#F5BF26]/20 rounded-full flex items-center justify-center">
                          <div className="w-6 h-6 rounded-full bg-[#F5BF26] flex items-center justify-center text-black shadow-lg">
                            <Check className="w-3.5 h-3.5" strokeWidth={3} />
                          </div>
                        </div>
                      )}
                    </div>
                    <span className="font-bold text-xs text-center text-gray-300 leading-tight">{actor.name}</span>
                    <span className="text-[9px] text-gray-500 mt-1">{actor.facts?.nationality || ''}</span>
                  </div>
                );
              })}
            </div>
            {filteredActors.length === 0 && (
              <p className="text-sm text-gray-500">Search for an actor to load matching people from the catalog.</p>
            )}

            <div className="mt-8 flex items-center justify-between border-t border-white/5 pt-6">
              <button
                onClick={handleBack}
                className="px-6 py-3.5 rounded-xl border border-white/10 text-gray-300 hover:bg-white/5 font-bold text-sm transition-all cursor-pointer"
              >
                Back
              </button>

              <span className="text-xs text-gray-500 font-semibold">
                Selected: <span className="text-white font-bold">{favoriteActors.length} / 5</span>
              </span>

              <button
                disabled={favoriteActors.length !== 5}
                onClick={handleNext}
                className="px-8 py-3.5 rounded-xl bg-[#F5BF26] hover:bg-[#F5BF26] disabled:bg-white/5 text-black disabled:text-gray-500 font-black text-sm transition-all cursor-pointer shadow-lg"
              >
                Next Step
              </button>
            </div>
          </div>
        )}

        {/* STEP 4: TOP 5 FAVORITE GENRES */}
        {currentStep === 4 && (
          <div className="flex flex-col gap-6">
            <div className="text-center md:text-left">
              <span className="text-[#F5BF26] text-xs font-black uppercase tracking-widest">Step 4 of 4</span>
              <h1 className="text-3xl md:text-4xl font-black text-white mt-1">Select your top 5 favorite genres</h1>
              <p className="text-sm text-gray-400 mt-2">Which categories define your ideal movie night? Choose up to 5.</p>
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 gap-4 mt-4">
              {catalogGenres.map((genre) => {
                const isSelected = favoriteGenres.includes(genre);
                return (
                  <button
                    key={genre}
                    onClick={() => toggleGenre(genre)}
                    className={`py-4 px-6 rounded-2xl font-black text-xs md:text-sm tracking-wider uppercase border transition-all duration-300 flex items-center justify-between cursor-pointer ${
                      isSelected
                        ? 'border-[#F5BF26] bg-[#F5BF26]/5 text-[#F5BF26] shadow-[0_0_15px_rgba(245,191,38,0.05)]'
                        : 'border-white/10 hover:border-white/20 text-gray-300 hover:text-white'
                    }`}
                  >
                    <span>{genre}</span>
                    {isSelected ? (
                      <Check className="w-4 h-4 text-[#F5BF26]" strokeWidth={3} />
                    ) : (
                      <span className="w-2 h-2 rounded-full bg-white/20"></span>
                    )}
                  </button>
                );
              })}
            </div>
            {genresError && <p role="alert" className="text-sm text-red-300">{genresError}</p>}
            {!genresError && catalogGenres.length === 0 && (
              <p className="text-sm text-gray-500">No genres are available from the catalog right now.</p>
            )}

            <div className="mt-8 flex items-center justify-between border-t border-white/5 pt-6">
              <button
                onClick={handleBack}
                className="px-6 py-3.5 rounded-xl border border-white/10 text-gray-300 hover:bg-white/5 font-bold text-sm transition-all cursor-pointer"
              >
                Back
              </button>

              <span className="text-xs text-gray-500 font-semibold">
                Selected: <span className="text-white font-bold">{favoriteGenres.length} / 5</span>
              </span>

              <button
                disabled={favoriteGenres.length === 0}
                onClick={handleNext}
                className="px-8 py-3.5 rounded-xl bg-[#F5BF26] hover:bg-[#F5BF26] text-black font-black text-sm transition-all cursor-pointer shadow-lg"
              >
                Finalize Profile
              </button>
            </div>
          </div>
        )}

        {/* STEP 5: LOADER TRANSITION */}
        {currentStep === 5 && (
          <div className="flex flex-col items-center justify-center py-20 text-center relative">
            <div className="absolute inset-0 bg-radial-gradient from-[#F5BF26]/5 to-transparent pointer-events-none"></div>

            {/* Pulsing logo box */}
            <div className="relative mb-10 w-24 h-24 flex items-center justify-center">
              <div className="absolute inset-0 bg-[#F5BF26]/20 rounded-full blur-xl animate-pulse"></div>
              <Logo className="h-10 w-auto relative z-10 animate-bounce" />
            </div>

            <h2 className="text-2xl font-black tracking-tight text-white mb-2">Creating Your Cinephile Identity</h2>
            <p className="text-sm font-semibold text-[#F5BF26] tracking-widest uppercase h-6 transition-all duration-300">
              {isSavingOnboarding ? "Saving your profile…" : onboardingSaveError ? "Your choices could not be saved" : loaderMessages[loaderMessageIndex]}
            </p>
            {onboardingSaveError && <div className="mt-5 max-w-md" role="alert">
              <p className="text-sm text-red-300">{onboardingSaveError}</p>
              <button type="button" onClick={() => setLoadingComplete(true)} disabled={isSavingOnboarding} className="mt-4 rounded-lg bg-[#F5BF26] px-5 py-2.5 text-sm font-black text-black disabled:opacity-50">Try again</button>
            </div>}
          </div>
        )}

      </main>

      {/* Onboarding Footer */}
      {currentStep < 5 && (
        <footer className="w-full border-t border-white/5 py-4 px-6 text-center text-xs text-gray-500 bg-black/20">
          CINELITH Onboarding Wizard © 2026. Custom cinematic algorithm active.
        </footer>
      )}

    </div>
  );
};

export default Onboarding;
