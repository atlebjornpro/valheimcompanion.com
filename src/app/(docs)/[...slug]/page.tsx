import fs from "node:fs/promises";
import path from "node:path";
import matter from "gray-matter";
import Link from "next/link";
import { notFound } from "next/navigation";
import { MDXRemote } from "next-mdx-remote/rsc";
import remarkGfm from "remark-gfm";
import rehypeSlug from "rehype-slug";
import rehypeAutolinkHeadings from "rehype-autolink-headings";
import type { AnchorHTMLAttributes } from "react";
import { createPageMetadata, SITE_NAME, SITE_URL } from "../../../config/metadata";
import ServerConfigGenerator from "../../../components/ServerConfigGenerator";
import WorldMigrationChecklist from "../../../components/WorldMigrationChecklist";
import DatHostBanner from "../../../components/DatHostBanner";
import HostingRecommendations from "../../../components/HostingRecommendations";
import TrackedAnchor from "../../../components/TrackedAnchor";
import ManagedHostingCallout from "../../../components/ManagedHostingCallout";
import { extractFaq } from "../../../utils/faq";

type RouteParams = { slug?: string[] };
type Doc = { content: string; frontmatter: { title: string; description: string; updated?: string; category?: string; biome?: string; sourceCount?: number; type?: string } };

async function getContentFiles(directory: string): Promise<string[]> {
  const entries = await fs.readdir(directory, { withFileTypes: true });
  return (await Promise.all(entries.map((entry) => {
    const target = path.join(directory, entry.name);
    return entry.isDirectory() ? getContentFiles(target) : target;
  }))).flat();
}

export async function generateStaticParams() {
  const contentRoot = path.join(process.cwd(), "content");
  return (await getContentFiles(contentRoot))
    .filter((file) => file.endsWith(".mdx"))
    .map((file) => ({ slug: path.relative(contentRoot, file).replace(/\\/g, "/").replace(/\.mdx$/, "").split("/") }));
}

async function getDoc(slugParts: string[]): Promise<Doc | null> {
  try {
    const raw = await fs.readFile(path.join(process.cwd(), "content", slugParts.join("/") + ".mdx"), "utf8");
    const { content, data } = matter(raw);
    return { content, frontmatter: { title: String(data.title ?? "Untitled"), description: String(data.description ?? ""), updated: data.updated ? String(data.updated) : undefined, category: data.category ? String(data.category) : undefined, biome: data.biome ? String(data.biome) : undefined, sourceCount: data.sourceCount ? Number(data.sourceCount) : undefined, type: data.type ? String(data.type) : undefined } };
  } catch { return null; }
}

function extractHowToSteps(content: string) {
  const match = content.match(/^## (How to obtain|How to reach it|How to trigger it)\s*$([\s\S]*?)(?=^##\s|(?![\s\S]))/m);
  if (!match) return [];
  return [...match[2].matchAll(/^\d+\.\s+(.+)$/gm)].map((step) => step[1].replace(/\[([^\]]+)\]\([^)]+\)/g, "$1"));
}

async function getCollectionEntries(directory: "items" | "world/locations") {
  const root = path.join(process.cwd(), "content", ...directory.split("/"));
  const files = (await fs.readdir(root)).filter((file) => file.endsWith(".mdx"));
  return Promise.all(files.map(async (file) => {
    const { data } = matter(await fs.readFile(path.join(root, file), "utf8"));
    return { name: String(data.title ?? file.replace(/\.mdx$/, "")), url: `${SITE_URL}/${directory}/${file.replace(/\.mdx$/, "")}` };
  }));
}

function MdxLink(props: AnchorHTMLAttributes<HTMLAnchorElement>) {
  const external = typeof props.href === "string" && /^https?:\/\//.test(props.href);
  // Preserve any rel values already set on the link (e.g. "sponsored" on
  // affiliate links) instead of clobbering them — just make sure "noopener"
  // is present for external links.
  const rel = external
    ? Array.from(new Set([...(props.rel ?? "").split(/\s+/).filter(Boolean), "noopener"])).join(" ")
    : props.rel;
  return <TrackedAnchor {...props} rel={rel} target={external ? "_blank" : props.target} />;
}

