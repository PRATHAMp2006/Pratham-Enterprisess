import React, { useState, useEffect } from 'react';
import { supabase, UserRole } from '../../lib/supabase';
import { useAuthStore } from '../../store/authStore';
import { UserPlus, Search, Trash2, Shield, Wrench, User, Building, Loader2, X, Edit2, Eye, EyeOff, AlertCircle } from 'lucide-react';

interface ProfileData {
  id: string;
  name: string;
  email: string;
  phone?: string | null;
  role: UserRole;
  is_active?: boolean;
  created_at: string;
  aadhar_number?: string | null;
  blood_group?: string | null;
  home_address?: string | null;
  permanent_address?: string | null;
  personal_email?: string | null;
  personal_phone?: string | null;
}

export default function UserManagement() {
  const { user } = useAuthStore();
  const isAdmin = user?.role === 'ADMIN' || user?.role === 'MANAGER';
  const canDelete = user?.role === 'ADMIN';

  const [users, setUsers] = useState<ProfileData[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [searchTerm, setSearchTerm] = useState('');
  const [roleFilter, setRoleFilter] = useState('ALL');
  const [isDeleting, setIsDeleting] = useState<string | null>(null);

  // Modal State
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [showPassword, setShowPassword] = useState(false);
  const [editingUserId, setEditingUserId] = useState<string | null>(null);
  const [formData, setFormData] = useState({
    name: '',
    email: '',
    phone: '',
    password: '',
    role: 'TECHNICIAN' as UserRole,
    aadhar_number: '',
    blood_group: '',
    home_address: '',
    permanent_address: '',
    personal_email: '',
    personal_phone: '',
  });
  const [formError, setFormError] = useState('');

  const fetchUsers = async () => {
    setIsLoading(true);
    try {
      const { data, error } = await supabase
        .from('profiles')
        .select('*')
        .order('created_at', { ascending: false });

      if (error) throw error;
      setUsers((data || []) as ProfileData[]);
    } catch (error: any) {
      console.error('Failed to fetch users:', error.message);
    } finally {
      setIsLoading(false);
    }
  };

  useEffect(() => {
    fetchUsers();
  }, []);

  const handleToggleActive = async (u: ProfileData) => {
    const newStatus = u.is_active === false;
    const actionName = newStatus ? 'reactivate' : 'deactivate';
    if (!window.confirm(`Are you sure you want to ${actionName} account for ${u.name}?`)) return;

    setIsDeleting(u.id);
    try {
      const { data, error } = await supabase.rpc('set_staff_active_status', {
        p_user_id: u.id,
        p_is_active: newStatus,
      });

      if (error) throw error;
      if (data && data.success === false) throw new Error(data.error);

      setUsers(users.map((item) => (item.id === u.id ? { ...item, is_active: newStatus } : item)));
    } catch (error: any) {
      console.error(`Failed to ${actionName} user:`, error);
      alert(error.message || `Failed to ${actionName} user.`);
    } finally {
      setIsDeleting(null);
    }
  };

  const handleDelete = async (id: string) => {
    const targetUser = users.find((u) => u.id === id);
    if (!targetUser) return;
    await handleToggleActive(targetUser);
  };

  const handleEditClick = (u: ProfileData) => {
    setFormData({
      name: u.name,
      email: u.email,
      phone: u.phone || '',
      password: '',
      role: u.role,
      aadhar_number: u.aadhar_number || '',
      blood_group: u.blood_group || '',
      home_address: u.home_address || '',
      permanent_address: u.permanent_address || '',
      personal_email: u.personal_email || '',
      personal_phone: u.personal_phone || '',
    });
    setEditingUserId(u.id);
    setFormError('');
    setIsModalOpen(true);
  };

  const handleFormSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setIsSubmitting(true);
    setFormError('');

    try {
      if (editingUserId) {
        // Update profile
        const { error: updateErr } = await supabase
          .from('profiles')
          .update({
            name: formData.name.trim(),
            phone: formData.phone.trim() || null,
            role: formData.role,
            aadhar_number: formData.aadhar_number || null,
            blood_group: formData.blood_group || null,
            home_address: formData.home_address || null,
            permanent_address: formData.permanent_address || null,
            personal_email: formData.personal_email || null,
            personal_phone: formData.personal_phone || null,
            updated_at: new Date().toISOString(),
          })
          .eq('id', editingUserId);

        if (updateErr) throw updateErr;
      } else {
        // Create new staff account via Supabase Edge Function
        const { data, error: fnErr } = await supabase.functions.invoke('create-staff', {
          body: {
            email: formData.email.trim(),
            password: formData.password,
            name: formData.name.trim(),
            phone: formData.phone.trim() || null,
            role: formData.role,
          },
        });

        if (fnErr || (data && data.error)) {
          // If edge function is not deployed in local test mode, fallback to direct signUp or alert
          const errMsg = fnErr?.message || data?.error || 'Staff creation function unavailable';
          throw new Error(errMsg);
        }
      }

      await fetchUsers();
      setIsModalOpen(false);
      setEditingUserId(null);
    } catch (err: any) {
      setFormError(err.message || 'Operation failed');
    } finally {
      setIsSubmitting(false);
    }
  };

  const filteredUsers = users.filter((u) => {
    const matchesSearch =
      u.name.toLowerCase().includes(searchTerm.toLowerCase()) ||
      u.email.toLowerCase().includes(searchTerm.toLowerCase()) ||
      (u.phone && u.phone.includes(searchTerm));
    const matchesRole = roleFilter === 'ALL' || u.role === roleFilter;
    return matchesSearch && matchesRole;
  });

  const getRoleBadge = (role: string) => {
    switch (role) {
      case 'ADMIN':
        return <span className="inline-flex items-center px-2 py-0.5 rounded text-xs font-semibold bg-purple-100 text-purple-800"><Shield className="w-3 h-3 mr-1" /> Admin</span>;
      case 'MANAGER':
        return <span className="inline-flex items-center px-2 py-0.5 rounded text-xs font-semibold bg-indigo-100 text-indigo-800"><Building className="w-3 h-3 mr-1" /> Manager</span>;
      case 'CRM':
        return <span className="inline-flex items-center px-2 py-0.5 rounded text-xs font-semibold bg-blue-100 text-blue-800"><User className="w-3 h-3 mr-1" /> CRM</span>;
      case 'TECHNICIAN':
        return <span className="inline-flex items-center px-2 py-0.5 rounded text-xs font-semibold bg-amber-100 text-amber-800"><Wrench className="w-3 h-3 mr-1" /> Technician</span>;
      case 'CUSTOMER':
        return <span className="inline-flex items-center px-2 py-0.5 rounded text-xs font-semibold bg-green-100 text-green-800"><User className="w-3 h-3 mr-1" /> Customer</span>;
      default:
        return <span className="inline-flex items-center px-2 py-0.5 rounded text-xs font-semibold bg-gray-100 text-gray-800">{role}</span>;
    }
  };

  return (
    <div className="space-y-6 animate-in fade-in duration-500">
      <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-foreground">Staff & User Directory</h1>
          <p className="text-muted-foreground mt-1">Manage system administrators, CRM executives, technicians, and customers.</p>
        </div>
        {isAdmin && (
          <button
            onClick={() => {
              setEditingUserId(null);
              setFormData({
                name: '',
                email: '',
                phone: '',
                password: '',
                role: 'TECHNICIAN',
                aadhar_number: '',
                blood_group: '',
                home_address: '',
                permanent_address: '',
                personal_email: '',
                personal_phone: '',
              });
              setFormError('');
              setIsModalOpen(true);
            }}
            className="inline-flex items-center justify-center rounded-xl text-sm font-medium transition-colors h-10 px-4 py-2 shadow-sm bg-primary text-primary-foreground hover:bg-primary/90"
          >
            <UserPlus className="mr-2 h-4 w-4" /> Add Staff Member
          </button>
        )}
      </div>

      {/* Search and Role Filter */}
      <div className="flex flex-col sm:flex-row gap-4 items-center justify-between">
        <div className="relative w-full sm:w-80">
          <Search className="absolute left-3 top-2.5 h-4 w-4 text-muted-foreground" />
          <input
            type="text"
            placeholder="Search by name, email, or phone..."
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)}
            className="w-full pl-9 pr-4 py-2 border border-input rounded-xl bg-card text-foreground text-sm focus:ring-2 focus:ring-primary focus:outline-none"
          />
        </div>

        <div className="flex gap-2 w-full sm:w-auto overflow-x-auto">
          {['ALL', 'ADMIN', 'CRM', 'MANAGER', 'TECHNICIAN', 'CUSTOMER'].map((r) => (
            <button
              key={r}
              onClick={() => setRoleFilter(r)}
              className={`px-3 py-1.5 text-xs font-medium rounded-lg transition-colors ${
                roleFilter === r
                  ? 'bg-primary text-primary-foreground'
                  : 'bg-muted text-muted-foreground hover:bg-muted/80'
              }`}
            >
              {r}
            </button>
          ))}
        </div>
      </div>

      {/* Users Table */}
      <div className="rounded-2xl border border-border bg-card overflow-hidden shadow-sm">
        {isLoading ? (
          <div className="flex justify-center items-center py-16">
            <Loader2 className="h-8 w-8 animate-spin text-primary" />
          </div>
        ) : filteredUsers.length === 0 ? (
          <div className="text-center py-12 text-muted-foreground text-sm">
            No users match the specified criteria.
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="bg-muted/50 text-muted-foreground text-xs uppercase tracking-wider">
                <tr>
                  <th className="px-6 py-3">User</th>
                  <th className="px-6 py-3">Role</th>
                  <th className="px-6 py-3">Phone</th>
                  <th className="px-6 py-3">Created</th>
                  {isAdmin && <th className="px-6 py-3 text-right">Actions</th>}
                </tr>
              </thead>
              <tbody className="divide-y divide-border">
                {filteredUsers.map((u) => (
                  <tr key={u.id} className="hover:bg-muted/20">
                    <td className="px-6 py-4">
                      <div className="font-semibold text-foreground">{u.name}</div>
                      <div className="text-xs text-muted-foreground">{u.email}</div>
                    </td>
                    <td className="px-6 py-4">{getRoleBadge(u.role)}</td>
                    <td className="px-6 py-4 text-xs font-mono">{u.phone || 'N/A'}</td>
                    <td className="px-6 py-4 text-xs text-muted-foreground">
                      {new Date(u.created_at).toLocaleDateString()}
                    </td>
                    {isAdmin && (
                      <td className="px-6 py-4 text-right space-x-2">
                        <button
                          onClick={() => handleEditClick(u)}
                          className="p-1.5 text-muted-foreground hover:text-primary rounded-lg hover:bg-muted"
                          title="Edit Profile"
                        >
                          <Edit2 className="h-4 w-4" />
                        </button>
                        {canDelete && u.id !== user?.id && (
                          <button
                            onClick={() => handleDelete(u.id)}
                            disabled={isDeleting === u.id}
                            className="p-1.5 text-muted-foreground hover:text-destructive rounded-lg hover:bg-muted disabled:opacity-50"
                            title="Delete User"
                          >
                            {isDeleting === u.id ? <Loader2 className="h-4 w-4 animate-spin" /> : <Trash2 className="h-4 w-4" />}
                          </button>
                        )}
                      </td>
                    )}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Modal */}
      {isModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
          <div className="bg-card border border-border rounded-2xl shadow-xl max-w-lg w-full max-h-[90vh] overflow-y-auto p-6 space-y-4 animate-in zoom-in-95">
            <div className="flex justify-between items-center border-b border-border pb-3">
              <h2 className="text-lg font-bold text-foreground">
                {editingUserId ? 'Edit Profile' : 'Add Staff Member'}
              </h2>
              <button onClick={() => setIsModalOpen(false)} className="text-muted-foreground hover:text-foreground">
                <X className="h-5 w-5" />
              </button>
            </div>

            {formError && (
              <div className="p-3 bg-destructive/15 text-destructive text-xs rounded-xl flex items-center gap-2">
                <AlertCircle className="h-4 w-4 flex-shrink-0" />
                <span>{formError}</span>
              </div>
            )}

            <form onSubmit={handleFormSubmit} className="space-y-4">
              <div>
                <label className="block text-xs font-semibold text-foreground mb-1">Full Name</label>
                <input
                  type="text"
                  required
                  value={formData.name}
                  onChange={(e) => setFormData({ ...formData, name: e.target.value })}
                  className="w-full px-3 py-2 border border-input rounded-xl bg-background text-sm"
                />
              </div>

              {!editingUserId && (
                <>
                  <div>
                    <label className="block text-xs font-semibold text-foreground mb-1">Email Address</label>
                    <input
                      type="email"
                      required
                      value={formData.email}
                      onChange={(e) => setFormData({ ...formData, email: e.target.value })}
                      className="w-full px-3 py-2 border border-input rounded-xl bg-background text-sm"
                    />
                  </div>

                  <div>
                    <label className="block text-xs font-semibold text-foreground mb-1">Temporary Password</label>
                    <div className="relative">
                      <input
                        type={showPassword ? 'text' : 'password'}
                        required
                        minLength={8}
                        value={formData.password}
                        onChange={(e) => setFormData({ ...formData, password: e.target.value })}
                        className="w-full px-3 py-2 border border-input rounded-xl bg-background text-sm pr-9"
                      />
                      <button
                        type="button"
                        onClick={() => setShowPassword(!showPassword)}
                        className="absolute right-2.5 top-2.5 text-muted-foreground"
                      >
                        {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                      </button>
                    </div>
                  </div>
                </>
              )}

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-foreground mb-1">Phone Number</label>
                  <input
                    type="tel"
                    value={formData.phone}
                    onChange={(e) => setFormData({ ...formData, phone: e.target.value })}
                    className="w-full px-3 py-2 border border-input rounded-xl bg-background text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-foreground mb-1">Assigned Role</label>
                  <select
                    value={formData.role}
                    onChange={(e) => setFormData({ ...formData, role: e.target.value as UserRole })}
                    className="w-full px-3 py-2 border border-input rounded-xl bg-background text-sm"
                  >
                    <option value="TECHNICIAN">Technician</option>
                    {user?.role === 'ADMIN' && (
                      <>
                        <option value="CRM">CRM Executive</option>
                        <option value="MANAGER">Operations Manager</option>
                        <option value="ADMIN">System Admin</option>
                      </>
                    )}
                    <option value="CUSTOMER">Customer</option>
                  </select>
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-foreground mb-1">Home Address</label>
                <input
                  type="text"
                  value={formData.home_address}
                  onChange={(e) => setFormData({ ...formData, home_address: e.target.value })}
                  className="w-full px-3 py-2 border border-input rounded-xl bg-background text-sm"
                  placeholder="Mysore address"
                />
              </div>

              <div className="pt-2 flex justify-end gap-2 border-t border-border">
                <button
                  type="button"
                  onClick={() => setIsModalOpen(false)}
                  className="px-4 py-2 text-xs font-medium rounded-xl border border-input hover:bg-muted"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={isSubmitting}
                  className="inline-flex items-center px-4 py-2 text-xs font-semibold rounded-xl bg-primary text-primary-foreground hover:bg-primary/90 disabled:opacity-50"
                >
                  {isSubmitting && <Loader2 className="h-3.5 w-3.5 animate-spin mr-1" />}
                  {editingUserId ? 'Save Changes' : 'Create Staff'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
