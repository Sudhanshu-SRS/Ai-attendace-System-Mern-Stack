import { useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import {
  Users,
  UserCheck,
  UserX,
  TrendingUp,
  Video,
  UserPlus,
  ScanFace,
  ArrowRight,
  Clock,
  CheckCircle2,
} from 'lucide-react';
import {
  ResponsiveContainer,
  BarChart,
  Bar,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  Legend,
} from 'recharts';
import { toast } from 'sonner';
import { attendanceApi, resolvePhotoUrl } from '@/services/api';
import StatCard from '@/components/dashboard/StatCard';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Avatar, AvatarFallback, AvatarImage } from '@/components/ui/avatar';
import { Skeleton } from '@/components/ui/skeleton';

export default function DashboardPage() {
  const navigate = useNavigate();
  const [loading, setLoading] = useState(true);
  const [data, setData] = useState(null);

  const fetchStats = async () => {
    try {
      setLoading(true);
      const res = await attendanceApi.getStats();
      setData(res.data);
    } catch (err) {
      toast.error(err.response?.data?.message || 'Failed to load dashboard statistics');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchStats();
  }, []);

  if (loading) {
    return (
      <div className="space-y-6">
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {[1, 2, 3, 4].map((i) => (
            <Skeleton key={i} className="h-32 rounded-xl" />
          ))}
        </div>
        <div className="grid gap-6 lg:grid-cols-3">
          <Skeleton className="h-80 rounded-xl lg:col-span-2" />
          <Skeleton className="h-80 rounded-xl" />
        </div>
      </div>
    );
  }

  const stats = data?.stats || {
    totalStudents: 0,
    faceRegisteredStudents: 0,
    presentToday: 0,
    absentToday: 0,
    attendancePercentageToday: 0,
    overallAttendancePercentage: 0,
  };

  const dailyChartData = data?.dailyChartData || [];
  const recentActivity = data?.recentActivity || [];

  return (
    <div className="space-y-6">
      {/* Quick Action Banner */}
      <div className="flex flex-col justify-between gap-4 rounded-2xl bg-gradient-to-r from-indigo-600 via-indigo-600 to-blue-600 p-6 text-white shadow-lg shadow-indigo-500/20 sm:flex-row sm:items-center">
        <div className="space-y-1">
          <h2 className="text-xl font-bold tracking-tight">
            AI Visual Attendance Control Center
          </h2>
          <p className="text-sm text-indigo-100">
            {stats.faceRegisteredStudents} of {stats.totalStudents} students have AI face
            descriptors registered and ready for live recognition.
          </p>
        </div>
        <div className="flex flex-wrap gap-2.5">
          <Button
            variant="secondary"
            onClick={() => navigate('/students/add')}
            className="bg-white/15 text-white hover:bg-white/25 border-0"
          >
            <UserPlus className="h-4 w-4" />
            Add Student
          </Button>
          <Button
            onClick={() => navigate('/live-attendance')}
            className="bg-white text-indigo-700 hover:bg-indigo-50 shadow-sm"
          >
            <Video className="h-4 w-4" />
            Launch Live Scanner
          </Button>
        </div>
      </div>

      {/* KPI Stat Cards */}
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <StatCard
          title="Total Registered Students"
          value={stats.totalStudents}
          subtitle={`${stats.faceRegisteredStudents} with AI face data`}
          icon={Users}
          accent="indigo"
        />
        <StatCard
          title="Present Today"
          value={stats.presentToday}
          subtitle={`${stats.attendancePercentageToday}% of class present today`}
          icon={UserCheck}
          accent="emerald"
        />
        <StatCard
          title="Absent Today"
          value={stats.absentToday}
          subtitle="Pending or absent for today"
          icon={UserX}
          accent="rose"
        />
        <StatCard
          title="Overall Attendance"
          value={`${stats.overallAttendancePercentage}%`}
          subtitle={`Across ${stats.totalSessions || 0} recorded session(s)`}
          icon={TrendingUp}
          accent="blue"
        />
      </div>

      {/* Chart + Recent Activity */}
      <div className="grid gap-6 lg:grid-cols-3">
        <Card className="lg:col-span-2">
          <CardHeader className="flex flex-row items-center justify-between pb-2">
            <div>
              <CardTitle>7-Day Attendance Overview</CardTitle>
              <CardDescription>
                Daily comparison of Present vs Absent students
              </CardDescription>
            </div>
            <Link
              to="/attendance"
              className="inline-flex items-center gap-1 text-xs font-medium text-indigo-600 hover:text-indigo-700"
            >
              View Records <ArrowRight className="h-3.5 w-3.5" />
            </Link>
          </CardHeader>
          <CardContent className="pt-4">
            <div className="h-72 w-full">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={dailyChartData} margin={{ top: 10, right: 12, left: -16, bottom: 0 }}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" vertical={false} />
                  <XAxis
                    dataKey="label"
                    tick={{ fontSize: 12, fill: '#64748b' }}
                    axisLine={false}
                    tickLine={false}
                  />
                  <YAxis
                    allowDecimals={false}
                    tick={{ fontSize: 12, fill: '#64748b' }}
                    axisLine={false}
                    tickLine={false}
                  />
                  <Tooltip
                    contentStyle={{
                      borderRadius: '10px',
                      border: '1px solid #e2e8f0',
                      boxShadow: '0 4px 12px rgba(15, 23, 42, 0.08)',
                    }}
                  />
                  <Legend wrapperStyle={{ fontSize: '12px', paddingTop: '8px' }} />
                  <Bar
                    dataKey="present"
                    name="Present"
                    fill="#4f46e5"
                    radius={[6, 6, 0, 0]}
                    maxBarSize={36}
                  />
                  <Bar
                    dataKey="absent"
                    name="Absent"
                    fill="#cbd5e1"
                    radius={[6, 6, 0, 0]}
                    maxBarSize={36}
                  />
                </BarChart>
              </ResponsiveContainer>
            </div>
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="flex flex-row items-center justify-between pb-2">
            <div>
              <CardTitle>Recent Activity</CardTitle>
              <CardDescription>Latest AI-verified check-ins</CardDescription>
            </div>
            <ScanFace className="h-5 w-5 text-indigo-600" />
          </CardHeader>
          <CardContent>
            {recentActivity.length === 0 ? (
              <div className="flex flex-col items-center justify-center py-12 text-center">
                <Clock className="h-10 w-10 text-slate-300 mb-2" />
                <p className="text-sm font-medium text-slate-600">No attendance marked yet</p>
                <p className="text-xs text-slate-400 mt-1">
                  Start Live AI Attendance to scan students.
                </p>
              </div>
            ) : (
              <div className="space-y-3 pt-2">
                {recentActivity.map((item) => {
                  const initials = (item.studentName || 'ST')
                    .split(' ')
                    .map((n) => n[0])
                    .join('')
                    .slice(0, 2)
                    .toUpperCase();
                  return (
                    <Link
                      key={item._id}
                      to={`/students/${item.studentId}`}
                      className="flex items-center justify-between rounded-lg border border-slate-100 p-2.5 transition-colors hover:bg-slate-50"
                    >
                      <div className="flex items-center gap-3 min-w-0">
                        <Avatar className="h-9 w-9">
                          <AvatarImage src={resolvePhotoUrl(item.photograph)} />
                          <AvatarFallback>{initials}</AvatarFallback>
                        </Avatar>
                        <div className="min-w-0">
                          <p className="truncate text-sm font-medium text-slate-900">
                            {item.studentName}
                          </p>
                          <p className="truncate text-xs text-slate-500">
                            {item.rollNumber} • {item.date} at {item.time}
                          </p>
                        </div>
                      </div>
                      <Badge variant="success" className="shrink-0">
                        <CheckCircle2 className="h-3 w-3" />
                        {Math.round((item.recognitionConfidence || 0) * 100)}%
                      </Badge>
                    </Link>
                  );
                })}
              </div>
            )}
          </CardContent>
        </Card>
      </div>
    </div>
  );
}

