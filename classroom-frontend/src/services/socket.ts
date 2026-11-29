import { io, Socket } from 'socket.io-client';

class SocketService {
  private socket: Socket | null = null;
  private activeToken: string | null = null;
  private listeners: Map<string, Array<(...args: any[]) => void>> = new Map();
  private emitQueue: Array<{ event: string; args: any[] }> = [];

  connect(token?: string) {
    if (!token) {
      console.warn('Socket connection deferred: no authorization credentials found.');
      return;
    }

    if (this.socket?.connected && this.activeToken === token) {
      return;
    }

    if (this.socket) {
      this.socket.disconnect();
    }

    this.activeToken = token;

    this.socket = io({
      auth: { token },
      transports: ['websocket', 'polling'],
      autoConnect: true,
      reconnection: true,
      reconnectionAttempts: 10,
      reconnectionDelay: 2000,
    });

    this.socket.on('connect', () => {
      console.log('Successfully connected to WebSocket Arena Gateway:', this.socket?.id);
      
      while (this.emitQueue.length > 0) {
        const item = this.emitQueue.shift();
        if (item && this.socket) {
          console.log(`Flushing buffered event: ${item.event}`);
          this.socket.emit(item.event, ...item.args);
        }
      }

      this.listeners.forEach((callbacks, event) => {
        callbacks.forEach((callback) => {
          this.socket?.off(event, callback);
          this.socket?.on(event, callback);
        });
      });
    });

    this.socket.on('disconnect', (reason) => {
      console.warn('Disconnected from Arena Gateway:', reason);
    });

    this.socket.on('connect_error', (error) => {
      console.error('Socket connection credentials verification failed:', error.message);
    });
  }

  disconnect() {
    if (this.socket) {
      this.socket.disconnect();
      this.socket = null;
      console.log('Socket connection closed gracefully.');
    }
    this.activeToken = null;
    this.emitQueue = [];
  }

  on(event: string, callback: (...args: any[]) => void) {
    if (!this.listeners.has(event)) {
      this.listeners.set(event, []);
    }
    this.listeners.get(event)?.push(callback);

    if (this.socket) {
      this.socket.on(event, callback);
    }
  }

  off(event: string, callback?: (...args: any[]) => void) {
    if (!callback) {
      this.listeners.delete(event);
      this.socket?.off(event);
      return;
    }

    const callbacks = this.listeners.get(event) || [];
    const index = callbacks.indexOf(callback);
    if (index !== -1) {
      callbacks.splice(index, 1);
    }

    if (this.socket) {
      this.socket.off(event, callback);
    }
  }

  emit(event: string, ...args: any[]) {
    if (this.socket?.connected) {
      this.socket.emit(event, ...args);
    } else {
      console.warn(`Buffered event "${event}": Socket not connected.`);
      this.emitQueue.push({ event, args });
    }
  }

  isConnected() {
    return this.socket?.connected || false;
  }
}

export const socketService = new SocketService();
