import { useEffect, useState } from 'react';
import { Save, Loader2, Sliders, KeyRound, ShieldCheck } from 'lucide-react';
import { toast } from 'sonner';
import { authApi, settingsApi } from '@/services/api';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Switch } from '@/components/ui/switch';
import { Slider } from '@/components/ui/slider';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';

export default function SettingsPage() {
  const [loading, setLoading] = useState(true);
  const [savingSettings, setSavingSettings] = useState(false);
  const [settings, setSettings] = useState({
    institutionName: 'Department of Computer Science',
    recognitionThreshold: 0.5,
    cooldownSeconds: 5,
    autoMarkEnabled: true,
    detectionIntervalMs: 500,
  });

  const [passwords, setPasswords] = useState({
    currentPassword: '',
    newPassword: '',
    confirmPassword: '',
  });
  const [savingPassword, setSavingPassword] = useState(false);

  useEffect(() => {
    const fetchSettings = async () => {
      try {
        const { data } = await settingsApi.get();
        if (data.settings) {
          setSettings({
            institutionName: data.settings.institutionName || 'Department of Computer Science',
            recognitionThreshold: data.settings.recognitionThreshold ?? 0.5,
            cooldownSeconds: data.settings.cooldownSeconds ?? 5,
            autoMarkEnabled: data.settings.autoMarkEnabled ?? true,
            detectionIntervalMs: data.settings.detectionIntervalMs ?? 500,
          });
        }
      } catch (err) {
        toast.error(err.response?.data?.message || 'Failed to load settings');
      } finally {
        setLoading(false);
      }
    };
    fetchSettings();
  }, []);

  const handleSaveSettings = async (e) => {
    e.preventDefault();
    setSavingSettings(true);
    try {
      const { data } = await settingsApi.update(settings);
      setSettings(data.settings);
      toast.success('AI recognition settings saved');
    } catch (err) {
      toast.error(err.response?.data?.message || 'Failed to save settings');
    } finally {
      setSavingSettings(false);
    }
  };

  const handleChangePassword = async (e) => {
    e.preventDefault();
    if (passwords.newPassword !== passwords.confirmPassword) {
      toast.error('New password and confirmation do not match');
      return;
    }
    setSavingPassword(true);
    try {
      const { data } = await authApi.updatePassword({
        currentPassword: passwords.currentPassword,
        newPassword: passwords.newPassword,
      });
      toast.success(data.message || 'Password updated successfully');
      setPasswords({ currentPassword: '', newPassword: '', confirmPassword: '' });
    } catch (err) {
      toast.error(err.response?.data?.message || 'Failed to update password');
    } finally {
      setSavingPassword(false);
    }
  };

  if (loading) {
    return (
      <div className="flex items-center justify-center py-24">
        <Loader2 className="h-8 w-8 animate-spin text-indigo-600" />
      </div>
    );
  }

  return (
    <div className="max-w-4xl space-y-6">
      <div>
        <h2 className="text-2xl font-bold tracking-tight text-slate-900">System Settings</h2>
        <p className="text-sm text-slate-500">
          Configure AI face matching sensitivity, scanner behavior, and administrator security.
        </p>
      </div>

      <div className="grid gap-6 lg:grid-cols-2">
        {/* AI Recognition Settings */}
        <Card>
          <CardHeader>
            <div className="flex items-center gap-2">
              <Sliders className="h-5 w-5 text-indigo-600" />
              <CardTitle>AI Recognition Configuration</CardTitle>
            </div>
            <CardDescription>
              Server-enforced face matching rules stored in MongoDB
            </CardDescription>
          </CardHeader>
          <CardContent>
            <form onSubmit={handleSaveSettings} className="space-y-5">
              <div className="space-y-2">
                <Label htmlFor="institution">Department / Institution Name</Label>
                <Input
                  id="institution"
                  value={settings.institutionName}
                  onChange={(e) =>
                    setSettings({ ...settings, institutionName: e.target.value })
                  }
                />
              </div>

              <div className="space-y-3 rounded-xl border border-slate-200 bg-slate-50/70 p-4">
                <div className="flex items-center justify-between">
                  <Label>Face Distance Threshold</Label>
                  <span className="font-mono text-sm font-bold text-indigo-700">
                    {Number(settings.recognitionThreshold).toFixed(2)}
                  </span>
                </div>
                <Slider
                  min={0.3}
                  max={0.65}
                  step={0.02}
                  value={[Number(settings.recognitionThreshold)]}
                  onValueChange={([val]) =>
                    setSettings({ ...settings, recognitionThreshold: val })
                  }
                />
                <p className="text-xs text-slate-500">
                  Lower values (0.35–0.45) are stricter and prevent false positives. Default is{' '}
                  <strong>0.50</strong>.
                </p>
              </div>

              <div className="grid gap-4 sm:grid-cols-2">
                <div className="space-y-2">
                  <Label htmlFor="cooldown">API Cooldown (seconds)</Label>
                  <Input
                    id="cooldown"
                    type="number"
                    min={2}
                    max={60}
                    value={settings.cooldownSeconds}
                    onChange={(e) =>
                      setSettings({ ...settings, cooldownSeconds: Number(e.target.value) })
                    }
                  />
                </div>
                <div className="space-y-2">
                  <Label htmlFor="interval">Scan Interval (ms)</Label>
                  <Input
                    id="interval"
                    type="number"
                    min={200}
                    max={3000}
                    step={100}
                    value={settings.detectionIntervalMs}
                    onChange={(e) =>
                      setSettings({
                        ...settings,
                        detectionIntervalMs: Number(e.target.value),
                      })
                    }
                  />
                </div>
              </div>

              <div className="flex items-center justify-between rounded-xl border border-slate-200 p-4">
                <div>
                  <p className="text-sm font-medium text-slate-900">Auto-Mark Attendance</p>
                  <p className="text-xs text-slate-500">
                    Automatically submit PRESENT when 1 registered face matches
                  </p>
                </div>
                <Switch
                  checked={settings.autoMarkEnabled}
                  onCheckedChange={(checked) =>
                    setSettings({ ...settings, autoMarkEnabled: checked })
                  }
                />
              </div>

              <Button type="submit" className="w-full" disabled={savingSettings}>
                {savingSettings ? (
                  <Loader2 className="h-4 w-4 animate-spin" />
                ) : (
                  <Save className="h-4 w-4" />
                )}
                Save AI Settings
              </Button>
            </form>
          </CardContent>
        </Card>

        {/* Admin Password Update */}
        <Card className="h-fit">
          <CardHeader>
            <div className="flex items-center gap-2">
              <KeyRound className="h-5 w-5 text-indigo-600" />
              <CardTitle>Admin Security</CardTitle>
            </div>
            <CardDescription>Update your administrator account password</CardDescription>
          </CardHeader>
          <CardContent>
            <form onSubmit={handleChangePassword} className="space-y-4">
              <div className="space-y-2">
                <Label htmlFor="current-password">Current Password</Label>
                <Input
                  id="current-password"
                  type="password"
                  value={passwords.currentPassword}
                  onChange={(e) =>
                    setPasswords({ ...passwords, currentPassword: e.target.value })
                  }
                  required
                />
              </div>
              <div className="space-y-2">
                <Label htmlFor="new-password">New Password</Label>
                <Input
                  id="new-password"
                  type="password"
                  minLength={6}
                  value={passwords.newPassword}
                  onChange={(e) =>
                    setPasswords({ ...passwords, newPassword: e.target.value })
                  }
                  required
                />
              </div>
              <div className="space-y-2">
                <Label htmlFor="confirm-password">Confirm New Password</Label>
                <Input
                  id="confirm-password"
                  type="password"
                  minLength={6}
                  value={passwords.confirmPassword}
                  onChange={(e) =>
                    setPasswords({ ...passwords, confirmPassword: e.target.value })
                  }
                  required
                />
              </div>

              <Button type="submit" variant="outline" className="w-full" disabled={savingPassword}>
                {savingPassword ? (
                  <Loader2 className="h-4 w-4 animate-spin" />
                ) : (
                  <ShieldCheck className="h-4 w-4" />
                )}
                Update Password
              </Button>
            </form>
          </CardContent>
        </Card>
      </div>
    </div>
  );
}

