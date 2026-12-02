import express from 'express';
import {
  markAttendance,
  getAttendance,
  getTodayAttendance,
  getStudentAttendance,
  getAttendanceStats,
  exportAttendanceCsv,
} from '../controllers/attendanceController.js';
import { protect } from '../middleware/authMiddleware.js';

const router = express.Router();

router.use(protect);

router.post('/mark', markAttendance);
router.get('/', getAttendance);
router.get('/today', getTodayAttendance);
router.get('/stats', getAttendanceStats);
router.get('/export', exportAttendanceCsv);
router.get('/student/:studentId', getStudentAttendance);

export default router;

