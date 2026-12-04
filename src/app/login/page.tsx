import { Suspense } from "react";
import AuthForms from "@/components/auth/AuthForms";
import { Spinner } from "@/components/ui";

export const metadata = { title: "Sign In · Royal Chess" };

export default function LoginPage() {
  return (
    <Suspense fallback={<Spinner label="Opening the gatehouse…" />}>
      <AuthForms mode="login" />
    </Suspense>
  );
}
