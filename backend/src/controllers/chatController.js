const Conversation = require('../models/Conversation');
const Message = require('../models/Message');
const User = require('../models/User');
const { publishToUsers } = require('../services/realtimeHub');

const isDoctorPatientLinked = ({ doctor, patientId }) => (
  Array.isArray(doctor?.patients) &&
  doctor.patients.some((id) => id.toString() === patientId.toString())
);

const resolveChatPair = async ({ user, recipientId }) => {
  if (!recipientId) {
    return { error: { status: 400, message: 'recipientId is required' } };
  }

  const recipient = await User.findById(recipientId).select('role doctorId');
  if (!recipient) {
    return { error: { status: 404, message: 'Recipient not found' } };
  }

  if (user.role === 'doctor') {
    if (recipient.role !== 'patient') {
      return { error: { status: 400, message: 'Doctors can message patients only' } };
    }
    if (!isDoctorPatientLinked({ doctor: user, patientId: recipientId })) {
      return { error: { status: 403, message: 'Patient not linked to you' } };
    }
    return { doctorId: user.id, patientId: recipientId };
  }

  if (user.role === 'patient') {
    if (recipient.role !== 'doctor') {
      return { error: { status: 400, message: 'Patients can message their linked doctor only' } };
    }
    if (!user.doctorId || user.doctorId.toString() !== recipientId.toString()) {
      return { error: { status: 403, message: 'Doctor not linked to you' } };
    }
    return { doctorId: recipientId, patientId: user.id };
  }

  return { error: { status: 403, message: 'Chat is only available for doctors and patients' } };
};

const ensureConversationAccess = (conversation, user) => (
  conversation.doctor.toString() === user.id.toString() ||
  conversation.patient.toString() === user.id.toString()
);

