import { Overview } from "@/components/overview";
import { UserGate } from "@/components/shell";

export default function HomePage() {
  return (
    <UserGate>
      <Overview />
    </UserGate>
  );
}
