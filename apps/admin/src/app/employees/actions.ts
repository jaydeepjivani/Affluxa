'use server';

import { redirect } from 'next/navigation';
import { requirePermission } from '@/lib/auth/authorize';
import { createStaff, updateStaff, type StaffWriteInput } from '@/lib/employees/employee-service';

function formString(formData: FormData, key: string): string {
  const value = formData.get(key);
  return typeof value === 'string' ? value : '';
}

function payloadFrom(formData: FormData): StaffWriteInput {
  return {
    display_name: formString(formData, 'display_name'),
    company_name: formString(formData, 'company_name'),
    email: formString(formData, 'email'),
    password: formString(formData, 'password'),
    role: formString(formData, 'role'),
    is_active: formString(formData, 'status') !== 'inactive',
    permissions: formData.getAll('permissions').map((value) => String(value)),
  };
}

export async function createEmployeeAction(formData: FormData) {
  const profile = await requirePermission('employees.manage');
  const result = await createStaff(payloadFrom(formData), profile);
  if (!result.ok) {
    redirect(`/employees/new?error=${encodeURIComponent(result.error)}`);
  }
  redirect(`/employees/${result.value.id}?saved=1`);
}

export async function updateEmployeeAction(formData: FormData) {
  const profile = await requirePermission('employees.manage');
  const id = formString(formData, 'id');
  const result = await updateStaff(id, payloadFrom(formData), profile);
  if (!result.ok) {
    redirect(`/employees/${id}?error=${encodeURIComponent(result.error)}`);
  }
  redirect(`/employees/${id}?saved=1`);
}
