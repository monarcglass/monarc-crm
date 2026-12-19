import { clockPath, workerByToken } from "@/modules/time/workers";

export const dynamic = "force-dynamic";

/**
 * Lets a worker install their clock page on their phone like an app: it gets the MONARC
 * icon on the home screen and opens full screen at their own link. Still the same web page.
 */
export async function GET(_: Request, { params }: { params: Promise<{ token: string }> }) {
  const { token } = await params;
  if (!(await workerByToken(token))) return new Response("Not found", { status: 404 });
  const start = clockPath(token);
  return Response.json(
    {
      name: "MONARC Time",
      short_name: "MONARC Time",
      description: "Clock on and off for MONARC jobs.",
      id: start,
      start_url: start,
      scope: start,
      display: "standalone",
      orientation: "portrait",
      background_color: "#191919",
      theme_color: "#191919",
      icons: [
        { src: "/clock-icon-192.png", sizes: "192x192", type: "image/png", purpose: "any" },
        { src: "/clock-icon-512.png", sizes: "512x512", type: "image/png", purpose: "any" },
        { src: "/clock-icon-512.png", sizes: "512x512", type: "image/png", purpose: "maskable" },
      ],
    },
    { headers: { "Content-Type": "application/manifest+json" } },
  );
}
