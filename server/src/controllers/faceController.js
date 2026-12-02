import Student from '../models/Student.js';
import { isValidDescriptor } from '../services/faceService.js';
import { getOrCreateSettings } from '../services/attendanceService.js';

export const registerFace = async (req, res, next) => {
  try {
    const { studentId, faceDescriptor, photograph } = req.body;

    if (!studentId) {
      return res.status(400).json({ message: 'studentId is required' });
    }

    if (!isValidDescriptor(faceDescriptor)) {
      return res.status(400).json({
        message: 'A valid 128-dimensional numeric faceDescriptor array is required',
      });
    }

    const student = await Student.findById(studentId);
    if (!student) {
      return res.status(404).json({ message: 'Student not found' });
    }

    student.faceDescriptor = faceDescriptor;
    student.faceRegisteredAt = new Date();
    if (photograph && typeof photograph === 'string') {
      student.photograph = photograph;
    }

    await student.save();

    return res.json({
      message: `Face data registered successfully for ${student.name}`,
      student: {
        _id: student._id,
        name: student.name,
        rollNumber: student.rollNumber,
        department: student.department,
        semester: student.semester,
        photograph: student.photograph,
        hasFaceRegistered: true,
        faceRegisteredAt: student.faceRegisteredAt,
      },
    });
  } catch (error) {
    return next(error);
  }
};

export const getFaceDescriptors = async (_req, res, next) => {
  try {
    const [students, settings] = await Promise.all([
      Student.find({ 'faceDescriptor.0': { $exists: true } })
        .select('name rollNumber department semester photograph faceDescriptor faceRegisteredAt')
        .lean(),
      getOrCreateSettings(),
    ]);

    const validDescriptors = students.filter(
      (s) => Array.isArray(s.faceDescriptor) && s.faceDescriptor.length === 128
    );

    return res.json({
      descriptors: validDescriptors,
      threshold: settings.recognitionThreshold,
      settings: {
        recognitionThreshold: settings.recognitionThreshold,
        cooldownSeconds: settings.cooldownSeconds,
        autoMarkEnabled: settings.autoMarkEnabled,
        detectionIntervalMs: settings.detectionIntervalMs,
      },
    });
  } catch (error) {
    return next(error);
  }
};

