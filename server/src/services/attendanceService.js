import Attendance from '../models/Attendance.js';
import Student from '../models/Student.js';
import Setting from '../models/Setting.js';
import config from '../config/env.js';

export const formatDateString = (dateObj = new Date()) => {
  const year = dateObj.getFullYear();
  const month = String(dateObj.getMonth() + 1).padStart(2, '0');
  const day = String(dateObj.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
};

export const formatTimeString = (dateObj = new Date()) => {
  return dateObj.toLocaleTimeString('en-US', {
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
    hour12: true,
  });
};

export const getOrCreateSettings = async () => {
  let settings = await Setting.findOne({ key: 'global' });
  if (!settings) {
    settings = await Setting.create({
      key: 'global',
      recognitionThreshold: config.faceMatchThreshold || 0.5,
    });
  }
  return settings;
};

export const getAttendanceWithAbsentees = async ({ date, search, status }) => {
  const query = {};
  if (date) {
    query.date = date;
  }

  const rawRecords = await Attendance.find(query)
    .populate('studentId', 'name rollNumber email department semester photograph')
    .sort({ date: -1, createdAt: -1 })
    .lean();

  const normalizedSearch = (search || '').trim().toLowerCase();

  let combined = rawRecords.map((rec) => ({
    _id: rec._id,
    studentId: rec.studentId?._id || rec.studentId,
    studentName: rec.studentId?.name || rec.studentName,
    rollNumber: rec.studentId?.rollNumber || rec.rollNumber,
    department: rec.studentId?.department || '',
    semester: rec.studentId?.semester || '',
    photograph: rec.studentId?.photograph || '',
    date: rec.date,
    time: rec.time,
    status: rec.status,
    recognitionConfidence: rec.recognitionConfidence,
    createdAt: rec.createdAt,
  }));

  // When a specific date is requested, include ABSENT rows for registered students without a record on that date
  if (date) {
    const allStudents = await Student.find().sort({ rollNumber: 1 }).lean();
    const presentStudentIds = new Set(combined.map((r) => String(r.studentId)));

    const absentRows = allStudents
      .filter((s) => {
        if (presentStudentIds.has(String(s._id))) return false;
        // Only count student as absent if they were registered on or before the target date
        const registeredDate = formatDateString(new Date(s.createdAt));
        return registeredDate <= date;
      })
      .map((s) => ({
        _id: `absent-${s._id}-${date}`,
        studentId: s._id,
        studentName: s.name,
        rollNumber: s.rollNumber,
        department: s.department,
        semester: s.semester,
        photograph: s.photograph || '',
        date,
        time: '—',
        status: 'ABSENT',
        recognitionConfidence: 0,
        createdAt: null,
      }));

    combined = [...combined, ...absentRows];
  }

  if (status && ['PRESENT', 'ABSENT'].includes(status.toUpperCase())) {
    const targetStatus = status.toUpperCase();
    combined = combined.filter((item) => item.status === targetStatus);
  }

  if (normalizedSearch) {
    combined = combined.filter(
      (item) =>
        item.studentName.toLowerCase().includes(normalizedSearch) ||
        item.rollNumber.toLowerCase().includes(normalizedSearch) ||
        (item.department || '').toLowerCase().includes(normalizedSearch)
    );
  }

  return combined;
};

export const escapeCsvValue = (value) => {
  const str = String(value ?? '');
  if (str.includes(',') || str.includes('"') || str.includes('\n')) {
    return `"${str.replace(/"/g, '""')}"`;
  }
  return str;
};

export const buildAttendanceCsv = (records) => {
  const headers = [
    'Roll Number',
    'Student Name',
    'Department',
    'Semester',
    'Date',
    'Time',
    'Status',
    'Recognition Confidence (%)',
  ];

  const rows = records.map((r) => [
    escapeCsvValue(r.rollNumber),
    escapeCsvValue(r.studentName),
    escapeCsvValue(r.department || ''),
    escapeCsvValue(r.semester || ''),
    escapeCsvValue(r.date),
    escapeCsvValue(r.time),
    escapeCsvValue(r.status),
    escapeCsvValue(
      r.status === 'PRESENT' && typeof r.recognitionConfidence === 'number'
        ? Math.round(r.recognitionConfidence * 100)
        : 0
    ),
  ]);

  return [headers.join(','), ...rows.map((row) => row.join(','))].join('\n');
};

