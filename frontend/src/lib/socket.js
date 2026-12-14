import { io } from "socket.io-client";
import { getToken } from "./api";

let socket = null;
let onMessage = null;

export const connectSocket = (handleMessage) => {
  if (handleMessage) onMessage = handleMessage;

  if (socket?.connected) {
    return socket;
  }

  if (socket) {
    socket.removeAllListeners();
    socket.disconnect();
  }

  // Vercel functions cannot host a persistent Socket.IO server. In production,
  // only connect when a separately hosted socket server is explicitly configured;
  // chat uses its authenticated REST endpoints otherwise.
  const socketUrl = import.meta.env.VITE_SOCKET_URL ||
    (!import.meta.env.PROD && import.meta.env.VITE_API_URL
      ? import.meta.env.VITE_API_URL.replace(/\/api\/?$/, "")
      : undefined);
  if (!socketUrl && import.meta.env.PROD) return null;
  if (import.meta.env.PROD && typeof window !== "undefined") {
    try {
      if (new URL(socketUrl, window.location.origin).host === window.location.host) return null;
    } catch {
      return null;
    }
  }

  socket = io(socketUrl, {
    auth: { token: getToken() },
    transports: ["websocket", "polling"],
    reconnectionAttempts: 5,
    reconnectionDelay: 1000
  });

  socket.on("receive_message", (msg) => {
    if (onMessage) onMessage(msg);
  });

  return socket;
};

export const disconnectSocket = () => {
  if (socket) {
    socket.removeAllListeners();
    socket.disconnect();
    socket = null;
  }
};

export const getSocket = () => socket;

export const sendChatMessage = ({ senderId, senderName, receiverId, text, share }) => {
  if (!socket?.connected) {
    throw new Error("Chat is not connected");
  }
  socket.emit("send_message", { senderId, senderName, receiverId, text, share });
};
