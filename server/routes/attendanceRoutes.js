import express from 'express';
import Attendance from '../models/Attendance.js';

const router = express.Router();

// GET all attendance records (supports optional ?courseCode= and ?status= filters)
router.get('/', async (req, res) => {
  try {
    const filter = {};
    if (req.query.courseCode) {
      filter.courseCode = req.query.courseCode.trim().toUpperCase();
    }
    if (req.query.status) {
      filter.status = req.query.status.trim();
    }

    const records = await Attendance.find(filter).sort({ date: -1, createdAt: -1 });
    res.json(records);
  } catch (err) {
    res.status(500).json({ message: err.message });
  }
});

// GET single attendance record by ID
router.get('/:id', async (req, res) => {
  try {
    const record = await Attendance.findById(req.params.id);
    if (!record) {
      return res.status(404).json({ message: 'Attendance record not found' });
    }
    res.json(record);
  } catch (err) {
    res.status(400).json({ message: 'Invalid ID format' });
  }
});

// POST create a new attendance record
router.post('/', async (req, res) => {
  try {
    const record = await Attendance.create(req.body);
    res.status(201).json(record);
  } catch (err) {
    res.status(400).json({ message: err.message });
  }
});

// PUT / PATCH update an existing attendance record
router.put('/:id', async (req, res) => {
  try {
    const updated = await Attendance.findByIdAndUpdate(req.params.id, req.body, {
      new: true,
      runValidators: true,
    });
    if (!updated) {
      return res.status(404).json({ message: 'Attendance record not found' });
    }
    res.json(updated);
  } catch (err) {
    res.status(400).json({ message: err.message });
  }
});

// DELETE an attendance record
router.delete('/:id', async (req, res) => {
  try {
    const deleted = await Attendance.findByIdAndDelete(req.params.id);
    if (!deleted) {
      return res.status(404).json({ message: 'Attendance record not found' });
    }
    res.json({ message: 'Attendance record deleted' });
  } catch (err) {
    res.status(400).json({ message: 'Invalid ID format' });
  }
});

export default router;