import { z } from 'zod';
import { authenticated } from '../../../../lib/auth';
import { listGmailMessages } from '../../../../lib/gmail-records';
export const dynamic = 'force-dynamic';
const categories = ['application', 'interview', 'assessment', 'recruiter', 'rejection', 'company', 'other'] as const;
export async function GET(request: Request) { if (!await authenticated()) return Response.json({ error: 'Sign in required' }, { status: 401 }); const category = z.enum(categories).safeParse(new URL(request.url).searchParams.get('category')); return Response.json({ messages: listGmailMessages(category.success ? category.data : undefined) }, { headers: { 'Cache-Control': 'private, no-store' } }); }
