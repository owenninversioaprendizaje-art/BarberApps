"use client";
import { createContext, useContext } from "react";
import type { ReactNode } from "react";

type Portal = "booking" | "admin" | "barber";
const PortalContext = createContext<Portal>("booking");
export function StaffPortal({role, children}: {role: Exclude<Portal, "booking">; children: ReactNode}) {
  return <PortalContext.Provider value={role}>{children}</PortalContext.Provider>;
}
export function usePortal() { return useContext(PortalContext); }
export function canEnterPortal(portal: Portal, role: string) {
  return (portal === "admin" && (role === "owner" || role === "admin")) ||
    (portal === "barber" && role === "barber");
}
