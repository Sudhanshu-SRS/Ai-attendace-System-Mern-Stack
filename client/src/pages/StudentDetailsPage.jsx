import { useEffect, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import {
  ArrowLeft,
  ScanFace,
  Mail,
  Building2,
  GraduationCap,
  CheckCircle2,
  XCircle,
  CalendarDays,
  Percent,
  Loader2,
} from 'lucide-react';
import { toast } from 'sonner';
import { attendanceApi, resolvePhotoUrl } from '@/services/api';
import StatCard from '@/components/dashboard/StatCard';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Avatar, AvatarFallback, AvatarImage } from '@/components/ui/avatar';
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table';

export default function StudentDetailsPage() {
  const { id } = useParams();
  const navigate = useNavigate();
  const [loading, setLoading] = useState(true);
  const [student, setStudent] = useState(null);
  const [stats, setStats] = useState({
    totalClasses: 0,
    presentDays: 0,
    absentDays: 0,
    attendancePercentage: 0,
  });
  const [history, setHistory] = useState([]);

  useEffect(() => {
    const fetchDetails = async () => {
      try {
        setLoading(true);
        const { data } = await attendanceApi.getByStudent(id);
        setStudent(data.student);
        setStats(data.stats);
        setHistory(data.history || []);
      } catch (err) {
        toast.error(err.response?.data?.message || 'Failed to load student attendance history');
      } finally {
        setLoading(false);
      }
    };
    fetchDetails();
  }, [id]);

  if (loading) {
    return (
      <div className="flex items-center justify-center py-24">
        <Loader2 className="h-8 w-8 animate-spin text-indigo-600" />
      </div>
    );
  }

  if (!student) {
    return (
      <div className="text-center py-16 space-y-4">
        <p className="text-lg font-semibold text-slate-700">Student not found</p>
        <Button variant="outline" onClick={() => navigate('/students')}>
          Back to Students
        </Button>
      </div>
    );
  }

  const initials = student.name
    .split(' ')
    .map((n) => n[0])
    .join('')
    .slice(0, 2)
    .toUpperCase();

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <Button variant="outline" onClick={() => navigate('/students')}>
          <ArrowLeft className="h-4 w-4" />
          Back to Students
        </Button>
        <Button onClick={() => navigate(`/face-registration?studentId=${student._id}`)}>
          <ScanFace className="h-4 w-4" />
          {student.hasFaceRegistered ? 'Update Face Data' : 'Register Face Data'}
        </Button>
      </div>

      {/* Student Profile Card */}
      <Card>
        <CardContent className="p-6">
          <div className="flex flex-col gap-6 sm:flex-row sm:items-center sm:justify-between">
            <div className="flex items-center gap-5">
              <Avatar className="h-20 w-20 border-2 border-indigo-100 shadow-sm">
                <AvatarImage src={resolvePhotoUrl(student.photograph)} />
                <AvatarFallback className="text-xl">{initials}</AvatarFallback>
              </Avatar>
              <div className="space-y-1.5">
                <div className="flex flex-wrap items-center gap-2.5">
                  <h2 className="text-2xl font-bold text-slate-900">{student.name}</h2>
                  <span className="font-mono text-xs font-semibold bg-indigo-50 text-indigo-700 px-2.5 py-1 rounded-md">
                    {student.rollNumber}
                  </span>
                  {student.hasFaceRegistered ? (
                    <Badge variant="success">
                      <CheckCircle2 className="h-3 w-3" />
                      AI Face Enrolled
                    </Badge>
                  ) : (
                    <Badge variant="warning">Face Not Registered</Badge>
                  )}
                </div>
                <div className="flex flex-wrap gap-x-5 gap-y-1 text-sm text-slate-500">
                  <span className="inline-flex items-center gap-1.5">
                    <Mail className="h-4 w-4 text-slate-400" />
                    {student.email}
                  </span>
                  <span className="inline-flex items-center gap-1.5">
                    <Building2 className="h-4 w-4 text-slate-400" />
                    {student.department}
                  </span>
                  <span className="inline-flex items-center gap-1.5">
                    <GraduationCap className="h-4 w-4 text-slate-400" />
                    {student.semester} Semester
                  </span>
                </div>
              </div>
            </div>

            <div className="w-full sm:w-56 space-y-1.5">
              <div className="flex justify-between text-xs font-medium">
                <span className="text-slate-500">Attendance Standing</span>
                <span className="text-indigo-700 font-bold">{stats.attendancePercentage}%</span>
              </div>
              <div className="h-2.5 w-full overflow-hidden rounded-full bg-slate-100">
                <div
                  className="h-full rounded-full bg-gradient-to-r from-indigo-600 to-blue-500 transition-all"
                  style={{ width: `${stats.attendancePercentage}%` }}
                />
              </div>
            </div>
          </div>
        </CardContent>
      </Card>

      {/* Attendance KPI Cards */}
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <StatCard
          title="Total Classes"
          value={stats.totalClasses}
          subtitle="Recorded class sessions"
          icon={CalendarDays}
          accent="indigo"
        />
        <StatCard
          title="Present Days"
          value={stats.presentDays}
          subtitle="AI-verified check-ins"
          icon={CheckCircle2}
          accent="emerald"
        />
        <StatCard
          title="Absent Days"
          value={stats.absentDays}
          subtitle="Missed class sessions"
          icon={XCircle}
          accent="rose"
        />
        <StatCard
          title="Attendance Percentage"
          value={`${stats.attendancePercentage}%`}
          subtitle={
            stats.attendancePercentage >= 75
              ? 'Meets 75% requirement'
              : stats.totalClasses === 0
              ? 'No sessions recorded yet'
              : 'Below 75% threshold'
          }
          icon={Percent}
          accent="blue"
        />
      </div>

      {/* Complete History Table */}
      <Card>
        <CardHeader>
          <CardTitle>Complete Attendance History</CardTitle>
          <CardDescription>
            Chronological log of all class dates since enrollment
          </CardDescription>
        </CardHeader>
        <CardContent className="p-0">
          {history.length === 0 ? (
            <div className="py-12 text-center text-sm text-slate-500">
              No attendance sessions have been recorded for this student yet.
            </div>
          ) : (
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Date</TableHead>
                  <TableHead>Check-In Time</TableHead>
                  <TableHead>Status</TableHead>
                  <TableHead className="text-right">Recognition Confidence</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {history.map((item) => (
                  <TableRow key={item._id}>
                    <TableCell className="font-medium text-slate-900">{item.date}</TableCell>
                    <TableCell>{item.time}</TableCell>
                    <TableCell>
                      {item.status === 'PRESENT' ? (
                        <Badge variant="success">
                          <CheckCircle2 className="h-3 w-3" />
                          PRESENT
                        </Badge>
                      ) : (
                        <Badge variant="destructive">
                          <XCircle className="h-3 w-3" />
                          ABSENT
                        </Badge>
                      )}
                    </TableCell>
                    <TableCell className="text-right">
                      {item.status === 'PRESENT' && item.recognitionConfidence
                        ? `${Math.round(item.recognitionConfidence * 100)}%`
                        : '—'}
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          )}
        </CardContent>
      </Card>
    </div>
  );
}

