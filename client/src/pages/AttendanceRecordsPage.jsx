import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  Download,
  Search,
  Calendar,
  CheckCircle2,
  XCircle,
  Loader2,
  ClipboardList,
  RotateCcw,
} from 'lucide-react';
import { toast } from 'sonner';
import { attendanceApi, resolvePhotoUrl } from '@/services/api';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Badge } from '@/components/ui/badge';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Avatar, AvatarFallback, AvatarImage } from '@/components/ui/avatar';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table';

function getTodayLocalDate() {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export default function AttendanceRecordsPage() {
  const [date, setDate] = useState(getTodayLocalDate());
  const [search, setSearch] = useState('');
  const [status, setStatus] = useState('ALL');
  const [records, setRecords] = useState([]);
  const [summary, setSummary] = useState({ total: 0, present: 0, absent: 0, percentage: 0 });
  const [loading, setLoading] = useState(true);
  const [exporting, setExporting] = useState(false);

  const fetchRecords = useCallback(async () => {
    try {
      setLoading(true);
      const params = {};
      if (date) params.date = date;
      if (search.trim()) params.search = search.trim();
      if (status !== 'ALL') params.status = status;

      const { data } = await attendanceApi.getAll(params);
      setRecords(data.records || []);
      setSummary(data.summary || { total: 0, present: 0, absent: 0, percentage: 0 });
    } catch (err) {
      toast.error(err.response?.data?.message || 'Failed to load attendance records');
    } finally {
      setLoading(false);
    }
  }, [date, search, status]);

  useEffect(() => {
    const timer = setTimeout(() => {
      fetchRecords();
    }, 200);
    return () => clearTimeout(timer);
  }, [fetchRecords]);

  const handleExportCsv = async () => {
    try {
      setExporting(true);
      const params = {};
      if (date) params.date = date;
      if (search.trim()) params.search = search.trim();
      if (status !== 'ALL') params.status = status;

      const response = await attendanceApi.exportCsv(params);
      const blob = new Blob([response.data], { type: 'text/csv;charset=utf-8;' });
      const url = window.URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.href = url;
      link.setAttribute(
        'download',
        `attendance-report-${date || getTodayLocalDate()}.csv`
      );
      document.body.appendChild(link);
      link.click();
      link.remove();
      window.URL.revokeObjectURL(url);
      toast.success('Attendance CSV report downloaded');
    } catch (err) {
      toast.error('Failed to export CSV report');
    } finally {
      setExporting(false);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
        <div>
          <h2 className="text-2xl font-bold tracking-tight text-slate-900">
            Attendance Records
          </h2>
          <p className="text-sm text-slate-500">
            Filter daily PRESENT and ABSENT records, inspect confidence scores, and export CSV reports.
          </p>
        </div>
        <Button onClick={handleExportCsv} disabled={exporting}>
          {exporting ? (
            <Loader2 className="h-4 w-4 animate-spin" />
          ) : (
            <Download className="h-4 w-4" />
          )}
          Export CSV
        </Button>
      </div>

      {/* Summary Strip */}
      <div className="grid gap-4 sm:grid-cols-4">
        <Card>
          <CardContent className="p-4">
            <p className="text-xs font-medium text-slate-500">Total Shown</p>
            <p className="mt-1 text-2xl font-bold text-slate-900">{summary.total}</p>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="p-4">
            <p className="text-xs font-medium text-emerald-600">Present</p>
            <p className="mt-1 text-2xl font-bold text-emerald-700">{summary.present}</p>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="p-4">
            <p className="text-xs font-medium text-rose-600">Absent</p>
            <p className="mt-1 text-2xl font-bold text-rose-700">{summary.absent}</p>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="p-4">
            <p className="text-xs font-medium text-indigo-600">Attendance Rate</p>
            <p className="mt-1 text-2xl font-bold text-indigo-700">{summary.percentage}%</p>
          </CardContent>
        </Card>
      </div>

      {/* Filters + Table */}
      <Card>
        <CardHeader className="pb-4">
          <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
            <div>
              <CardTitle>
                {date ? `Attendance Sheet — ${date}` : 'All Recorded Attendance'}
              </CardTitle>
              <CardDescription>
                {date
                  ? 'Includes registered students who have not checked in as ABSENT'
                  : 'Showing all historical check-ins across dates'}
              </CardDescription>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <div className="relative w-full sm:w-56">
                <Search className="absolute left-3 top-2.5 h-4 w-4 text-slate-400" />
                <Input
                  placeholder="Search name or roll no..."
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  className="pl-9"
                />
              </div>

              <div className="relative flex items-center">
                <Calendar className="pointer-events-none absolute left-3 h-4 w-4 text-slate-400" />
                <Input
                  type="date"
                  value={date}
                  onChange={(e) => setDate(e.target.value)}
                  className="pl-9 w-44"
                />
              </div>

              <Select value={status} onValueChange={setStatus}>
                <SelectTrigger className="w-36">
                  <SelectValue placeholder="Status" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="ALL">All Status</SelectItem>
                  <SelectItem value="PRESENT">Present Only</SelectItem>
                  <SelectItem value="ABSENT">Absent Only</SelectItem>
                </SelectContent>
              </Select>

              {date && (
                <Button
                  variant="outline"
                  size="sm"
                  onClick={() => setDate('')}
                  title="Show all dates"
                >
                  <RotateCcw className="h-3.5 w-3.5" />
                  All Dates
                </Button>
              )}
            </div>
          </div>
        </CardHeader>

        <CardContent className="p-0">
          {loading ? (
            <div className="flex items-center justify-center py-16">
              <Loader2 className="h-7 w-7 animate-spin text-indigo-600" />
            </div>
          ) : records.length === 0 ? (
            <div className="flex flex-col items-center justify-center py-16 text-center px-4">
              <ClipboardList className="h-12 w-12 text-slate-300 mb-3" />
              <p className="text-base font-semibold text-slate-700">
                No attendance records match your filters
              </p>
              <p className="text-sm text-slate-500 mt-1">
                Try selecting a different date or clearing your search query.
              </p>
            </div>
          ) : (
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Student</TableHead>
                  <TableHead>Roll Number</TableHead>
                  <TableHead>Department</TableHead>
                  <TableHead>Date</TableHead>
                  <TableHead>Time</TableHead>
                  <TableHead>Status</TableHead>
                  <TableHead className="text-right">AI Confidence</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {records.map((rec) => {
                  const initials = (rec.studentName || 'ST')
                    .split(' ')
                    .map((n) => n[0])
                    .join('')
                    .slice(0, 2)
                    .toUpperCase();
                  return (
                    <TableRow key={rec._id}>
                      <TableCell>
                        <div className="flex items-center gap-3">
                          <Avatar className="h-9 w-9 border border-slate-200">
                            <AvatarImage src={resolvePhotoUrl(rec.photograph)} />
                            <AvatarFallback>{initials}</AvatarFallback>
                          </Avatar>
                          <Link
                            to={`/students/${rec.studentId}`}
                            className="font-semibold text-slate-900 hover:text-indigo-600"
                          >
                            {rec.studentName}
                          </Link>
                        </div>
                      </TableCell>
                      <TableCell>
                        <span className="font-mono text-xs font-semibold bg-slate-100 px-2 py-1 rounded text-slate-700">
                          {rec.rollNumber}
                        </span>
                      </TableCell>
                      <TableCell>{rec.department || '—'}</TableCell>
                      <TableCell>{rec.date}</TableCell>
                      <TableCell className="text-slate-600">{rec.time}</TableCell>
                      <TableCell>
                        {rec.status === 'PRESENT' ? (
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
                      <TableCell className="text-right font-medium">
                        {rec.status === 'PRESENT' && rec.recognitionConfidence
                          ? `${Math.round(rec.recognitionConfidence * 100)}%`
                          : '—'}
                      </TableCell>
                    </TableRow>
                  );
                })}
              </TableBody>
            </Table>
          )}
        </CardContent>
      </Card>
    </div>
  );
}

