import { Browse } from "@/components/browse";
import { UserGate } from "@/components/shell";

export default function Page() {
  return (
    <UserGate>
      <Browse />
    </UserGate>
  );
}
