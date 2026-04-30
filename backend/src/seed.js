/**
 * Seed script — creates one doctor and one patient, then links them.
 *
 * Credentials:
 *   Patient:  patient@demo.com  / password123
 *   Doctor:   doctor@demo.com   / password123
 *
 * Run: node src/seed.js
 */
require('dotenv').config();
const mongoose = require('mongoose');
const bcrypt = require('bcryptjs');
const connectDB = require('./config/db');
const User = require('./models/User');

const seed = async () => {
  await connectDB();

  // Clear existing demo users (if re-running)
  await User.deleteMany({ email: { $in: ['patient@demo.com', 'doctor@demo.com'] } });

  const hashedPassword = await bcrypt.hash('password123', 12);

  // Create patient
  const patient = await User.create({
    name: 'Someshwar Joshi',
    email: 'patient@demo.com',
    password: hashedPassword,
    role: 'patient',
    timezone: 'Asia/Kolkata',
    healthLogSchedule: {
      morningTime: '07:30',
      eveningTime: '21:30',
      reminderLeadMinutes: 5
    }
  });

  // Create doctor
  const doctor = await User.create({
    name: 'Dr. Sharma',
    email: 'doctor@demo.com',
    password: hashedPassword,
    role: 'doctor',
    patients: [patient._id]
  });

  // Link patient to doctor
  patient.doctorId = doctor._id;
  await patient.save();

  console.log('');
  console.log('='.repeat(50));
  console.log('  SEED COMPLETE — Demo Accounts Created');
  console.log('='.repeat(50));
  console.log('');
  console.log('  PATIENT:');
  console.log('    Email:    patient@demo.com');
  console.log('    Password: password123');
  console.log(`    ID:       ${patient._id}`);
  console.log('');
  console.log('  DOCTOR:');
  console.log('    Email:    doctor@demo.com');
  console.log('    Password: password123');
  console.log(`    ID:       ${doctor._id}`);
  console.log('');
  console.log('  Linked: Dr. Sharma <-> Someshwar Joshi');
  console.log('='.repeat(50));

  await mongoose.disconnect();
  process.exit(0);
};

seed().catch((err) => {
  console.error('Seed failed:', err);
  process.exit(1);
});
