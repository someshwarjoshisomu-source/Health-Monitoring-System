const clientsByUser = new Map();

const addClient = ({ userId, res }) => {
  const key = String(userId);
  if (!clientsByUser.has(key)) {
    clientsByUser.set(key, new Set());
  }
  clientsByUser.get(key).add(res);
};

const removeClient = ({ userId, res }) => {
  const key = String(userId);
  const bucket = clientsByUser.get(key);
  if (!bucket) return;
  bucket.delete(res);
  if (!bucket.size) {
    clientsByUser.delete(key);
  }
};

const writeEvent = (res, event, payload) => {
  res.write(`event: ${event}\n`);
  res.write(`data: ${JSON.stringify(payload)}\n\n`);
};

const publishToUser = ({ userId, event, payload }) => {
  const bucket = clientsByUser.get(String(userId));
  if (!bucket) return;
  bucket.forEach((res) => writeEvent(res, event, payload));
};

const publishToUsers = ({ userIds, event, payload }) => {
  userIds.forEach((userId) => publishToUser({ userId, event, payload }));
};

module.exports = {
  addClient,
  removeClient,
  publishToUser,
  publishToUsers
};
