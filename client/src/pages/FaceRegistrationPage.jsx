import { useEffect, useRef, useState } from 'react';
import { useSearchParams, useNavigate } from 'react-router-dom';
import {
  Camera,
  Upload,
  ScanFace,
  CheckCircle2,
  AlertTriangle,
  Loader2,
  RefreshCw,
  VideoOff,
  Sparkles,
  UserCheck,
} from 'lucide-react';
import { toast } from 'sonner';
import { studentApi, faceApi, resolvePhotoUrl } from '@/services/api';
import {
  loadFaceModels,
  detectAllFacesWithDescriptors,
  extractSingleFaceDescriptor,
  captureFrameAsDataUrl,
  drawDetectionBox,
} from '@/services/faceRecognition';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { Avatar, AvatarFallback, AvatarImage } from '@/components/ui/avatar';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';

export default function FaceRegistrationPage() {
  const [searchParams] = useSearchParams();
  const navigate = useNavigate();
  const preselectedId = searchParams.get('studentId') || '';

  const [students, setStudents] = useState([]);
  const [selectedStudentId, setSelectedStudentId] = useState(preselectedId);
  const [loadingStudents, setLoadingStudents] = useState(true);
  const [modelsReady, setModelsReady] = useState(false);
  const [activeTab, setActiveTab] = useState('webcam');

  const [cameraActive, setCameraActive] = useState(false);
  const [cameraError, setCameraError] = useState('');
  const [faceStatus, setFaceStatus] = useState({
    count: 0,
    message: 'Start webcam to align student face',
  });
  const [registering, setRegistering] = useState(false);

  const [uploadedPreview, setUploadedPreview] = useState('');
  const uploadImgRef = useRef(null);
  const videoRef = useRef(null);
  const canvasRef = useRef(null);
  const streamRef = useRef(null);
  const loopTimerRef = useRef(null);

  const selectedStudent = students.find((s) => s._id === selectedStudentId) || null;

  useEffect(() => {
    const init = async () => {
      try {
        const [studentsRes] = await Promise.all([studentApi.getAll(), loadFaceModels()]);
        const list = studentsRes.data.students || [];
        setStudents(list);
        setModelsReady(true);

        if (preselectedId && list.some((s) => s._id === preselectedId)) {
          setSelectedStudentId(preselectedId);
        } else if (!selectedStudentId && list.length > 0) {
          const unregistered = list.find((s) => !s.hasFaceRegistered);
          setSelectedStudentId((unregistered || list[0])._id);
        }
      } catch (err) {
        toast.error(err.response?.data?.message || 'Failed to load AI models or students');
      } finally {
        setLoadingStudents(false);
      }
    };
    init();
  }, [preselectedId]);

  const stopCamera = () => {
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
    setFaceStatus({ count: 0, message: 'Camera stopped' });
  };

  useEffect(() => {
    return () => {
      stopCamera();
    };
  }, []);

  const runPreviewDetection = async () => {
    const video = videoRef.current;
    const canvas = canvasRef.current;
    if (!video || !canvas || !streamRef.current || video.readyState < 2) {
      if (streamRef.current) {
        loopTimerRef.current = setTimeout(runPreviewDetection, 350);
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
        setFaceStatus({ count: 0, message: 'No face detected. Look directly at the camera.' });
      } else if (detections.length > 1) {
        setFaceStatus({
          count: detections.length,
          message: `Multiple faces detected (${detections.length}). Only one student should be in frame.`,
        });
        detections.forEach((d) => {
          drawDetectionBox(ctx, d.detection.box, {
            label: 'Multiple Faces',
            color: '#f59e0b',
          });
        });
      } else {
        setFaceStatus({
          count: 1,
          message: '1 clear face detected — ready to capture!',
        });
        drawDetectionBox(ctx, detections[0].detection.box, {
          label: selectedStudent ? selectedStudent.name : 'Face Ready',
          color: '#10b981',
        });
      }
    } catch {
      // Ignore transient frame errors
    }

    if (streamRef.current) {
      loopTimerRef.current = setTimeout(runPreviewDetection, 350);
    }
  };

  const startCamera = async () => {
    setCameraError('');
    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        video: { facingMode: 'user', width: { ideal: 960 }, height: { ideal: 720 } },
        audio: false,
      });
      streamRef.current = stream;
      if (videoRef.current) {
        videoRef.current.srcObject = stream;
        await videoRef.current.play();
      }
      setCameraActive(true);
      setFaceStatus({ count: 0, message: 'Align student face in front of camera...' });
      loopTimerRef.current = setTimeout(runPreviewDetection, 300);
    } catch (err) {
      const msg =
        err.name === 'NotAllowedError'
          ? 'Camera permission denied. Please allow webcam access in your browser.'
          : 'Unable to access webcam. Ensure a camera is connected and not in use.';
      setCameraError(msg);
      toast.error(msg);
    }
  };

  const handleTabChange = (tab) => {
    setActiveTab(tab);
    if (tab !== 'webcam') {
      stopCamera();
    }
  };

  const handleCaptureFromWebcam = async () => {
    if (!selectedStudentId) {
      toast.error('Please select a student first');
      return;
    }
    if (!videoRef.current || !cameraActive) {
      toast.error('Please start the webcam first');
      return;
    }

    setRegistering(true);
    try {
      const result = await extractSingleFaceDescriptor(videoRef.current, { useTiny: false });
      if (result.status === 'none') {
        toast.error('No face detected clearly. Please face the camera in good lighting.');
        return;
      }
      if (result.status === 'multiple') {
        toast.error(
          `Detected ${result.count} faces. Please ensure only ONE person is in front of the camera.`
        );
        return;
      }

      const snapshotDataUrl = captureFrameAsDataUrl(videoRef.current, 480);

      const { data } = await faceApi.register({
        studentId: selectedStudentId,
        faceDescriptor: result.descriptor,
        photograph: selectedStudent?.photograph ? undefined : snapshotDataUrl,
      });

      setStudents((prev) =>
        prev.map((s) => (s._id === selectedStudentId ? { ...s, ...data.student } : s))
      );
      toast.success(data.message || 'Face registered successfully!');
    } catch (err) {
      toast.error(err.response?.data?.message || 'Failed to register face descriptor');
    } finally {
      setRegistering(false);
    }
  };

  const handleUploadImageChange = (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => setUploadedPreview(String(reader.result));
    reader.readAsDataURL(file);
  };

  const handleRegisterFromUpload = async () => {
    if (!selectedStudentId) {
      toast.error('Please select a student first');
      return;
    }
    if (!uploadImgRef.current || !uploadedPreview) {
      toast.error('Please upload a student photograph first');
      return;
    }

    setRegistering(true);
    try {
      const result = await extractSingleFaceDescriptor(uploadImgRef.current, { useTiny: false });
      if (result.status === 'none') {
        toast.error('No clear face detected in the uploaded image. Try a front-facing photo.');
        return;
      }
      if (result.status === 'multiple') {
        toast.error(
          `Detected ${result.count} faces in the photo. Upload a photo with only ONE student.`
        );
        return;
      }

      const { data } = await faceApi.register({
        studentId: selectedStudentId,
        faceDescriptor: result.descriptor,
        photograph: uploadedPreview,
      });

      setStudents((prev) =>
        prev.map((s) => (s._id === selectedStudentId ? { ...s, ...data.student } : s))
      );
      toast.success(data.message || 'Face registered from uploaded photo!');
    } catch (err) {
      toast.error(err.response?.data?.message || 'Failed to register face from photo');
    } finally {
      setRegistering(false);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
        <div>
          <h2 className="text-2xl font-bold tracking-tight text-slate-900">Face Registration</h2>
          <p className="text-sm text-slate-500">
            Extract 128-dimensional AI facial descriptors and store them securely in MongoDB.
          </p>
        </div>
        <div className="flex items-center gap-2">
          <Badge variant={modelsReady ? 'success' : 'secondary'} className="px-3 py-1">
            {modelsReady ? (
              <>
                <Sparkles className="h-3.5 w-3.5" />
                AI Models Loaded
              </>
            ) : (
              <>
                <Loader2 className="h-3.5 w-3.5 animate-spin" />
                Loading AI Models...
              </>
            )}
          </Badge>
          <Button variant="outline" onClick={() => navigate('/live-attendance')}>
            Go to Live Attendance
          </Button>
        </div>
      </div>

      <div className="grid gap-6 lg:grid-cols-3">
        {/* Left: Student Selection & Profile */}
        <Card className="lg:col-span-1">
          <CardHeader>
            <CardTitle>1. Select Student</CardTitle>
            <CardDescription>Choose a registered student to enroll their face</CardDescription>
          </CardHeader>
          <CardContent className="space-y-5">
            {loadingStudents ? (
              <div className="flex items-center justify-center py-8">
                <Loader2 className="h-6 w-6 animate-spin text-indigo-600" />
              </div>
            ) : students.length === 0 ? (
              <div className="rounded-lg border border-dashed border-slate-200 p-4 text-center">
                <p className="text-sm font-medium text-slate-700">No students found</p>
                <Button
                  size="sm"
                  className="mt-3"
                  onClick={() => navigate('/students/add')}
                >
                  Add Student First
                </Button>
              </div>
            ) : (
              <>
                <Select value={selectedStudentId} onValueChange={setSelectedStudentId}>
                  <SelectTrigger>
                    <SelectValue placeholder="Select a student..." />
                  </SelectTrigger>
                  <SelectContent>
                    {students.map((s) => (
                      <SelectItem key={s._id} value={s._id}>
                        {s.rollNumber} — {s.name} {s.hasFaceRegistered ? '✓' : ''}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>

                {selectedStudent && (
                  <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-4 space-y-4">
                    <div className="flex items-center gap-3">
                      <Avatar className="h-14 w-14 border border-slate-200">
                        <AvatarImage src={resolvePhotoUrl(selectedStudent.photograph)} />
                        <AvatarFallback>
                          {selectedStudent.name
                            .split(' ')
                            .map((n) => n[0])
                            .join('')
                            .slice(0, 2)
                            .toUpperCase()}
                        </AvatarFallback>
                      </Avatar>
                      <div className="min-w-0">
                        <p className="truncate font-semibold text-slate-900">
                          {selectedStudent.name}
                        </p>
                        <p className="font-mono text-xs text-slate-500">
                          {selectedStudent.rollNumber}
                        </p>
                      </div>
                    </div>

                    <div className="grid grid-cols-2 gap-2 text-xs">
                      <div className="rounded-lg bg-white p-2.5 border border-slate-100">
                        <span className="text-slate-400 block">Department</span>
                        <span className="font-medium text-slate-700">
                          {selectedStudent.department}
                        </span>
                      </div>
                      <div className="rounded-lg bg-white p-2.5 border border-slate-100">
                        <span className="text-slate-400 block">Semester</span>
                        <span className="font-medium text-slate-700">
                          {selectedStudent.semester}
                        </span>
                      </div>
                    </div>

                    <div className="flex items-center justify-between rounded-lg bg-white px-3 py-2.5 border border-slate-100">
                      <span className="text-xs font-medium text-slate-600">Face Data Status</span>
                      {selectedStudent.hasFaceRegistered ? (
                        <Badge variant="success">
                          <CheckCircle2 className="h-3 w-3" />
                          Registered
                        </Badge>
                      ) : (
                        <Badge variant="warning">Pending Enrollment</Badge>
                      )}
                    </div>
                  </div>
                )}
              </>
            )}

            <div className="rounded-xl bg-indigo-50/70 p-4 text-xs text-indigo-800 space-y-1.5">
              <p className="font-semibold flex items-center gap-1.5">
                <UserCheck className="h-4 w-4 text-indigo-600" />
                Registration Tips
              </p>
              <ul className="list-disc pl-4 space-y-1 text-indigo-700/90">
                <li>Ensure even front lighting without harsh shadows.</li>
                <li>Only one person should appear in the camera frame.</li>
                <li>Look straight into the webcam with a neutral expression.</li>
              </ul>
            </div>
          </CardContent>
        </Card>

        {/* Right: Capture / Upload */}
        <Card className="lg:col-span-2">
          <CardHeader>
            <CardTitle>2. Capture Facial Biometrics</CardTitle>
            <CardDescription>
              Use live webcam capture or upload a clear front-facing photograph
            </CardDescription>
          </CardHeader>
          <CardContent>
            <Tabs value={activeTab} onValueChange={handleTabChange}>
              <TabsList className="grid w-full grid-cols-2 max-w-md">
                <TabsTrigger value="webcam">
                  <Camera className="h-4 w-4 mr-2" />
                  Webcam Capture
                </TabsTrigger>
                <TabsTrigger value="upload">
                  <Upload className="h-4 w-4 mr-2" />
                  Upload Photo
                </TabsTrigger>
              </TabsList>

              <TabsContent value="webcam" className="space-y-4">
                <div className="relative overflow-hidden rounded-xl border border-slate-200 bg-slate-900 min-h-[340px] flex items-center justify-center">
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

                  {!cameraActive && (
                    <div className="flex flex-col items-center justify-center p-8 text-center text-slate-300">
                      <VideoOff className="h-12 w-12 text-slate-500 mb-3" />
                      <p className="text-sm font-medium text-white">Webcam is currently off</p>
                      <p className="text-xs text-slate-400 mt-1 mb-4 max-w-sm">
                        {cameraError ||
                          'Click "Start Camera" to preview the live feed and align the student face.'}
                      </p>
                      <Button onClick={startCamera} disabled={!modelsReady}>
                        <Camera className="h-4 w-4" />
                        Start Camera
                      </Button>
                    </div>
                  )}
                </div>

                {cameraActive && (
                  <div
                    className={`flex items-center justify-between rounded-lg border px-4 py-2.5 text-sm ${
                      faceStatus.count === 1
                        ? 'border-emerald-200 bg-emerald-50 text-emerald-800'
                        : faceStatus.count > 1
                        ? 'border-amber-200 bg-amber-50 text-amber-800'
                        : 'border-slate-200 bg-slate-50 text-slate-700'
                    }`}
                  >
                    <span className="flex items-center gap-2 font-medium">
                      {faceStatus.count === 1 ? (
                        <CheckCircle2 className="h-4 w-4 text-emerald-600" />
                      ) : faceStatus.count > 1 ? (
                        <AlertTriangle className="h-4 w-4 text-amber-600" />
                      ) : (
                        <ScanFace className="h-4 w-4 text-slate-500" />
                      )}
                      {faceStatus.message}
                    </span>
                  </div>
                )}

                <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
                  <div className="flex gap-2">
                    {!cameraActive ? (
                      <Button variant="outline" onClick={startCamera} disabled={!modelsReady}>
                        <Camera className="h-4 w-4" />
                        Start Camera
                      </Button>
                    ) : (
                      <Button variant="outline" onClick={stopCamera}>
                        <VideoOff className="h-4 w-4" />
                        Stop Camera
                      </Button>
                    )}
                  </div>

                  <Button
                    onClick={handleCaptureFromWebcam}
                    disabled={
                      !cameraActive ||
                      !modelsReady ||
                      !selectedStudentId ||
                      registering ||
                      faceStatus.count !== 1
                    }
                  >
                    {registering ? (
                      <>
                        <Loader2 className="h-4 w-4 animate-spin" />
                        Extracting & Saving...
                      </>
                    ) : (
                      <>
                        <ScanFace className="h-4 w-4" />
                        Capture & Register Face
                      </>
                    )}
                  </Button>
                </div>
              </TabsContent>

              <TabsContent value="upload" className="space-y-4">
                <div className="rounded-xl border border-dashed border-slate-300 bg-slate-50 p-6 text-center">
                  {uploadedPreview ? (
                    <div className="space-y-4">
                      <img
                        ref={uploadImgRef}
                        src={uploadedPreview}
                        alt="Uploaded student face"
                        className="mx-auto max-h-80 rounded-lg border border-slate-200 object-contain"
                      />
                      <div className="flex justify-center gap-3">
                        <label
                          htmlFor="face-file-upload"
                          className="inline-flex cursor-pointer items-center gap-2 rounded-lg border border-slate-200 bg-white px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50"
                        >
                          <RefreshCw className="h-4 w-4" />
                          Choose Different Photo
                        </label>
                        <Button
                          onClick={handleRegisterFromUpload}
                          disabled={!modelsReady || !selectedStudentId || registering}
                        >
                          {registering ? (
                            <Loader2 className="h-4 w-4 animate-spin" />
                          ) : (
                            <ScanFace className="h-4 w-4" />
                          )}
                          Extract & Register Face
                        </Button>
                      </div>
                    </div>
                  ) : (
                    <div className="py-10 space-y-3">
                      <Upload className="mx-auto h-10 w-10 text-slate-400" />
                      <p className="text-sm font-medium text-slate-700">
                        Upload a clear front-facing photo of the student
                      </p>
                      <label
                        htmlFor="face-file-upload"
                        className="inline-flex cursor-pointer items-center gap-2 rounded-lg bg-indigo-600 px-4 py-2 text-sm font-medium text-white hover:bg-indigo-700"
                      >
                        Select Image File
                      </label>
                    </div>
                  )}
                  <input
                    id="face-file-upload"
                    type="file"
                    accept="image/jpeg,image/png,image/webp"
                    onChange={handleUploadImageChange}
                    className="hidden"
                  />
                </div>
              </TabsContent>
            </Tabs>
          </CardContent>
        </Card>
      </div>
    </div>
  );
}

