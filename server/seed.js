import 'dotenv/config';
import mongoose from 'mongoose';
import Attendance from './models/Attendance.js';

const sampleRecords = [
  {
    studentId: '20246992',
    studentName: 'Zander Longno',
    courseCode: 'CSAPPD1',
    date: '2026-11-30',
    status: 'Present',
    remarks: 'On time',
  },
  {
    studentId: '20246993',
    studentName: 'Bianca Reyes',
    courseCode: 'CSAPPD1',
    date: '2026-11-30',
    status: 'Present',
    remarks: 'Participated in lab',
  },
  {
    studentId: '20246994',
    studentName: 'Marco Santos',
    courseCode: 'CSAPPD1',
    date: '2026-11-30',
    status: 'Late',
    remarks: 'Arrived 15 mins late',
  },
  {
    studentId: '20246995',
    studentName: 'Chloe Bautista',
    courseCode: 'CSAPPD1',
    date: '2026-11-30',
    status: 'Absent',
    remarks: 'No notice provided',
  },
  {
    studentId: '20246996',
    studentName: 'Liam Villanueva',
    courseCode: 'CSAPPD1',
    date: '2026-11-30',
    status: 'Excused',
    remarks: 'Medical appointment',
  },
];

async function seedDatabase() {
  try {
    await mongoose.connect(process.env.MONGODB_URI);
    console.log('Connected to MongoDB Atlas');

    await Attendance.deleteMany({});
    const inserted = await Attendance.insertMany(sampleRecords);
    console.log(`Seeded ${inserted.length} attendance records successfully.`);
  } catch (err) {
    console.error('Seed error:', err.message);
  } finally {
    await mongoose.connection.close();
  }
}

seedDatabase();