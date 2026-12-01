import { useCallback, useEffect, useState } from 'react';
import Navbar from '../components/layout/Navbar';
import Footer from '../components/layout/Footer';
import { MessageCircle, UserPlus, Mail, Bell, Check, X } from 'lucide-react';
import useUserStore from '../store/useUserStore';

const iconFor = (type) => {
  if (type === "message") return Mail;
  if (type === "follow" || type === "friend_request") return UserPlus;
  if (type === "connect") return UserPlus;
  return MessageCircle;
};

const Notifications = () => {
  const isAuthenticated = useUserStore((state) => state.isAuthenticated);
  const fetchNotifications = useUserStore((state) => state.fetchNotifications);
  const acceptFriendRequest = useUserStore((state) => state.acceptFriendRequest);
  const rejectFriendRequest = useUserStore((state) => state.rejectFriendRequest);
  const [items, setItems] = useState([]);
  const [actionId, setActionId] = useState("");
  const [error, setError] = useState("");

  const refreshNotifications = useCallback(() => fetchNotifications().then(setItems), [fetchNotifications]);

  useEffect(() => {
    window.scrollTo(0, 0);
    if (!isAuthenticated) return;
    refreshNotifications().catch(() => setItems([]));
    const timer = window.setInterval(() => refreshNotifications().catch(() => null), 10000);
    return () => window.clearInterval(timer);
  }, [isAuthenticated, refreshNotifications]);

  const respondToRequest = async (notification, decision) => {
    if (!notification.requestId) return;
    setActionId(String(notification._id));
    setError("");
    try {
      if (decision === "accept") await acceptFriendRequest(notification.requestId);
      else await rejectFriendRequest(notification.requestId);
      await refreshNotifications();
    } catch (err) {
      setError(err.response?.data?.message || "Could not update this friend request. Refresh and try again.");
    } finally {
      setActionId("");
    }
  };

  return (
    <div className="min-h-screen flex flex-col bg-background text-foreground overflow-x-hidden font-sans">
      <Navbar />

      <main className="flex-1 w-full max-w-[800px] mx-auto pb-16 px-4 md:px-8 pt-8">
        <h1 className="text-3xl md:text-4xl font-bold text-white mb-10">Notifications</h1>
        {error && <p role="alert" className="mb-6 rounded-xl border border-red-500/30 bg-red-500/10 p-4 text-sm text-red-300">{error}</p>}

        {!isAuthenticated && (
          <p className="text-sm text-gray-400">Sign in to see connection requests, follows, and messages.</p>
        )}

        {isAuthenticated && items.length === 0 && (
          <div className="bg-white/5 border border-white/10 p-8 rounded-2xl text-center">
            <Bell className="w-8 h-8 text-[#F5BF26] mx-auto mb-3" />
            <p className="text-sm text-gray-400">No notifications yet.</p>
          </div>
        )}

        <div className="flex flex-col gap-6 mb-10">
          {items.map((notif) => {
            const Icon = iconFor(notif.type);
            return (
              <div key={notif._id} className="bg-white/5 border border-white/10 p-6 rounded-2xl flex items-start gap-6">
                <div className="p-4 bg-white/5 rounded-2xl text-[#F5BF26]">
                  <Icon className="w-6 h-6" />
                </div>
                <div className="flex flex-col pt-1">
                  <h3 className="font-bold text-white mb-1">{notif.title}</h3>
                  <p className="text-sm text-muted-foreground leading-relaxed">{notif.text}</p>
                  {notif.type === "friend_request" && notif.requestId && !notif.read && (
                    <div className="mt-4 flex gap-3">
                      <button
                        type="button"
                        disabled={actionId === String(notif._id)}
                        onClick={() => respondToRequest(notif, "accept")}
                        className="inline-flex items-center gap-2 rounded-lg bg-[#F5BF26] px-4 py-2 text-xs font-black text-black disabled:opacity-50"
                      ><Check className="h-4 w-4" />Accept</button>
                      <button
                        type="button"
                        disabled={actionId === String(notif._id)}
                        onClick={() => respondToRequest(notif, "reject")}
                        className="inline-flex items-center gap-2 rounded-lg border border-white/15 bg-white/5 px-4 py-2 text-xs font-bold text-white disabled:opacity-50"
                      ><X className="h-4 w-4" />Reject</button>
                    </div>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      </main>

      <Footer />
    </div>
  );
};

export default Notifications;
