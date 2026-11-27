import { getPoem } from "@/lib/data";
import { decodeRouteSegment } from "@/lib/format";
import { getPoemProsody } from "@/lib/prosody-data";
import { toProsodyPayload } from "@/lib/prosody";

interface ProsodyRouteProps {
  params: Promise<{ corpus: string; id: string }>;
}

export const dynamic = "force-dynamic";

export async function GET(_request: Request, { params }: ProsodyRouteProps) {
  const routeParams = await params;
  const corpus = decodeRouteSegment(routeParams.corpus);
  const id = decodeRouteSegment(routeParams.id);
  const poem = getPoem(corpus, id);
  if (!poem) {
    return Response.json({ error: "作品未找到。" }, { status: 404 });
  }
  const analysis = getPoemProsody(poem);
  return Response.json(
    analysis ? toProsodyPayload(analysis) : {
      status: "unavailable",
      message: "当前作品无法进行声韵分析。",
    },
  );
}
