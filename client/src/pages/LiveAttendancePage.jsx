import { useCallback, useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  Camera,
  VideoOff,
  RefreshCw,
  CheckCircle2,
  AlertTriangle,
  XCircle,
  ScanFace,
  Loader2,
  ShieldAlert,
  Clock,
  Info,
  Users,
} from 'lucide-react';
import { toast } from 'sonner';
import { attendanceApi, faceApi, resolvePhotoUrl } from '@/services/api';
import {
  loadFaceModels,
  detectAllFacesWithDescriptors,
  buildFaceMatcher,
  drawDetectionBox,
} from '@/services/faceRecognition';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { Avatar, AvatarFallback, AvatarImage } from '@/components/ui/avatar';

export default function LiveAttendancePage() {
  const [modelsReady, setModelsReady] = useState(false);
  const [loadingData, setLoadingData] = useState(true);
  const [registeredStudents, setRegisteredStudents] = useState([]);
  const [settings, setSettings] = useState({
    recognitionThreshold: 0.5,
    cooldownSeconds: 5,
    autoMarkEnabled: true,
    detectionIntervalMs: 500,
  });

  const [cameraActive, setCameraActive] = useState(false);
  const [cameraError, setCameraError] = useState('');
  const [todayPresent, setTodayPresent] = useState([]);

  // Recognition banner state: 'idle' | 'scanning' | 'marked' | 'already' | 'unknown' | 'multiple'
  const [recognitionState, setRecognitionState] = useState({
    type: 'idle',
    title: 'Camera Idle',
    message: 'Click "Start Live Attendance" to begin real-time facial recognition.',
    student: null,
    timestamp: '',
    confidence: null,
  });

  const videoRef = useRef(null);
  const canvasRef = useRef(null);
  const streamRef = useRef(null);
  const loopTimerRef = useRef(null);
  const matcherRef = useRef(null);
  const studentMapRef = useRef(new Map());
  const settingsRef = useRef(settings);
  const cooldownRef = useRef(new Map());
  const markingInFlightRef = useRef(false);

  useEffect(() => {
    settingsRef.current = settings;
  }, [settings]);

  const loadDescriptorsAndToday = useCallback(async () => {
    try {
      setLoadingData(true);
      const [descRes, todayRes] = await Promise.all([
        faceApi.getDescriptors(),
        attendanceApi.getToday({ status: 'PRESENT' }),
        loadFaceModels(),
      ]);

      const list = descRes.data.descriptors || [];
      const fetchedSettings = descRes.data.settings || {
        recognitionThreshold: descRes.data.threshold || 0.5,
        cooldownSeconds: 5,
        autoMarkEnabled: true,
        detectionIntervalMs: 500,
      };

      setRegisteredStudents(list);
      setSettings(fetchedSettings);
      settingsRef.current = fetchedSettings;

      const map = new Map();
      list.forEach((s) => map.set(String(s._id), s));
      studentMapRef.current = map;

      matcherRef.current = buildFaceMatcher(list, fetchedSettings.recognitionThreshold);
      setTodayPresent(todayRes.data.records || []);
      setModelsReady(true);
    } catch (err) {
      toast.error(err.response?.data?.message || 'Failed to initialize AI attendance scanner');
    } finally {
      setLoadingData(false);
    }
  }, []);

  useEffect(() => {
    loadDescriptorsAndToday();
  }, [loadDescriptorsAndToday]);

  const stopCamera = useCallback(() => {
    if (loopTimerRef.current) {
      clearTimeout(loopTimerRef.current);
      loopTimerRef.current = null;
    }
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((track) => track.stop());
      streamRef.current = null;
    }
    if (videoRef.current) {
      videoRef.current.srcObject = null;
    }
    setCameraActive(false);
    setRecognitionState({
      type: 'idle',
      title: 'Camera Stopped',
      message: 'Click "Start Live Attendance" to resume scanning.',
      student: null,
      timestamp: '',
      confidence: null,
    });
  }, []);

  useEffect(() => {
    return () => {
      stopCamera();
    };
  }, [stopCamera]);

  const submitAttendance = async (studentId, descriptorArray, matchedStudent) => {
    const cooldownMs = (settingsRef.current.cooldownSeconds || 5) * 1000;
    const lastAttempt = cooldownRef.current.get(studentId) || 0;
    const now = Date.now();

    if (now - lastAttempt < cooldownMs || markingInFlightRef.current) {
      return;
    }

    markingInFlightRef.current = true;
    cooldownRef.current.set(studentId, now);

    try {
      const { data } = await attendanceApi.mark({
        studentId,
        descriptor: descriptorArray,
      });

      const pct = Math.round((data.confidence || 0) * 100);

      if (data.alreadyMarked) {
        setRecognitionState({
          type: 'already',
          title: 'Attendance Already Marked',
          message: `${data.student.name} (${data.student.rollNumber}) was already marked PRESENT today at ${data.attendance?.time}.`,
          student: data.student,
          timestamp: `${data.attendance?.date} • ${data.attendance?.time}`,
          confidence: pct,
        });
      } else {
        setRecognitionState({
          type: 'marked',
          title: 'Attendance Marked PRESENT',
          message: `${data.student.name} (${data.student.rollNumber}) verified and marked PRESENT.`,
          student: data.student,
          timestamp: `${data.attendance?.date} • ${data.attendance?.time}`,
          confidence: pct,
        });
        toast.success(`Marked PRESENT: ${data.student.name} (${data.student.rollNumber})`);

        // Update live feed
        setTodayPresent((prev) => {
          const exists = prev.some((r) => String(r.studentId) === String(data.student._id));
          if (exists) return prev;
          return [
            {
              _id: data.attendance._id,
              studentId: data.student._id,
              studentName: data.student.name,
              rollNumber: data.student.rollNumber,
              department: data.student.department,
              photograph: data.student.photograph,
              date: data.attendance.date,
              time: data.attendance.time,
              status: 'PRESENT',
              recognitionConfidence: data.attendance.recognitionConfidence,
            },
            ...prev,
          ];
        });
      }
    } catch (err) {
      if (err.response?.status === 422) {
        setRecognitionState({
          type: 'unknown',
          title: 'Verification Confidence Too Low',
          message: `Server rejected match for ${matchedStudent.name} because similarity was below the configured threshold.`,
          student: null,
          timestamp: '',
          confidence: null,
        });
      } else {
        toast.error(err.response?.data?.message || 'Error recording attendance');
      }
    } finally {
      markingInFlightRef.current = false;
    }
  };

  const processFrame = async () => {
    const video = videoRef.current;
    const canvas = canvasRef.current;

    if (!streamRef.current || !video || !canvas || video.readyState < 2) {
      if (streamRef.current) {
        loopTimerRef.current = setTimeout(
          processFrame,
          settingsRef.current.detectionIntervalMs || 500
        );
      }
      return;
    }

    try {
      canvas.width = video.videoWidth;
      canvas.height = video.videoHeight;
      const ctx = canvas.getContext('2d');
      ctx.clearRect(0, 0, canvas.width, canvas.height);

      const detections = await detectAllFacesWithDescriptors(video, { useTiny: true });

      if (detections.length === 0) {
        setRecognitionState((prev) =>
          prev.type === 'marked' || prev.type === 'already'
            ? prev
            : {
                type: 'scanning',
                title: 'Scanning for Student Face...',
                message: 'Position one student face clearly in front of the webcam.',
                student: null,
                timestamp: '',
                confidence: null,
              }
        );
      } else if (detections.length > 1) {
        // Strict rule: Do not mark attendance when multiple faces are detected
        detections.forEach((d) => {
          drawDetectionBox(ctx, d.detection.box, {
            label: 'Multiple Faces Detected',
            color: '#f59e0b',
          });
        });

        setRecognitionState({
          type: 'multiple',
          title: `Multiple Faces Detected (${detections.length})`,
          message:
            'Attendance paused. Exactly ONE clearly detected face is required to mark attendance.',
          student: null,
          timestamp: '',
          confidence: null,
        });
      } else {
        const single = detections[0];
        const matcher = matcherRef.current;

        if (!matcher) {
          drawDetectionBox(ctx, single.detection.box, {
            label: 'Unknown Person',
            subLabel: 'No registered faces in DB',
            color: '#ef4444',
          });
          setRecognitionState({
            type: 'unknown',
            title: 'Unknown Person',
            message: 'No student faces are registered yet. Register a student face first.',
            student: null,
            timestamp: '',
            confidence: null,
          });
        } else {
          const bestMatch = matcher.findBestMatch(single.descriptor);

          if (bestMatch.label === 'unknown') {
            drawDetectionBox(ctx, single.detection.box, {
              label: 'Unknown Person',
              subLabel: 'Not registered',
              color: '#ef4444',
            });
            setRecognitionState({
              type: 'unknown',
              title: 'Unknown Person Detected',
              message:
                'Face does not match any registered student within the recognition threshold.',
              student: null,
              timestamp: '',
              confidence: null,
            });
          } else {
            const matchedStudent = studentMapRef.current.get(bestMatch.label);
            const confidencePct = Math.max(
              0,
              Math.min(100, Math.round((1 - bestMatch.distance) * 100))
            );

            if (matchedStudent) {
              drawDetectionBox(ctx, single.detection.box, {
                label: matchedStudent.name,
                subLabel: `${matchedStudent.rollNumber} • ${confidencePct}% match`,
                color: '#10b981',
              });

              if (settingsRef.current.autoMarkEnabled) {
                await submitAttendance(
                  matchedStudent._id,
                  Array.from(single.descriptor),
                  matchedStudent
                );
              }
            }
          }
        }
      }
    } catch {
      // Ignore transient frame errors
    }

    if (streamRef.current) {
      loopTimerRef.current = setTimeout(
        processFrame,
        settingsRef.current.detectionIntervalMs || 500
      );
    }
  };

  const startCamera = async () => {
    setCameraError('');
    try {
      await loadFaceModels();
      const stream = await navigator.mediaDevices.getUserMedia({
        video: { facingMode: 'user', width: { ideal: 1280 }, height: { ideal: 720 } },
        audio: false,
      });
      streamRef.current = stream;
      if (videoRef.current) {
        videoRef.current.srcObject = stream;
        await videoRef.current.play();
      }
      setCameraActive(true);
      setRecognitionState({
        type: 'scanning',
        title: 'Scanner Active',
        message: 'Looking for a registered student face...',
        student: null,
        timestamp: '',
        confidence: null,
      });
      loopTimerRef.current = setTimeout(processFrame, 400);
    } catch (err) {
      const msg =
        err.name === 'NotAllowedError'
          ? 'Webcam permission was denied. Allow camera access in browser settings.'
          : 'Could not start webcam. Make sure your camera is connected and not used by another app.';
      setCameraError(msg);
      toast.error(msg);
    }
  };

  const bannerStyles = {
    idle: 'border-slate-200 bg-slate-50 text-slate-700',
    scanning: 'border-indigo-200 bg-indigo-50/70 text-indigo-800',
    marked: 'border-emerald-300 bg-emerald-50 text-emerald-900',
    already: 'border-blue-200 bg-blue-50 text-blue-900',
    unknown: 'border-red-200 bg-red-50 text-red-900',
    multiple: 'border-amber-300 bg-amber-50 text-amber-900',
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
        <div>
          <h2 className="text-2xl font-bold tracking-tight text-slate-900">
            Live AI Attendance Scanner
          </h2>
          <p className="text-sm text-slate-500">
            Real-time webcam face detection and automated attendance verification.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <Badge variant="outline" className="px-3 py-1 bg-white">
            <Users className="h-3.5 w-3.5 text-indigo-600" />
            {registeredStudents.length} Faces Loaded
          </Badge>
          <Badge variant="outline" className="px-3 py-1 bg-white">
            Threshold: {settings.recognitionThreshold}
          </Badge>
          <Button
            variant="outline"
            size="sm"
            onClick={loadDescriptorsAndToday}
            disabled={loadingData}
          >
            <RefreshCw className={`h-4 w-4 ${loadingData ? 'animate-spin' : ''}`} />
            Sync Database
          </Button>
        </div>
      </div>

      <div className="grid gap-6 lg:grid-cols-3">
        {/* Camera Feed Column */}
        <div className="space-y-4 lg:col-span-2">
          <Card className="overflow-hidden">
            <CardContent className="p-4 space-y-4">
              <div className="relative overflow-hidden rounded-xl border border-slate-200 bg-slate-950 min-h-[380px] flex items-center justify-center">
                <video
                  ref={videoRef}
                  muted
                  playsInline
                  className={cameraActive ? 'w-full h-auto block' : 'hidden'}
                />
                <canvas
                  ref={canvasRef}
                  className={
                    cameraActive
                      ? 'absolute inset-0 h-full w-full pointer-events-none'
                      : 'hidden'
                  }
                />

                {cameraActive && (
                  <div className="absolute left-3 top-3 flex items-center gap-2 rounded-full bg-slate-900/75 px-3 py-1 text-xs font-medium text-white backdrop-blur-sm">
                    <span className="h-2 w-2 animate-pulse rounded-full bg-emerald-400" />
                    LIVE AI RECOGNITION
                  </div>
                )}

                {!cameraActive && (
                  <div className="flex flex-col items-center justify-center p-8 text-center">
                    <div className="mb-4 flex h-16 w-16 items-center justify-center rounded-2xl bg-indigo-600/20 text-indigo-400">
                      <ScanFace className="h-9 w-9" />
                    </div>
                    <h3 className="text-lg font-semibold text-white">
                      {loadingData ? 'Loading Face Recognition Models...' : 'Camera Ready'}
                    </h3>
                    <p className="mt-1 max-w-md text-sm text-slate-400">
                      {cameraError ||
                        'Start the webcam to detect student faces in real time and automatically mark attendance.'}
                    </p>
                    <Button
                      onClick={startCamera}
                      disabled={loadingData || !modelsReady}
                      className="mt-5"
                      size="lg"
                    >
                      {loadingData ? (
                        <Loader2 className="h-4 w-4 animate-spin" />
                      ) : (
                        <Camera className="h-4 w-4" />
                      )}
                      Start Live Attendance
                    </Button>
                  </div>
                )}
              </div>

              {/* Status Banner */}
              <div
                className={`rounded-xl border p-4 transition-colors ${
                  bannerStyles[recognitionState.type] || bannerStyles.idle
                }`}
              >
                <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                  <div className="flex items-start gap-3">
                    {recognitionState.type === 'marked' && (
                      <CheckCircle2 className="h-6 w-6 shrink-0 text-emerald-600 mt-0.5" />
                    )}
                    {recognitionState.type === 'already' && (
                      <Info className="h-6 w-6 shrink-0 text-blue-600 mt-0.5" />
                    )}
                    {recognitionState.type === 'unknown' && (
                      <XCircle className="h-6 w-6 shrink-0 text-red-600 mt-0.5" />
                    )}
                    {recognitionState.type === 'multiple' && (
                      <ShieldAlert className="h-6 w-6 shrink-0 text-amber-600 mt-0.5" />
                    )}
                    {(recognitionState.type === 'scanning' ||
                      recognitionState.type === 'idle') && (
                      <ScanFace className="h-6 w-6 shrink-0 text-indigo-600 mt-0.5" />
                    )}

                    <div>
                      <p className="font-semibold">{recognitionState.title}</p>
                      <p className="text-sm opacity-90">{recognitionState.message}</p>
                      {recognitionState.timestamp && (
                        <p className="mt-1 inline-flex items-center gap-1.5 text-xs font-medium opacity-80">
                          <Clock className="h-3.5 w-3.5" />
                          Timestamp: {recognitionState.timestamp}
                        </p>
                      )}
                    </div>
                  </div>

                  {recognitionState.student && (
                    <div className="flex items-center gap-3 rounded-lg bg-white/80 px-3 py-2 border border-black/5">
                      <Avatar className="h-10 w-10">
                        <AvatarImage
                          src={resolvePhotoUrl(recognitionState.student.photograph)}
                        />
                        <AvatarFallback>
                          {recognitionState.student.name.slice(0, 2).toUpperCase()}
                        </AvatarFallback>
                      </Avatar>
                      <div>
                        <p className="text-sm font-bold text-slate-900">
                          {recognitionState.student.name}
                        </p>
                        <p className="text-xs font-mono text-slate-600">
                          {recognitionState.student.rollNumber} •{' '}
                          {recognitionState.confidence}% match
                        </p>
                      </div>
                    </div>
                  )}
                </div>
              </div>

              <div className="flex items-center justify-between pt-1">
                {cameraActive ? (
                  <Button variant="destructive" onClick={stopCamera}>
                    <VideoOff className="h-4 w-4" />
                    Stop Camera
                  </Button>
                ) : (
                  <Button onClick={startCamera} disabled={loadingData || !modelsReady}>
                    <Camera className="h-4 w-4" />
                    Start Camera
                  </Button>
                )}

                {registeredStudents.length === 0 && !loadingData && (
                  <Link
                    to="/face-registration"
                    className="inline-flex items-center gap-1.5 text-sm font-medium text-amber-700 hover:underline"
                  >
                    <AlertTriangle className="h-4 w-4" />
                    Register student faces first
                  </Link>
                )}
              </div>
            </CardContent>
          </Card>
        </div>

        {/* Today's Live Marked Feed */}
        <Card className="h-fit">
          <CardHeader className="pb-3">
            <div className="flex items-center justify-between">
              <div>
                <CardTitle>Present Today</CardTitle>
                <CardDescription>Live verified attendance log</CardDescription>
              </div>
              <Badge variant="success" className="text-sm px-2.5 py-0.5">
                {todayPresent.length}
              </Badge>
            </div>
          </CardHeader>
          <CardContent>
            {todayPresent.length === 0 ? (
              <div className="rounded-xl border border-dashed border-slate-200 py-10 text-center px-4">
                <ScanFace className="mx-auto h-9 w-9 text-slate-300 mb-2" />
                <p className="text-sm font-medium text-slate-600">No students marked yet today</p>
                <p className="text-xs text-slate-400 mt-1">
                  Recognized students will appear here automatically.
                </p>
              </div>
            ) : (
              <div className="space-y-2.5 max-h-[460px] overflow-y-auto pr-1">
                {todayPresent.map((item) => (
                  <Link
                    key={item._id}
                    to={`/students/${item.studentId}`}
                    className="flex items-center justify-between rounded-lg border border-slate-100 bg-slate-50/50 p-2.5 transition-colors hover:bg-indigo-50/40"
                  >
                    <div className="flex items-center gap-2.5 min-w-0">
                      <Avatar className="h-9 w-9">
                        <AvatarImage src={resolvePhotoUrl(item.photograph)} />
                        <AvatarFallback>
                          {(item.studentName || 'ST').slice(0, 2).toUpperCase()}
                        </AvatarFallback>
                      </Avatar>
                      <div className="min-w-0">
                        <p className="truncate text-sm font-semibold text-slate-900">
                          {item.studentName}
                        </p>
                        <p className="truncate text-xs text-slate-500">
                          {item.rollNumber} • {item.time}
                        </p>
                      </div>
                    </div>
                    <Badge variant="success" className="shrink-0">
                      PRESENT
                    </Badge>
                  </Link>
                ))}
              </div>
            )}
          </CardContent>
        </Card>
      </div>
    </div>
  );
}

