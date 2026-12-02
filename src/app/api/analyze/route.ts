import { AnalyzeRequestSchema } from '@/presentation/schemas/analyze-request';
import { analyzeListingUseCase } from '@/application/use-cases/analyze-listing';
import { getAnalyzeDeps } from '@/infrastructure/composition';

export async function POST(req: Request): Promise<Response> {
  const body: unknown = await req.json().catch(() => null);
  const parsed = AnalyzeRequestSchema.safeParse(body);
  if (!parsed.success) return Response.json({ error: 'invalid_input', issues: parsed.error.issues }, { status: 422 });
  const deps = getAnalyzeDeps();
  if (!deps.repo.knownCities().includes(parsed.data.city)) return Response.json({ error: 'unknown_city' }, { status: 422 });
  return Response.json(analyzeListingUseCase(parsed.data, deps));
}
