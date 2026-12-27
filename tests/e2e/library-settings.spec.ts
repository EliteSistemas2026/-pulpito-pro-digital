import { expect, test } from '@playwright/test'

test.beforeEach(async ({ page }) => {
  const email = `biblioteca.${Date.now()}.${Math.floor(Math.random() * 10000)}@igreja.test`
  await page.goto('/cadastro')
  await page.getByLabel('Nome completo *').fill('Pastor Biblioteca')
  await page.getByLabel('E-mail *').fill(email)
  await page.getByLabel('Senha *').fill('Sermao2026!')
  await page.getByRole('button', { name: 'Criar conta' }).click()
  await expect(page.getByRole('heading', { name: 'Painel ministerial' })).toBeVisible()
})

test('bíblia, pesquisa, configurações e página offline funcionam', async ({ page }) => {
  await page.goto('/biblia')
  await expect(page.getByRole('heading', { name: 'Bíblia e referências' })).toBeVisible()
  await page.getByPlaceholder(/Ir para referência/).fill('João 3.16')
  await page.getByRole('button', { name: 'Ir', exact: true }).click()
  await expect(page.getByRole('heading', { name: 'João 3' })).toBeVisible()
  await expect(page.getByText(/Porque Deus amou o mundo de tal maneira/)).toBeVisible()

  await page.goto('/pesquisa')
  await expect(page.getByRole('heading', { name: 'Pesquisa global' })).toBeVisible()

  await page.goto('/configuracoes')
  await expect(page.getByRole('heading', { name: 'Configurações' })).toBeVisible()
  await page.getByRole('combobox').first().click()
  await page.getByRole('option', { name: /Escuro/ }).click()
  await page.getByRole('button', { name: 'Salvar preferências' }).click()
  await expect(page.getByText('Preferências salvas.')).toBeVisible()

  await page.goto('/offline')
  await expect(page.getByRole('heading', { name: 'Modo offline e sincronização' })).toBeVisible()
  await expect(page.getByText('Online')).toBeVisible()
  await page.getByRole('button', { name: 'Limpar dados locais' }).click()
  await page.getByRole('button', { name: 'Limpar', exact: true }).click()
  await expect(page.getByText('Cache, fila e dados locais removidos com segurança.')).toBeVisible()
})