const relatedMap: Record<string, { href: string; label: string }[]> = {
  "/patch-notes/v1-0-32": [{ href: "/patch-notes", label: "Patch notes" }, { href: "/patch-notes/v1-0-31", label: "Previous: 1.0.31" }, { href: "/world/world-modifiers", label: "World modifiers" }, { href: "/servers/updating-a-server", label: "Update a dedicated server" }],
  "/patch-notes/v1-0-31": [{ href: "/patch-notes", label: "Patch notes" }, { href: "/patch-notes/v1-0-32", label: "Next: 1.0.32" }, { href: "/patch-notes/v1-0-30", label: "Previous: 1.0.30" }, { href: "/valheim-1-0/achievements-cheats", label: "Achievement eligibility" }],
  "/patch-notes/v1-0-30": [{ href: "/patch-notes", label: "Patch notes" }, { href: "/patch-notes/v1-0-31", label: "Next: 1.0.31" }, { href: "/patch-notes/v1-0-21", label: "Previous: 1.0.21" }, { href: "/world/locations/forge-of-potential", label: "Forge of Potential" }, { href: "/servers/world-backup-restore", label: "World backup and restore" }],
  "/patch-notes/v1-0-21": [{ href: "/patch-notes", label: "Patch notes" }, { href: "/patch-notes/v1-0-30", label: "Next: 1.0.30" }, { href: "/patch-notes/v1-0-20", label: "Previous: 1.0.20" }, { href: "/deep-north", label: "Deep North guide" }],
  "/patch-notes/v1-0-20": [{ href: "/patch-notes", label: "Patch notes" }, { href: "/patch-notes/v1-0-21", label: "Next: 1.0.21" }, { href: "/patch-notes/v1-0-17", label: "Previous: 1.0.17" }, { href: "/servers/updating-a-server", label: "Update a dedicated server" }, { href: "/world/locations/forge-of-potential", label: "Forge of Potential" }],
  "/patch-notes/v1-0-17": [{ href: "/patch-notes", label: "Patch notes" }, { href: "/patch-notes/v1-0-20", label: "Next: 1.0.20" }, { href: "/patch-notes/v1-0-16", label: "Previous: 1.0.16" }, { href: "/servers/world-backup-restore", label: "World backup and restore" }],
  "/patch-notes/v1-0-16": [{ href: "/patch-notes", label: "Patch notes" }, { href: "/patch-notes/v1-0-17", label: "Next: 1.0.17" }, { href: "/patch-notes/v1-0-15", label: "Previous: 1.0.15" }, { href: "/deep-north", label: "Deep North guide" }],
  "/patch-notes/v1-0-15": [{ href: "/patch-notes", label: "Patch notes" }, { href: "/patch-notes/v1-0-16", label: "Next: 1.0.16" }, { href: "/patch-notes/v1-0-14", label: "Previous: 1.0.14" }, { href: "/servers/world-backup-restore", label: "World backup and restore" }],
  "/patch-notes/v1-0-14": [{ href: "/patch-notes", label: "Patch notes" }, { href: "/patch-notes/v1-0-15", label: "Next: 1.0.15" }, { href: "/patch-notes/v1-0-12", label: "Previous: 1.0.12" }, { href: "/servers/server-not-showing", label: "Server connection troubleshooting" }],
  "/patch-notes/v1-0-12": [{ href: "/patch-notes", label: "Patch notes" }, { href: "/patch-notes/v1-0-10", label: "All-platform hotfix" }, { href: "/valheim-1-0/achievements-cheats", label: "Achievement eligibility" }, { href: "/servers/world-backup-restore", label: "World backup and restore" }],
  "/patch-notes/v1-0-10": [{ href: "/patch-notes", label: "Patch notes" }, { href: "/patch-notes/v1-0-12", label: "Steam hotfix" }, { href: "/world/regions/deep-north", label: "Deep North" }, { href: "/servers/updating-a-server", label: "Server update checklist" }],
  "/patch-notes/v1-0-release": [{ href: "/patch-notes", label: "Patch notes" }, { href: "/deep-north", label: "Deep North" }, { href: "/servers/updating-a-server", label: "Update a server" }, { href: "/bosses/kall-fimbulbringer", label: "Kall Fimbulbringer" }],
  "/patch-notes": [{ href: "/patch-notes/v1-0-32", label: "Latest: 1.0.32" }, { href: "/patch-notes/v1-0-30", label: "Forge and backup changes: 1.0.30" }, { href: "/patch-notes/v1-0-21", label: "Kall and food fixes: 1.0.21" }, { href: "/updates", label: "Updates and known issues" }, { href: "/deep-north", label: "Deep North guide" }, { href: "/servers/updating-a-server", label: "Update a dedicated server" }],
  "/bosses/kall-fimbulbringer": [{ href: "/world/regions/deep-north", label: "Deep North biome" }, { href: "/deep-north", label: "Deep North guide" }, { href: "/bosses/fader", label: "Previous: Fader" }, { href: "/bosses", label: "Boss guide" }, { href: "/patch-notes/v1-0-release", label: "1.0 release notes" }],
  "/world/regions/deep-north": [{ href: "/deep-north", label: "Deep North guide" }, { href: "/bosses/kall-fimbulbringer", label: "Boss: Kall Fimbulbringer" }, { href: "/world/regions/ashlands", label: "Previous: Ashlands" }, { href: "/world", label: "World guide" }, { href: "/patch-notes", label: "Patch notes" }],
  "/updates": [{ href: "/valheim-1-0", label: "Valheim 1.0 release hub" }, { href: "/valheim-1-0/preparation-checklist", label: "Launch preparation checklist" }, { href: "/servers/updating-a-server", label: "Update a dedicated server" }, { href: "/servers/server-not-showing", label: "Connection troubleshooting" }, { href: "/patch-notes", label: "Patch notes archive" }, { href: "/deep-north", label: "Deep North guide" }],
  "/guides/getting-started": [{ href: "/progression/roadmap", label: "Progression roadmap" }, { href: "/world", label: "World and biome guide" }, { href: "/resources/food-and-cooking", label: "Food and cooking" }, { href: "/servers/dedicated-server-setup", label: "Dedicated server setup" }, { href: "/patch-notes", label: "patch notes" }, { href: "/servers/existing-world-vs-new-world", label: "existing world versus new world" }, { href: "/builds/base-building-guide", label: "building and base-location guide" }],
  "/valheim-1-0": [{ href: "/valheim-1-0/preparation-checklist", label: "1.0 preparation checklist" }, { href: "/deep-north", label: "Deep North coverage" }, { href: "/servers/existing-world-vs-new-world", label: "Existing or new world?" }, { href: "/valheim-1-0/system-requirements-download-size", label: "Requirements and download size" }, { href: "/patch-notes", label: "Patch notes" }, { href: "/valheim-1-0/achievements-cheats", label: "Achievements and cheats" }],
  "/valheim-1-0/preparation-checklist": [{ href: "/valheim-1-0", label: "Valheim 1.0 release hub" }, { href: "/servers/world-backup-restore", label: "Back up and restore a world" }, { href: "/servers/existing-world-vs-new-world", label: "Existing or new world?" }, { href: "/valheim-1-0/mods-compatibility", label: "Mod compatibility" }, { href: "/patch-notes", label: "patch notes" }, { href: "/valheim-1-0/achievements-cheats", label: "achievement and cheat eligibility guide" }],
  "/valheim-1-0/achievements-cheats": [{ href: "/valheim-1-0", label: "Valheim 1.0 release hub" }, { href: "/tools/console-commands", label: "Console commands" }, { href: "/valheim-1-0/preparation-checklist", label: "Preparation checklist" }, { href: "/patch-notes/v1-0-12", label: "Steam hotfix 1.0.12" }, { href: "/world/world-modifiers", label: "World modifiers" }, { href: "/servers/world-backup-restore", label: "World backup and restore" }],
  "/valheim-1-0/mods-compatibility": [{ href: "/valheim-1-0/preparation-checklist", label: "Preparation checklist" }, { href: "/servers/updating-a-server", label: "Update a server safely" }, { href: "/servers/world-backup-restore", label: "Back up and restore a world" }, { href: "/valheim-1-0/achievements-cheats", label: "Achievement eligibility" }, { href: "/patch-notes", label: "patch notes" }, { href: "/patch-notes/v1-0-12", label: "hotfix summary" }],
  "/valheim-1-0/system-requirements-download-size": [{ href: "/valheim-1-0", label: "Valheim 1.0 release hub" }, { href: "/valheim-1-0/preparation-checklist", label: "Preparation checklist" }, { href: "/servers/server-requirements", label: "Dedicated-server requirements" }, { href: "/patch-notes", label: "patch notes" }],
  "/valheim-1-0/playstation-5": [{ href: "/valheim-1-0", label: "Valheim 1.0 release hub" }, { href: "/servers/crossplay", label: "Crossplay configuration" }, { href: "/servers/best-server-hosting", label: "Compare server hosting" }, { href: "/valheim-1-0/achievements-cheats", label: "Achievement eligibility" }, { href: "/patch-notes", label: "patch notes" }, { href: "/servers/dedicated-server-setup", label: "dedicated server setup" }],
  "/valheim-1-0/nintendo-switch-2": [{ href: "/valheim-1-0", label: "Valheim 1.0 release hub" }, { href: "/servers/crossplay", label: "Crossplay configuration" }, { href: "/servers/best-server-hosting", label: "Compare server hosting" }, { href: "/valheim-1-0/system-requirements-download-size", label: "Download-size guidance" }, { href: "/patch-notes", label: "patch notes" }, { href: "/valheim-1-0/preparation-checklist", label: "Valheim 1.0 preparation checklist" }],
  "/deep-north": [{ href: "/world/regions/deep-north", label: "Deep North reference" }, { href: "/bosses/kall-fimbulbringer", label: "Kall Fimbulbringer" }, { href: "/world/regions/ashlands", label: "Previous: Ashlands" }, { href: "/progression/roadmap", label: "Progression roadmap" }, { href: "/patch-notes", label: "Patch notes" }],
  "/servers": [{ href: "/servers/dedicated-server-setup", label: "Dedicated server setup" }, { href: "/servers/crossplay", label: "Crossplay configuration" }, { href: "/servers/world-backup-restore", label: "Backup and restore" }],
  "/servers/dedicated-server-setup": [{ href: "/servers/server-settings", label: "Server settings" }, { href: "/servers/crossplay", label: "Crossplay configuration" }, { href: "/servers/server-not-showing", label: "Server not showing" }, { href: "/patch-notes", label: "patch notes" }, { href: "/servers/server-requirements", label: "server requirements scope" }, { href: "/servers/move-local-world-to-server", label: "local-world to server migration checklist" }],
  "/servers/crossplay": [{ href: "/servers/dedicated-server-setup", label: "Server setup" }, { href: "/servers/server-not-showing", label: "Connection troubleshooting" }, { href: "/patch-notes", label: "Patch notes" }, { href: "/servers/server-settings", label: "Server settings" }, { href: "/servers/updating-a-server", label: "Update a server" }],
  "/servers/existing-world-vs-new-world": [{ href: "/valheim-1-0", label: "Valheim 1.0 release hub" }, { href: "/deep-north", label: "Deep North guide" }, { href: "/servers/world-backup-restore", label: "Back up and restore a world" }, { href: "/patch-notes", label: "patch notes" }, { href: "/servers/updating-a-server", label: "server update guide" }, { href: "/servers/move-local-world-to-server", label: "local-world migration guide" }],
  "/servers/world-backup-restore": [{ href: "/servers/move-local-world-to-server", label: "Move a local world" }, { href: "/servers/updating-a-server", label: "Update a server safely" }, { href: "/servers/server-settings", label: "Configure automatic backups" }],
  "/servers/move-local-world-to-server": [{ href: "/servers/world-backup-restore", label: "Back up before migration" }, { href: "/servers/server-settings", label: "Generate the launch configuration" }, { href: "/servers/server-not-showing", label: "Connection troubleshooting" }],
  "/servers/server-not-showing": [{ href: "/servers/crossplay", label: "Crossplay guide" }, { href: "/servers/server-settings", label: "Check server settings" }, { href: "/servers/updating-a-server", label: "Match server and client versions" }, { href: "/patch-notes", label: "Patch notes" }, { href: "/servers/dedicated-server-setup", label: "Dedicated server setup" }],
  "/servers/server-settings": [{ href: "/servers/dedicated-server-setup", label: "Dedicated server setup" }, { href: "/servers/world-backup-restore", label: "Backup and restore" }, { href: "/servers/server-not-showing", label: "Connection troubleshooting" }],
  "/servers/updating-a-server": [{ href: "/servers/world-backup-restore", label: "Create a rollback backup" }, { href: "/servers/server-not-showing", label: "Post-update troubleshooting" }, { href: "/valheim-1-0", label: "Valheim 1.0 release hub" }, { href: "/patch-notes", label: "patch notes" }, { href: "/servers/server-settings", label: "configuration generator" }],
  "/servers/server-requirements": [{ href: "/servers/dedicated-server-setup", label: "Dedicated server setup" }, { href: "/servers/server-settings", label: "Configuration generator" }, { href: "/servers/best-server-hosting", label: "Compare hosting options" }, { href: "/patch-notes", label: "patch notes" }, { href: "/servers/crossplay", label: "crossplay guide" }, { href: "/editorial-policy", label: "editorial policy" }],
  "/servers/best-server-hosting": [{ href: "/servers/dedicated-server-setup", label: "Self-host instead" }, { href: "/servers/server-requirements", label: "Server requirements" }, { href: "/servers/crossplay", label: "Crossplay configuration" }, { href: "/data-sources", label: "data sources" }],
  "/world": [{ href: "/world/regions/meadows", label: "Start in Meadows" }, { href: "/bosses", label: "Boss guide" }, { href: "/progression/roadmap", label: "Progression roadmap" }, { href: "/valheim-1-0", label: "Valheim 1.0 release hub" }, { href: "/deep-north", label: "Deep North guide" }, { href: "/servers/server-requirements", label: "Server requirements" }],
  "/world/world-modifiers": [{ href: "/servers/server-settings", label: "Server settings generator" }, { href: "/servers/world-backup-restore", label: "Back up and restore a world" }, { href: "/valheim-1-0/achievements-cheats", label: "Achievement eligibility" }, { href: "/servers/move-local-world-to-server", label: "Move a world to a server" }],
  "/world/regions/meadows": [{ href: "/world", label: "World guide" }, { href: "/bosses/eikthyr", label: "Boss: Eikthyr" }, { href: "/world/regions/black-forest", label: "Next: Black Forest" }, { href: "/servers/server-requirements", label: "Server requirements" }, { href: "/valheim-1-0", label: "Valheim 1.0 release hub" }],
  "/world/regions/black-forest": [{ href: "/world", label: "World guide" }, { href: "/bosses/the-elder", label: "Boss: The Elder" }, { href: "/world/regions/meadows", label: "Previous: Meadows" }, { href: "/world/regions/swamp", label: "Next: Swamp" }, { href: "/valheim-1-0", label: "Valheim 1.0 release hub" }],
  "/world/regions/swamp": [{ href: "/world", label: "World guide" }, { href: "/bosses/bonemass", label: "Boss: Bonemass" }, { href: "/world/regions/black-forest", label: "Previous: Black Forest" }, { href: "/world/regions/mountain", label: "Next: Mountain" }, { href: "/valheim-1-0", label: "Valheim 1.0 release hub" }],
  "/world/regions/mountain": [{ href: "/world", label: "World guide" }, { href: "/bosses/moder", label: "Boss: Moder" }, { href: "/world/regions/swamp", label: "Previous: Swamp" }, { href: "/world/regions/plains", label: "Next: Plains" }, { href: "/valheim-1-0", label: "Valheim 1.0 release hub" }],
  "/world/regions/plains": [{ href: "/world", label: "World guide" }, { href: "/bosses/yagluth", label: "Boss: Yagluth" }, { href: "/world/regions/mountain", label: "Previous: Mountain" }, { href: "/world/regions/mistlands", label: "Next: Mistlands" }, { href: "/valheim-1-0", label: "Valheim 1.0 release hub" }],
  "/world/regions/mistlands": [{ href: "/world", label: "World guide" }, { href: "/bosses/the-queen", label: "Boss: The Queen" }, { href: "/world/regions/plains", label: "Previous: Plains" }, { href: "/world/regions/ashlands", label: "Next: Ashlands" }, { href: "/valheim-1-0", label: "Valheim 1.0 release hub" }],
  "/world/regions/ashlands": [{ href: "/world", label: "World guide" }, { href: "/bosses/fader", label: "Boss: Fader" }, { href: "/world/regions/mistlands", label: "Previous: Mistlands" }, { href: "/world/regions/deep-north", label: "Next: Deep North" }, { href: "/valheim-1-0", label: "Valheim 1.0 release hub" }],
  "/bosses": [{ href: "/bosses/eikthyr", label: "Start with Eikthyr" }, { href: "/world", label: "World and biome guide" }, { href: "/progression/roadmap", label: "Progression roadmap" }, { href: "/valheim-1-0", label: "Valheim 1.0 release hub" }, { href: "/deep-north", label: "Deep North guide" }],
  "/progression/roadmap": [{ href: "/world", label: "World and biome guide" }, { href: "/bosses", label: "Boss guide" }, { href: "/builds/base-building-guide", label: "Building guide" }, { href: "/resources/food-and-cooking", label: "Food and cooking guide" }],
  "/builds/base-building-guide": [{ href: "/progression/roadmap", label: "Progression roadmap" }, { href: "/world", label: "World and biome guide" }, { href: "/servers/server-requirements", label: "Server requirements" }],
  "/resources/food-and-cooking": [{ href: "/progression/roadmap", label: "Progression roadmap" }, { href: "/resources/taming", label: "Taming guide" }, { href: "/bosses", label: "Boss guide" }],
  "/resources/taming": [{ href: "/resources/food-and-cooking", label: "Food and cooking guide" }, { href: "/world/regions/plains", label: "Plains biome guide" }, { href: "/world/regions/ashlands", label: "Ashlands biome guide" }, { href: "/world/regions/deep-north", label: "Deep North reference" }],
  "/tools/console-commands": [{ href: "/servers/server-settings", label: "Server settings generator" }, { href: "/servers/dedicated-server-setup", label: "Dedicated server setup" }, { href: "/progression/roadmap", label: "Progression roadmap" }, { href: "/valheim-1-0/achievements-cheats", label: "achievement guide" }],
  "/bosses/eikthyr": [{ href: "/bosses", label: "Boss guide" }, { href: "/world/regions/meadows", label: "Meadows biome guide" }, { href: "/bosses/the-elder", label: "Next: The Elder" }],
  "/bosses/the-elder": [{ href: "/bosses", label: "Boss guide" }, { href: "/world/regions/black-forest", label: "Black Forest biome guide" }, { href: "/bosses/eikthyr", label: "Previous: Eikthyr" }, { href: "/bosses/bonemass", label: "Next: Bonemass" }],
  "/bosses/bonemass": [{ href: "/bosses", label: "Boss guide" }, { href: "/world/regions/swamp", label: "Swamp biome guide" }, { href: "/bosses/the-elder", label: "Previous: The Elder" }, { href: "/bosses/moder", label: "Next: Moder" }],
  "/bosses/moder": [{ href: "/bosses", label: "Boss guide" }, { href: "/world/regions/mountain", label: "Mountain biome guide" }, { href: "/bosses/bonemass", label: "Previous: Bonemass" }, { href: "/bosses/yagluth", label: "Next: Yagluth" }],
  "/bosses/yagluth": [{ href: "/bosses", label: "Boss guide" }, { href: "/world/regions/plains", label: "Plains biome guide" }, { href: "/bosses/moder", label: "Previous: Moder" }, { href: "/bosses/the-queen", label: "Next: The Queen" }],
  "/bosses/the-queen": [{ href: "/bosses", label: "Boss guide" }, { href: "/world/regions/mistlands", label: "Mistlands biome guide" }, { href: "/bosses/yagluth", label: "Previous: Yagluth" }, { href: "/bosses/fader", label: "Next: Fader" }],
  "/bosses/fader": [{ href: "/bosses", label: "Boss guide" }, { href: "/world/regions/ashlands", label: "Ashlands biome" }, { href: "/bosses/the-queen", label: "Previous: The Queen" }, { href: "/bosses/kall-fimbulbringer", label: "Next: Kall Fimbulbringer" }],
};

