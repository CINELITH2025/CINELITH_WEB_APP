import { useEffect, useState } from 'react';
import MoviePoster from "../components/ui/MoviePoster";
import { movieDetailsPath } from "../lib/mapUser";
import TopFiveEditor from "../components/dashboard/TopFiveEditor";
import Navbar from '../components/layout/Navbar';
import Footer from '../components/layout/Footer';
import { Button } from '@/components/ui/button';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import useUserStore from '../store/useUserStore';
import { formatCinephileScore } from '../lib/mapUser';
import { Edit3, Plus, Trash2, Save, Star, X, Film, Heart, Bookmark, PlusCircle, ImagePlus } from 'lucide-react';
import { apiErrorMessage } from '../lib/api';

const MAX_AVATAR_BYTES = 512 * 1024;
const MAX_SOURCE_IMAGE_BYTES = 10 * 1024 * 1024;

const prepareAvatarFile = async (file) => {
  if (file.size <= MAX_AVATAR_BYTES) return file;
  const objectUrl = URL.createObjectURL(file);
  const image = await new Promise((resolve, reject) => {
    const element = new Image();
    element.onload = () => resolve(element);
    element.onerror = () => reject(new Error("This image could not be opened."));
    element.src = objectUrl;
  }).finally(() => URL.revokeObjectURL(objectUrl));
  const scaleToFit = Math.min(1, 1200 / Math.max(image.naturalWidth, image.naturalHeight));
  let scale = scaleToFit;
  for (let attempt = 0; attempt < 7; attempt += 1) {
    const canvas = document.createElement("canvas");
    canvas.width = Math.max(1, Math.round(image.naturalWidth * scale));
    canvas.height = Math.max(1, Math.round(image.naturalHeight * scale));
    const context = canvas.getContext("2d");
    if (!context) throw new Error("This browser cannot process the selected image.");
    context.drawImage(image, 0, 0, canvas.width, canvas.height);
    const quality = Math.max(0.42, 0.86 - attempt * 0.08);
    const blob = await new Promise((resolve) => canvas.toBlob(resolve, "image/webp", quality));
    if (blob && blob.size <= MAX_AVATAR_BYTES) return new File([blob], "profile-photo.webp", { type: "image/webp" });
    scale *= 0.82;
  }
  throw new Error("This image could not be reduced below 512 KB. Try a smaller image.");
};

