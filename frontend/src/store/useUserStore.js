import { create } from 'zustand';
import { persist } from 'zustand/middleware';
import { api, getToken, setToken } from '../lib/api';
import { mapUser, mapMovie, mapChatMessage, toBackendMovie, toBackendActor } from '../lib/mapUser';
import { connectSocket, disconnectSocket, getSocket, sendChatMessage } from '../lib/socket';

const useUserStore = create(
  persist(
    (set, get) => {
      const applyUser = (raw) => {
        const user = mapUser(raw);
        set({
          user,
          isAuthenticated: Boolean(user),
          error: null
        });
        if (user?._id) {
          connectSocket((msg) => get().receiveMessage(msg));
        }
        return user;
      };

      return {
      user: null,
      isAuthenticated: false,
      isReady: false,
      error: null,
      chats: {},
      following: [],
      followRequests: [],
      outgoingFriendRequests: [],

      bootstrap: async () => {
        const token = getToken();
        if (!token) {
          set({ isReady: true, isAuthenticated: false, user: null });
          return;
        }
        try {
          const { data } = await api.get("/users/me");
          applyUser(data);
        } catch {
          setToken(null);
          disconnectSocket();
          set({ user: null, isAuthenticated: false });
        } finally {
          set({ isReady: true });
        }
      },

      signup: async (name, email, password, username, bio) => {
        const { data } = await api.post("/auth/register", {
          name,
          email,
          password,
          username: username ? username.replace(/^@/, "") : undefined,
          bio
        });
        return data;
      },

      verifySignup: async (email, code) => {
        const { data } = await api.post("/auth/verify-registration", { email, code });
        setToken(data.token);
        return applyUser(data.user);
      },

      resendSignupVerification: async (email) => {
        const { data } = await api.post("/auth/register/resend", { email });
        return data;
      },

      login: async (identifier, password) => {
        const { data } = await api.post("/auth/login", { identifier, password });
        setToken(data.token);
        if (data.user) return applyUser(data.user);
        const me = await api.get("/users/me");
        return applyUser(me.data);
      },

      logout: () => {
        setToken(null);
        disconnectSocket();
        set({
          user: null,
          isAuthenticated: false,
          chats: {},
          following: [],
          followRequests: [],
          outgoingFriendRequests: [],
          error: null
        });
      },

      fetchMe: async () => {
        const { data } = await api.get("/users/me");
        return applyUser(data);
      },

      updateProfile: async (name, bio, favoriteGenres, favoriteActors) => {
        const { data } = await api.patch("/users/me", {
          name,
          bio,
          topGenres: favoriteGenres,
          topActors: favoriteActors.map((actor) => ({ name: actor }))
        });
        return applyUser(data);
      },

      saveTopMovies: async (movies) => {
        const { data } = await api.put("/users/me/top-movies", {
          topMovies: movies.map(toBackendMovie)
        });
        return applyUser(data);
      },

      uploadAvatar: async (file) => {
        const imageData = await new Promise((resolve, reject) => {
          const reader = new FileReader();
          reader.onload = () => resolve(reader.result);
          reader.onerror = () => reject(new Error("Could not read this image file."));
          reader.readAsDataURL(file);
        });
        await api.post("/users/me/avatar", { imageData });
        return get().fetchMe();
      },

      removeAvatar: async () => {
        await api.delete("/users/me/avatar");
        return get().fetchMe();
      },

      saveOnboarding: async (favoriteMovies, watchlist, watchedMovies, favoriteActors, favoriteGenres) => {
        const { data } = await api.put("/users/onboarding", {
          topMovies: favoriteMovies.map(toBackendMovie),
          topActors: favoriteActors.map(toBackendActor),
          topGenres: favoriteGenres,
          onboardingCompleted: true
        });

        await Promise.all(
          (watchlist || []).map((movie) =>
            api.post("/users/watchlist", toBackendMovie(movie)).catch(() => null)
          )
        );

        await Promise.all(
          (watchedMovies || []).map((movie) =>
            api.post("/users/watched", toBackendMovie(movie))
          )
        );

        await Promise.all(
          (favoriteMovies || []).map((movie) =>
            api.post("/users/like", toBackendMovie(movie)).catch(() => null)
          )
        );

        const me = await api.get("/users/me");
        return applyUser(me.data || data);
      },

      searchPeople: async (query = "") => {
        const { data } = await api.get("/search", { params: { q: query } });
        return data.people || [];
      },

      searchRecommendMovies: async (query = "") => {
        const { data } = await api.get("/catalog/movies", { params: { q: query, limit: 24 } });
        return data.movies || [];
      },

      searchCatalogTitles: async (query = "") => {
        const { data } = await api.get("/catalog/movies", { params: { q: query, limit: 24 } });
        return data.movies || [];
      },

      searchUniversal: async (query = "") => {
        const { data } = await api.get("/catalog/search", { params: { q: query } });
        return data;
      },

      fetchCatalog: async (params = {}) => {
        const { data } = await api.get("/catalog/movies", { params });
        return data;
      },

      fetchCatalogFilters: async () => {
        const { data } = await api.get("/catalog/filters");
        return data;
      },

      searchCatalogPeople: async (query) => {
        const { data } = await api.get("/catalog/people", { params: { q: query } });
        return data.people || [];
      },

      fetchCatalogPerson: async (id) => {
        const { data } = await api.get(`/catalog/people/${id}`);
        return data;
      },

      fetchHomeCatalog: async () => {
        const { data } = await api.get("/catalog/home");
        return data;
      },

      fetchCatalogMovie: async (id, source = "") => {
        const { data } = await api.get(`/catalog/movies/${id}`, { params: source ? { source } : {} });
        return data;
      },

      fetchCatalogSeries: async (id) => {
        const { data } = await api.get(`/catalog/series/${id}`);
        return data;
      },

      fetchMovieComments: async (id) => {
        const { data } = await api.get(`/catalog/movies/${id}/comments`);
        return data.comments || [];
      },

      postMovieComment: async (id, text, parentId = null) => {
        const { data } = await api.post(`/catalog/movies/${id}/comments`, { text, parentId });
        return data;
      },

      likeMovieComment: async (id, commentId) => {
        const { data } = await api.post(`/catalog/movies/${id}/comments/${commentId}/like`);
        return data;
      },

      fetchNotifications: async () => {
        const { data } = await api.get("/notifications");
        return data.notifications || [];
      },

      fetchFriendRequests: async () => {
        const { data } = await api.get("/users/friend-requests");
        const outgoing = data.outgoing || [];
        set({ outgoingFriendRequests: outgoing });
        return data;
      },

      recommendMovie: async (movie) => {
        const { data } = await api.post("/recommend", {
          movieId: movie.movieId,
          title: movie.title,
          limit: 10
        });
        return data;
      },

      connectUser: async (userId) => {
        await api.post(`/users/friend-requests/${userId}`);
        await get().fetchFriendRequests();
      },

      acceptFriendRequest: async (requestId) => {
        await api.post(`/users/friend-requests/${requestId}/accept`);
        await get().fetchMe();
      },

      rejectFriendRequest: async (requestId) => {
        await api.post(`/users/friend-requests/${requestId}/reject`);
        await get().fetchMe();
      },

      cancelFriendRequest: async (requestId) => {
        await api.delete(`/users/friend-requests/${requestId}`);
        await get().fetchFriendRequests();
      },

      followUser: async (userId) => {
        await api.post(`/users/follow/${userId}`);
        await get().fetchMe();
      },

      toggleFollowUser: async (person) => {
        const id = person._id || person;
        if (!id) return;
        await get().followUser(id);
      },

      loadChat: async (friendId) => {
        const { data } = await api.get(`/chats/${friendId}`);
        const myId = get().user?._id;
        const messages = (data.messages || []).map((msg) => mapChatMessage(msg, myId));
        set({
          chats: {
            ...get().chats,
            [String(friendId)]: messages
          }
        });
        return messages;
      },

      sendMessage: async (friendId, text, share = null) => {
        const user = get().user;
        if (!user) return;
        const message = {
          senderId: user._id,
          senderName: user.name,
          receiverId: String(friendId),
          text,
          share
        };
        let savedMessage = null;
        if (getSocket()?.connected) {
          try {
            sendChatMessage(message);
          } catch {
            const { data } = await api.post(`/chats/${friendId}`, { text, share });
            savedMessage = mapChatMessage(data, user._id);
          }
        } else {
          const { data } = await api.post(`/chats/${friendId}`, { text, share });
          savedMessage = mapChatMessage(data, user._id);
        }
        const current = get().chats[String(friendId)] || [];
        set({
          chats: {
            ...get().chats,
            [String(friendId)]: [
              ...current,
              savedMessage || {
                sender: "You",
                senderId: user._id,
                senderName: user.name,
                text,
                share: share || null,
                timestamp: new Date().toISOString()
              }
            ]
          }
        });
      },

      receiveMessage: (msg) => {
        const user = get().user;
        if (!user) return;
        const myId = String(user._id);
        const friendId = String(msg.senderId) === myId ? String(msg.receiverId) : String(msg.senderId);
        const mapped = mapChatMessage(msg, myId);
        const current = get().chats[friendId] || [];
        const duplicate = current.some(
          (item) => item.text === mapped.text && item.timestamp === mapped.timestamp && item.senderId === mapped.senderId
        );
        if (duplicate) return;
        set({
          chats: {
            ...get().chats,
            [friendId]: [...current, mapped]
          }
        });
      },

      createCustomList: async (name) => {
        await api.post("/users/collections", { name, movies: [] });
        await get().fetchMe();
      },

      deleteCustomList: async (id) => {
        await api.delete(`/users/collections/${id}`);
        await get().fetchMe();
      },

      updateCustomList: async (id, updates) => {
        await api.patch(`/users/collections/${id}`, updates);
        await get().fetchMe();
      },

      addMovieToCustomList: async (listId, movie) => {
        const list = (get().user?.customLists || []).find((item) => String(item.id) === String(listId));
        if (!list || list.movies.some((item) => String(item.id) === String(movie.id) && item.type === (movie.type === "series" ? "tv" : movie.type || "movie"))) return;
        await api.patch(`/users/collections/${listId}`, {
          movies: [...list.movies, toBackendMovie(movie)]
        });
        await get().fetchMe();
      },

      removeMovieFromCustomList: async (listId, movieId, movieType = "movie") => {
        const list = (get().user?.customLists || []).find((item) => String(item.id) === String(listId));
        if (!list) return;
        const targetType = movieType === "series" || movieType === "tv" ? "tv" : "movie";
        await api.patch(`/users/collections/${listId}`, {
          movies: list.movies.filter((movie) => !(String(movie.id) === String(movieId) && (movie.type === "series" || movie.type === "tv" ? "tv" : "movie") === targetType)).map(toBackendMovie)
        });
        await get().fetchMe();
      },

      toggleMovieWatchlist: async (movie) => {
        get().patchLibrary("watchlist", movie);
        await api.post("/users/watchlist", { ...toBackendMovie(movie), toggle: true });
        await get().fetchMe();
      },

      toggleMovieLiked: async (movie) => {
        get().patchLibrary("favoriteMovies", movie);
        await api.post("/users/like", { ...toBackendMovie(movie), toggle: true });
        await get().fetchMe();
      },

      toggleMovieWatched: async (movie) => {
        get().patchLibrary("watchedMovies", movie);
        await api.post("/users/watched", { ...toBackendMovie(movie), toggle: true });
        await get().fetchMe();
      },

      patchLibrary: (field, movie) => {
        const currentUser = get().user;
        if (!currentUser) return;
        const key = String(movie?.id ?? movie?.tvdbId ?? movie?.movieId);
        const list = currentUser[field] || [];
        const exists = list.some((item) => String(item?.id ?? item?.tvdbId) === key);
        set({
          user: {
            ...currentUser,
            [field]: exists
              ? list.filter((item) => String(item?.id ?? item?.tvdbId) !== key)
              : [...list, mapMovie(movie)]
          }
        });
      },

      addMovieRating: async (movie, ratingValue) => {
        await api.post("/users/rate", { ...toBackendMovie(movie), rating: ratingValue });
        await get().fetchMe();
      },

      addReviewPoints: async (movieId, commentText, title) => {
        if (!get().user) return;
        await api.post("/users/review", {
          tvdbId: Number(movieId) || 0,
          title: title || String(movieId),
          type: "movie",
          content: commentText
        });
        await get().fetchMe().catch(() => null);
      }
    };
    },
    {
      name: "cinelith-user-storage",
      partialize: (state) => ({
        user: state.user,
        isAuthenticated: state.isAuthenticated
      })
    }
  )
);

export default useUserStore;
