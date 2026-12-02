import { getOrCreateSettings } from '../services/attendanceService.js';

export const getSettings = async (_req, res, next) => {
  try {
    const settings = await getOrCreateSettings();
    return res.json({ settings });
  } catch (error) {
    return next(error);
  }
};

export const updateSettings = async (req, res, next) => {
  try {
    const settings = await getOrCreateSettings();
    const {
      institutionName,
      recognitionThreshold,
      cooldownSeconds,
      autoMarkEnabled,
      detectionIntervalMs,
    } = req.body;

    if (institutionName !== undefined) {
      settings.institutionName = String(institutionName).trim();
    }
    if (recognitionThreshold !== undefined) {
      const val = Number(recognitionThreshold);
      if (Number.isNaN(val) || val < 0.2 || val > 0.8) {
        return res
          .status(400)
          .json({ message: 'Recognition threshold must be between 0.2 and 0.8' });
      }
      settings.recognitionThreshold = val;
    }
    if (cooldownSeconds !== undefined) {
      const val = Number(cooldownSeconds);
      if (Number.isNaN(val) || val < 2 || val > 60) {
        return res.status(400).json({ message: 'Cooldown seconds must be between 2 and 60' });
      }
      settings.cooldownSeconds = val;
    }
    if (autoMarkEnabled !== undefined) {
      settings.autoMarkEnabled = Boolean(autoMarkEnabled);
    }
    if (detectionIntervalMs !== undefined) {
      const val = Number(detectionIntervalMs);
      if (Number.isNaN(val) || val < 200 || val > 3000) {
        return res
          .status(400)
          .json({ message: 'Detection interval must be between 200 and 3000 ms' });
      }
      settings.detectionIntervalMs = val;
    }

    await settings.save();
    return res.json({ message: 'Settings updated successfully', settings });
  } catch (error) {
    return next(error);
  }
};

