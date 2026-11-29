/**
 * Dựng dữ liệu dev cho cổng phụ huynh: một đoàn sinh, một tài khoản vai trò Guardian
 * và liên kết giữa hai bên — tất cả qua API thật của hệ thống (không ghi thẳng DB).
 *
 * Chỉ dùng khi kiểm tra thủ công. Bộ e2e tự dựng và tự dọn dữ liệu của nó
 * (tests/phu-huynh.spec.ts), nên không phụ thuộc script này.
 *
 * Chạy lại nhiều lần được: tài khoản/đoàn sinh đã có thì dùng lại; mật khẩu trong
 * playwright/.auth/phu-huynh.json được kiểm tra lại, chỉ đặt lại khi không còn dùng
 * được. Mật khẩu không in ra màn hình.
 *
 *   node scripts/seed-phu-huynh.mjs
 */
import fs from 'node:fs'
import path from 'node:path'
import crypto from 'node:crypto'

const API = process.env.E2E_API_URL ?? 'http://localhost:5000'
const USERNAME = 'phuhuynh_dev'
const STUDENT_NAME = 'Đoàn sinh Dev Phụ Huynh'
const AUTH_DIR = path.join(process.cwd(), 'playwright', '.auth')
const ACCOUNT_FILE = path.join(AUTH_DIR, 'phu-huynh.json')

function docMatKhauAdmin() {
  const file = path.join(AUTH_DIR, 'password.txt')
  const value = fs.existsSync(file) ? fs.readFileSync(file, 'utf8').trim() : ''
  const password = value || process.env.E2E_PASSWORD
  if (!password) throw new Error('Thiếu mật khẩu admin: chạy bộ e2e trước hoặc đặt E2E_PASSWORD')
  return password
}

async function goi(url, options = {}) {
  const res = await fetch(`${API}${url}`, options)
  const text = await res.text()
  let body
  try { body = text ? JSON.parse(text) : null } catch { body = text }
  if (!res.ok) throw new Error(`${options.method ?? 'GET'} ${url} → ${res.status()}: ${text.slice(0, 300)}`)
  return body
}

async function dangNhap(username, password) {
  return goi('/api/v1/auth/login', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ username, password })
  })
}

async function matKhauConDung(password) {
  try {
    const phien = await dangNhap(USERNAME, password)
    const me = await goi('/api/v1/auth/me', {
      headers: { Authorization: `Bearer ${phien.accessToken}` }
    })
    return me.mustChangePassword === false
  } catch {
    return false
  }
}

const admin = await dangNhap('admin', docMatKhauAdmin())
const adminHeaders = { Authorization: `Bearer ${admin.accessToken}`, 'Content-Type': 'application/json' }

// 1. Vai trò Guardian
const roles = await goi('/api/v1/roles', { headers: adminHeaders })
const guardianRole = roles.find(r => r.code === 'Guardian')
if (!guardianRole) throw new Error('Không tìm thấy vai trò Guardian')

// 2. Đoàn sinh dev
const studentSearch = await goi(`/api/v1/students?search=${encodeURIComponent(STUDENT_NAME)}&page=1&pageSize=20`, { headers: adminHeaders })
const studentItems = studentSearch.items ?? studentSearch.data ?? studentSearch
let student = Array.isArray(studentItems) ? studentItems.find(s => s.fullName === STUDENT_NAME) : null
if (!student) {
  student = await goi('/api/v1/students', {
    method: 'POST',
    headers: adminHeaders,
    body: JSON.stringify({ fullName: STUDENT_NAME, birthDate: '2014-03-03', gender: 'Male' })
  })
  console.log('Đã tạo đoàn sinh dev:', student.code ?? student.id)
} else {
  console.log('Dùng lại đoàn sinh dev:', student.code ?? student.id)
}

// 3. Tài khoản phụ huynh
const userSearch = await goi(`/api/v1/users?search=${USERNAME}&page=1&pageSize=20`, { headers: adminHeaders })
const userItems = userSearch.items ?? userSearch.data ?? userSearch
let parent = Array.isArray(userItems) ? userItems.find(u => u.username === USERNAME) : null
let tempPassword = null
if (!parent) {
  const created = await goi('/api/v1/users', {
    method: 'POST',
    headers: adminHeaders,
    body: JSON.stringify({
      username: USERNAME,
      fullName: 'Phụ Huynh Dev',
      christianName: null,
      email: 'phuhuynh.dev@giaoly.local',
      phoneNumber: '0900000001',
      dateOfBirth: null,
      address: null,
      roleId: guardianRole.id,
      branchId: null
    })
  })
  parent = created.user
  tempPassword = created.temporaryPassword
  console.log('Đã tạo tài khoản phụ huynh:', USERNAME)
} else {
  console.log('Tài khoản phụ huynh đã tồn tại:', USERNAME)
}

// 4. Mật khẩu dev: giữ nếu còn đăng nhập được, nếu không thì đặt lại
let saved = null
try { saved = JSON.parse(fs.readFileSync(ACCOUNT_FILE, 'utf8')) } catch { saved = null }

let parentPassword = saved?.password ?? ''
if (!parentPassword || !(await matKhauConDung(parentPassword))) {
  if (!tempPassword) {
    const reset = await goi(`/api/v1/users/${parent.id}/reset-password`, { method: 'POST', headers: adminHeaders })
    tempPassword = reset.temporaryPassword
  }
  parentPassword = `DevPH@${crypto.randomBytes(9).toString('base64url')}!`
  const phien = await dangNhap(USERNAME, tempPassword)
  await goi('/api/v1/auth/change-password', {
    method: 'POST',
    headers: { Authorization: `Bearer ${phien.accessToken}`, 'Content-Type': 'application/json' },
    body: JSON.stringify({ currentPassword: tempPassword, newPassword: parentPassword })
  })
  console.log('Đã đặt lại mật khẩu dev')
}

// 5. Liên kết phụ huynh ↔ đoàn sinh
const links = await goi(`/api/v1/guardian-links?studentId=${student.id}`, { headers: adminHeaders })
const daLienKet = Array.isArray(links) && links.some(l => l.userId === parent.id)
if (!daLienKet) {
  await goi('/api/v1/guardian-links', {
    method: 'POST',
    headers: adminHeaders,
    body: JSON.stringify({ userId: parent.id, studentId: student.id, relationship: 'Cha' })
  })
  console.log('Đã liên kết phụ huynh với đoàn sinh')
} else {
  console.log('Liên kết phụ huynh ↔ đoàn sinh đã có')
}

fs.mkdirSync(AUTH_DIR, { recursive: true })
fs.writeFileSync(ACCOUNT_FILE, JSON.stringify({
  username: USERNAME,
  password: parentPassword,
  studentCode: student.code,
  studentName: STUDENT_NAME
}, null, 2), { mode: 0o600 })
console.log('Thông tin đăng nhập đã ghi vào', path.relative(process.cwd(), ACCOUNT_FILE))

console.log(JSON.stringify({ username: USERNAME, studentCode: student.code, parentId: parent.id, studentId: student.id }))
