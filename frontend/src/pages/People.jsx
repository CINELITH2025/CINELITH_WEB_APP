import { useState, useEffect, useMemo, useRef, useCallback } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import Navbar from '../components/layout/Navbar';
import Footer from '../components/layout/Footer';
import { Search, ChevronDown, Check, UserPlus, MessageCircle, X, Sparkles, Hourglass, UserCheck } from 'lucide-react';
import useUserStore from '../store/useUserStore';
import { mapPerson } from '../lib/mapUser';
import UnlockGate from '../components/auth/UnlockGate';
import { Button } from '@/components/ui/button';

// Reusable Searchable Dropdown for filtering people
const PeopleFilterDropdown = ({ label, value, onChange, options, placeholder }) => {
  const [isOpen, setIsOpen] = useState(false);
  const [search, setSearch] = useState('');
  const dropdownRef = useRef(null);

  useEffect(() => {
    const handleOutsideClick = (e) => {
      if (dropdownRef.current && !dropdownRef.current.contains(e.target)) {
        setIsOpen(false);
      }
    };
    document.addEventListener('mousedown', handleOutsideClick);
    return () => document.removeEventListener('mousedown', handleOutsideClick);
  }, []);

  const filteredOptions = useMemo(() => {
    return options.filter(opt => opt.toLowerCase().includes(search.toLowerCase()));
  }, [options, search]);

  return (
    <div className="relative" ref={dropdownRef}>
      <button
        type="button"
        onClick={() => { setIsOpen(!isOpen); setSearch(''); }}
        className="flex items-center justify-between gap-2 bg-white/5 border border-white/10 hover:border-white/20 text-xs md:text-sm font-bold text-white px-4 py-2.5 rounded-xl cursor-pointer min-w-[160px]"
      >
        <span className="truncate">{value === "All" ? `Filter by ${label}` : value}</span>
        <ChevronDown className={`w-4 h-4 text-gray-500 transition-transform ${isOpen ? 'rotate-180 text-[#F5BF26]' : ''}`} />
      </button>

      {isOpen && (
        <div className="absolute top-full left-0 mt-2 w-64 bg-[#121016]/95 border border-white/15 rounded-xl shadow-2xl z-50 p-2.5 backdrop-blur-md">
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder={placeholder}
            className="w-full px-3 py-2 rounded-lg bg-white/5 border border-white/10 text-xs text-white focus:outline-none focus:border-[#F5BF26]/40 mb-2 placeholder:text-gray-600"
            autoFocus
          />
          <div className="max-h-48 overflow-y-auto custom-scrollbar flex flex-col gap-1">
            <button
              type="button"
              onClick={() => { onChange("All"); setIsOpen(false); }}
              className={`text-left px-3 py-2 rounded-lg text-xs font-semibold ${value === "All" ? 'bg-[#F5BF26] text-black font-black' : 'text-gray-300 hover:bg-white/5'}`}
            >
              All {label}s
            </button>
            {filteredOptions.map((opt) => (
              <button
                key={opt}
                type="button"
                onClick={() => { onChange(opt); setIsOpen(false); }}
                className={`text-left px-3 py-2 rounded-lg text-xs font-semibold ${value === opt ? 'bg-[#F5BF26] text-black font-black' : 'text-gray-300 hover:bg-white/5'}`}
              >
                {opt}
              </button>
            ))}
          </div>
        </div>
      )}
    </div>
  );
};

