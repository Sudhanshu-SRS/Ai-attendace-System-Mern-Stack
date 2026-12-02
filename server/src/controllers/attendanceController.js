import Attendance from '../models/Attendance.js';
import Student from '../models/Student.js';
import {
  computeEuclideanDistance,
  distanceToConfidence,
  isValidDescriptor,
} from '../services/faceService.js';
import {
  buildAttendanceCsv,
  formatDateString,
  formatTimeString,
  getAttendanceWithAbsentees,
  getOrCreateSettings,
} from '../services/attendanceService.js';

export const markAttendance = async (req, res, next) => {
  try {
    const { studentId, descriptor } = req.body;

    if (!studentId) {
      return res.status(400).json({ message: 'studentId is required' });
    }

    if (!isValidDescriptor(descriptor)) {
      return res.status(400).json({
        message: 'A valid live face descriptor (128 values) is required for server verification',
      });
    }

    const student = await Student.findById(studentId);
    if (!student) {
      return res.status(404).json({ message: 'Registered student not found' });
    }

    if (!isValidDescriptor(student.faceDescriptor)) {
      return res.status(400).json({
        message: 'Student does not have a registered face descriptor',
      });
    }

    const settings = await getOrCreateSettings();
    const distance = computeEuclideanDistance(descriptor, student.faceDescriptor);

    if (distance > settings.recognitionThreshold) {
      return res.status(422).json({
        verified: false,
        message: 'Face verification failed: similarity below configured threshold',
        distance: Number(distance.toFixed(4)),
        threshold: settings.recognitionThreshold,
      });
    }

    const now = new Date();
    const today = formatDateString(now);
    const currentTime = formatTimeString(now);
    const confidence = distanceToConfidence(distance);

    const existing = await Attendance.findOne({ studentId: student._id, date: today });
    if (existing) {
      return res.status(200).json({
        alreadyMarked: true,
        message: 'Attendance Already Marked',
        attendance: existing,
        student: {
          _id: student._id,
          name: student.name,
          rollNumber: student.rollNumber,
          department: student.department,
          semester: student.semester,
          photograph: student.photograph,
        },
        confidence,
        distance: Number(distance.toFixed(4)),
      });
    }

    try {
      const attendance = await Attendance.create({
        studentId: student._id,
        studentName: student.name,
        rollNumber: student.rollNumber,
        date: today,
        time: currentTime,
        status: 'PRESENT',
        recognitionConfidence: confidence,
      });

      return res.status(201).json({
        alreadyMarked: false,
        message: 'Attendance marked as PRESENT',
        attendance,
        student: {
          _id: student._id,
          name: student.name,
          rollNumber: student.rollNumber,
          department: student.department,
          semester: student.semester,
          photograph: student.photograph,
        },
        confidence,
        distance: Number(distance.toFixed(4)),
      });
    } catch (createError) {
      if (createError.code === 11000) {
        const dup = await Attendance.findOne({ studentId: student._id, date: today });
        return res.status(200).json({
          alreadyMarked: true,
          message: 'Attendance Already Marked',
          attendance: dup,
          student: {
            _id: student._id,
            name: student.name,
            rollNumber: student.rollNumber,
            department: student.department,
            semester: student.semester,
            photograph: student.photograph,
          },
          confidence,
          distance: Number(distance.toFixed(4)),
        });
      }
      throw createError;
    }
  } catch (error) {
    return next(error);
  }
};

export const getAttendance = async (req, res, next) => {
  try {
    const { date, search, status } = req.query;
    const records = await getAttendanceWithAbsentees({ date, search, status });

    const presentCount = records.filter((r) => r.status === 'PRESENT').length;
    const absentCount = records.filter((r) => r.status === 'ABSENT').length;
    const totalCount = records.length;
    const percentage = totalCount > 0 ? Math.round((presentCount / totalCount) * 100) : 0;

    return res.json({
      records,
      summary: {
        total: totalCount,
        present: presentCount,
        absent: absentCount,
        percentage,
      },
    });
  } catch (error) {
    return next(error);
  }
};

