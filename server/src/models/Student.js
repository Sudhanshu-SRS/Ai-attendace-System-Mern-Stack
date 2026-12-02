import mongoose from 'mongoose';

const studentSchema = new mongoose.Schema(
  {
    name: {
      type: String,
      required: [true, 'Student name is required'],
      trim: true,
    },
    rollNumber: {
      type: String,
      required: [true, 'Roll number is required'],
      unique: true,
      uppercase: true,
      trim: true,
    },
    email: {
      type: String,
      required: [true, 'Student email is required'],
      unique: true,
      lowercase: true,
      trim: true,
    },
    department: {
      type: String,
      required: [true, 'Department is required'],
      trim: true,
    },
    semester: {
      type: String,
      required: [true, 'Semester is required'],
      trim: true,
    },
    photograph: {
      type: String,
      default: '',
    },
    faceDescriptor: {
      type: [Number],
      default: [],
      validate: {
        validator: (arr) => arr.length === 0 || arr.length === 128,
        message: 'Face descriptor must be empty or a 128-element vector',
      },
    },
    faceRegisteredAt: {
      type: Date,
      default: null,
    },
    createdAt: {
      type: Date,
      default: Date.now,
    },
  },
  {
    timestamps: false,
  }
);

studentSchema.virtual('hasFaceRegistered').get(function getHasFaceRegistered() {
  return Array.isArray(this.faceDescriptor) && this.faceDescriptor.length === 128;
});

studentSchema.set('toJSON', { virtuals: true });
studentSchema.set('toObject', { virtuals: true });

const Student = mongoose.model('Student', studentSchema);

export default Student;

