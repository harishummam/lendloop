import { MyRequests } from "@/components/loans";
import { UserGate } from "@/components/shell";

export default function Page() {
  return (
    <UserGate>
      <MyRequests />
    </UserGate>
  );
}