export const getTodayAttendance = async (req, res, next) => {
  try {
    const today = formatDateString(new Date());
    const { search, status } = req.query;
    const records = await getAttendanceWithAbsentees({ date: today, search, status });

    const presentCount = records.filter((r) => r.status === 'PRESENT').length;
    const absentCount = records.filter((r) => r.status === 'ABSENT').length;
    const totalCount = records.length;
    const percentage = totalCount > 0 ? Math.round((presentCount / totalCount) * 100) : 0;

    return res.json({
      date: today,
      records,
      summary: {
        total: totalCount,
        present: presentCount,
        absent: absentCount,
        percentage,
      },
    });
  } catch (error) {
    return next(error);
  }
};

export const getStudentAttendance = async (req, res, next) => {
  try {
    const { studentId } = req.params;
    const student = await Student.findById(studentId).lean();
    if (!student) {
      return res.status(404).json({ message: 'Student not found' });
    }

    const [studentRecords, allDistinctDates] = await Promise.all([
      Attendance.find({ studentId }).sort({ date: -1 }).lean(),
      Attendance.distinct('date'),
    ]);

    const enrolledDate = formatDateString(new Date(student.createdAt));
    const recordMap = new Map(studentRecords.map((rec) => [rec.date, rec]));

    // Class dates: all session dates since student enrolled (plus any date where student has a record)
    const relevantDates = Array.from(
      new Set([
        ...allDistinctDates.filter((d) => d >= enrolledDate),
        ...studentRecords.map((r) => r.date),
      ])
    ).sort((a, b) => b.localeCompare(a));

    const history = relevantDates.map((date) => {
      const existing = recordMap.get(date);
      if (existing) {
        return {
          _id: existing._id,
          date: existing.date,
          time: existing.time,
          status: existing.status,
          recognitionConfidence: existing.recognitionConfidence,
          createdAt: existing.createdAt,
        };
      }
      return {
        _id: `absent-${studentId}-${date}`,
        date,
        time: '—',
        status: 'ABSENT',
        recognitionConfidence: 0,
        createdAt: null,
      };
    });

    const totalClasses = history.length;
    const presentDays = history.filter((h) => h.status === 'PRESENT').length;
    const absentDays = totalClasses - presentDays;
    const attendancePercentage =
      totalClasses > 0 ? Math.round((presentDays / totalClasses) * 100) : 0;

    return res.json({
      student: {
        _id: student._id,
        name: student.name,
        rollNumber: student.rollNumber,
        email: student.email,
        department: student.department,
        semester: student.semester,
        photograph: student.photograph || '',
        hasFaceRegistered:
          Array.isArray(student.faceDescriptor) && student.faceDescriptor.length === 128,
        faceRegisteredAt: student.faceRegisteredAt,
        createdAt: student.createdAt,
      },
      stats: {
        totalClasses,
        presentDays,
        absentDays,
        attendancePercentage,
      },
      history,
    });
  } catch (error) {
    return next(error);
  }
};

