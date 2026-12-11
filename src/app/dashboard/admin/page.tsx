import { Admin } from "@/components/admin";
import { UserGate } from "@/components/shell";

export default function Page() {
  return (
    <UserGate>
      <Admin />
    </UserGate>
  );
}