const Profile = () => {
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const isAuthenticated = useUserStore((state) => state.isAuthenticated);
  const user = useUserStore((state) => state.user);
  const updateProfile = useUserStore((state) => state.updateProfile);
  const uploadAvatar = useUserStore((state) => state.uploadAvatar);
  const removeAvatar = useUserStore((state) => state.removeAvatar);
  const createCustomList = useUserStore((state) => state.createCustomList);
  const deleteCustomList = useUserStore((state) => state.deleteCustomList);
  const updateCustomList = useUserStore((state) => state.updateCustomList);
  const addMovieToCustomList = useUserStore((state) => state.addMovieToCustomList);
  const removeMovieFromCustomList = useUserStore((state) => state.removeMovieFromCustomList);
  const searchCatalogTitles = useUserStore((state) => state.searchCatalogTitles);


  const [activeTab, setActiveTab] = useState(() => {
    const requestedTab = searchParams.get("tab");
    return ["Top5", "Wishlist", "My Reviews"].includes(requestedTab) ? requestedTab : "Liked Movies";
  });
  
  // Edit Profile modal state
  const [isEditModalOpen, setIsEditModalOpen] = useState(false);
  const [editName, setEditName] = useState(user?.name || "");
  const [editBio, setEditBio] = useState(user?.bio || "");
  const [editGenres, setEditGenres] = useState((user?.favoriteGenres || []).join(", "));
  const [editActors, setEditActors] = useState((user?.favoriteActors || []).join(", "));
  const [editAvatar, setEditAvatar] = useState(user?.avatar || "/images/avatar-placeholder.svg");
  const [selectedAvatarFile, setSelectedAvatarFile] = useState(null);
  const [removeAvatarRequested, setRemoveAvatarRequested] = useState(false);
  const [isSavingProfile, setIsSavingProfile] = useState(false);
  const [isPreparingAvatar, setIsPreparingAvatar] = useState(false);
  const [profileError, setProfileError] = useState("");

  // Custom List creation state
  const [newListName, setNewListName] = useState("");
  const [listError, setListError] = useState("");
  const [isCreatingList, setIsCreatingList] = useState(false);
  const [addingMovieToListId, setAddingMovieToListId] = useState(null);
  const [movieSearchQuery, setMovieSearchQuery] = useState("");
  const [listMovieOptions, setListMovieOptions] = useState([]);
  const [editingListId, setEditingListId] = useState(null);
  const [editingListName, setEditingListName] = useState("");
  const [isSavingList, setIsSavingList] = useState(false);
  const [listEditError, setListEditError] = useState("");
  const [listOperationId, setListOperationId] = useState(null);
  const [listActionFeedback, setListActionFeedback] = useState({ listId: null, message: "", error: false });

  const logout = useUserStore((state) => state.logout);

  useEffect(() => {
    window.scrollTo(0, 0);
    if (!isAuthenticated || !user) {
      navigate('/auth');
    }
  }, [isAuthenticated, user, navigate]);

  useEffect(() => {
    if (!addingMovieToListId) return undefined;

    let cancelled = false;
    const timer = setTimeout(() => {
      searchCatalogTitles(movieSearchQuery.trim())
        .then((movies) => {
          if (!cancelled) setListMovieOptions(movies);
        })
        .catch(() => {
          if (!cancelled) setListMovieOptions([]);
        });
    }, 250);

    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [addingMovieToListId, movieSearchQuery, searchCatalogTitles]);

  if (!isAuthenticated || !user) {
    return null;
  }

  // Handle Profile Save
  const handleSaveProfile = async () => {
    setIsSavingProfile(true);
    setProfileError("");
    try {
      if (selectedAvatarFile) await uploadAvatar(selectedAvatarFile);
      else if (removeAvatarRequested) await removeAvatar();
      await updateProfile(
        editName,
        editBio,
        editGenres.split(",").map((value) => value.trim()).filter(Boolean),
        editActors.split(",").map((value) => value.trim()).filter(Boolean)
      );
      setSelectedAvatarFile(null);
      setRemoveAvatarRequested(false);
      setIsEditModalOpen(false);
    } catch (err) {
      setProfileError(apiErrorMessage(err, "Could not save your profile."));
    } finally {
      setIsSavingProfile(false);
    }
  };

  const handleAvatarFile = async (event) => {
    const file = event.target.files?.[0];
    event.target.value = "";
    if (!file) return;
    if (!["image/jpeg", "image/png", "image/webp"].includes(file.type)) {
      setProfileError("Choose a JPEG, PNG, or WebP image.");
      return;
    }
    if (file.size > MAX_SOURCE_IMAGE_BYTES) {
      setProfileError("Choose an image smaller than 10 MB.");
      return;
    }
    setIsPreparingAvatar(true);
    setProfileError("");
    try {
      const prepared = await prepareAvatarFile(file);
      const preview = await new Promise((resolve, reject) => {
        const reader = new FileReader();
        reader.onload = () => resolve(String(reader.result));
        reader.onerror = () => reject(new Error("Could not read this image file."));
        reader.readAsDataURL(prepared);
      });
      setEditAvatar(preview);
      setSelectedAvatarFile(prepared);
      setRemoveAvatarRequested(false);
    } catch (error) {
      setProfileError(error.message || "Could not prepare this image.");
    } finally {
      setIsPreparingAvatar(false);
    }
  };

  // Handle Custom List Creation
  const handleCreateList = async (e) => {
    e.preventDefault();
    if (!newListName.trim()) return;
    setListError("");
    setIsCreatingList(true);
    try {
      await createCustomList(newListName.trim());
      setNewListName("");
    } catch (error) {
      setListError(apiErrorMessage(error, "Could not create this list."));
    } finally {
      setIsCreatingList(false);
    }
  };

  const handleDeleteCustomList = async (list) => {
    if (listOperationId) return;
    if (!window.confirm(`Delete "${list.name}"? This cannot be undone.`)) return;
    setListOperationId(list.id);
    setListActionFeedback({ listId: list.id, message: "Deleting list…", error: false });
    try {
      await deleteCustomList(list.id);
      setListActionFeedback({ listId: null, message: "", error: false });
    } catch (error) {
      setListActionFeedback({ listId: list.id, message: apiErrorMessage(error, "Could not delete this list."), error: true });
    } finally {
      setListOperationId(null);
    }
  };

  const handleAddMovieToCustomList = async (listId, movie) => {
    if (listOperationId) return;
    setListOperationId(listId);
    setListActionFeedback({ listId, message: `Adding ${movie.title}…`, error: false });
    try {
      await addMovieToCustomList(listId, movie);
      setAddingMovieToListId(null);
      setMovieSearchQuery("");
      setListActionFeedback({ listId, message: `${movie.title} added to the list.`, error: false });
    } catch (error) {
      setListActionFeedback({ listId, message: apiErrorMessage(error, "Could not add this title."), error: true });
    } finally {
      setListOperationId(null);
    }
  };

  const handleRemoveMovieFromCustomList = async (list, movie) => {
    if (listOperationId) return;
    setListOperationId(list.id);
    setListActionFeedback({ listId: list.id, message: `Removing ${movie.title}…`, error: false });
    try {
      await removeMovieFromCustomList(list.id, movie.id, movie.type);
      setListActionFeedback({ listId: list.id, message: `${movie.title} removed from the list.`, error: false });
    } catch (error) {
      setListActionFeedback({ listId: list.id, message: apiErrorMessage(error, "Could not remove this title."), error: true });
    } finally {
      setListOperationId(null);
    }
  };

  const handleSaveListName = async (e, listId) => {
    e.preventDefault();
    const name = editingListName.trim();
    if (!name) {
      setListEditError("Enter a name for this list.");
      return;
    }
    setListEditError("");
    setIsSavingList(true);
    try {
      await updateCustomList(listId, { name });
      setEditingListId(null);
      setEditingListName("");
    } catch (error) {
      setListEditError(apiErrorMessage(error, "Could not update this list."));
    } finally {
      setIsSavingList(false);
    }
  };

  return (
    <div className="min-h-screen flex flex-col bg-background text-foreground overflow-x-hidden font-sans">
      <Navbar />
      
      <main className="flex-1 w-full max-w-[1200px] mx-auto pb-16 px-4 md:px-8 pt-10">
        
        {/* Profile Card Header */}
        <div className="bg-white/5 border border-white/10 rounded-3xl p-8 md:p-12 mb-10 shadow-2xl relative overflow-hidden group">
          <div className="flex flex-col md:flex-row items-center md:items-start gap-8 relative z-10">
            {/* Avatar circle */}
            <div className="w-28 h-28 md:w-32 md:h-32 rounded-full overflow-hidden border-4 border-[#F5BF26]/20 p-1 bg-white/5 shrink-0 shadow-lg">
              <img src={user.avatar} alt={user.name} className="w-full h-full object-cover rounded-full" />
            </div>

            {/* Profile detail details */}
            <div className="flex-1 text-center md:text-left flex flex-col pt-2">
              <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 mb-4">
                <div>
                  <h1 className="text-3xl font-black text-white tracking-tight leading-tight">{user.name}</h1>
                  <p className="text-xs text-gray-500 font-bold tracking-wider mt-1">{user.username}</p>
                </div>
                
                {/* Buttons row */}
                <div className="flex flex-wrap items-center justify-center md:justify-start gap-3">
                  <Button 
                    onClick={() => {
                      setEditName(user.name);
                      setEditBio(user.bio);
                      setEditGenres((user.favoriteGenres || []).join(", "));
                      setEditActors((user.favoriteActors || []).join(", "));
                      setEditAvatar(user.avatar || "/images/avatar-placeholder.svg");
                      setSelectedAvatarFile(null);
                      setRemoveAvatarRequested(false);
                      setProfileError("");
                      setIsEditModalOpen(true);
                    }}
                    className="bg-[#F5BF26] hover:bg-[#F5BF26] text-black font-black text-xs px-6 py-4.5 rounded-lg shadow-md cursor-pointer flex items-center gap-1.5"
                  >
                    <Edit3 className="w-4 h-4" />
                    Edit Profile
                  </Button>
                  <Button 
                    onClick={() => navigate('/dashboard')}
                    variant="outline" 
                    className="border-white/20 hover:border-white/40 text-white hover:bg-white/5 font-bold text-xs px-6 py-4.5 rounded-lg cursor-pointer"
                  >
                    Dashboard
                  </Button>
                  <Button onClick={() => { logout(); navigate('/'); }} variant="outline" className="border-white/20 text-gray-300 hover:text-white text-xs px-4 py-3 rounded-lg">Sign out</Button>
                </div>
              </div>

              {/* Bio quote */}
              <p className="text-sm text-gray-400 max-w-xl leading-relaxed italic mb-6">
                "{user.bio}"
              </p>

              {/* Followers metric */}
              <div className="flex items-center justify-center md:justify-start gap-6 font-bold">
                <div className="flex items-baseline gap-1.5">
                  <span className="text-lg text-white font-black">{user.following?.length || 0}</span>
                  <span className="text-xs text-gray-500 uppercase tracking-wider font-semibold">Following</span>
                </div>
                <div className="flex items-baseline gap-1.5">
                  <span className="text-lg text-white font-black">{user.followers?.length || 0}</span>
                  <span className="text-xs text-gray-500 uppercase tracking-wider font-semibold">Followers</span>
                </div>
              </div>
            </div>
          </div>
        </div>

        {/* Content columns */}
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-10">
          
          {/* Left / Middle: Collections Sections */}
          <div className="lg:col-span-2 flex flex-col">
            <h2 className="text-xl md:text-2xl font-black text-white mb-6 tracking-tight flex items-center gap-2">
              <Film className="w-5.5 h-5.5 text-[#F5BF26]" />
              Movie Collections
            </h2>

            {/* Tabs */}
            <div className="flex border-b border-white/5 mb-8">
              {["Top5", "Liked Movies", "Wishlist", "My Reviews"].map((tab) => (
                <button
                  key={tab}
                  onClick={() => setActiveTab(tab)}
                  className={`px-3 sm:px-6 py-4 text-[10px] md:text-sm font-black tracking-wider uppercase whitespace-nowrap transition-all relative cursor-pointer ${
                    activeTab === tab ? 'text-white' : 'text-gray-500 hover:text-white'
                  }`}
                >
                  {tab === "Top5" ? "Top 5" : tab}
                  {activeTab === tab && (
                    <div className="absolute bottom-0 left-0 right-0 h-0.5 bg-[#F5BF26]"></div>
                  )}
                </button>
              ))}
            </div>

            {activeTab === "Top5" && <TopFiveEditor />}

            {/* Poster Grid & Reviews List */}
            {activeTab === "Liked Movies" && (
              user.favoriteMovies && user.favoriteMovies.length > 0 ? (
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-6 mb-12">
                  {user.favoriteMovies.map((item, idx) => (
                    <Link
                      key={item.id || idx}
                      to={movieDetailsPath(item)}
                      className="flex flex-col group"
                    >
                      <div className="aspect-[2/3] rounded-xl overflow-hidden border border-white/10 bg-white/5 cursor-pointer shadow-xl hover:border-[#F5BF26]/40 transition-all duration-300 relative">
                        <MoviePoster src={item.image || item.poster} alt={item.title} id={item.id} className="w-full h-full object-cover transition-transform duration-500 group-hover:scale-105" />
                        <div className="absolute top-2.5 right-2.5 bg-black/60 p-1.5 rounded-full border border-white/10 opacity-0 group-hover:opacity-100 transition-opacity">
                          <Heart className="w-4 h-4 text-red-500 fill-current" />
                        </div>
                      </div>
                      <span className="mt-2 text-xs font-bold text-white truncate group-hover:text-[#F5BF26]">{item.title}</span>
                    </Link>
                  ))}
                </div>
              ) : (
                <div className="text-center py-16 bg-white/[0.02] border border-white/5 rounded-3xl mb-12">
                  <p className="text-gray-500 text-sm font-medium">No liked movies yet.</p>
                  <Button onClick={() => navigate('/explore')} className="mt-4 bg-[#F5BF26] hover:bg-[#F5BF26] text-black font-bold text-xs px-4 py-2 rounded-lg">Browse Cinema</Button>
                </div>
              )
            )}

            {activeTab === "Wishlist" && (
              user.watchlist && user.watchlist.length > 0 ? (
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-6 mb-12">
                  {user.watchlist.map((item, idx) => (
                    <Link
                      key={item.id || idx}
                      to={movieDetailsPath(item)}
                      className="flex flex-col group"
                    >
                      <div className="aspect-[2/3] rounded-xl overflow-hidden border border-white/10 bg-white/5 cursor-pointer shadow-xl hover:border-[#F5BF26]/40 transition-all duration-300 relative">
                        <MoviePoster src={item.image || item.poster} alt={item.title} id={item.id} className="w-full h-full object-cover transition-transform duration-500 group-hover:scale-105" />
                        <div className="absolute top-2.5 right-2.5 bg-black/60 p-1.5 rounded-full border border-white/10 opacity-0 group-hover:opacity-100 transition-opacity">
                          <Bookmark className="w-4 h-4 text-[#F5BF26] fill-current" />
                        </div>
                      </div>
                      <span className="mt-2 text-xs font-bold text-white truncate group-hover:text-[#F5BF26]">{item.title}</span>
                    </Link>
                  ))}
                </div>
              ) : (
                <div className="text-center py-16 bg-white/[0.02] border border-white/5 rounded-3xl mb-12">
                  <p className="text-gray-500 text-sm font-medium">No movies in your wishlist.</p>
                  <Button onClick={() => navigate('/explore')} className="mt-4 bg-[#F5BF26] hover:bg-[#F5BF26] text-black font-bold text-xs px-4 py-2 rounded-lg">Browse Cinema</Button>
                </div>
              )
            )}

            {activeTab === "My Reviews" && (
              user.reviews && user.reviews.length > 0 ? (
                <div className="flex flex-col gap-4 mb-12">
                  {user.reviews.map((rev, idx) => {
                    const movieId = rev.tvdbId || rev.movieId || rev.id;
                    const userRating = rev.rating || user.ratings?.find((r) => String(r.id) === String(movieId))?.rating;
                    const dateLabel = rev.date
                      ? new Date(rev.date).toLocaleDateString(undefined, { year: "numeric", month: "short", day: "numeric" })
                      : "";
                    const invalidDate = !rev.date || Number.isNaN(new Date(rev.date).getTime());
                    return (
                      <div key={`${movieId || "review"}-${idx}`} className="bg-white/5 border border-white/10 rounded-2xl p-5 flex gap-4 hover:border-white/20 transition-all">
                        {rev.image && (
                          <Link
                            to={movieDetailsPath(rev)}
                            className="w-16 h-24 rounded-lg overflow-hidden shrink-0 border border-white/10 bg-white/5 cursor-pointer"
                          >
                            <img src={rev.image} alt={rev.title} className="w-full h-full object-cover" />
                          </Link>
                        )}
                        <div className="flex-1 flex flex-col justify-between">
                          <div>
                            <div className="flex items-center justify-between gap-2">
                              <Link
                                to={movieDetailsPath(rev)}
                                className="font-extrabold text-white text-base hover:text-[#F5BF26] transition-colors cursor-pointer"
                              >
                                {rev.title || (movieId ? `Movie #${movieId}` : "Untitled")}
                              </Link>
                              {userRating ? (
                                <div className="flex items-center gap-1 bg-[#F5BF26]/10 border border-[#F5BF26]/20 px-2 py-0.5 rounded text-xs font-black text-[#F5BF26]">
                                  <Star className="w-3.5 h-3.5 fill-current" />
                                  {userRating}/10
                                </div>
                              ) : null}
                            </div>
                            {!invalidDate && (
                              <p className="text-xs text-gray-500 mt-0.5">{dateLabel}</p>
                            )}
                            {rev.text ? (
                              <p className="text-sm text-gray-300 mt-3 leading-relaxed italic">"{rev.text}"</p>
                            ) : null}
                          </div>
                        </div>
                      </div>
                    );
                  })}
                </div>
              ) : (
                <div className="text-center py-16 bg-white/[0.02] border border-white/5 rounded-3xl mb-12">
                  <p className="text-gray-500 text-sm font-medium">You haven't written any reviews yet.</p>
                  <Button onClick={() => navigate('/explore')} className="mt-4 bg-[#F5BF26] hover:bg-[#F5BF26] text-black font-bold text-xs px-4 py-2 rounded-lg">Browse & Review</Button>
                </div>
              )
            )}

            {/* Custom Lists Section */}
            <section className="border-t border-white/5 pt-12 mt-4">
              <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 mb-8">
                <div>
                  <h2 className="text-xl md:text-2xl font-black text-white tracking-tight flex items-center gap-2">
                    <PlusCircle className="w-5.5 h-5.5 text-[#F5BF26]" />
                    Your Lists
                  </h2>
                  <p className="text-xs text-gray-500 mt-1">Create customized movie lists to share and track.</p>
                </div>

                {/* Create Custom List Form */}
                <form onSubmit={handleCreateList} className="flex flex-col gap-2 w-full md:w-auto">
                  <input
                    type="text"
                    value={newListName}
                    onChange={(e) => setNewListName(e.target.value)}
                    placeholder="e.g. Nolan Collection..."
                    maxLength={80}
                    className="flex-1 md:w-60 px-4 py-2.5 rounded-xl bg-white/5 border border-white/10 focus:outline-none focus:border-[#F5BF26]/40 text-xs text-white placeholder:text-gray-600"
                  />
                  <button
                    type="submit"
                    disabled={!newListName.trim() || isCreatingList}
                    className="bg-[#F5BF26] hover:bg-[#e4ad18] disabled:opacity-50 disabled:cursor-not-allowed text-black px-4 py-2.5 rounded-xl text-xs font-black cursor-pointer transition-all shadow-md shrink-0"
                  >
                    {isCreatingList ? "Creating…" : "Create List"}
                  </button>
                  {listError && <p role="alert" className="text-xs text-red-400">{listError}</p>}
                </form>
              </div>

              {/* Render Lists */}
              {user.customLists && user.customLists.length > 0 ? (
                <div className="flex flex-col gap-8">
                  {user.customLists.map((list) => (
                    <div key={list.id} className="bg-white/[0.03] border border-white/10 rounded-2xl p-6 relative">
                      {/* Delete List Trigger */}
                      <button
                        type="button"
                        aria-label={`Delete ${list.name}`}
                        disabled={Boolean(listOperationId)}
                        onClick={() => handleDeleteCustomList(list)}
                        className="absolute top-5 right-5 p-2 rounded-lg bg-red-500/10 border border-red-500/20 text-red-400 hover:bg-red-500/20 hover:text-red-300 transition-colors cursor-pointer disabled:opacity-50"
                        title="Delete List"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>

                      {editingListId === list.id ? (
                        <form onSubmit={(event) => handleSaveListName(event, list.id)} className="mb-5 flex flex-col gap-2 max-w-sm">
                          <label htmlFor={`edit-list-${list.id}`} className="text-xs font-bold text-gray-300">Edit list name</label>
                          <input
                            id={`edit-list-${list.id}`}
                            type="text"
                            value={editingListName}
                            onChange={(event) => setEditingListName(event.target.value)}
                            maxLength={80}
                            autoFocus
                            className="px-3 py-2 rounded-lg bg-white/5 border border-white/10 text-sm text-white focus:outline-none focus:border-[#F5BF26]/40"
                          />
                          {listEditError && <p role="alert" className="text-xs text-red-400">{listEditError}</p>}
                          <div className="flex gap-2">
                            <button type="submit" disabled={!editingListName.trim() || isSavingList} className="inline-flex items-center gap-1 rounded-lg bg-[#F5BF26] px-3 py-2 text-xs font-bold text-black disabled:opacity-50">
                              <Save className="h-3.5 w-3.5" /> {isSavingList ? "Saving…" : "Save name"}
                            </button>
                            <button type="button" disabled={isSavingList} onClick={() => { setEditingListId(null); setEditingListName(""); setListEditError(""); }} className="rounded-lg border border-white/10 px-3 py-2 text-xs font-bold text-gray-300 disabled:opacity-50">
                              Cancel
                            </button>
                          </div>
                        </form>
                      ) : (
                        <div className="mb-5 flex flex-col gap-1">
                          <div className="flex items-center gap-2">
                            <h3 className="text-lg font-black text-white leading-tight">{list.name}</h3>
                            <button type="button" aria-label={`Edit ${list.name}`} onClick={() => { setEditingListId(list.id); setEditingListName(list.name); setListEditError(""); }} className="rounded-md p-1.5 text-gray-400 hover:bg-white/10 hover:text-[#F5BF26]">
                              <Edit3 className="h-3.5 w-3.5" />
                            </button>
                          </div>
                          <span className="text-[10px] text-gray-500 font-bold uppercase tracking-wider">{list.movies?.length || 0} {list.movies?.length === 1 ? 'Title' : 'Titles'}</span>
                        </div>
                      )}

                      {listActionFeedback.listId === list.id && listActionFeedback.message && (
                        <p role={listActionFeedback.error ? "alert" : "status"} className={`mb-4 text-xs ${listActionFeedback.error ? "text-red-400" : "text-emerald-400"}`}>
                          {listActionFeedback.message}
                        </p>
                      )}

                      {/* Movie Posters inside list */}
                      {list.movies && list.movies.length > 0 ? (
                        <div className="grid grid-cols-3 sm:grid-cols-6 gap-4 mb-6">
                          {list.movies.map((movie) => (
                            <div key={movie.id} className="relative aspect-[2/3] rounded-xl overflow-hidden bg-white/5 border border-white/5 group shadow-lg">
                              <Link to={movieDetailsPath(movie)} className="block w-full h-full">
                                <MoviePoster src={movie.image || movie.poster} alt={movie.title} id={movie.id} className="w-full h-full object-cover" />
                              </Link>
                              <div className="absolute inset-0 bg-black/70 opacity-0 group-hover:opacity-100 transition-opacity flex items-center justify-center p-2 pointer-events-none">
                                <button
                                  type="button"
                                  aria-label={`Remove ${movie.title} from ${list.name}`}
                                  disabled={Boolean(listOperationId)}
                                  onClick={() => handleRemoveMovieFromCustomList(list, movie)}
                                  className="p-1.5 rounded-full bg-red-500 text-white cursor-pointer hover:scale-115 transition-transform pointer-events-auto disabled:opacity-50"
                                  title="Remove from list"
                                >
                                  <X className="w-3.5 h-3.5" strokeWidth={3} />
                                </button>
                              </div>
                            </div>
                          ))}
                        </div>
                      ) : (
                        <p className="text-xs text-gray-500 font-medium italic mb-6">This list is empty. Add some titles below!</p>
                      )}

                      {/* Add Movie Panel */}
                      <div className="relative">
                        {addingMovieToListId === list.id ? (
                          <div className="bg-[#121016]/95 border border-white/10 p-3 rounded-xl max-w-sm absolute bottom-full left-0 mb-2 z-20 shadow-2xl flex flex-col gap-2">
                            <div className="flex items-center justify-between gap-3 border-b border-white/5 pb-2">
                              <span className="text-xs font-bold text-white">Add Movie</span>
                              <button onClick={() => { setAddingMovieToListId(null); setMovieSearchQuery(""); }} className="text-gray-500 hover:text-white"><X className="w-3.5 h-3.5" /></button>
                            </div>
                            <input
                              type="text"
                              value={movieSearchQuery}
                              onChange={(e) => setMovieSearchQuery(e.target.value)}
                              placeholder="Search titles..."
                              className="px-2.5 py-1.5 rounded-lg bg-white/5 border border-white/10 text-xs text-white placeholder:text-gray-600 focus:outline-none"
                              autoFocus
                            />
                            <div className="max-h-48 overflow-y-auto flex flex-col gap-1.5 custom-scrollbar">
                              {listMovieOptions.map((m) => (
                                <button
                                  key={m.id}
                                  type="button"
                                  disabled={Boolean(listOperationId)}
                                  onClick={() => handleAddMovieToCustomList(list.id, m)}
                                  className="flex items-center gap-2.5 text-left px-2.5 py-2 rounded-lg hover:bg-[#F5BF26] hover:text-black text-xs font-bold text-gray-300 transition-colors cursor-pointer group disabled:opacity-50"
                                >
                                  <div className="w-6 h-9 rounded bg-white/5 overflow-hidden shrink-0 border border-white/10">
                                    <MoviePoster src={m.image || m.poster} alt={m.title} id={m.id} className="w-full h-full object-cover" />
                                  </div>
                                  <div className="flex flex-col min-w-0">
                                    <span className="truncate text-white group-hover:text-black font-extrabold">{m.title}</span>
                                    <span className="text-[10px] text-gray-500 group-hover:text-black/60 mt-0.5">{m.year} • {m.director}</span>
                                  </div>
                                </button>
                              ))}
                              {listMovieOptions.length === 0 && <span className="text-[10px] text-gray-600 text-center py-2">No movies found</span>}
                            </div>
                          </div>
                        ) : null}

                        <button
                          onClick={() => setAddingMovieToListId(list.id)}
                          className="flex items-center gap-1.5 px-4 py-2 rounded-xl bg-white/5 hover:bg-white/10 border border-white/10 text-xs font-bold text-white transition-all cursor-pointer shadow-md"
                        >
                          <Plus className="w-4 h-4 text-[#F5BF26]" />
                          Add Movie to List
                        </button>
                      </div>

                    </div>
                  ))}
                </div>
              ) : (
                <div className="text-center py-12 bg-white/[0.02] border border-white/5 rounded-3xl">
                  <p className="text-gray-500 text-xs font-medium">Create lists like "Comfort Movies" or "Weekend Watchlist" to start customizing.</p>
                </div>
              )}
            </section>
          </div>

          {/* Right Column: Quick Stats */}
          <div className="flex flex-col gap-6">
            <div className="bg-white/5 border border-white/10 p-8 rounded-3xl shadow-xl flex flex-col gap-6">
              <h3 className="text-lg font-black text-white tracking-tight border-b border-white/5 pb-4 mb-2">
                Quick Stats
              </h3>

              <div className="flex flex-col bg-white/5 p-4 rounded-xl border border-white/5">
                <span className="text-[10px] text-gray-500 font-bold uppercase tracking-wider mb-1">Total Movies Watched</span>
                <span className="text-2xl font-black text-white">{user.moviesWatched || 0}</span>
              </div>

              <div className="flex flex-col bg-white/5 p-4 rounded-xl border border-white/5">
                <span className="text-[10px] text-gray-500 font-bold uppercase tracking-wider mb-1">Total Series Watched</span>
                <span className="text-2xl font-black text-white">{user.seriesWatched || 0}</span>
              </div>

              <div className="flex flex-col bg-white/5 p-4 rounded-xl border border-white/5">
                <span className="text-[10px] text-gray-500 font-bold uppercase tracking-wider mb-1">Favorite Genre</span>
                <span className="text-2xl font-black text-[#F5BF26]">{user.favoriteGenres?.[0] || "None"}</span>
              </div>

              <div className="flex flex-col bg-white/5 p-4 rounded-xl border border-white/5">
                <span className="text-[10px] text-gray-500 font-bold uppercase tracking-wider mb-1">Cinephile Score</span>
                <span className="text-2xl font-black text-[#F5BF26]">{formatCinephileScore(user.cinephileScore)}</span>
                <span className="text-[10px] text-gray-500 font-bold mt-1">{user.cinephileLevel || "Newcomer"}</span>
              </div>
            </div>
          </div>

        </div>

      </main>

      {/* === GLASSMORPHIC EDIT PROFILE MODAL === */}
      {isEditModalOpen && (
        <div className="fixed inset-0 bg-black/80 backdrop-blur-sm z-50 flex items-center justify-center p-4">
          <div className="bg-[#121016]/95 border border-white/15 w-full max-w-[460px] max-h-[90vh] overflow-y-auto rounded-3xl p-7 shadow-2xl relative animate-in fade-in zoom-in duration-200 text-left">
            <button 
              onClick={() => setIsEditModalOpen(false)}
              className="absolute top-5 right-5 p-2 rounded-full hover:bg-white/10 text-gray-400 hover:text-white transition-colors cursor-pointer"
            >
              <X className="w-5 h-5" />
            </button>

            <h3 className="text-xl font-black text-white mb-6 tracking-tight flex items-center gap-2">
              <Edit3 className="w-5.5 h-5.5 text-[#F5BF26]" />
              Edit Profile
            </h3>

            <div className="flex flex-col gap-5">
              {/* Profile image upload */}
              <div className="flex items-center gap-4">
                <div className="h-20 w-20 overflow-hidden rounded-full border-2 border-[#F5BF26]/40 bg-white/5">
                  <img src={editAvatar || "/images/avatar-placeholder.svg"} alt="Profile image preview" className="h-full w-full object-cover" />
                </div>
                <div className="flex flex-col gap-2">
                  <label className="inline-flex cursor-pointer items-center gap-2 rounded-lg border border-white/15 px-3 py-2 text-xs font-bold text-white hover:bg-white/5">
                    <ImagePlus className="h-4 w-4 text-[#F5BF26]" />
                    Upload photo
                    <input type="file" accept="image/jpeg,image/png,image/webp" onChange={handleAvatarFile} className="sr-only" />
                  </label>
                  <span className="text-[10px] text-gray-500">JPEG, PNG, or WebP · up to 10 MB</span>
                  {isPreparingAvatar && <span className="text-[10px] text-[#F5BF26]">Preparing image…</span>}
                  {(user.hasUploadedAvatar || (user.avatar && user.avatar !== "/images/avatar-placeholder.svg") || selectedAvatarFile) && (
                    <button type="button" onClick={() => {
                      setSelectedAvatarFile(null);
                      setRemoveAvatarRequested(true);
                      setEditAvatar("/images/avatar-placeholder.svg");
                      setProfileError("");
                    }} className="self-start text-[11px] text-gray-400 underline hover:text-white">
                      Remove photo
                    </button>
                  )}
                </div>
              </div>

              {/* Full Name */}
              <div className="flex flex-col gap-1.5">
                <label className="text-[10px] text-gray-500 font-bold uppercase tracking-wider">Full Name</label>
                <input
                  type="text"
                  value={editName}
                  onChange={(e) => setEditName(e.target.value)}
                  placeholder="Your name"
                  className="w-full px-4 py-3 rounded-xl bg-white/5 border border-white/10 focus:outline-none focus:border-[#F5BF26]/40 text-sm text-white placeholder:text-gray-600"
                />
              </div>

              {/* Quote / Bio */}
              <div className="flex flex-col gap-1.5">
                <label className="text-[10px] text-gray-500 font-bold uppercase tracking-wider">Quote / Bio</label>
                <textarea
                  value={editBio}
                  onChange={(e) => setEditBio(e.target.value)}
                  placeholder="Your cinema motto..."
                  className="w-full px-4 py-3 rounded-xl bg-white/5 border border-white/10 focus:outline-none focus:border-[#F5BF26]/40 text-sm text-white placeholder:text-gray-600 resize-none min-h-[80px]"
                />
              </div>

              <div className="flex flex-col gap-1.5">
                <label className="text-[10px] text-gray-500 font-bold uppercase tracking-wider">Favourite Genres</label>
                <input type="text" value={editGenres} onChange={(event) => setEditGenres(event.target.value)} placeholder="Drama, Comedy, Thriller" className="w-full px-4 py-3 rounded-xl bg-white/5 border border-white/10 focus:outline-none focus:border-[#F5BF26]/40 text-sm text-white placeholder:text-gray-600" />
                <span className="text-[10px] text-gray-600">Separate up to five genres with commas.</span>
              </div>

              <div className="flex flex-col gap-1.5">
                <label className="text-[10px] text-gray-500 font-bold uppercase tracking-wider">Favourite Actors</label>
                <input type="text" value={editActors} onChange={(event) => setEditActors(event.target.value)} placeholder="Actor names, separated by commas" className="w-full px-4 py-3 rounded-xl bg-white/5 border border-white/10 focus:outline-none focus:border-[#F5BF26]/40 text-sm text-white placeholder:text-gray-600" />
                <span className="text-[10px] text-gray-600">Separate up to five actor names with commas.</span>
              </div>

              {profileError && <p role="alert" className="rounded-lg border border-rose-500/30 bg-rose-500/10 p-3 text-xs text-rose-200">{profileError}</p>}

              {/* Actions */}
              <Button
                onClick={handleSaveProfile}
                disabled={isSavingProfile || isPreparingAvatar}
                className="w-full bg-[#F5BF26] hover:bg-[#F5BF26] text-black font-black text-sm py-4 mt-2 rounded-xl transition-all shadow-lg flex items-center justify-center gap-2 cursor-pointer disabled:opacity-60"
              >
                <Save className="w-4 h-4" />
                {isSavingProfile ? "Saving…" : "Save Changes"}
              </Button>
            </div>
          </div>
        </div>
      )}

      <Footer />
    </div>
  );
};

export default Profile;
