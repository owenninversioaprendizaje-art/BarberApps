import Home from "../page";
import { StaffPortal } from "../staff/portal";

export default function Page() {
  return <StaffPortal role="admin"><Home /></StaffPortal>;
}
