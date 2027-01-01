import test from 'node:test';
import assert from 'node:assert/strict';
import { authenticateUser } from './auth';
import { UserAccount } from '../types';

const SAMPLE_USERS: UserAccount[] = [
  {
    id: 'usr-1',
    username: 'superadmin',
    password: '123',
    nama: 'Maryati',
    nip: '199011032019031009',
    jabatan: 'Super Admin Kepegawaian',
    role: 'super_admin',
    aktif: true,
  },
  {
    id: 'usr-2',
    username: 'kepegawaian',
    password: '123',
    nama: 'Yohanis B. Neno',
    nip: '196902141994031008',
    jabatan: 'Kasubag Umum & Kepegawaian',
    role: 'admin_kepegawaian',
    aktif: false,
  },
];

test('authenticateUser matches username case-insensitively and resolves role', () => {
  const res = authenticateUser(SAMPLE_USERS, '  SuperAdmin ', '123');
  assert.equal(res.ok, true);
  assert.equal(res.user?.id, 'usr-1');
  assert.equal(res.user?.role, 'super_admin');
});

test('authenticateUser rejects wrong password or empty fields', () => {
  assert.equal(authenticateUser(SAMPLE_USERS, '', '123').ok, false);
  assert.equal(authenticateUser(SAMPLE_USERS, 'superadmin', 'wrong').ok, false);
});

test('authenticateUser rejects inactive accounts', () => {
  const res = authenticateUser(SAMPLE_USERS, 'kepegawaian', '123');
  assert.equal(res.ok, false);
  assert.match(res.error || '', /dinonaktifkan/i);
});
