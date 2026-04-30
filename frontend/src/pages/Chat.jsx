import { useCallback, useContext, useEffect, useMemo, useState } from 'react';
import PageWrapper from '../components/layout/PageWrapper';
import api from '../services/api';
import { AuthContext } from '../context/AuthContext';
import { createRealtimeStream } from '../services/realtime';
import { EmptyState, ErrorState, LoadingState } from '../components/ui/ViewStates';

const Chat = () => {
  const { user } = useContext(AuthContext);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [conversations, setConversations] = useState([]);
  const [contacts, setContacts] = useState([]);
  const [selectedRecipientId, setSelectedRecipientId] = useState('');
  const [selectedConversationId, setSelectedConversationId] = useState('');
  const [messages, setMessages] = useState([]);
  const [messageInput, setMessageInput] = useState('');
  const [typingUsers, setTypingUsers] = useState({});
  const [sendState, setSendState] = useState('idle');
  const [streamStatus, setStreamStatus] = useState('connecting');
  const token = localStorage.getItem('token');

  const selectedConversation = useMemo(
    () => conversations.find((conversation) => conversation._id === selectedConversationId) || null,
    [conversations, selectedConversationId]
  );

  const fetchConversations = useCallback(async () => {
    const response = await api.get('/api/chat/conversations');
    setConversations(response.data || []);
    if (!selectedConversationId && response.data?.length) {
      setSelectedConversationId(response.data[0]._id);
    }
  }, [selectedConversationId]);

  const fetchContacts = useCallback(async () => {
    if (!user?.role) return;
    if (user.role === 'patient') {
      const response = await api.get('/api/users/linked-doctors');
      setContacts(response.data || []);
      if (!selectedRecipientId && response.data?.length) {
        setSelectedRecipientId(response.data[0]._id);
      }
      return;
    }

    if (user.role === 'doctor') {
      const response = await api.get('/api/users/linked-patients');
      setContacts(response.data || []);
      if (!selectedRecipientId && response.data?.length) {
        setSelectedRecipientId(response.data[0]._id);
      }
    }
  }, [user, selectedRecipientId]);

  const fetchMessages = useCallback(async (conversationId) => {
    if (!conversationId) return;
    const response = await api.get(`/api/chat/conversations/${conversationId}/messages`);
    setMessages(response.data || []);
    setConversations((previous) => previous.map((conversation) => (
      conversation._id === conversationId
        ? { ...conversation, unreadCount: 0 }
        : conversation
    )));
  }, []);

  useEffect(() => {
    let mounted = true;
    const load = async () => {
      try {
        await fetchConversations();
        await fetchContacts();
      } catch {
        if (mounted) setError('Unable to load chat conversations.');
      } finally {
        if (mounted) setLoading(false);
      }
    };
    void load();
    return () => { mounted = false; };
  }, [fetchConversations, fetchContacts]);

  useEffect(() => {
    if (!selectedConversationId) return;
    const timer = setTimeout(() => {
      void fetchMessages(selectedConversationId);
    }, 0);
    return () => clearTimeout(timer);
  }, [selectedConversationId, fetchMessages]);

  useEffect(() => {
    if (!token) return undefined;
    const disconnect = createRealtimeStream({
      token,
      onStatus: setStreamStatus,
      onEvent: (event, payload) => {
        if (event === 'chat.message') {
          void fetchConversations();
          if (payload.conversationId === selectedConversationId) {
            void fetchMessages(payload.conversationId);
          }
        }
        if (event === 'chat.read') {
          if (payload.conversationId === selectedConversationId) {
            void fetchMessages(payload.conversationId);
          }
        }
        if (event === 'chat.typing') {
          setTypingUsers((previous) => ({
            ...previous,
            [payload.userId]: payload.isTyping
          }));
        }
      }
    });

    return disconnect;
  }, [token, selectedConversationId, fetchConversations, fetchMessages]);

  const sendMessage = async () => {
    const content = messageInput.trim();
    if (!content || (!selectedConversationId && !selectedRecipientId)) return;

    const tempMessage = {
      _id: `tmp-${Date.now()}`,
      sender: { _id: user?._id, name: user?.name, role: user?.role },
      recipient: selectedConversation?.doctor?._id === user?._id
        ? selectedConversation.patient
        : (selectedConversation?.doctor || contacts.find((item) => item._id === selectedRecipientId)),
      content,
      sentAt: new Date().toISOString(),
      readAt: null,
      pending: true
    };
    setMessages((previous) => [...previous, tempMessage]);
    setMessageInput('');
    setSendState('sending');

    try {
      await api.post('/api/chat/messages', {
        ...(selectedConversationId ? { conversationId: selectedConversationId } : { recipientId: selectedRecipientId }),
        content
      });
      setSendState('idle');
      await fetchConversations();
    } catch {
      setSendState('failed');
      setMessages((previous) => previous.map((message) => (
        message._id === tempMessage._id ? { ...message, pending: false, failed: true } : message
      )));
    }
  };

  const retryFailedMessage = (message) => {
    setMessageInput(message.content);
    setMessages((previous) => previous.filter((entry) => entry._id !== message._id));
  };

  const sendTyping = async (value) => {
    if (!selectedConversationId) return;
    try {
      await api.post('/api/chat/typing', { conversationId: selectedConversationId, isTyping: value });
    } catch {
      // typing signal is best-effort
    }
  };

  if (loading) return <LoadingState title="Loading chat" message="Preparing secure conversation channels..." />;
  if (error) return <ErrorState message={error} />;

  return (
    <PageWrapper>
      <div className="mb-4 flex items-center justify-between">
        <h1 className="text-2xl font-bold text-gray-900">Secure Chat</h1>
        <span className={`rounded-full px-3 py-1 text-xs font-semibold ${
          streamStatus === 'connected' ? 'bg-green-100 text-green-700' : 'bg-yellow-100 text-yellow-700'
        }`}>
          {streamStatus === 'connected' ? 'Live' : 'Reconnecting...'}
        </span>
      </div>

      <div className="grid grid-cols-1 gap-4 lg:grid-cols-3">
        <div className="rounded-xl border border-gray-100 bg-white p-3 shadow-sm lg:col-span-1">
          <h3 className="mb-3 text-sm font-semibold text-gray-900">Inbox</h3>
          {!conversations.length ? (
            <div className="space-y-3">
              <EmptyState title="No conversations yet" message="Send your first message to start a secure doctor-patient conversation." />
              {contacts.length > 0 ? (
                <div className="rounded-lg border border-gray-100 bg-gray-50 p-3">
                  <label className="mb-1 block text-xs font-semibold text-gray-600">Start chat with</label>
                  <select
                    value={selectedRecipientId}
                    onChange={(event) => setSelectedRecipientId(event.target.value)}
                    className="w-full rounded-lg border border-gray-200 bg-white px-3 py-2 text-sm"
                  >
                    {contacts.map((contact) => (
                      <option key={contact._id} value={contact._id}>{contact.name} ({contact.email})</option>
                    ))}
                  </select>
                </div>
              ) : null}
            </div>
          ) : (
            <div className="space-y-2">
              {conversations.map((conversation) => {
                const counterpart = conversation.doctor?._id === user?._id ? conversation.patient : conversation.doctor;
                return (
                  <button
                    key={conversation._id}
                    type="button"
                    onClick={() => setSelectedConversationId(conversation._id)}
                    className={`w-full rounded-lg border p-3 text-left ${conversation._id === selectedConversationId ? 'border-blue-300 bg-blue-50' : 'border-gray-100 hover:bg-gray-50'}`}
                  >
                    <div className="flex items-center justify-between">
                      <p className="text-sm font-semibold text-gray-900">{counterpart?.name || 'Unknown'}</p>
                      {conversation.unreadCount > 0 && (
                        <span className="rounded-full bg-red-100 px-2 py-0.5 text-xs font-bold text-red-700">{conversation.unreadCount}</span>
                      )}
                    </div>
                    <p className="mt-1 text-xs text-gray-500">{conversation.lastMessagePreview || 'No messages yet'}</p>
                  </button>
                );
              })}
            </div>
          )}
        </div>

        <div className="rounded-xl border border-gray-100 bg-white p-3 shadow-sm lg:col-span-2">
          <div className="h-[420px] overflow-y-auto rounded-lg border border-gray-100 bg-gray-50 p-3">
            {!selectedConversationId ? (
              <EmptyState title="Start a conversation" message={contacts.length ? 'Type a message below and send to create your first conversation.' : 'No linked contact found yet. Please ensure doctor-patient linking is done first.'} />
            ) : (
              <div className="space-y-2">
                {messages.map((message) => {
                  const mine = message.sender?._id === user?._id;
                  return (
                    <div key={message._id} className={`flex ${mine ? 'justify-end' : 'justify-start'}`}>
                      <div className={`max-w-[80%] rounded-lg px-3 py-2 text-sm ${
                        mine ? 'bg-blue-600 text-white' : 'bg-white text-gray-800 border border-gray-100'
                      }`}>
                        <p>{message.content}</p>
                        <p className={`mt-1 text-[10px] ${mine ? 'text-blue-100' : 'text-gray-400'}`}>
                          {new Date(message.sentAt || message.createdAt).toLocaleTimeString()}
                          {mine && message.readAt ? ' • Read' : ''}
                          {message.failed ? ' • Failed' : message.pending ? ' • Sending...' : ''}
                        </p>
                        {message.failed && (
                          <button type="button" className="mt-1 text-[11px] underline" onClick={() => retryFailedMessage(message)}>
                            Retry
                          </button>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>

          {Object.values(typingUsers).some(Boolean) && selectedConversationId ? (
            <p className="mt-2 text-xs text-gray-500">Typing...</p>
          ) : null}

          <div className="mt-3 flex gap-2">
            <input
              value={messageInput}
              onChange={(event) => {
                setMessageInput(event.target.value);
                void sendTyping(event.target.value.length > 0);
              }}
              onBlur={() => { void sendTyping(false); }}
              className="flex-1 rounded-lg border border-gray-200 px-3 py-2 text-sm"
              placeholder={selectedConversationId ? 'Write a message...' : 'Write first message to start chat...'}
              aria-label="Message input"
            />
            <button
              type="button"
              onClick={sendMessage}
              disabled={sendState === 'sending' || (!selectedConversationId && !selectedRecipientId)}
              className="rounded-lg bg-blue-600 px-4 py-2 text-sm font-semibold text-white hover:bg-blue-700 disabled:bg-blue-300"
            >
              Send
            </button>
          </div>
        </div>
      </div>
    </PageWrapper>
  );
};

export default Chat;