export const getAttendanceStats = async (_req, res, next) => {
  try {
    const today = formatDateString(new Date());

    const [students, todayPresentRecords, recentActivity, allRecords] = await Promise.all([
      Student.find().lean(),
      Attendance.find({ date: today, status: 'PRESENT' }).lean(),
      Attendance.find()
        .populate('studentId', 'name rollNumber department photograph')
        .sort({ createdAt: -1 })
        .limit(8)
        .lean(),
      Attendance.find({ status: 'PRESENT' }).lean(),
    ]);

    const totalStudents = students.length;
    const faceRegisteredStudents = students.filter(
      (s) => Array.isArray(s.faceDescriptor) && s.faceDescriptor.length === 128
    ).length;

    const presentToday = todayPresentRecords.length;
    const absentToday = Math.max(0, totalStudents - presentToday);
    const attendancePercentageToday =
      totalStudents > 0 ? Math.round((presentToday / totalStudents) * 100) : 0;

    // Build 7-day trend chart data ending today
    const dateCountMap = new Map();
    for (const rec of allRecords) {
      dateCountMap.set(rec.date, (dateCountMap.get(rec.date) || 0) + 1);
    }

    const dailyChartData = [];
    for (let offset = 6; offset >= 0; offset -= 1) {
      const d = new Date();
      d.setDate(d.getDate() - offset);
      const dateStr = formatDateString(d);
      const label = d.toLocaleDateString('en-US', { month: 'short', day: 'numeric' });
      const eligibleStudents = students.filter(
        (s) => formatDateString(new Date(s.createdAt)) <= dateStr
      ).length;
      const present = dateCountMap.get(dateStr) || 0;
      const absent = Math.max(0, eligibleStudents - present);
      const percentage =
        eligibleStudents > 0 ? Math.round((present / eligibleStudents) * 100) : 0;

      dailyChartData.push({
        date: dateStr,
        label,
        present,
        absent,
        percentage,
      });
    }

    // Overall attendance percentage across active class dates
    const activeDates = Array.from(dateCountMap.keys());
    let overallAttendancePercentage = attendancePercentageToday;
    if (activeDates.length > 0 && totalStudents > 0) {
      let totalExpected = 0;
      let totalPresent = 0;
      for (const dateStr of activeDates) {
        const eligible = students.filter(
          (s) => formatDateString(new Date(s.createdAt)) <= dateStr
        ).length;
        totalExpected += eligible;
        totalPresent += dateCountMap.get(dateStr) || 0;
      }
      overallAttendancePercentage =
        totalExpected > 0 ? Math.round((totalPresent / totalExpected) * 100) : 0;
    }

    // Department-wise today breakdown
    const todayPresentIds = new Set(todayPresentRecords.map((r) => String(r.studentId)));
    const deptMap = new Map();
    for (const s of students) {
      const dept = s.department || 'General';
      if (!deptMap.has(dept)) {
        deptMap.set(dept, { department: dept, total: 0, present: 0, absent: 0 });
      }
      const entry = deptMap.get(dept);
      entry.total += 1;
      if (todayPresentIds.has(String(s._id))) {
        entry.present += 1;
      } else {
        entry.absent += 1;
      }
    }

    const formattedRecent = recentActivity.map((item) => ({
      _id: item._id,
      studentId: item.studentId?._id || item.studentId,
      studentName: item.studentId?.name || item.studentName,
      rollNumber: item.studentId?.rollNumber || item.rollNumber,
      department: item.studentId?.department || '',
      photograph: item.studentId?.photograph || '',
      date: item.date,
      time: item.time,
      status: item.status,
      recognitionConfidence: item.recognitionConfidence,
      createdAt: item.createdAt,
    }));

    return res.json({
      today,
      stats: {
        totalStudents,
        faceRegisteredStudents,
        presentToday,
        absentToday,
        attendancePercentageToday,
        overallAttendancePercentage,
        totalSessions: activeDates.length,
      },
      recentActivity: formattedRecent,
      dailyChartData,
      departmentStats: Array.from(deptMap.values()),
    });
  } catch (error) {
    return next(error);
  }
};

export const exportAttendanceCsv = async (req, res, next) => {
  try {
    const { date, search, status } = req.query;
    const records = await getAttendanceWithAbsentees({ date, search, status });
    const csv = buildAttendanceCsv(records);
    const filenameDate = date || formatDateString(new Date());

    res.setHeader('Content-Type', 'text/csv; charset=utf-8');
    res.setHeader(
      'Content-Disposition',
      `attachment; filename="attendance-report-${filenameDate}.csv"`
    );
    return res.status(200).send(csv);
  } catch (error) {
    return next(error);
  }
};

