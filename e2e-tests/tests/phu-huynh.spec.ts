import { test, expect, type APIRequestContext, type APIResponse } from '@playwright/test'
import { dangNhapApi } from './support/api'
import { moTrangChiuNguoi } from './support/navigation'

/**
 * Cổng phụ huynh với tài khoản thật (vai trò Guardian, đã liên kết đoàn sinh).
 *
 * Toàn bộ dữ liệu được dựng và dọn qua API của chính hệ thống, nên chạy được trên
 * database trống (CI) mà không cần seed tay. `scripts/seed-phu-huynh.mjs` chỉ còn
 * dùng cho việc kiểm tra thủ công.
 */
const API = process.env.E2E_API_URL ?? 'http://localhost:5000'

interface PhuHuynhFixture {
  username: string
  password: string
  fullName: string
  studentName: string
  studentCode: string
}

let fixture: PhuHuynhFixture

/**
 * Những gì đã tạo được, ghi lại ngay sau mỗi bước để `afterAll` dọn được cả khi
 * `beforeAll` hỏng giữa đường (ví dụ tạo xong đoàn sinh nhưng lỗi ở bước tài khoản).
 */
const daTao: { studentId?: string, userId?: string, linkId?: string } = {}

async function docJson<T>(res: APIResponse, moTa: string): Promise<T> {
  if (!res.ok()) throw new Error(`${moTa} thất bại (HTTP ${res.status()}): ${(await res.text()).slice(0, 300)}`)
  return (await res.json()) as T
}

/** Đăng nhập API, chờ qua cửa sổ 10 lượt/phút nếu bị giới hạn. */
async function dangNhapApiBang(request: APIRequestContext, username: string, password: string) {
  for (let lan = 0; lan < 4; lan++) {
    const res = await request.post(`${API}/api/v1/auth/login`, { data: { username, password } })
    if (res.ok()) return (await res.json()) as { accessToken: string }
    if (res.status() !== 429) {
      throw new Error(`Đăng nhập ${username} thất bại (HTTP ${res.status()}): ${(await res.text()).slice(0, 200)}`)
    }
    await new Promise(resolve => setTimeout(resolve, 20_000))
  }
  throw new Error(`Đăng nhập ${username} bị giới hạn quá lâu`)
}