const itemSlugs = ["bloodgold", "frostcore", "ice", "liquid-frost", "frostfire-essence", "thunderblood-essence", "memorial-coal", "nornathread", "petrified-tissue", "frozen-branch", "elaking-hair-bundle", "long-claws", "lingonberries", "seal-pelt", "seal-blubber", "moose-meat", "moose-hide", "moose-sinew", "intricate-key", "malicious-blood", "sacrificial-blood", "crown-jewel", "crown-of-valheim", "ember-charge", "snow-shovel", "grappling-hook"];
const locationSlugs = ["winding-tunnels", "morkhalla", "aesir-passage", "ancient-altar", "forge-of-potential", "abandoned-village", "stave-hall", "ice-pond", "memorial-site", "jotun-invasion"];
const labelSlug = (slug: string) => slug.split("-").map((word) => word[0].toUpperCase() + word.slice(1)).join(" ");

for (const slug of itemSlugs) {
  relatedMap[`/items/${slug}`] = [
    { href: "/items", label: "All Deep North items" },
    { href: "/world/regions/deep-north", label: "Deep North biome" },
    { href: "/world/locations", label: "Deep North locations" },
  ];
}
for (const slug of locationSlugs) {
  relatedMap[`/world/locations/${slug}`] = [
    { href: "/world/locations", label: "All Deep North locations" },
    { href: "/world/regions/deep-north", label: "Deep North biome" },
    { href: "/items", label: "Deep North items" },
  ];
}
relatedMap["/items"] = itemSlugs.slice(0, 6).map((slug) => ({ href: `/items/${slug}`, label: labelSlug(slug) }));
relatedMap["/world/locations"] = locationSlugs.slice(0, 6).map((slug) => ({ href: `/world/locations/${slug}`, label: labelSlug(slug) }));

