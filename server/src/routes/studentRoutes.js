import express from 'express';
import {
  createStudent,
  getStudents,
  getStudentById,
  updateStudent,
  deleteStudent,
} from '../controllers/studentController.js';
import { protect } from '../middleware/authMiddleware.js';
import { uploadStudentPhoto } from '../middleware/uploadMiddleware.js';

const router = express.Router();

router.use(protect);

router
  .route('/')
  .post(uploadStudentPhoto.single('photographFile'), createStudent)
  .get(getStudents);

router
  .route('/:id')
  .get(getStudentById)
  .put(uploadStudentPhoto.single('photographFile'), updateStudent)
  .delete(deleteStudent);

export default router;

