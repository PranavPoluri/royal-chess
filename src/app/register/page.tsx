import { Suspense } from "react";
import AuthForms from "@/components/auth/AuthForms";
import { Spinner } from "@/components/ui";

export const metadata = { title: "Create Your Profile · Royal Chess" };

export default function RegisterPage() {
  return (
    <Suspense fallback={<Spinner label="Preparing your crown…" />}>
      <AuthForms mode="register" />
    </Suspense>
  );
}