Object.assign(relatedMap, {
  "/items/intricate-key": [{ href: "/world/locations/winding-tunnels", label: "Winding Tunnels" }, { href: "/world/locations/morkhalla", label: "Mörkhalla" }, { href: "/items/bloodgold", label: "Bloodgold" }],
  "/world/locations/winding-tunnels": [{ href: "/items/intricate-key", label: "Intricate Key" }, { href: "/world/locations/morkhalla", label: "Mörkhalla" }, { href: "/items/frostcore", label: "Frostcore" }],
  "/world/locations/morkhalla": [{ href: "/world/locations/winding-tunnels", label: "Winding Tunnels" }, { href: "/items/malicious-blood", label: "Malicious Blood" }, { href: "/world/locations/aesir-passage", label: "Aesir Passage" }],
  "/items/malicious-blood": [{ href: "/world/locations/morkhalla", label: "Mörkhalla" }, { href: "/world/locations/aesir-passage", label: "Aesir Passage" }, { href: "/bosses/kall-fimbulbringer", label: "Kall Fimbulbringer" }],
  "/world/locations/aesir-passage": [{ href: "/items/malicious-blood", label: "Malicious Blood" }, { href: "/bosses/kall-fimbulbringer", label: "Kall Fimbulbringer" }, { href: "/items/sacrificial-blood", label: "Sacrificial Blood" }],
  "/items/crown-of-valheim": [{ href: "/bosses/kall-fimbulbringer", label: "Kall Fimbulbringer" }, { href: "/items/crown-jewel", label: "Crown Jewel" }, { href: "/items/sacrificial-blood", label: "Sacrificial Blood" }],
  "/items/sacrificial-blood": [{ href: "/items/crown-of-valheim", label: "Crown of Valheim" }, { href: "/bosses/kall-fimbulbringer", label: "Kall Fimbulbringer" }, { href: "/world/locations/aesir-passage", label: "Aesir Passage" }],
  "/items/bloodgold": [{ href: "/items/petrified-tissue", label: "Petrified Tissue" }, { href: "/items/ember-charge", label: "Ember Charge" }, { href: "/world/regions/deep-north", label: "Gammeltroll drops" }],
  "/items/petrified-tissue": [{ href: "/items/bloodgold", label: "Bloodgold" }, { href: "/items/ember-charge", label: "Ember Charge" }, { href: "/world/regions/deep-north", label: "Gammeltroll drops" }],
  "/items/ember-charge": [{ href: "/items/petrified-tissue", label: "Petrified Tissue" }, { href: "/items/bloodgold", label: "Bloodgold" }, { href: "/world/regions/deep-north", label: "Gammeltroll drops" }, { href: "/bosses/fader", label: "Fader" }],
});

