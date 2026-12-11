import { Incoming } from "@/components/loans";
import { UserGate } from "@/components/shell";

export default function Page() {
  return (
    <UserGate>
      <Incoming />
    </UserGate>
  );
}
