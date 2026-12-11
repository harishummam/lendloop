import {
  CookingPot,
  Drill,
  Hammer,
  Package,
  Sprout,
  Tent,
  type LucideIcon,
} from "lucide-react";
import { CATEGORY_TINT, type Category } from "@/lib/labels";

const ICONS: Record<Category, LucideIcon> = {
  power_tools: Drill,
  hand_tools: Hammer,
  garden: Sprout,
  kitchen: CookingPot,
  camping: Tent,
  other: Package,
};

export function CategoryIcon({ category, size = "md" }: { category: Category; size?: "sm" | "md" }) {
  const Icon = ICONS[category];
  const box = size === "sm" ? "size-8 rounded-md" : "size-11 rounded-lg";
  return (
    <span aria-hidden className={`grid shrink-0 place-items-center ${box} ${CATEGORY_TINT[category]}`}>
      <Icon className={size === "sm" ? "size-4" : "size-5"} strokeWidth={2} />
    </span>
  );
}

export const CategoryGlyph = ({ category, className }: { category: Category; className?: string }) => {
  const Icon = ICONS[category];
  return <Icon aria-hidden className={className} />;
};
