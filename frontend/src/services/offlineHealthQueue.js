import api from './api';

const STORAGE_KEY = 'offline_health_queue_v1';

const readQueue = () => {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    return raw ? JSON.parse(raw) : [];
  } catch {
    return [];
  }
};

const writeQueue = (queue) => {
  localStorage.setItem(STORAGE_KEY, JSON.stringify(queue));
};

export const enqueueHealthPayload = (payload) => {
  const queue = readQueue();
  const dedupeKey = `${payload.logSlot}:${new Date().toISOString().slice(0, 10)}`;
  const exists = queue.some((item) => item.dedupeKey === dedupeKey);
  if (exists) return { queued: false, reason: 'duplicate' };

  queue.push({
    id: `${Date.now()}-${Math.random().toString(16).slice(2)}`,
    dedupeKey,
    payload,
    retryCount: 0,
    nextRetryAt: Date.now(),
    lockId: null,
    lockedAt: null
  });
  writeQueue(queue);
  return { queued: true };
};

const isTransientFailure = (error) => !error.response || (error.response.status >= 500 && error.response.status < 600);

export const getQueueState = () => readQueue();

export const processHealthQueue = async ({ onSuccess, onUpdate } = {}) => {
  let queue = readQueue();
  const now = Date.now();
  let changed = false;
  const replayLock = `${Date.now()}-${Math.random().toString(16).slice(2)}`;

  for (const item of queue) {
    if (item.nextRetryAt > now) continue;
    if (item.lockId && item.lockedAt && (now - item.lockedAt) < 30000) continue;

    item.lockId = replayLock;
    item.lockedAt = now;
    changed = true;

    try {
      const response = await api.post('/api/health', item.payload);
      queue = queue.filter((entry) => entry.id !== item.id);
      changed = true;
      if (onSuccess) onSuccess(response.data);
    } catch (error) {
      if (error.response?.status === 409) {
        queue = queue.filter((entry) => entry.id !== item.id);
        changed = true;
        continue;
      }

      if (isTransientFailure(error)) {
        item.retryCount += 1;
        const backoffMs = Math.min(300000, 5000 * (2 ** (item.retryCount - 1)));
        item.nextRetryAt = Date.now() + backoffMs;
        item.lockId = null;
        item.lockedAt = null;
        changed = true;
      }
    } finally {
      const stillThere = queue.find((entry) => entry.id === item.id);
      if (stillThere) {
        stillThere.lockId = null;
        stillThere.lockedAt = null;
        changed = true;
      }
    }
  }

  if (changed) writeQueue(queue);
  if (onUpdate) onUpdate(queue);
  return queue;
};

export const registerHealthBackgroundSync = async () => {
  if (!('serviceWorker' in navigator)) return;
  const registration = await navigator.serviceWorker.ready;
  if ('sync' in registration) {
    await registration.sync.register('health-sync');
  }
};