test.describe('web-portal - cổng phụ huynh', () => {
  test.describe.configure({ timeout: 180_000 })

  test.beforeAll(async ({ request }, testInfo) => {
    // Hook mặc định 30s; cả bộ e2e dùng chung giới hạn 10 lượt đăng nhập/phút mỗi IP
    // nên bước dựng dữ liệu có thể phải chờ cửa sổ giới hạn.
    testInfo.setTimeout(180_000)

    const token = await dangNhapApi(request)
    const headers = { Authorization: `Bearer ${token}` }
    const stamp = Date.now().toString().slice(-6)

    const roles = await docJson<Array<{ id: string, code: string }>>(
      await request.get(`${API}/api/v1/roles`, { headers }),
      'Lấy danh sách vai trò'
    )
    const vaiTroGuardian = roles.find(r => r.code === 'Guardian')
    if (!vaiTroGuardian) throw new Error('Không tìm thấy vai trò Guardian')

    const studentName = `E2E Phụ Huynh ${stamp}`
    const student = await docJson<{ id: string, code: string }>(
      await request.post(`${API}/api/v1/students`, {
        headers,
        data: { fullName: studentName, birthDate: '2014-03-03', gender: 'Male' }
      }),
      'Tạo đoàn sinh cho cổng phụ huynh'
    )
    daTao.studentId = student.id

    // Tài khoản mới bắt buộc đổi mật khẩu tạm ở lần đăng nhập đầu.
    const username = `e2e_ph_${stamp}`
    const fullName = `E2E Phụ Huynh ${stamp}`
    const created = await docJson<{ user: { id: string }, temporaryPassword: string }>(
      await request.post(`${API}/api/v1/users`, {
        headers,
        data: {
          username,
          fullName,
          christianName: null,
          email: null,
          phoneNumber: null,
          dateOfBirth: null,
          address: null,
          roleId: vaiTroGuardian.id,
          branchId: null
        }
      }),
      'Tạo tài khoản phụ huynh'
    )
    daTao.userId = created.user.id

    const password = `E2ePH@${stamp}!`
    const phienTam = await dangNhapApiBang(request, username, created.temporaryPassword)
    const doi = await request.post(`${API}/api/v1/auth/change-password`, {
      headers: { Authorization: `Bearer ${phienTam.accessToken}` },
      data: { currentPassword: created.temporaryPassword, newPassword: password }
    })
    if (!doi.ok()) throw new Error(`Đổi mật khẩu phụ huynh thất bại (HTTP ${doi.status()})`)

    const link = await docJson<{ id: string }>(
      await request.post(`${API}/api/v1/guardian-links`, {
        headers,
        data: { userId: created.user.id, studentId: student.id, relationship: 'Cha' }
      }),
      'Liên kết phụ huynh với đoàn sinh'
    )
    daTao.linkId = link.id

    fixture = {
      username,
      password,
      fullName,
      studentName,
      studentCode: student.code
    }
  })

  test.afterAll(async ({ request }) => {
    if (!daTao.studentId && !daTao.userId && !daTao.linkId) return

    let headers: { Authorization: string }
    try {
      headers = { Authorization: `Bearer ${await dangNhapApi(request)}` }
    } catch {
      // Không đăng nhập được thì không thể dọn; để lại dữ liệu có tiền tố E2E.
      return
    }

    const loi: string[] = []
    const don = async (moTa: string, goi: () => Promise<APIResponse>) => {
      try {
        const res = await goi()
        // 404: lần chạy trước đã dọn hoặc beforeAll dừng trước bước này.
        if (![200, 404].includes(res.status())) loi.push(`${moTa}: HTTP ${res.status()}`)
      } catch (e) {
        loi.push(`${moTa}: ${(e as Error).message}`)
      }
    }

    // Thứ tự: bỏ liên kết → xoá đoàn sinh → vô hiệu hoá tài khoản (API chưa có xoá user).
    if (daTao.linkId) {
      await don('xoá liên kết phụ huynh', () =>
        request.delete(`${API}/api/v1/guardian-links/${daTao.linkId}`, { headers }))
    }
    if (daTao.studentId) {
      await don('xoá đoàn sinh', () =>
        request.delete(`${API}/api/v1/students/${daTao.studentId}`, { headers }))
    }
    if (daTao.userId) {
      await don('vô hiệu hoá tài khoản phụ huynh', () =>
        request.post(`${API}/api/v1/users/${daTao.userId}/deactivate`, { headers }))
    }

    expect(loi, 'dọn dữ liệu e2e cổng phụ huynh').toEqual([])
  })

  test('phụ huynh đăng nhập thấy đúng con và hồ sơ thật của mình', async ({ page }) => {
    await moTrangChiuNguoi(page, '/dang-nhap')
    const usernameInput = page.locator('input[autocomplete="username"]')
    await expect(usernameInput).toBeVisible({ timeout: 60_000 })
    // Chờ Nuxt hydrate xong, nếu không submit thành GET native và mật khẩu lộ trên URL.
    await page.waitForFunction(() => {
      const el = document.querySelector('#__nuxt') as (HTMLElement & { __vue_app__?: unknown }) | null
      return Boolean(el && el.__vue_app__)
    }, undefined, { timeout: 30_000 })
    // Hydration của trang có thể render lại form và xoá giá trị vừa điền.
    await page.waitForLoadState('networkidle')
    await page.waitForTimeout(1000)
    await usernameInput.fill(fixture.username)
    await page.locator('input[autocomplete="current-password"]').fill(fixture.password)
    await page.locator('button[type="submit"]').click()

    // Vai trò Guardian được đưa thẳng vào cổng phụ huynh, không vào /admin.
    await expect(page, 'đăng nhập phụ huynh phải vào /phu-huynh').toHaveURL(/\/phu-huynh/, { timeout: 30_000 })
    await expect(page.locator('h1').first()).toContainText('Cổng Thông Tin Phụ Huynh')

    // Con vừa liên kết hiện đúng tên và mã đoàn sinh lấy từ API.
    await expect(page.getByRole('heading', { name: fixture.studentName })).toBeVisible({ timeout: 30_000 })
    await expect(page.locator('body')).toContainText(fixture.studentCode)

    // Trang hồ sơ cá nhân dùng dữ liệu tài khoản thật, không còn dữ liệu giả cứng.
    await moTrangChiuNguoi(page, '/profile')
    await expect(page.locator('h1').first()).toContainText(fixture.fullName, { timeout: 30_000 })
    await expect(page.locator('body')).toContainText(fixture.username)
    await expect(page.getByRole('heading', { name: 'Hồ Sơ Các Con Đã Liên Kết' })).toBeVisible()
    await expect(page.locator('body')).toContainText(fixture.studentName)
    await expect(page.locator('body'), 'không được hiện hồ sơ giả cứng cũ').not.toContainText('Maria Nguyễn Văn A')
    await expect(page.locator('body')).not.toContainText('maria.a@example.com')
  })
})
