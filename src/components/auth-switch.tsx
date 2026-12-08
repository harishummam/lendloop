"use client";

import { useAuth } from "@clerk/nextjs";
import type { ReactNode } from "react";

export function AuthSwitch(props: { signedIn: ReactNode; signedOut: ReactNode }) {
  const { isSignedIn } = useAuth();
  return isSignedIn ? props.signedIn : props.signedOut;
}
