/*
 * Which mascot stands for whom. Purely decorative: the dinosaur for zones in
 * the Americas, the clownfish everywhere else. If both people land in the same
 * group (one of them travelling), the viewer keeps theirs and the partner gets
 * the other, so the two are always told apart.
 */

export type MascotKind = "dino" | "fish";

export function mascotFor(timeZone: string): MascotKind {
  return timeZone.startsWith("America/") ? "dino" : "fish";
}

export function mascotsFor(viewerZone: string, partnerZone: string): { viewer: MascotKind; partner: MascotKind } {
  const viewer = mascotFor(viewerZone);
  const partner = mascotFor(partnerZone);
  return { viewer, partner: partner === viewer ? (viewer === "dino" ? "fish" : "dino") : partner };
}
