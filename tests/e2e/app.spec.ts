import { expect, test } from '@playwright/test';

test.describe('TOEIC Vocabulary AI - E2E Verification', () => {
  test('renders Landing Page cleanly, toggles interactive tabs and theme, and validates auth forms', async ({
    page,
  }) => {
    const errors: string[] = [];
    page.on('pageerror', (err) => errors.push(err.message));

    await page.goto('/');
    await expect(page.getByRole('heading', { level: 1 })).toContainText('Học 1.250 từ TOEIC');

    // Interactive product preview tabs
    await page.getByRole('button', { name: 'Chấm phát âm' }).click();
    await expect(page.getByText('WAV PCM 16kHz')).toBeVisible();

    await page.getByRole('button', { name: 'Ôn tập FSRS' }).click();
    await expect(page.getByText('Stability')).toBeVisible();

    // Theme toggle
    const themeBtn = page.getByRole('button', { name: 'Chuyển giao diện Sáng / Tối' });
    await themeBtn.click();
    await expect(page.locator('html')).toHaveClass(/dark/);
    await themeBtn.click();
    await expect(page.locator('html')).not.toHaveClass(/dark/);

    // Navigate to Login & test form validation
    await page.getByRole('link', { name: 'Đăng nhập tài khoản' }).click();
    await expect(page).toHaveURL(/\/login/);
    await page.getByRole('button', { name: 'Đăng nhập' }).click();
    await expect(page.getByText('Email không hợp lệ')).toBeVisible();

    // Navigate to Register & test validation
    await page.getByRole('link', { name: 'Đăng ký miễn phí' }).click();
    await expect(page).toHaveURL(/\/register/);
    await page.getByRole('button', { name: 'Đăng ký tài khoản' }).click();
    await expect(page.getByText('Vui lòng nhập họ tên tối thiểu 2 ký tự')).toBeVisible();

    // Navigate to Forgot Password
    await page.goto('/forgot-password');
    await expect(page.getByRole('heading', { name: 'Khôi phục mật khẩu' })).toBeVisible();

    // Unknown route renders 404 NotFoundPage
    await page.goto('/duong-dan-khong-ton-tai');
    await expect(page.getByText('404')).toBeVisible();
    await expect(page.getByText('Không tìm thấy trang bạn yêu cầu')).toBeVisible();

    expect(errors).toEqual([]);
  });

  test('renders mobile responsive viewport cleanly without horizontal overflow', async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto('/');
    const scrollWidth = await page.evaluate(() => document.documentElement.scrollWidth);
    const clientWidth = await page.evaluate(() => document.documentElement.clientWidth);
    expect(scrollWidth).toBeLessThanOrEqual(clientWidth + 1);
  });

  test('protects private routes and shows honest unconfigured notice when Supabase env is absent', async ({
    page,
  }) => {
    await page.goto('/dashboard');
    await expect(page.getByText('Chưa cấu hình kết nối Supabase')).toBeVisible();

    await page.goto('/admin');
    await expect(page.getByText('Chưa cấu hình kết nối Supabase')).toBeVisible();
  });
});
