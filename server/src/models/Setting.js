import mongoose from 'mongoose';
import config from '../config/env.js';

const settingSchema = new mongoose.Schema(
  {
    key: {
      type: String,
      default: 'global',
      unique: true,
    },
    institutionName: {
      type: String,
      default: 'Department of Computer Science',
      trim: true,
    },
    recognitionThreshold: {
      type: Number,
      min: 0.2,
      max: 0.8,
      default: config.faceMatchThreshold || 0.5,
    },
    cooldownSeconds: {
      type: Number,
      min: 2,
      max: 60,
      default: 5,
    },
    autoMarkEnabled: {
      type: Boolean,
      default: true,
    },
    detectionIntervalMs: {
      type: Number,
      min: 200,
      max: 3000,
      default: 500,
    },
  },
  {
    timestamps: true,
  }
);

const Setting = mongoose.model('Setting', settingSchema);

export default Setting;

