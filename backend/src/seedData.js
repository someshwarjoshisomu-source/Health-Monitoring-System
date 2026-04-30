/**
 * Populates realistic demo data for both patient and doctor accounts.
 * Run: node src/seedData.js
 */
require('dotenv').config();
const mongoose = require('mongoose');
const connectDB = require('./config/db');
const User = require('./models/User');
const HealthRecord = require('./models/HealthRecord');
const Alert = require('./models/Alert');
const Medication = require('./models/Medication');
const MedicationLog = require('./models/MedicationLog');
const BloodReport = require('./models/BloodReport');
const DoctorReport = require('./models/DoctorReport');
const { getCurrentHealthSlot } = require('./utils/healthSchedule');

// Helper: random int in range
const rand = (min, max) => Math.floor(Math.random() * (max - min + 1)) + min;
// Helper: date N days ago at specific hour
const daysAgo = (n, hour = 9) => {
  const d = new Date();
  d.setDate(d.getDate() - n);
  d.setHours(hour, rand(0, 59), 0, 0);
  return d;
};

const deriveRisk = (heartRate, sleep) => {
  if (heartRate > 100 || sleep < 4) return 'High';
  if (heartRate > 85 || sleep < 6) return 'Medium';
  return 'Low';
};

const getSeedSlotContext = (timeZone, slot, date) => getCurrentHealthSlot({
  timezone: timeZone,
  healthLogSchedule: {
    morningTime: '08:00',
    eveningTime: slot === 'evening' ? '21:00' : '23:59',
    reminderLeadMinutes: 5
  }
}, date);

