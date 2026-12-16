import test from 'node:test';
import assert from 'node:assert/strict';
import {
  DYNAMIC_ROLES,
  validateRoleCode,
  createUser,
  updateUser,
  getUserRoleAssignments
} from '../src/domain/users-roles.js';
import { ERROR_CODES } from '../src/domain/errors.js';

test('T1: DYNAMIC_ROLES chứa đủ 6 vai trò động và validateRoleCode kiểm tra chặt', () => {
  const keys = Object.keys(DYNAMIC_ROLES);
  assert.deepEqual(keys, ['LEADER', 'KE_TOAN', 'KIEM_KE', 'TRIEN_KHAI', 'VAN_HANH', 'GIAM_SAT']);
  assert.equal(validateRoleCode('KE_TOAN'), 'KE_TOAN');
  assert.throws(
    () => validateRoleCode('ADMIN_CO_DINH'),
    (err) => err.code === ERROR_CODES.INVALID_INPUT
  );
  assert.throws(
    () => validateRoleCode(null),
    (err) => err.code === ERROR_CODES.INVALID_INPUT
  );
});

test('T1: createUser và updateUser kiểm tra input null, rỗng và cập nhật hợp lệ', () => {
  assert.throws(
    () => createUser(null, []),
    (err) => err.code === ERROR_CODES.INVALID_INPUT
  );
  assert.throws(
    () => createUser({ fullName: '   ' }, []),
    (err) => err.code === ERROR_CODES.INVALID_INPUT
  );

  const user = createUser(
    {
      id: 'u-1',
      fullName: 'Nguyễn Văn An',
      phone: '0912345678',
      email: 'an@vntech.vn',
      department: 'Phòng Dự án'
    },
    []
  );
  assert.equal(user.id, 'u-1');
  assert.equal(user.fullName, 'Nguyễn Văn An');
  assert.equal(user.active, true);
  assert.equal('role' in user, false);

  const updated = updateUser('u-1', { phone: '0988000111', active: false }, [user]);
  assert.equal(updated.phone, '0988000111');
  assert.equal(updated.active, false);

  assert.throws(
    () => updateUser('u-khong-ton-tai', { fullName: 'B' }, [user]),
    (err) => err.code === ERROR_CODES.ENTITY_NOT_FOUND
  );
});

test('T1: Một nhân sự giữ các vai trò động khác nhau ở từng bước và từng dự án', () => {
  const projects = [
    { id: 'p-1', name: 'Gói thầu 04 Yên Bài', leaderId: 'u-2' },
    { id: 'p-2', name: 'Dự án Ba Vì', leaderId: 'u-1' }
  ];
  const steps = [
    {
      id: 's-1',
      projectId: 'p-1',
      code: 'B3',
      name: 'Đối tiền đợt 1',
      assigneeId: 'u-1',
      roleCode: 'KE_TOAN',
      tasks: []
    },
    {
      id: 's-2',
      projectId: 'p-1',
      code: 'B4',
      name: 'Kiểm kê kho',
      assigneeId: 'u-2',
      roleCode: 'KIEM_KE',
      tasks: [
        { id: 't-1', name: 'Kiểm đếm tivi', assigneeId: 'u-1', roleCode: 'KIEM_KE' }
      ]
    },
    {
      id: 's-3',
      projectId: 'p-2',
      code: 'B1',
      name: 'Triển khai lắp đặt',
      assigneeId: 'u-1',
      roleCode: 'TRIEN_KHAI',
      tasks: []
    }
  ];

  const assignments = getUserRoleAssignments('u-1', projects, steps);
  assert.equal(assignments.length, 4);
  assert.equal(assignments[0].roleCode, 'LEADER');
  assert.equal(assignments[0].scope, 'PROJECT');
  assert.equal(assignments[1].roleCode, 'KE_TOAN');
  assert.equal(assignments[2].roleCode, 'KIEM_KE');
  assert.equal(assignments[2].scope, 'TASK');
  assert.equal(assignments[3].roleCode, 'TRIEN_KHAI');
  assert.equal(assignments[3].projectId, 'p-2');
});
