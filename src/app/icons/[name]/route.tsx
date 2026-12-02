import { brandIcon } from "@/lib/brand-icon";

/* PNG icons for the web manifest: /icons/icon-192.png, /icons/icon-512.png, /icons/maskable-512.png. */

const ICONS: Record<string, { size: number; padded: boolean }> = {
  "icon-192.png": { size: 192, padded: false },
  "icon-512.png": { size: 512, padded: false },
  "maskable-512.png": { size: 512, padded: true },
};

export function generateStaticParams() {
  return Object.keys(ICONS).map((name) => ({ name }));
}

export async function GET(_request: Request, { params }: { params: Promise<{ name: string }> }) {
  const icon = ICONS[(await params).name];
  if (!icon) return new Response("Not found.", { status: 404 });
  return brandIcon(icon.size, icon.padded);
}
