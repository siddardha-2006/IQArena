import { io, type Socket } from 'socket.io-client';

const API_URL = (import.meta.env.VITE_API_URL as string | undefined) || '';
const DERIVED_SOCKET_URL = /^https?:\/\//i.test(API_URL)
  ? API_URL.replace(/\/api\/?$/i, '')
  : undefined;
const SOCKET_URL =
  (import.meta.env.VITE_SOCKET_URL as string | undefined) || DERIVED_SOCKET_URL;

let socket: Socket | null = null;

export function connectSocket(): Socket {
  if (socket) {
    if (!socket.connected) socket.connect();
    return socket;
  }
  socket = io(SOCKET_URL ?? '/', {
    withCredentials: true,
    transports: ['websocket', 'polling'],
    reconnection: true,
    reconnectionDelay: 800,
  });
  return socket;
}

export function getSocket(): Socket | null {
  return socket;
}

export function disconnectSocket(): void {
  if (socket) {
    socket.removeAllListeners();
    socket.disconnect();
    socket = null;
  }
}
