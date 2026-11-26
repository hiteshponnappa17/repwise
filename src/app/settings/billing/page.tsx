import { redirect } from "next/navigation";

/** Legacy “Billing” menu → plans and fees in Settings */
export default function SettingsBillingRedirect() {
  redirect("/dashboard/settings?tab=plans");
}
