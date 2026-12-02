import * as faceapi from 'face-api.js';

const MODEL_URL = import.meta.env.VITE_FACE_MODEL_URL || '/models';

let modelsLoaded = false;
let modelsLoadingPromise = null;

export async function loadFaceModels() {
  if (modelsLoaded) return true;
  if (modelsLoadingPromise) return modelsLoadingPromise;

  modelsLoadingPromise = Promise.all([
    faceapi.nets.tinyFaceDetector.loadFromUri(MODEL_URL),
    faceapi.nets.ssdMobilenetv1.loadFromUri(MODEL_URL),
    faceapi.nets.faceLandmark68Net.loadFromUri(MODEL_URL),
    faceapi.nets.faceRecognitionNet.loadFromUri(MODEL_URL),
  ])
    .then(() => {
      modelsLoaded = true;
      return true;
    })
    .catch((err) => {
      modelsLoadingPromise = null;
      throw err;
    });

  return modelsLoadingPromise;
}

export async function detectAllFacesWithDescriptors(inputElement, { useTiny = true } = {}) {
  await loadFaceModels();

  const detectorOptions = useTiny
    ? new faceapi.TinyFaceDetectorOptions({ inputSize: 320, scoreThreshold: 0.5 })
    : new faceapi.SsdMobilenetv1Options({ minConfidence: 0.55 });

  return faceapi
    .detectAllFaces(inputElement, detectorOptions)
    .withFaceLandmarks()
    .withFaceDescriptors();
}

export async function extractSingleFaceDescriptor(inputElement, { useTiny = false } = {}) {
  const detections = await detectAllFacesWithDescriptors(inputElement, { useTiny });

  if (detections.length === 0) {
    return { status: 'none', count: 0, detection: null, descriptor: null };
  }

  if (detections.length > 1) {
    return { status: 'multiple', count: detections.length, detection: null, descriptor: null };
  }

  const single = detections[0];
  return {
    status: 'ok',
    count: 1,
    detection: single,
    descriptor: Array.from(single.descriptor),
  };
}

export function buildFaceMatcher(registeredStudents, threshold = 0.5) {
  const labeledDescriptors = registeredStudents
    .filter((s) => Array.isArray(s.faceDescriptor) && s.faceDescriptor.length === 128)
    .map(
      (s) =>
        new faceapi.LabeledFaceDescriptors(String(s._id), [
          new Float32Array(s.faceDescriptor),
        ])
    );

  if (labeledDescriptors.length === 0) {
    return null;
  }

  return new faceapi.FaceMatcher(labeledDescriptors, threshold);
}

export function captureFrameAsDataUrl(videoElement, maxWidth = 480) {
  const videoWidth = videoElement.videoWidth || 640;
  const videoHeight = videoElement.videoHeight || 480;
  const scale = Math.min(1, maxWidth / videoWidth);

  const canvas = document.createElement('canvas');
  canvas.width = Math.round(videoWidth * scale);
  canvas.height = Math.round(videoHeight * scale);

  const ctx = canvas.getContext('2d');
  ctx.drawImage(videoElement, 0, 0, canvas.width, canvas.height);
  return canvas.toDataURL('image/jpeg', 0.85);
}

export function drawDetectionBox(
  ctx,
  box,
  { label, color = '#4f46e5', subLabel = '' }
) {
  const { x, y, width, height } = box;

  ctx.save();
  ctx.strokeStyle = color;
  ctx.lineWidth = 3;
  ctx.strokeRect(x, y, width, height);

  // Corner accents for modern AI scanner look
  const corner = Math.min(18, width * 0.2, height * 0.2);
  ctx.lineWidth = 4;
  ctx.beginPath();
  // Top-left
  ctx.moveTo(x, y + corner);
  ctx.lineTo(x, y);
  ctx.lineTo(x + corner, y);
  // Top-right
  ctx.moveTo(x + width - corner, y);
  ctx.lineTo(x + width, y);
  ctx.lineTo(x + width, y + corner);
  // Bottom-right
  ctx.moveTo(x + width, y + height - corner);
  ctx.lineTo(x + width, y + height);
  ctx.lineTo(x + width - corner, y + height);
  // Bottom-left
  ctx.moveTo(x + corner, y + height);
  ctx.lineTo(x, y + height);
  ctx.lineTo(x, y + height - corner);
  ctx.stroke();

  if (label) {
    ctx.font = '600 13px Inter, sans-serif';
    const textWidth = ctx.measureText(label).width;
    const subWidth = subLabel ? ctx.measureText(subLabel).width : 0;
    const badgeWidth = Math.max(textWidth, subWidth) + 18;
    const badgeHeight = subLabel ? 42 : 26;
    const badgeY = Math.max(4, y - badgeHeight - 6);

    ctx.fillStyle = color;
    ctx.beginPath();
    ctx.roundRect(x, badgeY, badgeWidth, badgeHeight, 6);
    ctx.fill();

    ctx.fillStyle = '#ffffff';
    ctx.fillText(label, x + 9, badgeY + 17);
    if (subLabel) {
      ctx.font = '500 11px Inter, sans-serif';
      ctx.fillStyle = 'rgba(255,255,255,0.9)';
      ctx.fillText(subLabel, x + 9, badgeY + 34);
    }
  }

  ctx.restore();
}

