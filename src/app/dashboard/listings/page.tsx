import { MyListings } from "@/components/my-listings";
import { UserGate } from "@/components/shell";

export default function Page() {
  return (
    <UserGate>
      <MyListings />
    </UserGate>
  );
}