const People = () => {
  const navigate = useNavigate();
  const [searchParams, setSearchParams] = useSearchParams();
  const user = useUserStore((state) => state.user);
  const connectUser = useUserStore((state) => state.connectUser);
  const cancelFriendRequest = useUserStore((state) => state.cancelFriendRequest);
  const fetchFriendRequests = useUserStore((state) => state.fetchFriendRequests);
  const outgoingFriendRequests = useUserStore((state) => state.outgoingFriendRequests);
  const friendIds = (user?.friends || []).map((friend) => String(friend._id || friend));
  const outgoingIds = outgoingFriendRequests.map((request) => String(request.recipientId?._id || request.recipientId));
  const followingIds = user?.following || [];

  const [people, setPeople] = useState([]);
  const searchQuery = searchParams.get("q") || "";
  const setSearchQuery = (value) => {
    setSearchParams((current) => {
      const next = new URLSearchParams(current);
      if (value) next.set("q", value);
      else next.delete("q");
      return next;
    }, { replace: true });
  };
  const [selectedGenre, setSelectedGenre] = useState("All");
  const [selectedActor, setSelectedActor] = useState("All");
  const [selectedMovie, setSelectedMovie] = useState("All");
  const [sortByMatch, setSortByMatch] = useState(true);
  const [selectedProfileUser, setSelectedProfileUser] = useState(null);
  const [connectionError, setConnectionError] = useState("");

  useEffect(() => {
    if (user?._id) fetchFriendRequests().catch(() => null);
  }, [user?._id, fetchFriendRequests]);

  const sendConnectionRequest = async (targetId) => {
    setConnectionError("");
    try {
      await connectUser(targetId);
    } catch (error) {
      setConnectionError(error.response?.data?.message || "Could not send the request. Please try again.");
    }
  };

  const withdrawConnectionRequest = async (requestId) => {
    setConnectionError("");
    try {
      await cancelFriendRequest(requestId);
    } catch (error) {
      setConnectionError(error.response?.data?.message || "Could not cancel the request. Please try again.");
    }
  };

  // Dynamic values extraction
  const availableGenres = useMemo(() => {
    const genres = new Set();
    people.forEach(u => (u.genres || []).forEach(g => genres.add(g)));
    return Array.from(genres).sort();
  }, [people]);

  const availableActors = useMemo(() => {
    const actors = new Set();
    people.forEach(u => (u.actors || []).forEach(a => actors.add(a)));
    return Array.from(actors).sort();
  }, [people]);

  const availableMovies = useMemo(() => {
    const movies = new Set();
    people.forEach(u => (u.movies || []).forEach(m => movies.add(m)));
    return Array.from(movies).sort();
  }, [people]);

  // Compute taste score based on: Genres (10% each), Actors (12% each), Movies (15% each)
  const calculateMatchScore = useCallback((member) => {
    if (!user) return 75; // guest baseline

    const userGenres = user.favoriteGenres || [];
    const userActors = user.favoriteActors || [];
    const userMovies = user.favoriteMovies || [];

    let genreMatches = 0;
    (member.genres || []).forEach(g => {
      if (userGenres.some(ug => ug.toLowerCase() === g.toLowerCase())) genreMatches++;
    });

    let actorMatches = 0;
    (member.actors || []).forEach(a => {
      if (userActors.some(ua => ua.toLowerCase() === a.toLowerCase())) actorMatches++;
    });

    let movieMatches = 0;
    (member.movies || []).forEach(m => {
      if (userMovies.some(um => um.title?.toLowerCase() === String(m).toLowerCase())) movieMatches++;
    });

    const calculated = 55 + (genreMatches * 10) + (actorMatches * 12) + (movieMatches * 15);
    return Math.min(calculated, 99);
  }, [user]);

  // Build members list with dynamic match scores
  useEffect(() => {
    let cancelled = false;
    const load = async () => {
      try {
        const results = await useUserStore.getState().searchPeople(searchQuery);
        if (!cancelled) setPeople((results || []).map(mapPerson));
      } catch (err) {
        console.error(err);
        if (!cancelled) setPeople([]);
      }
    };
    const timer = setTimeout(load, 250);
    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [searchQuery]);

  const processedMembers = useMemo(() => {
    return people.map(m => ({
      ...m,
      matchScore: calculateMatchScore(m)
    }));
  }, [people, calculateMatchScore]);

  // Filter & sort members
  const filteredMembers = useMemo(() => {
    let result = processedMembers.filter(m => {
      const matchesSearch = m.name.toLowerCase().includes(searchQuery.toLowerCase()) ||
                            m.handle.toLowerCase().includes(searchQuery.toLowerCase()) ||
                            m.bio.toLowerCase().includes(searchQuery.toLowerCase());
      
      const matchesGenre = selectedGenre === "All" || m.genres.includes(selectedGenre);
      const matchesActor = selectedActor === "All" || m.actors.includes(selectedActor);
      const matchesMovie = selectedMovie === "All" || m.movies.includes(selectedMovie);

      return matchesSearch && matchesGenre && matchesActor && matchesMovie;
    });

    if (sortByMatch) {
      result.sort((a, b) => b.matchScore - a.matchScore);
    }

    return result;
  }, [processedMembers, searchQuery, selectedGenre, selectedActor, selectedMovie, sortByMatch]);

  const handleMessageRedirect = (member) => {
    setSelectedProfileUser(null);
    navigate(`/messages?user=${member._id}`);
  };

  return (
    <div className="min-h-screen flex flex-col bg-background text-foreground overflow-x-hidden font-sans">
      <Navbar />

      <main className="flex-1 w-full max-w-[1200px] mx-auto pb-16 px-4 md:px-8 pt-8">
        <UnlockGate
          title="Unlock Community Discussions & Taste Match"
          subtitle="Connect with cinephiles who match your taste (92%+ match score), filter Bollywood & global cinema, and join film discussion clubs by logging in."
          features={[
            "Taste Match discovery surfacing cinephiles with 90%+ shared taste",
            "Filter cinephiles by Genre, Actor, Film, and Regional Indian Cinema",
            "Direct spoiler-free community discussion threads & clubs",
            "Private profile viewing & direct messaging access"
          ]}
        >
        
        {/* Header */}
        <div className="mb-10 text-center md:text-left">
          <h1 className="text-3xl md:text-5xl font-black text-white mb-3 tracking-tight">Cinephile Connections</h1>
          <p className="text-sm md:text-base text-gray-400">Search, filter, and connect with other users based on overlapping cinematic tastes.</p>
        </div>

        {/* Global User Search Bar */}
        <div className="mb-8 flex flex-col gap-6">
          <div className="relative w-full group">
            <Search className="absolute left-4 top-1/2 -translate-y-1/2 w-5 h-5 text-gray-500 group-focus-within:text-[#F5BF26] transition-colors" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search users by name, handle, or bio..."
              className="w-full pl-12 pr-6 py-4 rounded-2xl bg-white/5 border border-white/10 focus:outline-none focus:border-[#F5BF26]/40 focus:bg-white/10 transition-all text-base placeholder:text-gray-600 text-white shadow-xl"
            />
          </div>

          {/* Search Filters Row */}
          <div className="flex flex-wrap items-center justify-between gap-4">
            <div className="flex flex-wrap items-center gap-3">
              <PeopleFilterDropdown 
                label="Genre" 
                value={selectedGenre} 
                onChange={setSelectedGenre} 
                options={availableGenres} 
                placeholder="Search genres..." 
              />
              <PeopleFilterDropdown 
                label="Actor" 
                value={selectedActor} 
                onChange={setSelectedActor} 
                options={availableActors} 
                placeholder="Search actors..." 
              />
              <PeopleFilterDropdown 
                label="Movie" 
                value={selectedMovie} 
                onChange={setSelectedMovie} 
                options={availableMovies} 
                placeholder="Search movies..." 
              />

              {(selectedGenre !== "All" || selectedActor !== "All" || selectedMovie !== "All" || searchQuery !== "") && (
                <button
                  onClick={() => { setSelectedGenre("All"); setSelectedActor("All"); setSelectedMovie("All"); setSearchQuery(""); }}
                  className="text-xs font-bold text-gray-400 hover:text-white transition-colors cursor-pointer"
                >
                  Clear Filters
                </button>
              )}
            </div>

            {/* Sort Toggle */}
            <button
              onClick={() => setSortByMatch(!sortByMatch)}
              className={`flex items-center gap-2 px-4 py-2.5 rounded-xl border text-xs md:text-sm font-black transition-all cursor-pointer ${
                sortByMatch 
                  ? 'bg-[#F5BF26] text-black border-[#F5BF26]' 
                  : 'bg-white/5 border-white/10 text-white hover:bg-white/10'
              }`}
            >
              <Sparkles className="w-4 h-4 fill-current" />
              Sort by Taste Match
            </button>
          </div>
        </div>

        {/* Similar Movie Taste Grid */}
        <h2 className="text-xl md:text-2xl font-black text-white mb-6 tracking-tight flex items-center gap-2">
          <Sparkles className="w-5 h-5 text-[#F5BF26] fill-[#F5BF26]" />
          Users with Similar Taste
        </h2>
        
        {filteredMembers.length > 0 ? (
          <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-4 gap-6 mb-16">
            {filteredMembers.map((member, idx) => {
              const isFollowing = followingIds.includes(String(member._id));
              const isConnected = friendIds.includes(String(member._id));
              const isRequested = outgoingIds.includes(String(member._id));

              return (
                <div 
                  key={idx}
                  onClick={() => setSelectedProfileUser(member)}
                  className="flex flex-col group cursor-pointer bg-white/5 border border-white/10 hover:border-[#F5BF26]/30 p-5 rounded-2xl transition-all duration-300 shadow-xl relative overflow-hidden"
                >
                  <div className="absolute top-0 right-0 w-24 h-24 bg-[#F5BF26]/5 rounded-bl-full blur-xl pointer-events-none group-hover:bg-[#F5BF26]/10 transition-all"></div>
                  
                  {/* Photo frame */}
                  <div className="relative aspect-square rounded-xl overflow-hidden mb-4 bg-white/5 border border-white/5 shrink-0">
                    <img src={member.avatar} alt={member.name} className="w-full h-full object-cover transition-transform group-hover:scale-105 duration-500" />
                    
                    {/* Dynamic Match Score Tag */}
                    <div className="absolute bottom-2.5 right-2.5 bg-[#F5BF26] text-black text-[10px] font-black px-2 py-1 rounded-md shadow-lg flex items-center gap-1">
                      <Sparkles className="w-3 h-3 fill-current" />
                      {member.matchScore}% Match
                    </div>
                  </div>

                  <div className="flex-1 flex flex-col justify-between">
                    <div>
                      <h3 className="font-extrabold text-white text-base leading-tight group-hover:text-[#F5BF26] transition-colors mb-0.5">
                        {member.name}
                      </h3>
                      <span className="text-[10px] text-gray-500 font-bold tracking-wider mb-2 block">{member.handle}</span>
                      <p className="text-xs text-gray-400 leading-relaxed font-medium line-clamp-2 italic">"{member.bio}"</p>
                    </div>

                    <div className="flex items-center justify-between mt-5 border-t border-white/5 pt-4">
                      <span className="text-[9px] text-gray-500 font-bold uppercase tracking-wider">{member.role}</span>
                      {isConnected ? (
                        <span className="text-[10px] font-black text-emerald-400 uppercase tracking-wider flex items-center gap-0.5">
                          <Check className="w-3.5 h-3.5" strokeWidth={3} /> Connected
                        </span>
                      ) : isRequested ? (
                        <span className="text-[10px] font-black text-amber-400 uppercase tracking-wider flex items-center gap-0.5">
                          <Hourglass className="w-3.5 h-3.5" /> Request sent
                        </span>
                      ) : isFollowing ? (
                        <span className="text-[10px] font-black text-emerald-400 uppercase tracking-wider flex items-center gap-0.5">
                          <Check className="w-3.5 h-3.5" strokeWidth={3} /> Following
                        </span>
                      ) : (
                        <span className="text-[10px] text-[#F5BF26] font-black uppercase tracking-wider hover:underline">
                          View profile
                        </span>
                      )}
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        ) : (
          <div className="w-full flex flex-col items-center justify-center p-16 rounded-3xl bg-white/5 border border-white/10 text-center max-w-lg mx-auto shadow-2xl mb-16">
            <span className="text-gray-500 text-sm font-semibold mb-2">No similar taste profiles found</span>
            <p className="text-xs text-gray-600 font-medium">Try clearing or shifting your filter parameters.</p>
          </div>
        )}

        {/* Suggested Connections */}
        <section className="border-t border-white/5 pt-16">
          <div className="flex items-center justify-between mb-8">
            <h2 className="text-xl md:text-2xl font-black text-white tracking-tight">Suggested Connections</h2>
            <span className="text-xs text-gray-500 font-bold uppercase tracking-wider">Based on similar film collections</span>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-6 gap-6">
            {people.slice(0, 6).map((sUser) => {
              const isFollowing = followingIds.includes(String(sUser._id));
              const isConnected = friendIds.includes(String(sUser._id));
              const isRequested = outgoingIds.includes(String(sUser._id));

              return (
                <div 
                  key={sUser._id}
                  onClick={() => setSelectedProfileUser(sUser)}
                  className="flex flex-col items-center p-4 bg-white/[0.02] border border-white/5 hover:border-white/10 rounded-2xl cursor-pointer group transition-all"
                >
                  <div className="w-16 h-16 rounded-full overflow-hidden mb-3 border-2 border-transparent group-hover:border-[#F5BF26] transition-all p-0.5 bg-white/5 shrink-0 relative">
                    <img src={sUser.avatar} alt={sUser.name} className="w-full h-full object-cover rounded-full" />
                    {(isFollowing || isConnected || isRequested) && (
                      <div className="absolute -bottom-1 -right-1 bg-[#F5BF26] text-black w-5 h-5 rounded-full flex items-center justify-center border border-background">
                        {isConnected ? <Check className="w-3.5 h-3.5" /> : isFollowing ? <UserCheck className="w-3.5 h-3.5" /> : <Hourglass className="w-3.5 h-3.5" />}
                      </div>
                    )}
                  </div>
                  <span className="text-xs font-bold text-white group-hover:text-[#F5BF26] transition-colors text-center truncate w-full">
                    {sUser.name}
                  </span>
                  <span className="text-[9px] text-gray-500 font-medium tracking-wide mt-0.5">{sUser.handle}</span>
                </div>
              );
            })}
          </div>
        </section>
        </UnlockGate>
      </main>

      {/* === GLASSMORPHIC PROFILE MODAL === */}
      {selectedProfileUser && (
        <div className="fixed inset-0 bg-black/80 backdrop-blur-sm z-50 flex items-center justify-center p-4">
          <div className="bg-[#121016]/95 border border-white/15 w-full max-w-[480px] rounded-3xl p-6.5 shadow-2xl relative animate-in fade-in zoom-in duration-200 text-left">
            
            <button 
              onClick={() => setSelectedProfileUser(null)}
              className="absolute top-5 right-5 p-2 rounded-full hover:bg-white/10 text-gray-400 hover:text-white transition-colors cursor-pointer"
            >
              <X className="w-5 h-5" />
            </button>

            {/* Profile Header */}
            <div className="flex items-start gap-4 mb-6">
              <div className="w-20 h-20 rounded-2xl overflow-hidden border border-white/10 bg-white/5 shrink-0">
                <img src={selectedProfileUser.avatar} alt={selectedProfileUser.name} className="w-full h-full object-cover" />
              </div>
              <div className="flex flex-col pt-1">
                <h3 className="text-xl font-black text-white leading-tight tracking-tight">{selectedProfileUser.name}</h3>
                <span className="text-xs text-[#F5BF26] font-extrabold tracking-wide mt-0.5">{selectedProfileUser.handle}</span>
                <span className="text-[10px] text-gray-500 font-bold uppercase tracking-wider mt-2.5">{selectedProfileUser.role}</span>
              </div>
            </div>

            {/* Taste Compatibility Score */}
            <div className="bg-white/5 rounded-2xl p-4.5 border border-white/5 mb-6 shadow-inner">
              <div className="flex items-center justify-between mb-2">
                <span className="text-xs text-gray-400 font-bold flex items-center gap-1.5">
                  <Sparkles className="w-4 h-4 text-[#F5BF26] fill-current" />
                  Taste Compatibility
                </span>
                <span className="text-sm font-black text-[#F5BF26]">{selectedProfileUser.matchScore || calculateMatchScore(selectedProfileUser)}%</span>
              </div>
              <div className="w-full h-1.5 bg-white/10 rounded-full overflow-hidden">
                <div 
                  className="h-full bg-gradient-to-r from-amber-500 to-[#F5BF26]" 
                  style={{ width: `${selectedProfileUser.matchScore || calculateMatchScore(selectedProfileUser)}%` }}
                ></div>
              </div>
            </div>

            {/* Bio */}
            <p className="text-sm text-gray-300 leading-relaxed font-medium mb-6 italic">
              "{selectedProfileUser.bio}"
            </p>

            {/* Taste details */}
            <div className="flex flex-col gap-4 border-t border-b border-white/5 py-5.5 mb-6">
              <div className="flex flex-col gap-1.5">
                <span className="text-[10px] text-gray-500 font-bold uppercase tracking-wider">Favorite Genres</span>
                <div className="flex flex-wrap gap-1.5">
                  {(selectedProfileUser.genres || []).map(g => (
                    <span key={g} className="text-[10px] font-extrabold bg-white/5 border border-white/5 px-2.5 py-1 rounded text-white">{g}</span>
                  ))}
                </div>
              </div>

              <div className="flex flex-col gap-1.5">
                <span className="text-[10px] text-gray-500 font-bold uppercase tracking-wider">Favorite Actors</span>
                <div className="flex flex-wrap gap-1.5">
                  {(selectedProfileUser.actors || []).map(a => (
                    <span key={a} className="text-[10px] font-extrabold bg-[#F5BF26]/10 border border-[#F5BF26]/20 px-2.5 py-1 rounded text-[#F5BF26]">{a}</span>
                  ))}
                </div>
              </div>

              <div className="flex flex-col gap-1.5">
                <span className="text-[10px] text-gray-500 font-bold uppercase tracking-wider">Favorite Movies</span>
                <div className="flex flex-wrap gap-1.5">
                  {(selectedProfileUser.movies || []).map(m => (
                    <span key={m} className="text-[10px] font-extrabold bg-blue-500/10 border border-blue-500/20 px-2.5 py-1 rounded text-blue-400">{m}</span>
                  ))}
                </div>
              </div>
            </div>

            {/* Actions */}
            <div className="flex items-center gap-3">
              {friendIds.includes(String(selectedProfileUser._id)) ? (
                <Button disabled className="flex-1 font-black text-xs py-4.5 border bg-[#F5BF26]/10 border-[#F5BF26]/40 text-[#F5BF26]">
                  <>
                    <Check className="w-4 h-4 mr-2" strokeWidth={3} />
                    Connected
                  </>
                </Button>
              ) : outgoingIds.includes(String(selectedProfileUser._id)) ? (
                <Button
                  onClick={() => {
                    const request = outgoingFriendRequests.find((item) => String(item.recipientId?._id || item.recipientId) === String(selectedProfileUser._id));
                    if (request) withdrawConnectionRequest(request._id);
                  }}
                  className="flex-1 font-black text-xs py-4.5 border bg-amber-500/10 border-amber-500/30 text-amber-300"
                >
                  <><X className="w-4 h-4 mr-2" />Cancel request</>
                </Button>
              ) : (
                <Button
                  onClick={() => sendConnectionRequest(selectedProfileUser._id)}
                  className="flex-1 font-black text-xs py-4.5 rounded-xl cursor-pointer transition-all border bg-white text-black hover:bg-gray-200 border-white"
                >
                  <><UserPlus className="w-4 h-4 mr-2" />Send request</>
                </Button>
              )}

              <Button
                onClick={() => handleMessageRedirect(selectedProfileUser)}
                disabled={!friendIds.includes(String(selectedProfileUser._id))}
                className="flex-1 bg-white/5 hover:bg-white/10 border border-white/10 text-white font-black text-xs py-4.5 rounded-xl cursor-pointer transition-all disabled:opacity-40 disabled:cursor-not-allowed"
              >
                <MessageCircle className="w-4 h-4 mr-2" />
                Message
              </Button>
            </div>
            {connectionError && <p role="alert" className="mt-3 text-xs text-red-300">{connectionError}</p>}

          </div>
        </div>
      )}

      <Footer />
    </div>
  );
};

export default People;
