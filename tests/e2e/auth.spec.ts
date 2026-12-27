import { expect, test } from '@playwright/test'

const uniqueEmail = () => `pastor.${Date.now()}.${Math.floor(Math.random() * 10000)}@igreja.test`
const password = 'Sermao2026!'

test('cadastro, logout e login com isolamento de sessão', async ({ page }) => {
  const email = uniqueEmail()
  await page.goto('/cadastro')
  await page.getByLabel('Nome completo *').fill('Pastor E2E')
  await page.getByLabel('E-mail *').fill(email)
  await page.getByLabel('Senha *').fill(password)
  await page.getByLabel('Nome ministerial').fill('Pr. E2E')
  await page.getByLabel('Igreja').fill('Igreja Teste')
  await page.getByRole('button', { name: 'Criar conta' }).click()

  await expect(page).toHaveURL(/\/$/)
  await expect(page.getByRole('heading', { name: 'Painel ministerial' })).toBeVisible()
  await expect(page.getByText('Total de sermões')).toBeVisible()

  // Logout pelo menu da conta
  await page.getByRole('button', { name: 'Conta do usuário' }).click()
  await page.getByRole('menuitem', { name: 'Sair com segurança' }).click()
  await expect(page).toHaveURL(/\/login/)

  // Login inválido mostra erro sem autenticar
  await page.getByLabel('E-mail').fill(email)
  await page.getByLabel('Senha').fill('senhaErrada1')
  await page.getByRole('button', { name: 'Entrar' }).click()
  await expect(page.getByText(/E-mail ou senha incorretos/i)).toBeVisible()

  // Login válido restaura o painel
  await page.getByLabel('Senha').fill(password)
  await page.getByRole('button', { name: 'Entrar' }).click()
  await expect(page).toHaveURL(/\/$/)
  await expect(page.getByRole('heading', { name: 'Painel ministerial' })).toBeVisible()
})