relatedMap["/bosses/kall-fimbulbringer"] = [{ href: "/world/locations/aesir-passage", label: "Aesir Passage" }, { href: "/items/crown-of-valheim", label: "Crown of Valheim" }, { href: "/items/sacrificial-blood", label: "Sacrificial Blood" }, ...relatedMap["/bosses/kall-fimbulbringer"]];
relatedMap["/world/regions/deep-north"] = [{ href: "/items/bloodgold", label: "Bloodgold" }, { href: "/items/petrified-tissue", label: "Petrified Tissue" }, { href: "/items/ember-charge", label: "Ember Charge" }, ...relatedMap["/world/regions/deep-north"]];

const legalRoutes = new Set(["/about", "/contact", "/data-sources", "/editorial-policy", "/privacy", "/terms"]);

export async function generateMetadata({ params }: { params: Promise<RouteParams> }) {
  const { slug = [] } = await params;
  const doc = await getDoc(slug);
  return doc ? createPageMetadata({ title: doc.frontmatter.title, description: doc.frontmatter.description, path: `/${slug.join("/")}` }) : {};
}

export default async function DocPage({ params }: { params: Promise<RouteParams> }) {
  const { slug = [] } = await params;
  if (!slug.length || slug[0] === ".well-known") return notFound();
  const doc = await getDoc(slug);
  if (!doc) return notFound();

  const route = `/${slug.join("/")}`;
  const canonical = `${SITE_URL}${route}`;
  const updated = doc.frontmatter.updated && !Number.isNaN(new Date(doc.frontmatter.updated).getTime()) ? new Date(doc.frontmatter.updated).toISOString() : undefined;
  const isItem = route.startsWith("/items/");
  const jsonLd = isItem ? {
    "@context": "https://schema.org",
    "@type": "Thing",
    name: doc.frontmatter.title,
    description: doc.frontmatter.description,
    image: `${SITE_URL}/og.jpg`,
    url: canonical,
  } : {
    "@context": "https://schema.org",
    "@type": legalRoutes.has(route) ? "WebPage" : "Article",
    headline: doc.frontmatter.title,
    description: doc.frontmatter.description,
    dateModified: updated,
    author: { "@type": "Organization", name: SITE_NAME, url: SITE_URL },
    publisher: { "@type": "Organization", name: SITE_NAME, url: SITE_URL },
    mainEntityOfPage: canonical,
    url: canonical,
  };
  const howToSteps = extractHowToSteps(doc.content);
  const howToJsonLd = howToSteps.length ? {
    "@context": "https://schema.org",
    "@type": "HowTo",
    name: `${doc.frontmatter.title}: ${doc.content.includes("## How to trigger it") ? "How to trigger it" : doc.content.includes("## How to reach it") ? "How to reach it" : "How to obtain"}`,
    step: howToSteps.map((text, index) => ({ "@type": "HowToStep", position: index + 1, text })),
  } : null;
  const collectionDirectory = route === "/items" ? "items" : route === "/world/locations" ? "world/locations" : null;
  const collectionEntries = collectionDirectory ? await getCollectionEntries(collectionDirectory) : [];
  const itemListJsonLd = collectionEntries.length ? {
    "@context": "https://schema.org",
    "@type": "ItemList",
    numberOfItems: collectionEntries.length,
    itemListElement: collectionEntries.map((entry, index) => ({ "@type": "ListItem", position: index + 1, ...entry })),
  } : null;
  const related = relatedMap[route] ?? [];
  const faq = extractFaq(doc.content);
  const faqJsonLd = faq.length
    ? {
        "@context": "https://schema.org",
        "@type": "FAQPage",
        mainEntity: faq.map(({ question, answer }) => ({
          "@type": "Question",
          name: question,
          acceptedAnswer: { "@type": "Answer", text: answer },
        })),
      }
    : null;

  return <article className="prose prose-neutral dark:prose-invert max-w-3xl">
    <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd) }} />
    {faqJsonLd ? <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(faqJsonLd) }} /> : null}
    {howToJsonLd ? <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(howToJsonLd) }} /> : null}
    {itemListJsonLd ? <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(itemListJsonLd) }} /> : null}
    <header className="not-prose mb-8 border-b border-[#393126] pb-7">
      <p className="section-kicker">{legalRoutes.has(route) ? "Site information" : "Source-reviewed guide"}</p>
      <h1 className="mt-3 text-4xl font-black tracking-tight text-[#eee4d1]">{doc.frontmatter.title}</h1>
      {doc.frontmatter.description ? <p className="mt-4 max-w-2xl leading-7 text-[#aaa18f]">{doc.frontmatter.description}</p> : null}
      {updated ? <p className="mt-4 text-xs uppercase tracking-wider text-[#756f63]">Reviewed {updated.slice(0, 10)}</p> : null}
    </header>
    <MDXRemote source={doc.content} components={{ a: MdxLink, DatHostBanner, HostingRecommendations, ManagedHostingCallout, ServerConfigGenerator, WorldMigrationChecklist }} options={{ mdxOptions: { remarkPlugins: [remarkGfm], rehypePlugins: [rehypeSlug, rehypeAutolinkHeadings] } }} />
    {related.length ? <section className="not-prose mt-10 border-t border-[#393126] pt-6"><h2 className="text-sm font-bold uppercase tracking-wider text-[#8db6ba]">Related coverage</h2><ul className="mt-4 grid gap-2">{related.map((item) => <li key={item.href}><Link href={item.href} prefetch={false} className="text-[#e1ad5a] hover:text-[#f0bd68]">{item.label} →</Link></li>)}</ul></section> : null}
  </article>;
}
