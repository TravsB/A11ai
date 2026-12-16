import { Router } from "express";
import { validateScanUrl } from "../lib/url-validator";
import { scanUrl } from "../lib/wcag-scanner";

const router = Router();

router.post("/public/scan-preview", async (req, res) => {
  const { url } = req.body as { url?: string };
  const validated = validateScanUrl(url ?? "");
  if (!validated.valid || !validated.url) {
    res.status(400).json({ error: validated.error ?? "Invalid URL." });
    return;
  }

  let result: Awaited<ReturnType<typeof scanUrl>>;
  try {
    result = await scanUrl(validated.url.toString());
  } catch (err) {
    const msg = err instanceof Error ? err.message : "Failed to scan URL.";
    res.status(422).json({ error: msg });
    return;
  }

  const allIssues = result.issues;
  const top3 = result.issues.slice(0, 3);

  res.json({
    score: result.score,
    totalIssues: result.issues.length,
    issues: allIssues,
    preview: top3,
    teaser:
      result.issues.length > 3
        ? `+ ${result.issues.length - 3} more issue${result.issues.length - 3 !== 1 ? "s" : ""} — open Live Studio for full details`
        : null,
  });
});

export default router;
