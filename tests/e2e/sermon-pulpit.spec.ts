import { expect, test } from '@playwright/test'

test.beforeEach(async ({ page }) => {
  const email = `pulpito.${Date.now()}.${Math.floor(Math.random() * 10000)}@igreja.test`
  await page.goto('/cadastro')
  await page.getByLabel('Nome completo *').fill('Pastor Púlpito')
  await page.getByLabel('E-mail *').fill(email)
  await page.getByLabel('Senha *').fill('Sermao2026!')
  await page.getByRole('button', { name: 'Criar conta' }).click()
  await expect(page.getByRole('heading', { name: 'Painel ministerial' })).toBeVisible()
})

test('cria sermão, edita conteúdo com autosave e abre no modo púlpito com timer', async ({ page }) => {
  await page.getByRole('button', { name: 'Novo sermão' }).click()
  await expect(page.getByLabel('Título do sermão')).toBeVisible()

  await page.getByLabel('Título do sermão').fill('A Graça que Salva')
  await page.getByLabel('Título do sermão').blur()
  await expect(page.getByText(/Salvo/).first()).toBeVisible({ timeout: 10_000 })

  const editor = page.locator('.ProseMirror')
  await editor.click()
  await editor.fill('Porque pela graça sois salvos, por meio da fé.')
  await expect(page.getByText(/Salvo/).first()).toBeVisible({ timeout: 10_000 })

  // Navega para o modo púlpito pelo botão do editor
  await page.getByRole('link', { name: /Modo Púlpito/ }).click()
  await expect(page.getByText('A Graça que Salva').first()).toBeVisible()
  await expect(page.getByText(/pela graça sois salvos/).first()).toBeVisible()

  // Inicia o timer e verifica que o contador avança
  const timerButton = page.getByTitle('Iniciar/pausar timer (T)')
  await timerButton.click()
  await expect(page.getByTitle('Iniciar/pausar timer (T)')).toContainText('Pausar')
  const clock = page.locator('.font-mono.font-bold.tabular-nums').first()
  await expect(clock).not.toHaveText('00:00', { timeout: 5_000 })

  // Atalho de teclado pausa o timer
  await page.keyboard.press('t')
  await expect(page.getByTitle('Iniciar/pausar timer (T)')).toContainText('Timer')

  // Encerrar ministração registra no histórico
  await page.getByTitle('Encerrar ministração').click()
  await page.getByRole('button', { name: 'Registrar no histórico e sair' }).click()
  await expect(page).toHaveURL(/\/pulpito$/)

  await page.goto('/historico')
  await expect(page.getByText('A Graça que Salva')).toBeVisible()
})
