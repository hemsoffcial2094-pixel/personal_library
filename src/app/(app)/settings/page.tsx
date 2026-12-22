import type { Metadata } from "next";
import { PageHeader } from "@/components/shared/page-header";
import {
  DangerZonePanel,
  ExportPanel,
  PasswordSettingsForm,
  ProfileSettingsForm,
  ReadingGoalsPanel,
} from "@/components/settings/settings-panels";
import { getActiveGoals } from "@/server/notebooks/queries";
import { requireOnboardedUser } from "@/server/auth/guards";
import { isAdminConfigured } from "@/server/config";

export const metadata: Metadata = {
  title: "Settings",
  description: "Manage your profile, reading goals, password, data export and account.",
};

export default async function SettingsPage() {
  const { supabase, user, profile } = await requireOnboardedUser();
  const goals = await getActiveGoals(supabase, user.id);

  return (
    <div className="grid w-full gap-7">
      <PageHeader
        eyebrow="Your account"
        title="Settings"
        description="Change how LIBRARY looks and reads, set goals, download your data or close your account."
      />
      <div className="grid max-w-4xl gap-5">
        <ProfileSettingsForm profile={profile} />
        <ReadingGoalsPanel goals={goals} />
        <PasswordSettingsForm />
        <ExportPanel />
        <DangerZonePanel email={user.email} adminConfigured={isAdminConfigured()} />
      </div>
    </div>
  );
}
