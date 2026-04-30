const fs = require('fs');
const path = require('path');

const logsDir = path.join(__dirname, '../../logs');
if (!fs.existsSync(logsDir)) {
  fs.mkdirSync(logsDir, { recursive: true });
}

const createStream = (filename) => fs.createWriteStream(
  path.join(logsDir, filename),
  { flags: 'a' }
);

const streams = {
  api: createStream('api.log'),
  error: createStream('error.log'),
  prediction: createStream('prediction.log'),
  action: createStream('action.log'),
  system: createStream('system.log')
};

const writeJsonLog = (channel, payload) => {
  streams[channel].write(`${JSON.stringify({
    timestamp: new Date().toISOString(),
    channel,
    ...payload
  })}\n`);
};

const logApi = (payload) => writeJsonLog('api', payload);
const logError = (payload) => writeJsonLog('error', payload);
const logPrediction = (payload) => writeJsonLog('prediction', payload);
const logAction = (payload) => writeJsonLog('action', payload);
const logSystem = (payload) => writeJsonLog('system', payload);

module.exports = {
  logApi,
  logError,
  logPrediction,
  logAction,
  logSystem
};