const listConversations = async (req, res) => {
  try {
    if (!['doctor', 'patient'].includes(req.user.role)) {
      return res.status(403).json({ message: 'Chat is only available for doctors and patients' });
    }

    const query = req.user.role === 'doctor'
      ? { doctor: req.user.id }
      : { patient: req.user.id };

    const conversations = await Conversation.find(query)
      .sort({ lastMessageAt: -1 })
      .populate('doctor', 'name email')
      .populate('patient', 'name email');

    const conversationIds = conversations.map((item) => item._id);
    const unreadRows = await Message.aggregate([
      {
        $match: {
          conversation: { $in: conversationIds },
          recipient: req.user._id || req.user.id,
          readAt: null
        }
      },
      {
        $group: {
          _id: '$conversation',
          unreadCount: { $sum: 1 }
        }
      }
    ]);

    const unreadMap = new Map(unreadRows.map((row) => [row._id.toString(), row.unreadCount]));

    res.status(200).json(conversations.map((conversation) => ({
      _id: conversation._id,
      doctor: conversation.doctor,
      patient: conversation.patient,
      lastMessageAt: conversation.lastMessageAt,
      lastMessagePreview: conversation.lastMessagePreview || '',
      unreadCount: unreadMap.get(conversation._id.toString()) || 0
    })));
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
};

const sendMessage = async (req, res) => {
  try {
    if (!['doctor', 'patient'].includes(req.user.role)) {
      return res.status(403).json({ message: 'Chat is only available for doctors and patients' });
    }

    const { recipientId, conversationId, content } = req.body;
    const normalizedContent = String(content || '').trim();
    if (!normalizedContent) {
      return res.status(400).json({ message: 'Message content is required' });
    }

    let conversation = null;
    let recipient = null;

    if (conversationId) {
      conversation = await Conversation.findById(conversationId);
      if (!conversation) {
        return res.status(404).json({ message: 'Conversation not found' });
      }
      if (!ensureConversationAccess(conversation, req.user)) {
        return res.status(403).json({ message: 'Not authorized for this conversation' });
      }
      recipient = conversation.doctor.toString() === req.user.id.toString()
        ? conversation.patient
        : conversation.doctor;
    } else {
      const pair = await resolveChatPair({ user: req.user, recipientId });
      if (pair.error) {
        return res.status(pair.error.status).json({ message: pair.error.message });
      }

      conversation = await Conversation.findOneAndUpdate(
        { doctor: pair.doctorId, patient: pair.patientId },
        {
          $setOnInsert: { doctor: pair.doctorId, patient: pair.patientId }
        },
        { new: true, upsert: true }
      );
      recipient = req.user.role === 'doctor' ? pair.patientId : pair.doctorId;
    }

    const now = new Date();
    const message = await Message.create({
      conversation: conversation._id,
      sender: req.user.id,
      recipient,
      content: normalizedContent,
      sentAt: now
    });

    conversation.lastMessageAt = now;
    conversation.lastMessagePreview = normalizedContent.slice(0, 120);
    await conversation.save();

    if (req.logAction) {
      req.logAction('chat.message_sent', {
        conversationId: conversation._id.toString(),
        senderId: req.user.id,
        recipientId: recipient.toString()
      });
    }

    publishToUsers({
      userIds: [req.user.id, recipient],
      event: 'chat.message',
      payload: {
        conversationId: conversation._id,
        senderId: req.user.id,
        recipientId: recipient.toString(),
        preview: normalizedContent.slice(0, 120),
        sentAt: now.toISOString()
      }
    });

    res.status(201).json(message);
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
};

const getMessages = async (req, res) => {
  try {
    if (!['doctor', 'patient'].includes(req.user.role)) {
      return res.status(403).json({ message: 'Chat is only available for doctors and patients' });
    }

    const conversation = await Conversation.findById(req.params.id);
    if (!conversation) {
      return res.status(404).json({ message: 'Conversation not found' });
    }
    if (!ensureConversationAccess(conversation, req.user)) {
      return res.status(403).json({ message: 'Not authorized for this conversation' });
    }

    const messages = await Message.find({ conversation: conversation._id })
      .sort({ createdAt: 1 })
      .populate('sender', 'name role')
      .populate('recipient', 'name role');

    const now = new Date();
    await Message.updateMany(
      {
        conversation: conversation._id,
        recipient: req.user.id,
        readAt: null
      },
      { $set: { readAt: now } }
    );

    if (req.logAction) {
      req.logAction('chat.messages_read', {
        conversationId: conversation._id.toString(),
        readerId: req.user.id
      });
    }

    const peerId = conversation.doctor.toString() === req.user.id.toString()
      ? conversation.patient
      : conversation.doctor;

    publishToUsers({
      userIds: [req.user.id, peerId],
      event: 'chat.read',
      payload: {
        conversationId: conversation._id.toString(),
        readerId: req.user.id,
        readAt: now.toISOString()
      }
    });

    res.status(200).json(messages.map((message) => ({
      ...message.toObject(),
      readAt: message.recipient?._id?.toString() === req.user.id.toString()
        ? (message.readAt || now)
        : message.readAt
    })));
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
};

const sendTyping = async (req, res) => {
  try {
    const { conversationId, isTyping } = req.body;
    const conversation = await Conversation.findById(conversationId);
    if (!conversation) {
      return res.status(404).json({ message: 'Conversation not found' });
    }
    if (!ensureConversationAccess(conversation, req.user)) {
      return res.status(403).json({ message: 'Not authorized for this conversation' });
    }

    const peerId = conversation.doctor.toString() === req.user.id.toString()
      ? conversation.patient
      : conversation.doctor;

    publishToUsers({
      userIds: [peerId],
      event: 'chat.typing',
      payload: {
        conversationId: conversation._id.toString(),
        userId: req.user.id,
        isTyping: Boolean(isTyping)
      }
    });

    return res.status(200).json({ ok: true });
  } catch (error) {
    return res.status(500).json({ message: error.message });
  }
};

module.exports = {
  listConversations,
  sendMessage,
  getMessages,
  sendTyping
};