const seedData = async () => {
  await connectDB();

  const patient = await User.findOne({ email: 'patient@demo.com' });
  if (!patient) {
    console.error('Patient not found. Run "node src/seed.js" first.');
    process.exit(1);
  }
  const pid = patient._id;

  // Clean existing data for this patient
  await HealthRecord.deleteMany({ user: pid });
  await Alert.deleteMany({ user: pid });
  await Medication.deleteMany({ user: pid });
  await MedicationLog.deleteMany({ user: pid });
  await BloodReport.deleteMany({ user: pid });
  await DoctorReport.deleteMany({ user: pid });

  // ============================================================
  //  1. HEALTH RECORDS - 30 days of daily vitals
  // ============================================================
  console.log('  Seeding health records (30 days, twice daily)...');

  // Simulate a realistic pattern: mostly normal, a few bad days
  const patterns = [
    // day, heartRate, sleep, activity, symptoms
    { day: 30, hr: 72, sleep: 7.5, act: 45, sym: '' },
    { day: 29, hr: 68, sleep: 8.0, act: 60, sym: '' },
    { day: 28, hr: 75, sleep: 7.0, act: 30, sym: '' },
    { day: 27, hr: 78, sleep: 6.5, act: 40, sym: 'mild headache' },
    { day: 26, hr: 71, sleep: 7.5, act: 50, sym: '' },
    { day: 25, hr: 82, sleep: 6.0, act: 25, sym: '' },
    { day: 24, hr: 69, sleep: 8.0, act: 55, sym: '' },
    { day: 23, hr: 74, sleep: 7.0, act: 35, sym: '' },
    { day: 22, hr: 88, sleep: 5.5, act: 20, sym: 'fatigue' },
    { day: 21, hr: 92, sleep: 5.0, act: 15, sym: 'fatigue, body ache' },
    { day: 20, hr: 95, sleep: 4.5, act: 10, sym: 'fatigue, dizziness' },
    { day: 19, hr: 105, sleep: 4.0, act: 5, sym: 'chest tightness, anxiety' },  // HIGH RISK DAY
    { day: 18, hr: 98, sleep: 5.0, act: 15, sym: 'mild chest discomfort' },
    { day: 17, hr: 85, sleep: 6.0, act: 25, sym: '' },
    { day: 16, hr: 78, sleep: 6.5, act: 35, sym: '' },
    { day: 15, hr: 73, sleep: 7.0, act: 40, sym: '' },
    { day: 14, hr: 70, sleep: 7.5, act: 50, sym: '' },
    { day: 13, hr: 76, sleep: 7.0, act: 45, sym: '' },
    { day: 12, hr: 72, sleep: 8.0, act: 60, sym: '' },
    { day: 11, hr: 80, sleep: 6.5, act: 30, sym: 'mild headache' },
    { day: 10, hr: 110, sleep: 3.5, act: 5, sym: 'severe headache, nausea' },  // HIGH RISK DAY
    { day: 9,  hr: 102, sleep: 4.0, act: 10, sym: 'nausea, weakness' },
    { day: 8,  hr: 88, sleep: 5.5, act: 20, sym: 'recovering' },
    { day: 7,  hr: 79, sleep: 6.5, act: 30, sym: '' },
    { day: 6,  hr: 74, sleep: 7.0, act: 40, sym: '' },
    { day: 5,  hr: 71, sleep: 7.5, act: 55, sym: '' },
    { day: 4,  hr: 68, sleep: 8.0, act: 60, sym: '' },
    { day: 3,  hr: 73, sleep: 7.0, act: 45, sym: '' },
    { day: 2,  hr: 76, sleep: 7.5, act: 50, sym: '' },
    { day: 1,  hr: 70, sleep: 8.0, act: 55, sym: '' },
  ];

  for (const p of patterns) {
    const morningDate = daysAgo(p.day, 7);
    const eveningDate = daysAgo(p.day, 21);
    const morningContext = getSeedSlotContext(patient.timezone || 'UTC', 'morning', morningDate);
    const eveningContext = getSeedSlotContext(patient.timezone || 'UTC', 'evening', eveningDate);
    const morningHeartRate = Math.max(55, p.hr - 4);
    const morningActivity = Math.max(0, Math.round(p.act * 0.35));

    await HealthRecord.create([
      {
        user: pid,
        heartRate: morningHeartRate,
        sleep: p.sleep,
        activity: morningActivity,
        symptoms: p.sym,
        logSlot: 'morning',
        localDate: morningContext.dateKey,
        loggedAtLocal: morningContext.localTime,
        timezone: morningContext.timeZone,
        riskLevel: deriveRisk(morningHeartRate, p.sleep),
        confidence: null,
        predictionEngine: 'seed-script',
        createdAt: morningDate,
        updatedAt: morningDate
      },
      {
        user: pid,
        heartRate: p.hr,
        sleep: p.sleep,
        activity: p.act,
        symptoms: p.sym,
        logSlot: 'evening',
        localDate: eveningContext.dateKey,
        loggedAtLocal: eveningContext.localTime,
        timezone: eveningContext.timeZone,
        riskLevel: deriveRisk(p.hr, p.sleep),
        confidence: null,
        predictionEngine: 'seed-script',
        createdAt: eveningDate,
        updatedAt: eveningDate
      }
    ]);
  }

  // ============================================================
  //  2. ALERTS - auto-generated for high risk days + SOS
  // ============================================================
  console.log('  Seeding alerts...');

  await Alert.create([
    { user: pid, type: 'High Risk', priority: 'HIGH', message: 'Heart rate 105 bpm with critically low sleep (4.0 hrs). Immediate attention recommended.', status: 'Resolved', createdAt: daysAgo(19), updatedAt: daysAgo(18) },
    { user: pid, type: 'High Risk', priority: 'HIGH', message: 'Heart rate 110 bpm with sleep at 3.5 hrs. Severe risk pattern detected.', status: 'Resolved', createdAt: daysAgo(10), updatedAt: daysAgo(9) },
    { user: pid, type: 'SOS', priority: 'HIGH', message: 'Emergency SOS triggered by patient during high-risk episode.', status: 'Resolved', createdAt: daysAgo(10, 14), updatedAt: daysAgo(10, 15) },
    { user: pid, type: 'Medication', priority: 'LOW', message: 'Missed medication dose: Metformin 500mg at 08:00.', status: 'Active', createdAt: daysAgo(5) },
    { user: pid, type: 'Medication', priority: 'LOW', message: 'Missed medication dose: Metformin 500mg at 20:00.', status: 'Active', createdAt: daysAgo(3) },
    { user: pid, type: 'High Risk', priority: 'MEDIUM', message: 'Sleep dropped below 5 hours for 3 consecutive days. Monitor pattern.', status: 'Active', createdAt: daysAgo(9) },
  ]);

  // ============================================================
  //  3. MEDICATIONS - 3 active medications
  // ============================================================
  console.log('  Seeding medications...');

  const med1 = await Medication.create({
    user: pid, name: 'Metformin', dosage: '500mg',
    frequency: 'twice_daily', times: ['08:00', '20:00'],
    startDate: daysAgo(30), active: true
  });
  const med2 = await Medication.create({
    user: pid, name: 'Amlodipine', dosage: '5mg',
    frequency: 'daily', times: ['09:00'],
    startDate: daysAgo(20), active: true
  });
  const med3 = await Medication.create({
    user: pid, name: 'Vitamin D3', dosage: '60000 IU',
    frequency: 'weekly', times: ['10:00'],
    startDate: daysAgo(28), active: true
  });

  // ============================================================
  //  4. MEDICATION LOGS - simulate 14 days of dose tracking
  // ============================================================
  console.log('  Seeding medication logs (14 days)...');

  for (let d = 14; d >= 1; d--) {
    const day = new Date();
    day.setDate(day.getDate() - d);
    day.setHours(0, 0, 0, 0);

    // Metformin morning
    const m1 = new Date(day); m1.setHours(8, 0, 0, 0);
    const missed1 = d === 5 || d === 10; // missed on day 5 and 10
    await MedicationLog.create({
      medication: med1._id, user: pid, scheduledTime: m1,
      status: missed1 ? 'missed' : 'taken',
      takenAt: missed1 ? null : new Date(m1.getTime() + rand(5, 30) * 60000)
    });

    // Metformin evening
    const m2 = new Date(day); m2.setHours(20, 0, 0, 0);
    const missed2 = d === 3 || d === 7;
    await MedicationLog.create({
      medication: med1._id, user: pid, scheduledTime: m2,
      status: missed2 ? 'missed' : 'taken',
      takenAt: missed2 ? null : new Date(m2.getTime() + rand(5, 45) * 60000)
    });

    // Amlodipine
    const a1 = new Date(day); a1.setHours(9, 0, 0, 0);
    const missedA = d === 12;
    await MedicationLog.create({
      medication: med2._id, user: pid, scheduledTime: a1,
      status: missedA ? 'missed' : 'taken',
      takenAt: missedA ? null : new Date(a1.getTime() + rand(2, 20) * 60000)
    });
  }

  // ============================================================
  //  5. BLOOD REPORTS - 3 reports over time showing improvement
  // ============================================================
  console.log('  Seeding blood reports...');

  await BloodReport.create({
    user: pid,
    values: { hemoglobin: 9.5, wbc: 12500, rbc: 4.0, platelets: 180000, bloodSugar: 165, cholesterol: 255, creatinine: 1.4 },
    referenceSource: 'WHO',
    analysis: {
      abnormalities: [
        { parameter: 'hemoglobin', value: 9.5, normalRange: '12-16 g/dL', status: 'low', severity: 'mild' },
        { parameter: 'wbc', value: 12500, normalRange: '4000-11000 /mcL', status: 'high', severity: 'mild' },
        { parameter: 'bloodSugar', value: 165, normalRange: '70-100 mg/dL', status: 'high', severity: 'severe' },
        { parameter: 'cholesterol', value: 255, normalRange: '0-200 mg/dL', status: 'high', severity: 'mild' },
        { parameter: 'creatinine', value: 1.4, normalRange: '0.6-1.2 mg/dL', status: 'high', severity: 'mild' },
      ],
      multiFactorRisks: ['Cardiac risk: elevated blood sugar + cholesterol'],
      overallRisk: 'High',
      insights: ['Hemoglobin low — possible early anemia', 'Blood sugar severely elevated — diabetes risk', 'Cholesterol above healthy range', 'Creatinine slightly elevated — monitor kidney function']
    },
    createdAt: daysAgo(25), updatedAt: daysAgo(25)
  });

  await BloodReport.create({
    user: pid,
    values: { hemoglobin: 11.0, wbc: 9800, rbc: 4.3, platelets: 210000, bloodSugar: 130, cholesterol: 220, creatinine: 1.1 },
    referenceSource: 'WHO',
    analysis: {
      abnormalities: [
        { parameter: 'hemoglobin', value: 11.0, normalRange: '12-16 g/dL', status: 'low', severity: 'mild' },
        { parameter: 'bloodSugar', value: 130, normalRange: '70-100 mg/dL', status: 'high', severity: 'mild' },
        { parameter: 'cholesterol', value: 220, normalRange: '0-200 mg/dL', status: 'high', severity: 'mild' },
      ],
      multiFactorRisks: [],
      overallRisk: 'Medium',
      insights: ['Hemoglobin improving but still below range', 'Blood sugar elevated — continue dietary management', 'Cholesterol borderline high']
    },
    createdAt: daysAgo(12), updatedAt: daysAgo(12)
  });

  await BloodReport.create({
    user: pid,
    values: { hemoglobin: 12.5, wbc: 7200, rbc: 4.8, platelets: 245000, bloodSugar: 102, cholesterol: 195, creatinine: 0.9 },
    referenceSource: 'WHO',
    analysis: {
      abnormalities: [
        { parameter: 'hemoglobin', value: 12.5, normalRange: '12-16 g/dL', status: 'normal', severity: 'normal' },
        { parameter: 'wbc', value: 7200, normalRange: '4000-11000 /mcL', status: 'normal', severity: 'normal' },
        { parameter: 'bloodSugar', value: 102, normalRange: '70-100 mg/dL', status: 'high', severity: 'mild' },
        { parameter: 'cholesterol', value: 195, normalRange: '0-200 mg/dL', status: 'normal', severity: 'normal' },
      ],
      multiFactorRisks: [],
      overallRisk: 'Low',
      insights: ['Hemoglobin now within normal range', 'Blood sugar slightly above fasting threshold — continue monitoring']
    },
    createdAt: daysAgo(2), updatedAt: daysAgo(2)
  });

  // ============================================================
  //  6. DOCTOR REPORTS - 2 clinical reports
  // ============================================================
  console.log('  Seeding doctor reports...');

  await DoctorReport.create({
    user: pid,
    symptoms: ['chest tightness', 'anxiety', 'fatigue', 'dizziness'],
    healthData: { heartRate: 105, bloodPressure: '145/92', sleep: 4.0, activity: 5 },
    notes: 'Patient reports recurring episodes of chest tightness over the past week, worsening with physical activity.',
    report: {
      patientInfo: `Patient: Someshwar Joshi\nDate: ${daysAgo(19).toLocaleDateString('en-US', { year: 'numeric', month: 'long', day: 'numeric' })}\nType: Health Monitoring Assessment`,
      symptoms: '1. Chest tightness\n2. Anxiety\n3. Fatigue\n4. Dizziness',
      observations: 'Heart Rate: 105 bpm (ELEVATED)\nBlood Pressure: 145/92 mmHg\nSleep: 4.0 hrs (INSUFFICIENT)\nActivity: 5 min (SEDENTARY)',
      riskFlags: ['Elevated heart rate', 'Critically insufficient sleep', 'Sedentary lifestyle risk', 'Critical symptom: chest tightness'],
      recommendations: ['Consult a physician promptly', 'Monitor heart rate; avoid stimulants', 'Improve sleep hygiene; target 7-9 hours', 'Increase daily activity to 30+ minutes']
    },
    summary: 'Patient presents with chest tightness, anxiety, fatigue, dizziness. Risk assessment: elevated. Multiple risk flags identified including elevated heart rate and critically insufficient sleep. Immediate clinical evaluation recommended.',
    systemState: 'Critical',
    createdAt: daysAgo(19), updatedAt: daysAgo(19)
  });

  await DoctorReport.create({
    user: pid,
    symptoms: ['mild headache', 'occasional fatigue'],
    healthData: { heartRate: 73, bloodPressure: '122/78', sleep: 7.0, activity: 45 },
    notes: 'Follow-up visit. Patient reports significant improvement since medication adjustment.',
    report: {
      patientInfo: `Patient: Someshwar Joshi\nDate: ${daysAgo(3).toLocaleDateString('en-US', { year: 'numeric', month: 'long', day: 'numeric' })}\nType: Health Monitoring Assessment`,
      symptoms: '1. Mild headache\n2. Occasional fatigue',
      observations: 'Heart Rate: 73 bpm (NORMAL)\nBlood Pressure: 122/78 mmHg\nSleep: 7.0 hrs (ADEQUATE)\nActivity: 45 min (MODERATE)',
      riskFlags: [],
      recommendations: ['Continue current practices', 'Routine follow-up in 3 months']
    },
    summary: 'Patient presents with mild headache, occasional fatigue. Risk assessment: within expected parameters. No risk flags. Patient shows marked improvement from previous visit.',
    systemState: 'Normal',
    createdAt: daysAgo(3), updatedAt: daysAgo(3)
  });

  // ============================================================
  //  SUMMARY
  // ============================================================
  console.log('');
  console.log('='.repeat(55));
  console.log('  DATA SEED COMPLETE');
  console.log('='.repeat(55));
  console.log('');
  console.log('  Health Records:    60 timed check-ins across 30 days');
  console.log('  Alerts:            6 (3 resolved, 3 active)');
  console.log('  Medications:       3 (Metformin, Amlodipine, Vitamin D3)');
  console.log('  Medication Logs:   14 days (~42 dose logs, 5 missed)');
  console.log('  Blood Reports:     3 (showing improvement over time)');
  console.log('  Doctor Reports:    2 (Critical episode + Normal follow-up)');
  console.log('');
  console.log('  Patient story:');
  console.log('  - Day 30-22: Normal baseline vitals');
  console.log('  - Day 21-19: Health decline (fatigue, chest tightness)');
  console.log('  - Day 19: CRITICAL episode - HR 105, sleep 4h, SOS triggered');
  console.log('  - Day 18-15: Recovery after medication started');
  console.log('  - Day 10: Second spike - HR 110, sleep 3.5h, SOS');
  console.log('  - Day 9-1: Steady recovery to normal');
  console.log('  - Blood reports show improvement: High -> Medium -> Low');
  console.log('='.repeat(55));

  await mongoose.disconnect();
  process.exit(0);
};

seedData().catch(err => { console.error('Seed failed:', err); process.exit(1); });
