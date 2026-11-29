import { test, expect } from '@playwright/test'
import fs from 'node:fs'
import { moTrangChiuNguoi } from './support/navigation'

/**
 * Cổng phụ huynh với tài khoản thật (vai trò Guardian, đã liên kết đoàn sinh).
 *
 * Tài khoản do `node scripts/seed-phu-huynh.mjs` dựng qua API và ghi thông tin
 * (không chứa mật khẩu trong mã) vào playwright/.auth/phu-huynh.json.
 */
const ACCOUNT_FILE = 'playwright/.auth/phu-huynh.json'

interface TaiKhoanPhuHuynh {
  username: string
  password: string
  studentCode: string
  studentName: string
}

function docTaiKhoan(): TaiKhoanPhuHuynh {
  if (!fs.existsSync(ACCOUNT_FILE)) {
    throw new Error(`Thiếu ${ACCOUNT_FILE}: chạy "node scripts/seed-phu-huynh.mjs" trước khi test`)
  }
  return JSON.parse(fs.readFileSync(ACCOUNT_FILE, 'utf8')) as TaiKhoanPhuHuynh
}

test.describe('web-portal - cổng phụ huynh', () => {
  test.describe.configure({ timeout: 180_000 })

  test('phụ huynh đăng nhập thấy đúng con và hồ sơ thật của mình', async ({ page }) => {
    const taiKhoan = docTaiKhoan()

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
    await usernameInput.fill(taiKhoan.username)
    await page.locator('input[autocomplete="current-password"]').fill(taiKhoan.password)
    await page.locator('button[type="submit"]').click()

    // Vai trò Guardian được đưa thẳng vào cổng phụ huynh, không vào /admin.
    await expect(page, 'đăng nhập phụ huynh phải vào /phu-huynh').toHaveURL(/\/phu-huynh/, { timeout: 30_000 })
    await expect(page.locator('h1').first()).toContainText('Cổng Thông Tin Phụ Huynh')

    // Con đã liên kết hiện đúng tên và mã đoàn sinh lấy từ API.
    await expect(page.getByRole('heading', { name: taiKhoan.studentName })).toBeVisible({ timeout: 30_000 })
    await expect(page.locator('body')).toContainText(taiKhoan.studentCode)

    // Trang hồ sơ cá nhân dùng dữ liệu tài khoản thật, không còn dữ liệu giả cứng.
    await moTrangChiuNguoi(page, '/profile')
    await expect(page.locator('h1').first()).toContainText('Phụ Huynh Dev', { timeout: 30_000 })
    await expect(page.locator('body')).toContainText(taiKhoan.username)
    await expect(page.getByRole('heading', { name: 'Hồ Sơ Các Con Đã Liên Kết' })).toBeVisible()
    await expect(page.locator('body')).toContainText(taiKhoan.studentName)
    await expect(page.locator('body'), 'không được hiện hồ sơ giả cứng cũ').not.toContainText('Maria Nguyễn Văn A')
    await expect(page.locator('body')).not.toContainText('maria.a@example.com')
  })
})
