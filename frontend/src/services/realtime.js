const buildStreamUrl = (token) => {
  const baseUrl = import.meta.env.VITE_API_BASE_URL || 'http://localhost:5000';
  const url = new URL('/api/realtime/stream', baseUrl);
  url.searchParams.set('token', token);
  return url.toString();
};

export const createRealtimeStream = ({ token, onEvent, onStatus }) => {
  let closed = false;
  let reconnectDelay = 1000;
  let source = null;

  const connect = () => {
    if (closed) return;
    source = new EventSource(buildStreamUrl(token));
    onStatus?.('connecting');

    source.addEventListener('connected', () => {
      reconnectDelay = 1000;
      onStatus?.('connected');
    });
    source.addEventListener('ping', () => {});
    source.addEventListener('chat.message', (event) => onEvent?.('chat.message', JSON.parse(event.data)));
    source.addEventListener('chat.read', (event) => onEvent?.('chat.read', JSON.parse(event.data)));
    source.addEventListener('chat.typing', (event) => onEvent?.('chat.typing', JSON.parse(event.data)));
    source.addEventListener('alert.created', (event) => onEvent?.('alert.created', JSON.parse(event.data)));

    source.onerror = () => {
      onStatus?.('disconnected');
      source?.close();
      setTimeout(connect, reconnectDelay);
      reconnectDelay = Math.min(10000, reconnectDelay * 2);
    };
  };

  connect();

  return () => {
    closed = true;
    source?.close();
    onStatus?.('closed');
  };
};
