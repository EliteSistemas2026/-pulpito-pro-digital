import { route } from '@/lib/api-utils'
import { getDashboard } from '@/lib/repositories/life'

export const GET = route(async (userId) => Response.json(await getDashboard(userId)))
